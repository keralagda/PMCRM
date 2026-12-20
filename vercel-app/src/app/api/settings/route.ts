import { pool, q } from "@/lib/db";
import { getOwnerId } from "@/lib/auth";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

async function ensure(owner: string) {
  await q(owner, `insert into tenant_settings (owner_id) values ($1) on conflict (owner_id) do nothing`, [owner]);
}

export async function GET() {
  const owner = getOwnerId();
  if (!owner) return Response.json({ error: "Not signed in." }, { status: 401 });
  if (!pool) return Response.json({ error: "Database not connected." }, { status: 503 });
  await ensure(owner);
  const r = await q(owner, "select * from tenant_settings where owner_id = $1", [owner]);
  return Response.json({ settings: r.rows[0] });
}

export async function PATCH(req: Request) {
  const owner = getOwnerId();
  if (!owner) return Response.json({ error: "Not signed in." }, { status: 401 });
  if (!pool) return Response.json({ error: "Database not connected." }, { status: 503 });
  const body = await req.json().catch(() => null);
  const vat = Number(body?.vatRate);
  if (!Number.isFinite(vat) || vat < 0) {
    return Response.json({ error: "VAT rate must be a number >= 0." }, { status: 400 });
  }
  await ensure(owner);
  const r = await q(
    owner,
    `update tenant_settings set vat_rate = $1, vat_recoverable = $2
     where owner_id = $3 returning *`,
    [vat, !!body?.vatRecoverable, owner]
  );
  await audit(owner, "settings", owner, "vat_updated", owner);
  return Response.json({ settings: r.rows[0] });
}
