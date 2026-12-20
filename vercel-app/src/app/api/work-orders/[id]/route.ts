import { pool, q } from "@/lib/db";
import { getOwnerId } from "@/lib/auth";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const owner = getOwnerId();
  if (!owner) return Response.json({ error: "Not signed in." }, { status: 401 });
  if (!pool) return Response.json({ error: "Database not connected." }, { status: 503 });
  const { id } = await params;
  const r = await q(
    owner,
    "select * from work_orders where id = $1 and owner_id = $2 limit 1",
    [id, owner]
  );
  if (!r.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json({ workOrder: r.rows[0] });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const owner = getOwnerId();
  if (!owner) return Response.json({ error: "Not signed in." }, { status: 401 });
  if (!pool) return Response.json({ error: "Database not connected." }, { status: 503 });
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const fields: string[] = [];
  const values: unknown[] = [];
  if (Number.isInteger(body?.step) && body.step >= 1 && body.step <= 5) {
    values.push(body.step);
    fields.push(`step = $${values.length}`);
  }
  if (typeof body?.status === "string" && body.status.trim()) {
    values.push(body.status.trim());
    fields.push(`status = $${values.length}`);
  }
  const details = typeof body?.details === "string" ? body.details : null;
  if (details !== null) {
    values.push(details);
    fields.push(`details = $${values.length}`);
  }
  if (fields.length === 0) return Response.json({ error: "Nothing to update." }, { status: 400 });
  values.push(id, owner);
  const r = await q(
    owner,
    `update work_orders set ${fields.join(", ")}, updated_at = now()
     where id = $${values.length - 1} and owner_id = $${values.length}
     returning *`,
    values
  );
  if (!r.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
  await audit(owner, "work_order", id, "updated", owner);
  return Response.json({ workOrder: r.rows[0] });
}
