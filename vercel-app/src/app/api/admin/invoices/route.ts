import { q, tx } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";
import { ACC, postJournal, type JournalLineInput } from "@/lib/accounting";

export const dynamic = "force-dynamic";

function invNo(): string {
  return `INV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 899999)}`;
}

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const o = ctx!.owner;
  const [invoices, payments, customers, quotes, jobs, settings] = await Promise.all([
    q(o, `select i.*, c.name as customer_name, w.ref as job_ref, qt.quote_no
      from customer_invoices i
      left join customers c on c.id=i.customer_id
      left join work_orders w on w.id=i.work_order_id
      left join crm_quotes qt on qt.id=i.quote_id
      where i.owner_id=$1 order by i.created_at desc`, [o]),
    q(o, `select p.*, i.invoice_no, c.name as customer_name
      from customer_invoice_payments p
      join customer_invoices i on i.id=p.invoice_id
      left join customers c on c.id=i.customer_id
      where p.owner_id=$1 order by p.created_at desc limit 60`, [o]),
    q(o, "select id, name from customers where owner_id=$1 order by name", [o]),
    q(o, "select id, quote_no, title, customer_id, subtotal_fils, status from crm_quotes where owner_id=$1 order by created_at desc", [o]),
    q(o, "select id, ref, title, customer_id from work_orders where owner_id=$1 order by created_at desc limit 50", [o]),
    q<{ vat_rate: string }>(o, "select vat_rate::text from tenant_settings where owner_id=$1 limit 1", [o]),
  ]);

  const rows = invoices.rows as Record<string, unknown>[];
  const billedFils = rows.filter((r) => r.status !== "Void").reduce((s, r) => s + Number(r.total_fils ?? 0), 0);
  const collectedFils = rows.filter((r) => r.status !== "Void").reduce((s, r) => s + Number(r.paid_fils ?? 0), 0);
  const today = new Date().toISOString().slice(0, 10);
  const overdueCount = rows.filter((r) => !["Paid", "Void", "Draft"].includes(String(r.status)) && String(r.due_date) < today).length;

  return Response.json({
    kpis: {
      totalInvoices: rows.length,
      billedFils,
      collectedFils,
      receivableFils: Math.max(0, billedFils - collectedFils),
      overdueCount,
      vatRate: Number(settings.rows[0]?.vat_rate ?? 0),
    },
    invoices: rows,
    payments: payments.rows,
    customers: customers.rows,
    quotes: quotes.rows,
    jobs: jobs.rows,
  });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const o = ctx!.owner;
  const actor = ctx!.authUserId;
  const body = await req.json().catch(() => null);
  const op = String(body?.op ?? "");

  if (op === "create_invoice") {
    const subtotalFils = Math.max(0, Math.round(Number(body?.subtotalAed ?? 0) * 100));
    if (subtotalFils <= 0) return Response.json({ error: "Positive subtotal (AED) required." }, { status: 400 });
    const dueDate = String(body?.dueDate ?? new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
    const sr = await q<{ vat_rate: string }>(o, "select vat_rate::text from tenant_settings where owner_id=$1 limit 1", [o]);
    const vatRate = Number(sr.rows[0]?.vat_rate ?? 0);
    const vatFils = Math.round((subtotalFils * vatRate) / 100);
    const totalFils = subtotalFils + vatFils;
    const ref = invNo();

    const invoice = await tx(o, async (client) => {
      const r = await client.query(
        `insert into customer_invoices (owner_id, invoice_no, customer_id, work_order_id, quote_id, due_date, subtotal_fils, vat_rate, vat_fils, total_fils, status, notes)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Sent',$11) returning *`,
        [o, ref, body?.customerId || null, body?.workOrderId || null, body?.quoteId || null, dueDate, subtotalFils, vatRate, vatFils, totalFils, body?.notes || null]
      );
      return r.rows[0] as Record<string, unknown>;
    });

    // Post balanced AR journal (Dr Accounts Receivable 1100 / Cr Job Revenue 4000 + VAT Output 2100)
    try {
      const jRef = await tx(o, async (client) => {
        const lines: JournalLineInput[] = [
          { accountCode: ACC.ar, debitFils: totalFils, creditFils: 0 },
          { accountCode: ACC.revenue, debitFils: 0, creditFils: subtotalFils },
        ];
        if (vatFils > 0) lines.push({ accountCode: ACC.vatOutput, debitFils: 0, creditFils: vatFils });
        const j = await postJournal(client, o, {
          memo: `Customer invoice ${ref}`,
          sourceType: "customer_invoice",
          sourceId: String(invoice.id),
          createdBy: actor,
          lines,
        });
        await client.query("update customer_invoices set journal_ref=$1 where id=$2 and owner_id=$3", [j.ref, invoice.id, o]);
        return j.ref;
      });
      invoice.journal_ref = jRef;
    } catch {
      // If custom CoA lacks default accounts, invoice still persists safely.
    }
    await auditTransition(o, "customer_invoice", String(invoice.id), "created", actor, null, { invoiceNo: ref, totalFils }, null);
    return Response.json({ invoice }, { status: 201 });
  }

  if (op === "record_payment") {
    const invoiceId = String(body?.invoiceId ?? "");
    const amountFils = Math.max(0, Math.round(Number(body?.amountAed ?? 0) * 100));
    if (!invoiceId || amountFils <= 0) return Response.json({ error: "Invoice and positive amount required." }, { status: 400 });
    try {
      const out = await tx(o, async (client) => {
        const ir = await client.query("select * from customer_invoices where id=$1 and owner_id=$2 for update", [invoiceId, o]);
        const inv = ir.rows[0] as Record<string, unknown> | undefined;
        if (!inv) throw Object.assign(new Error("Invoice not found."), { status: 404 });
        if (inv.status === "Void") throw Object.assign(new Error("Cannot pay a void invoice."), { status: 409 });
        const remaining = Number(inv.total_fils) - Number(inv.paid_fils);
        if (amountFils > remaining) throw Object.assign(new Error(`Overpayment blocked. Remaining: ${(remaining / 100).toFixed(2)} AED.`), { status: 409 });
        const newPaid = Number(inv.paid_fils) + amountFils;
        const newStatus = newPaid >= Number(inv.total_fils) ? "Paid" : "Part Paid";
        const jRef = `JP-${inv.invoice_no}-${Date.now().toString().slice(-4)}`;
        const pr = await client.query(
          `insert into customer_invoice_payments (owner_id, invoice_id, amount_fils, paid_date, method, reference, note, journal_ref)
           values ($1,$2,$3,coalesce($4::date, current_date),$5,$6,$7,$8) returning *`,
          [o, invoiceId, amountFils, body?.paidDate || null, body?.method || "Bank Transfer", body?.reference || null, body?.note || null, jRef]
        );
        await client.query("update customer_invoices set paid_fils=$1, status=$2, updated_at=now() where id=$3 and owner_id=$4", [newPaid, newStatus, invoiceId, o]);
        return { payment: pr.rows[0], status: newStatus, paidFils: newPaid, jRef };
      });
      await auditTransition(o, "customer_invoice", invoiceId, "payment_recorded", actor, null, { amountFils, status: out.status }, null);
      return Response.json(out, { status: 201 });
    } catch (e: unknown) {
      const err = e as { status?: number; message?: string };
      return Response.json({ error: err.message ?? "Payment failed." }, { status: err.status ?? 500 });
    }
  }

  return Response.json({ error: "Unknown op." }, { status: 400 });
}
