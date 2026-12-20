import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";
import { hashKey, newRawKey, signPayload } from "@/lib/api-keys";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const [keys, hooks, deliveries, integrations, imports] = await Promise.all([
    q(ctx!.owner, "select id, name, scopes, rate_limit, revoked, last_used_at, created_at from api_keys where owner_id=$1 order by created_at desc", [ctx!.owner]),
    q(ctx!.owner, "select id, url, events, status, retry_count, created_at from webhooks where owner_id=$1 order by created_at desc", [ctx!.owner]),
    q(ctx!.owner, "select id, webhook_id, status, attempts, created_at from webhook_deliveries where owner_id=$1 order by created_at desc limit 50", [ctx!.owner]),
    q(ctx!.owner, "select provider, status, updated_at from integrations where owner_id=$1 order by provider", [ctx!.owner]),
    q(ctx!.owner, "select id, file_name, status, row_count, error_report, created_at from import_sessions where owner_id=$1 order by created_at desc limit 20", [ctx!.owner]),
  ]);
  // Zoho shows Not Connected until real credentials exist (V Truth Rule)
  const zohoConnected = !!process.env.ZOHO_CLIENT_ID && !!process.env.ZOHO_CLIENT_SECRET;
  return Response.json({
    apiKeys: keys.rows, webhooks: hooks.rows, deliveries: deliveries.rows,
    integrations: (integrations.rows as Record<string, unknown>[]).map((i) => i.provider?.toString().startsWith("Zoho") ? { ...i, status: zohoConnected ? i.status : "Not Connected" } : i),
    imports: imports.rows,
    zohoCredentialsPresent: zohoConnected,
  });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  const op = String(body?.op ?? "");

  if (op === "create_api_key") {
    if (!body.name) return Response.json({ error: "Key name required." }, { status: 400 });
    const raw = newRawKey();
    const r = await q(ctx!.owner, `insert into api_keys (owner_id, name, key_hash, scopes, rate_limit) values ($1,$2,$3,$4::jsonb,$5) returning id, name, scopes, rate_limit, created_at`,
      [ctx!.owner, body.name, hashKey(raw), JSON.stringify(body.scopes ?? []), Number(body.rateLimit ?? 1000)]);
    await auditTransition(ctx!.owner, "api_key", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { name: body.name }, null);
    return Response.json({ apiKey: r.rows[0], rawKey: raw, note: "Copy the key now. It is hashed and cannot be shown again." }, { status: 201 });
  }
  if (op === "revoke_api_key") {
    const r = await q(ctx!.owner, "update api_keys set revoked=true where id=$1 and owner_id=$2 returning id, revoked", [body.id, ctx!.owner]);
    await auditTransition(ctx!.owner, "api_key", String(body.id), "revoked", ctx!.authUserId, null, { revoked: true }, null);
    return Response.json({ apiKey: r.rows[0] });
  }
  if (op === "create_webhook") {
    if (!body.url) return Response.json({ error: "Webhook URL required." }, { status: 400 });
    const secret = "whsec_" + newRawKey();
    const r = await q(ctx!.owner, "insert into webhooks (owner_id, url, secret_hash, events) values ($1,$2,$3,$4::jsonb) returning id, url, events, status, created_at",
      [ctx!.owner, body.url, hashKey(secret), JSON.stringify(body.events ?? [])]);
    await auditTransition(ctx!.owner, "webhook", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { url: body.url }, null);
    return Response.json({ webhook: r.rows[0], secret, note: "Store the signing secret now. It is hashed in the database." }, { status: 201 });
  }
  if (op === "test_delivery") {
    // Create a queued delivery with HMAC-SHA256 signature (V: no network send in dev; queue row created).
    if (!body.webhookId || !body.secret) return Response.json({ error: "Webhook id and signing secret required." }, { status: 400 });
    const payload = JSON.stringify({ event: body.event ?? "test", at: new Date().toISOString() });
    const signature = signPayload(String(body.secret), payload);
    const r = await q(ctx!.owner, "insert into webhook_deliveries (owner_id, webhook_id, payload, signature, status) values ($1,$2,$3::jsonb,$4,'Queued') returning *",
      [ctx!.owner, body.webhookId, payload, signature]);
    await auditTransition(ctx!.owner, "webhook_delivery", String((r.rows[0] as Record<string, unknown>).id), "queued", ctx!.authUserId, null, { signature }, null);
    return Response.json({ delivery: r.rows[0], signature }, { status: 201 });
  }
  if (op === "retry_delivery") {
    // Exponential backoff: next attempt delay = 2^attempts seconds. Manual replay allowed (V).
    const d = await q<{ attempts: number; status: string }>(ctx!.owner, "select attempts, status from webhook_deliveries where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
    if (!d.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
    const attempts = Number(d.rows[0].attempts) + 1;
    const nextDelay = Math.min(2 ** attempts, 3600);
    const status = attempts >= 5 ? "Dead Letter" : "Queued";
    const r = await q(ctx!.owner, "update webhook_deliveries set attempts=$1, status=$2 where id=$3 and owner_id=$4 returning *", [attempts, status, body.id, ctx!.owner]);
    await auditTransition(ctx!.owner, "webhook_delivery", String(body.id), "retry", ctx!.authUserId, { attempts: d.rows[0].attempts }, { attempts, status, nextDelaySeconds: nextDelay }, null);
    return Response.json({ delivery: r.rows[0], nextDelaySeconds: nextDelay });
  }
  if (op === "zoho_connect_attempt") {
    // Honest: never claim connected without credentials (V)
    if (!process.env.ZOHO_CLIENT_ID || !process.env.ZOHO_CLIENT_SECRET) {
      return Response.json({ error: "Not Connected: Zoho OAuth credentials are not set." }, { status: 400 });
    }
    return Response.json({ error: "OAuth flow not enabled in this build." }, { status: 501 });
  }
  return Response.json({ error: "Unknown op." }, { status: 400 });
}
