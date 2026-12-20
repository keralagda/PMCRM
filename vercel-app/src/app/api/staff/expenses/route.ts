import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";
const CATS = new Set(["Fuel","Transport","Site Consumables","Tools","Accommodation"]);

export async function GET() {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  // Self only (V). Never another staff member's expenses.
  const r = await q(ctx!.owner, "select * from expenses where owner_id=$1 and staff_id=$2 order by created_at desc limit 50", [ctx!.owner, ctx!.staffId]);
  return Response.json({ expenses: r.rows });
}

export async function POST(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  if (!CATS.has(String(body?.category)) || !body?.merchant?.trim() || !(Number(body?.amountFils) > 0) || !body?.expenseDate) {
    return Response.json({ error: "Category, merchant, amount (fils) and date required." }, { status: 400 });
  }
  const r = await q(ctx!.owner, `insert into expenses (owner_id, staff_id, job_id, category, amount_fils, merchant, expense_date, receipt_file_id, status)
    values ($1,$2,nullif($3,'')::uuid,$4,$5,$6,$7,nullif($8,'')::uuid,'Submitted') returning *`,
    [ctx!.owner, ctx!.staffId, body.jobId ?? "", body.category, Number(body.amountFils), body.merchant.trim(), body.expenseDate, body.receiptFileId ?? ""]);
  await auditTransition(ctx!.owner, "expense", String((r.rows[0] as Record<string, unknown>).id), "submitted", ctx!.authUserId, null, { category: body.category }, null);
  return Response.json({ expense: r.rows[0] }, { status: 201 });
}
