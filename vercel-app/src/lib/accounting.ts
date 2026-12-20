import type { PoolClient } from "pg";
import { q, tx } from "@/lib/db";
import { auditTransition } from "@/lib/audit2";

/** Error with an HTTP status for API routes. */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

/** System default chart of accounts. Created on first posting if missing. */
export const DEFAULT_ACCOUNTS: [code: string, name: string, type: string][] = [
  ["1000", "Cash", "Asset"],
  ["1100", "Accounts Receivable", "Asset"],
  ["1200", "Inventory", "Asset"],
  ["1300", "VAT Input (Recoverable)", "Asset"],
  ["2000", "Accounts Payable", "Liability"],
  ["2100", "VAT Output", "Liability"],
  ["4000", "Job Revenue", "Revenue"],
  ["5000", "Job Cost", "Expense"],
  ["5100", "Subcontractor Service Cost", "Expense"],
  ["5200", "Expenses", "Expense"],
];

export const ACC = {
  cash: "1000",
  ar: "1100",
  inventory: "1200",
  vatInput: "1300",
  ap: "2000",
  vatOutput: "2100",
  revenue: "4000",
  jobCost: "5000",
  subcontract: "5100",
  expenses: "5200",
} as const;

export type JournalLineInput = {
  accountCode: string;
  debitFils?: number;
  creditFils?: number;
  costCentre?: string | null;
  jobId?: string | null;
};

export type JournalInput = {
  entryDate?: string | null;
  memo: string;
  sourceType?: string | null;
  sourceId?: string | null;
  costCentre?: string | null;
  jobId?: string | null;
  createdBy: string;
  lines: JournalLineInput[];
};

const REF_TABLES: Record<string, string> = {
  journal_entries: "JE",
  purchase_orders: "PO",
  purchase_requests: "PR",
  goods_receipts: "GR",
};

/** Next readable reference inside the current transaction, e.g. PO-2026-0001. */
export async function nextRef(c: PoolClient, owner: string, table: keyof typeof REF_TABLES): Promise<string> {
  await c.query("select pg_advisory_xact_lock(hashtext($1))", [`${owner}:${table}`]);
  const r = await c.query(`select count(*)::int as n from ${table} where owner_id=$1`, [owner]);
  const year = new Date().getFullYear();
  return `${REF_TABLES[table]}-${year}-${String((r.rows[0].n as number) + 1).padStart(4, "0")}`;
}

/** Creates the default accounts for this owner when missing. Never overwrites user edits. */
export async function ensureDefaultAccounts(c: PoolClient, owner: string): Promise<void> {
  for (const [code, name, type] of DEFAULT_ACCOUNTS) {
    await c.query(
      "insert into chart_of_accounts (owner_id, code, name, account_type) values ($1,$2,$3,$4) on conflict (owner_id, code) do nothing",
      [owner, code, name, type]
    );
  }
}

export function isBalanced(lines: { debitFils?: number; creditFils?: number }[]): boolean {
  const d = lines.reduce((s, l) => s + Math.round(Number(l.debitFils ?? 0)), 0);
  const cr = lines.reduce((s, l) => s + Math.round(Number(l.creditFils ?? 0)), 0);
  return d > 0 && d === cr;
}

/** Posts a balanced double-entry journal entry inside a transaction. */
export async function postJournal(
  c: PoolClient,
  owner: string,
  input: JournalInput
): Promise<{ id: string; ref: string }> {
  const lines = input.lines
    .map((l) => ({
      accountCode: String(l.accountCode ?? "").trim(),
      debitFils: Math.round(Number(l.debitFils ?? 0)),
      creditFils: Math.round(Number(l.creditFils ?? 0)),
      costCentre: l.costCentre ?? null,
      jobId: l.jobId ?? null,
    }))
    .filter((l) => l.debitFils > 0 || l.creditFils > 0);
  if (lines.length < 2) throw new ApiError(400, "A journal entry needs at least 2 lines.");
  for (const l of lines) {
    if (!l.accountCode) throw new ApiError(400, "Account code is required on every line.");
    if (l.debitFils < 0 || l.creditFils < 0) throw new ApiError(400, "Debit and credit cannot be negative.");
    if (l.debitFils > 0 && l.creditFils > 0) throw new ApiError(400, "A line cannot have both debit and credit.");
  }
  if (!isBalanced(lines)) throw new ApiError(400, "Journal entry is not balanced (total debit must equal total credit).");

  await ensureDefaultAccounts(c, owner);
  // Every account code must exist in this owner's chart of accounts.
  const codes = [...new Set(lines.map((l) => l.accountCode))];
  const known = await c.query(
    "select code from chart_of_accounts where owner_id=$1 and code = any($2::text[])",
    [owner, codes]
  );
  const knownSet = new Set(known.rows.map((r) => r.code as string));
  const missing = codes.filter((x) => !knownSet.has(x));
  if (missing.length > 0) throw new ApiError(400, `Unknown account code: ${missing.join(", ")}.`);

  const ref = await nextRef(c, owner, "journal_entries");
  const e = await c.query(
    `insert into journal_entries (owner_id, ref, entry_date, memo, source_type, source_id, cost_centre, job_id, created_by)
     values ($1,$2,coalesce(nullif($3,'')::date, current_date),$4,$5,$6,$7,$8,$9) returning id, ref`,
    [owner, ref, input.entryDate ?? null, input.memo, input.sourceType ?? null, input.sourceId ?? null, input.costCentre ?? null, input.jobId ?? null, input.createdBy]
  );
  const entry = e.rows[0] as { id: string; ref: string };
  for (const l of lines) {
    await c.query(
      `insert into journal_lines (owner_id, entry_id, account_code, debit_fils, credit_fils, cost_centre, job_id)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [owner, entry.id, l.accountCode, l.debitFils, l.creditFils, l.costCentre, l.jobId]
    );
  }
  return entry;
}

export type VatSettings = { vat_rate: number; vat_recoverable: boolean; currency: string };

export async function getVatSettings(owner: string): Promise<VatSettings> {
  const r = await q<{ vat_rate: string | number; vat_recoverable: boolean; currency: string }>(
    owner,
    "select vat_rate, vat_recoverable, currency from tenant_settings where owner_id=$1",
    [owner]
  );
  const row = r.rows[0];
  return {
    vat_rate: Number(row?.vat_rate ?? 0),
    vat_recoverable: !!row?.vat_recoverable,
    currency: row?.currency ?? "AED",
  };
}

export function vatOn(netFils: number, ratePercent: number): number {
  return Math.round((netFils * Number(ratePercent || 0)) / 100);
}

type Row = Record<string, unknown>;
function isUuid(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}
function wholeFils(v: unknown, label: string): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new ApiError(400, `${label} must be 0 or more.`);
  return Math.round(n);
}

/* ------------------------------------------------------------------ */
/* Accounting console read model                                       */
/* ------------------------------------------------------------------ */

export async function getAccountingData(owner: string) {
  const [accounts, costCentres, settings, jobs, entries, lines, invoices, payments, creditNotes, budgets, expenses, trial, forecast] = await Promise.all([
    q(owner, "select * from chart_of_accounts where owner_id=$1 order by code", [owner]),
    q(owner, "select * from cost_centres where owner_id=$1 order by code", [owner]),
    q(owner, "select currency, vat_rate, vat_recoverable, cost_centre_default, budget_period from tenant_settings where owner_id=$1", [owner]),
    q(owner, `select w.id, w.ref, w.title, w.visit_state, c.name as customer,
        coalesce(r.rev,0)::bigint as revenue_fils, coalesce(k.cost,0)::bigint as cost_fils
      from work_orders w
      left join customers c on c.id=w.customer_id
      left join (select job_id, sum(amount_fils) as rev from job_revenues where owner_id=$1 group by job_id) r on r.job_id=w.id
      left join (select job_id, sum(amount_fils) as cost from job_costs where owner_id=$1 group by job_id) k on k.job_id=w.id
      where w.owner_id=$1 order by w.created_at desc`, [owner]),
    q(owner, "select * from journal_entries where owner_id=$1 order by entry_date desc, created_at desc limit 100", [owner]),
    q(owner, "select * from journal_lines where owner_id=$1 order by id", [owner]),
    q(owner, `select i.*, p.ref as po_ref, p.supplier, s.name as supplier_name,
        coalesce(pay.paid,0)::bigint as paid_fils, coalesce(pay.count,0)::int as payment_count,
        coalesce(cred.credited,0)::bigint as credited_fils, p.cost_centre as po_cost_centre,
        case when i.due_date is not null and i.status='Matched' and (i.due_date at time zone 'Asia/Dubai')::date < (now() at time zone 'Asia/Dubai')::date
          then ((now() at time zone 'Asia/Dubai')::date - i.due_date) else 0 end as days_overdue
      from supplier_invoices i
      join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id
      left join suppliers s on s.id=p.supplier_id and s.owner_id=i.owner_id
      left join (select invoice_id, sum(amount_fils) as paid, count(*) as count from supplier_invoice_payments where owner_id=$1 group by invoice_id) pay on pay.invoice_id=i.id
      left join (select invoice_id, sum(amount_fils) as credited from supplier_credit_notes where owner_id=$1 group by invoice_id) cred on cred.invoice_id=i.id
      where i.owner_id=$1 order by i.recorded_at desc`, [owner]),
    q(owner, `select pay.*, i.supplier_invoice_no, p.ref as po_ref, coalesce(s.name, p.supplier) as supplier_name
              from supplier_invoice_payments pay
              join supplier_invoices i on i.id=pay.invoice_id and i.owner_id=pay.owner_id
              join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id
              left join suppliers s on s.id=p.supplier_id and s.owner_id=i.owner_id
              where pay.owner_id=$1 order by pay.payment_date desc, pay.created_at desc limit 100`, [owner]),
    q(owner, `select cn.*, i.supplier_invoice_no, p.ref as po_ref, coalesce(s.name, p.supplier) as supplier_name
              from supplier_credit_notes cn
              join supplier_invoices i on i.id=cn.invoice_id and i.owner_id=cn.owner_id
              join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id
              left join suppliers s on s.id=p.supplier_id and s.owner_id=i.owner_id
              where cn.owner_id=$1 order by cn.credit_date desc, cn.created_at desc limit 100`, [owner]),
    q(owner, `select b.*, coalesce((select sum(l.debit_fils) from journal_lines l join journal_entries e on e.id=l.entry_id
        where l.owner_id=b.owner_id and l.cost_centre=b.cost_centre and to_char(e.entry_date,'YYYY-MM')=b.period),0)::bigint as actual_fils
      from budgets b where b.owner_id=$1 order by b.period desc, b.cost_centre`, [owner]),
    q(owner, `select e.*, sp.name as staff, w.ref as job_ref
              from expenses e left join staff_profiles sp on sp.id=e.staff_id
              left join work_orders w on w.id=e.job_id
              where e.owner_id=$1 order by e.created_at desc limit 100`, [owner]),
    q(owner, `select l.account_code, a.name, sum(l.debit_fils)::bigint as debit_fils, sum(l.credit_fils)::bigint as credit_fils
              from journal_lines l
              left join chart_of_accounts a on a.owner_id=l.owner_id and a.code=l.account_code
              where l.owner_id=$1 group by l.account_code, a.name order by l.account_code`, [owner]),
    q(owner, `select coalesce(p.cost_centre, ts.cost_centre_default, 'MAIN') as cost_centre,
        coalesce(sum(p.total_fils),0)::bigint as open_po_fils
      from purchase_orders p left join tenant_settings ts on ts.owner_id=p.owner_id
      where p.owner_id=$1 and p.status='Approved' and p.stage < 6
      group by coalesce(p.cost_centre, ts.cost_centre_default, 'MAIN')`, [owner]),
  ]);

  const linesByEntry = new Map<string, Row[]>();
  for (const l of lines.rows as Row[]) {
    const list = linesByEntry.get(String(l.entry_id)) ?? [];
    list.push(l);
    linesByEntry.set(String(l.entry_id), list);
  }
  const entryViews = (entries.rows as Row[]).map((e) => ({ ...e, lines: linesByEntry.get(String(e.id)) ?? [] }));

  const profitability = (jobs.rows as Row[]).map((j) => {
    const revenue = Number(j.revenue_fils ?? 0);
    const cost = Number(j.cost_fils ?? 0);
    const gross = revenue - cost;
    return { ...j, gross_fils: gross, margin_pct: revenue > 0 ? Math.round((gross / revenue) * 1000) / 10 : null };
  });

  return {
    accounts: accounts.rows,
    costCentres: costCentres.rows,
    settings: (settings.rows[0] as Row | undefined) ?? null,
    profitability,
    journalEntries: entryViews,
    supplierInvoices: (invoices.rows as Row[]).map((iv) => {
      const total = Number(iv.total_fils ?? 0);
      const paid = Number(iv.paid_fils ?? 0);
      const credited = Number(iv.credited_fils ?? 0);
      const remaining = Math.max(total - paid - credited, 0);
      const payment_status = iv.status !== "Matched" ? "Not Payable" : remaining <= 0 && (paid > 0 || credited > 0) ? "Paid" : paid + credited <= 0 ? "Unpaid" : "Part Paid";
      return { ...iv, paid_fils: paid, credited_fils: credited, remaining_fils: remaining, payment_status, days_overdue: Number(iv.days_overdue ?? 0) };
    }),
    supplierInvoicePayments: payments.rows,
    creditNotes: creditNotes.rows,
    budgetForecast: (() => {
      const openByCc = new Map<string, number>();
      for (const r of forecast.rows as Row[]) openByCc.set(String(r.cost_centre), Number(r.open_po_fils ?? 0));
      const payableByCc = new Map<string, number>();
      for (const iv of invoices.rows as Row[]) {
        if (iv.status !== "Matched") continue;
        const remaining = Math.max(Number(iv.total_fils ?? 0) - Number(iv.paid_fils ?? 0) - Number(iv.credited_fils ?? 0), 0);
        const cc = String(iv.po_cost_centre ?? "MAIN");
        payableByCc.set(cc, (payableByCc.get(cc) ?? 0) + remaining);
      }
      const ccs = new Set([...openByCc.keys(), ...payableByCc.keys()]);
      return [...ccs].map((cc) => ({ cost_centre: cc, open_po_fils: openByCc.get(cc) ?? 0, still_payable_fils: payableByCc.get(cc) ?? 0, forecast_fils: (openByCc.get(cc) ?? 0) + (payableByCc.get(cc) ?? 0) }));
    })(),
    budgets: budgets.rows,
    expenses: expenses.rows,
    trialBalance: trial.rows,
  };
}

/* ------------------------------------------------------------------ */
/* Revenue, manual journals, budgets, expense decisions                */
/* ------------------------------------------------------------------ */

export async function postJobRevenue(owner: string, actor: string, body: Row) {
  if (!isUuid(body.jobId)) throw new ApiError(400, "Select a job.");
  const jobId: string = body.jobId;
  const amountFils = wholeFils(body.amountFils, "Revenue");
  if (amountFils <= 0) throw new ApiError(400, "Revenue must be more than zero.");
  const settings = await getVatSettings(owner);
  const vat = vatOn(amountFils, settings.vat_rate);
  const total = amountFils + vat;
  const out = await tx(owner, async (c) => {
    const job = await c.query("select id, ref from work_orders where owner_id=$1 and id=$2", [owner, body.jobId]);
    if (!job.rows[0]) throw new ApiError(404, "Job not found.");
    const rev = await c.query(
      `insert into job_revenues (owner_id, job_id, description, invoice_ref, amount_fils, vat_fils, recognized_at, created_by)
       values ($1,$2,$3,$4,$5,$6,coalesce(nullif($7,'')::date, current_date),$8) returning *`,
      [owner, jobId, body.description ?? null, body.invoiceRef ?? null, amountFils, vat, body.recognizedAt ?? null, actor]
    );
    const revenue = rev.rows[0] as Row;
    const jLines: JournalLineInput[] = [
      { accountCode: ACC.ar, debitFils: total },
      { accountCode: ACC.revenue, creditFils: amountFils, jobId },
    ];
    if (vat > 0) jLines.push({ accountCode: ACC.vatOutput, creditFils: vat });
    const journal = await postJournal(c, owner, {
      memo: `Customer invoice ${String(body.invoiceRef ?? "")} · ${String(body.description ?? "Job revenue")}`.trim(),
      sourceType: "Job Revenue",
      sourceId: String(revenue.id),
      jobId,
      createdBy: actor,
      lines: jLines,
    });
    return { revenue, journal };
  });
  await auditTransition(owner, "job_revenue", String(out.revenue.id), "posted", actor, null, { jobId, amountFils, vat }, null);
  return out;
}

export async function postManualJournal(owner: string, actor: string, body: Row) {
  const memo = String(body.memo ?? "").trim();
  if (!memo) throw new ApiError(400, "Memo is required.");
  const costCentre = typeof body.costCentre === "string" && body.costCentre.trim() ? body.costCentre.trim() : null;
  const jobId = isUuid(body.jobId) ? body.jobId : null;
  const entryDate = typeof body.entryDate === "string" && body.entryDate ? body.entryDate : null;
  const rawLines = Array.isArray(body.lines) ? (body.lines as Row[]) : [];
  const lines: JournalLineInput[] = rawLines.map((l) => ({
    accountCode: String(l.accountCode ?? "").trim(),
    debitFils: wholeFils(l.debitFils ?? 0, "Debit"),
    creditFils: wholeFils(l.creditFils ?? 0, "Credit"),
    costCentre,
    jobId,
  }));
  const out = await tx(owner, (c) => postJournal(c, owner, {
    memo,
    sourceType: "Manual",
    sourceId: null,
    costCentre,
    jobId,
    entryDate,
    createdBy: actor,
    lines,
  }));
  await auditTransition(owner, "journal_entry", out.id, "posted", actor, null, { ref: out.ref, memo }, null);
  return out;
}

export async function saveBudget(owner: string, actor: string, body: Row) {
  const costCentre = String(body.costCentre ?? "").trim();
  const period = String(body.period ?? "").trim();
  const amountFils = wholeFils(body.amountFils, "Budget");
  if (!costCentre || !period) throw new ApiError(400, "Cost centre and period are required.");
  const r = await q(
    owner,
    `insert into budgets (owner_id, cost_centre, period, amount_fils, note) values ($1,$2,$3,$4,$5)
     on conflict (owner_id, cost_centre, period) do update set amount_fils=excluded.amount_fils, note=excluded.note returning *`,
    [owner, costCentre, period, amountFils, body.note ?? null]
  );
  await auditTransition(owner, "budget", String((r.rows[0] as Row).id), "saved", actor, null, { costCentre, period, amountFils }, null);
  return r.rows[0];
}

/** Expense approval workflow: Submitted/Under Review -> Approved | Rejected; Approved -> Reimbursed. */
export async function decideExpense(owner: string, actor: string, body: Row) {
  if (!isUuid(body.id)) throw new ApiError(400, "Expense id is required.");
  const action = String(body.action ?? "");
  if (!["approve", "reject", "reimburse"].includes(action)) throw new ApiError(400, "Action must be approve, reject or reimburse.");
  const reason = String(body.reason ?? "").trim();
  if (action === "reject" && !reason) throw new ApiError(400, "Rejection reason is required.");
  const out = await tx(owner, async (c) => {
    const eR = await c.query("select * from expenses where owner_id=$1 and id=$2 for update", [owner, body.id]);
    const exp = eR.rows[0] as Row | undefined;
    if (!exp) throw new ApiError(404, "Expense not found.");
    const status = String(exp.status);
    const amount = Number(exp.amount_fils);
    let newStatus: string;
    let journal: { id: string; ref: string } | null = null;
    if (action === "approve") {
      if (!["Submitted", "Under Review"].includes(status)) throw new ApiError(409, `Expense cannot be approved from ${status}.`);
      newStatus = "Approved";
      journal = await postJournal(c, owner, {
        memo: `Expense approved: ${String(exp.category)} · ${String(exp.merchant)}`,
        sourceType: "Expense",
        sourceId: String(exp.id),
        jobId: (exp.job_id as string | null) ?? null,
        createdBy: actor,
        lines: [
          { accountCode: ACC.expenses, debitFils: amount, jobId: (exp.job_id as string | null) ?? null },
          { accountCode: ACC.ap, creditFils: amount },
        ],
      });
      if (exp.job_id) {
        await c.query(
          `insert into job_costs (owner_id, job_id, source_type, source_id, description, amount_fils, created_by)
           values ($1,$2,'Expense',$3,$4,$5,$6) on conflict (owner_id, source_type, source_id) do nothing`,
          [owner, exp.job_id, String(exp.id), `Expense: ${String(exp.category)} · ${String(exp.merchant)}`, amount, actor]
        );
      }
    } else if (action === "reject") {
      if (!["Submitted", "Under Review"].includes(status)) throw new ApiError(409, `Expense cannot be rejected from ${status}.`);
      newStatus = "Rejected";
    } else {
      if (status !== "Approved") throw new ApiError(409, "Only an approved expense can be marked reimbursed.");
      newStatus = "Reimbursed";
      journal = await postJournal(c, owner, {
        memo: `Expense reimbursed: ${String(exp.category)} · ${String(exp.merchant)}`,
        sourceType: "Expense Reimbursement",
        sourceId: String(exp.id),
        createdBy: actor,
        lines: [
          { accountCode: ACC.ap, debitFils: amount },
          { accountCode: ACC.cash, creditFils: amount },
        ],
      });
    }
    const u = await c.query("update expenses set status=$3 where owner_id=$1 and id=$2 returning *", [owner, body.id, newStatus]);
    return { expense: u.rows[0] as Row, journal };
  });
  await auditTransition(owner, "expense", String(body.id), action, actor, null, { status: out.expense.status, journal: out.journal?.ref ?? null }, reason || null);
  return out;
}

/** Keeps the Purchase Order in step with a Purchase Orders / Subcontract Engagements approval decision. */
export async function syncApprovalToPurchaseOrder(owner: string, actor: string, approval: Row, action: "approve" | "reject"): Promise<Row | null> {
  const kind = String(approval.kind ?? "");
  if (kind !== "Purchase Orders" && kind !== "Subcontract Engagements") return null;
  if (!isUuid(approval.entity_id)) return null;
  return tx(owner, async (c) => {
    const r = await c.query("select * from purchase_orders where owner_id=$1 and id=$2 for update", [owner, approval.entity_id]);
    const po = r.rows[0] as Row | undefined;
    if (!po) return null;
    if (po.status !== "Submitted") return null;
    const nextStatus = action === "approve" ? "Approved" : "Rejected";
    const u = await c.query(
      `update purchase_orders set status=$3::text, approved_by=case when $3::text='Approved' then $4::uuid else null end,
         approved_at=case when $3::text='Approved' then now() else null end, stage=greatest(stage,3)
       where owner_id=$1 and id=$2 returning *`,
      [owner, approval.entity_id, nextStatus, actor]
    );
    return u.rows[0] as Row;
  });
}

/* ------------------------------------------------------------------ */
/* Supplier invoice payments: Dr AP 2000 / Cr Cash 1000, overpay blocked */
/* ------------------------------------------------------------------ */

const PAYMENT_METHODS = ["Bank Transfer", "Cash", "Cheque", "Card", "Other"] as const;

/** Records a payment against a Matched supplier invoice. Overpayment is blocked. */
export async function recordSupplierInvoicePayment(owner: string, actor: string, body: Row) {
  if (!isUuid(body.invoiceId)) throw new ApiError(400, "Select a supplier invoice.");
  const invoiceId: string = body.invoiceId as string;
  const amountFils = wholeFils(body.amountFils, "Payment amount");
  if (amountFils <= 0) throw new ApiError(400, "Payment amount must be more than zero.");
  const method = (PAYMENT_METHODS as readonly string[]).includes(String(body.method)) ? String(body.method) : "Bank Transfer";
  const paymentDate = typeof body.paymentDate === "string" && body.paymentDate ? body.paymentDate : null;
  if (paymentDate && !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) throw new ApiError(400, "Payment date must be YYYY-MM-DD.");
  const reference = typeof body.reference === "string" && body.reference.trim() ? body.reference.trim() : null;
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;

  const out = await tx(owner, async (c) => {
    const invR = await c.query("select * from supplier_invoices where owner_id=$1 and id=$2 for update", [owner, invoiceId]);
    const inv = invR.rows[0] as Row | undefined;
    if (!inv) throw new ApiError(404, "Supplier invoice not found.");
    if (inv.status !== "Matched") throw new ApiError(409, `Only a Matched invoice can be paid. Status is ${String(inv.status)}.`);
    const paidR = await c.query("select coalesce(sum(amount_fils),0)::bigint as paid from supplier_invoice_payments where owner_id=$1 and invoice_id=$2", [owner, invoiceId]);
    const paid = Number((paidR.rows[0] as Row).paid);
    const credR = await c.query("select coalesce(sum(amount_fils),0)::bigint as credited from supplier_credit_notes where owner_id=$1 and invoice_id=$2", [owner, invoiceId]);
    const credited = Number((credR.rows[0] as Row).credited);
    const total = Number(inv.total_fils);
    const remaining = total - paid - credited;
    if (remaining <= 0) throw new ApiError(409, "This invoice is already fully paid.");
    if (amountFils > remaining) throw new ApiError(409, "Payment is more than the amount still payable on this invoice.");

    const payR = await c.query(
      `insert into supplier_invoice_payments (owner_id, invoice_id, amount_fils, payment_date, method, reference, note, created_by)
       values ($1,$2,$3,coalesce(nullif($4,'')::date, current_date),$5,$6,$7,$8) returning *`,
      [owner, invoiceId, amountFils, paymentDate, method, reference, note, actor]
    );
    const payment = payR.rows[0] as Row;
    const journal = await postJournal(c, owner, {
      memo: `Payment for supplier invoice ${String(inv.supplier_invoice_no)} · ${method}${reference ? ` · ${reference}` : ""}`,
      sourceType: "Supplier Invoice Payment",
      sourceId: String(payment.id),
      jobId: null,
      createdBy: actor,
      entryDate: paymentDate,
      lines: [
        { accountCode: ACC.ap, debitFils: amountFils },
        { accountCode: ACC.cash, creditFils: amountFils },
      ],
    });
    await c.query("update supplier_invoice_payments set journal_ref=$3 where owner_id=$1 and id=$2", [owner, payment.id, journal.ref]);
    payment.journal_ref = journal.ref;
    const newPaid = paid + amountFils;
    const newRemaining = total - newPaid - credited;
    return {
      payment,
      journal,
      invoice: { id: inv.id, supplier_invoice_no: inv.supplier_invoice_no, total_fils: total, paid_fils: newPaid, credited_fils: credited, remaining_fils: newRemaining, payment_status: newRemaining <= 0 ? "Paid" : "Part Paid" },
    };
  });
  await auditTransition(owner, "supplier_invoice_payment", String(out.payment.id), "recorded", actor, null, { invoiceId, amountFils, journal: out.journal.ref, payment_status: out.invoice.payment_status }, note);
  return out;
}

/** Credit note against a matched invoice: reduces what is still payable. Dr AP / Cr Inventory or Job Cost. */
export async function recordCreditNote(owner: string, actor: string, body: Row) {
  if (!isUuid(body.invoiceId)) throw new ApiError(400, "Select a supplier invoice.");
  const invoiceId: string = body.invoiceId as string;
  const amountFils = wholeFils(body.amountFils, "Credit note amount");
  if (amountFils <= 0) throw new ApiError(400, "Credit note amount must be more than zero.");
  const reason = String(body.reason ?? "").trim();
  if (!reason) throw new ApiError(400, "Credit note reason is required.");
  const creditDate = typeof body.creditDate === "string" && body.creditDate ? body.creditDate : null;
  if (creditDate && !/^\d{4}-\d{2}-\d{2}$/.test(creditDate)) throw new ApiError(400, "Credit date must be YYYY-MM-DD.");
  const out = await tx(owner, async (c) => {
    const invR = await c.query("select i.*, p.po_type, p.job_id from supplier_invoices i join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id where i.owner_id=$1 and i.id=$2 for update", [owner, invoiceId]);
    const inv = invR.rows[0] as Row | undefined;
    if (!inv) throw new ApiError(404, "Supplier invoice not found.");
    if (inv.status !== "Matched") throw new ApiError(409, `Only a Matched invoice can have a credit note. Status is ${String(inv.status)}.`);
    const paidR = await c.query("select coalesce(sum(amount_fils),0)::bigint as paid from supplier_invoice_payments where owner_id=$1 and invoice_id=$2", [owner, invoiceId]);
    const credR = await c.query("select coalesce(sum(amount_fils),0)::bigint as credited from supplier_credit_notes where owner_id=$1 and invoice_id=$2", [owner, invoiceId]);
    const remaining = Number(inv.total_fils) - Number((paidR.rows[0] as Row).paid) - Number((credR.rows[0] as Row).credited);
    if (remaining <= 0) throw new ApiError(409, "Nothing is still payable on this invoice.");
    if (amountFils > remaining) throw new ApiError(409, "Credit note is more than the amount still payable on this invoice.");
    const cnR = await c.query(
      `insert into supplier_credit_notes (owner_id, invoice_id, amount_fils, credit_date, reason, created_by)
       values ($1,$2,$3,coalesce(nullif($4,'')::date, current_date),$5,$6) returning *`,
      [owner, invoiceId, amountFils, creditDate, reason, actor]
    );
    const note = cnR.rows[0] as Row;
    const toInventory = inv.po_type === "Inventory Purchase" || (inv.po_type === "Mixed PO" && !inv.job_id);
    const journal = await postJournal(c, owner, {
      memo: `Credit note for supplier invoice ${String(inv.supplier_invoice_no)}: ${reason}`,
      sourceType: "Supplier Credit Note",
      sourceId: String(note.id),
      jobId: (inv.job_id as string | null) ?? null,
      createdBy: actor,
      entryDate: creditDate,
      lines: [
        { accountCode: ACC.ap, debitFils: amountFils },
        { accountCode: toInventory ? ACC.inventory : ACC.jobCost, creditFils: amountFils, jobId: toInventory ? null : ((inv.job_id as string | null) ?? null) },
      ],
    });
    await c.query("update supplier_credit_notes set journal_ref=$3 where owner_id=$1 and id=$2", [owner, note.id, journal.ref]);
    note.journal_ref = journal.ref;
    return { creditNote: note, journal, remaining_fils: remaining - amountFils };
  });
  await auditTransition(owner, "supplier_credit_note", String(out.creditNote.id), "recorded", actor, null, { invoiceId, amountFils, journal: out.journal.ref }, reason);
  return out;
}

/** Marks a payment as reconciled against bank records (or clears that mark). */
export async function reconcilePayment(owner: string, actor: string, body: Row) {
  if (!isUuid(body.id)) throw new ApiError(400, "Payment id is required.");
  const reconcile = body.reconciled !== false;
  const out = await tx(owner, async (c) => {
    const u = await c.query(
      `update supplier_invoice_payments set reconciled=$3, reconciled_at=case when $3 then now() else null end, reconciled_by=case when $3 then $4::uuid else null end
       where owner_id=$1 and id=$2 returning *`,
      [owner, body.id, reconcile, actor]
    );
    if (!u.rows[0]) throw new ApiError(404, "Payment not found.");
    return u.rows[0] as Row;
  });
  await auditTransition(owner, "supplier_invoice_payment", String(body.id), reconcile ? "reconciled" : "unreconciled", actor, null, { reconciled: reconcile }, null);
  return { payment: out };
}
