import { pool, q } from "@/lib/db";
import { getOwnerId } from "@/lib/auth";
import { audit, notify } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  const owner = getOwnerId();
  if (!owner) return Response.json({ error: "Not signed in." }, { status: 401 });
  if (!pool) return Response.json({ error: "Database not connected." }, { status: 503 });
  const r = await q(
    owner,
    `select id, ref, title, status, step, priority, due_at, created_at
     from work_orders where owner_id = $1 order by created_at desc limit 100`,
    [owner]
  );
  return Response.json({ workOrders: r.rows });
}

export async function POST(req: Request) {
  const owner = getOwnerId();
  if (!owner) return Response.json({ error: "Not signed in." }, { status: 401 });
  if (!pool) return Response.json({ error: "Database not connected." }, { status: 503 });
  const body = await req.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) return Response.json({ error: "Title is required." }, { status: 400 });
  const ref = `JOB-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
  const r = await q(
    owner,
    `insert into work_orders (owner_id, ref, title, customer_id, machine_id, priority, details, due_at)
     values ($1, $2, $3, nullif($4,'')::uuid, nullif($5,'')::uuid, $6, $7, nullif($8,'')::timestamptz)
     returning *`,
    [
      owner,
      ref,
      title,
      body?.customerId ?? "",
      body?.machineId ?? "",
      body?.priority ?? "normal",
      body?.details ?? "",
      body?.dueAt ?? "",
    ]
  );
  const job = r.rows[0] as { id: string };
  await audit(owner, "work_order", job.id, "created", owner);
  await notify(owner, "New job created", `${ref}: ${title}`);
  return Response.json({ workOrder: job }, { status: 201 });
}
