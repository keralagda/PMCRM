import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { ApiError, getAccountingData, postJobRevenue, postManualJournal, saveBudget, decideExpense, recordSupplierInvoicePayment, recordCreditNote, reconcilePayment } from "@/lib/accounting";

export const dynamic = "force-dynamic";

function fail(e: unknown): Response {
  if (e instanceof ApiError) return Response.json({ error: e.message }, { status: e.status });
  console.error("accounting error", e);
  return Response.json({ error: "Server error." }, { status: 500 });
}

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  try {
    return Response.json(await getAccountingData(ctx!.owner));
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return Response.json({ error: "Invalid body." }, { status: 400 });
  const actor = ctx!.authUserId;
  const owner = ctx!.owner;
  try {
    switch (String(body.op ?? "")) {
      case "post_revenue":
        return Response.json(await postJobRevenue(owner, actor, body), { status: 201 });
      case "post_journal":
        return Response.json(await postManualJournal(owner, actor, body), { status: 201 });
      case "save_budget":
        return Response.json({ budget: await saveBudget(owner, actor, body) });
      case "decide_expense":
        return Response.json(await decideExpense(owner, actor, body));
      case "record_payment":
        return Response.json(await recordSupplierInvoicePayment(owner, actor, body), { status: 201 });
      case "record_credit_note":
        return Response.json(await recordCreditNote(owner, actor, body), { status: 201 });
      case "reconcile_payment":
        return Response.json(await reconcilePayment(owner, actor, body));
      default:
        return Response.json({ error: "Unknown op." }, { status: 400 });
    }
  } catch (e) {
    return fail(e);
  }
}
