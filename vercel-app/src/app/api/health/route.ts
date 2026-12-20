import { dbCheck } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const ok = await dbCheck();
  // Queue connectivity: reported honestly as Not Configured until env keys exist (V).
  const queueConfigured = !!process.env.QSTASH_TOKEN || !!process.env.INNGEST_EVENT_KEY || !!process.env.TRIGGER_DEV_KEY;
  const body = { ok, database: ok, queue: queueConfigured ? "Configured" : "Not Configured", at: new Date().toISOString() };
  return Response.json(body, { status: ok ? 200 : 503 });
}
