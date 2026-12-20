import { pool } from "@/lib/db";

export const dynamic = "force-dynamic";

function guard(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(req: Request) {
  if (!guard(req)) return Response.json({ error: "Unauthorized." }, { status: 401 });
  if (!pool) return Response.json({ error: "Database not connected." }, { status: 503 });
  // Data quality scan: missing serials + duplicate customers per owner (V: real counts).
  const noSerial = await pool.query("select owner_id, count(*)::int as n from machines where serial is null or serial='' group by owner_id");
  const dupes = await pool.query("select owner_id, count(*)::int as n from (select owner_id, lower(name) from customers group by 1,2 having count(*) > 1) x group by owner_id");
  for (const row of noSerial.rows) {
    await pool.query("insert into data_quality_scans (owner_id, kind, findings) values ($1,'cron',$2::jsonb)", [row.owner_id, JSON.stringify({ missingSerials: row.n })]);
  }
  return Response.json({ ok: true, missingSerialOwners: noSerial.rows.length, duplicateOwners: dupes.rows.length });
}
