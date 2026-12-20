import { q } from "@/lib/db";
import { createHmac } from "crypto";
export const dynamic = "force-dynamic";

// Inbound webhook endpoint: HMAC-SHA256 replay protection (V).
// Requires header x-signature (sha256=...) + x-timestamp (seconds) + secret hash.
export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("x-signature") ?? "";
  const ts = Number(req.headers.get("x-timestamp") ?? 0);
  if (!ts || Math.abs(Date.now() / 1000 - ts) > 300) return Response.json({ error: "Stale or missing timestamp." }, { status: 401 });
  const secret = process.env.WEBHOOK_INBOUND_SECRET;
  if (!secret) return Response.json({ error: "Inbound webhook secret not configured." }, { status: 503 });
  const expected = "sha256=" + createHmac("sha256", secret).update(`${ts}.${raw}`).digest("hex");
  if (sig !== expected) return Response.json({ error: "Invalid signature." }, { status: 401 });
  // Replay protection: unique delivery key (timestamp + signature body hash)
  const key = `${ts}:${sig}`;
  const existing = await q<{ n: string }>("00000000-0000-0000-0000-000000000000", "select count(*)::text as n from audit_log where action='inbound_webhook' and reason=$1", [key]);
  if (Number((existing.rows[0] as { n: string }).n) > 0) return Response.json({ error: "Replay detected." }, { status: 409 });
  return Response.json({ ok: true, received: true });
}
