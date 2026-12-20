import { pool } from "@/lib/db";
import { notify } from "@/lib/audit";

export const dynamic = "force-dynamic";

function guard(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(req: Request) {
  if (!guard(req)) return Response.json({ error: "Unauthorized." }, { status: 401 });
  if (!pool) return Response.json({ error: "Database not connected." }, { status: 503 });
  // Expiry alerts: staff certifications expiring within 30 days (HRMS Phase 3 tables land later).
  const r = await pool.query(
    `select owner_id, count(*)::int as n from staff_profiles
     where status = 'active' group by owner_id`
  );
  for (const row of r.rows) {
    await notify(row.owner_id, "Daily check", `${row.n} active staff record(s).`);
  }
  return Response.json({ ok: true, checked: r.rows.length });
}
