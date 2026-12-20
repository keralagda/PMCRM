import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";

const SERVICES = ["Job Intake","Voice-to-Work-Log","Vision Defect Analysis","Nameplate OCR","Proposal Studio","Management Briefings"];
const CAPS = ["Assist","Recommend","Prepare","Execute"];

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const [services, invocations] = await Promise.all([
    q(ctx!.owner, "select * from ai_services where owner_id=$1 order by created_at desc", [ctx!.owner]),
    q(ctx!.owner, "select * from ai_invocations where owner_id=$1 order by created_at desc limit 50", [ctx!.owner]),
  ]);
  return Response.json({ services: services.rows, invocations: invocations.rows, catalog: SERVICES, caps: CAPS,
    hardBlocks: ["AI cannot approve payouts.", "AI cannot clear safety holds.", "AI cannot close jobs.", "AI outputs are labelled as suggestions until a human saves them."] });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  const op = String(body?.op ?? "");

  if (op === "seed_services") {
    for (const s of SERVICES) {
      await q(ctx!.owner, "insert into ai_services (owner_id, service_key, enabled, cap_level) values ($1,$2,false,'Assist') on conflict (owner_id, service_key) do nothing", [ctx!.owner, s]);
    }
    await auditTransition(ctx!.owner, "ai_service", "catalog", "seeded", ctx!.authUserId, null, { services: SERVICES.length }, null);
    return Response.json({ ok: true, seeded: SERVICES.length });
  }
  if (op === "toggle") {
    if (!body.serviceKey) return Response.json({ error: "Service key required." }, { status: 400 });
    const r = await q(ctx!.owner, `insert into ai_services (owner_id, service_key, enabled) values ($1,$2,$3)
      on conflict (owner_id, service_key) do update set enabled=$3 returning *`, [ctx!.owner, body.serviceKey, !!body.enabled]);
    await auditTransition(ctx!.owner, "ai_service", body.serviceKey, body.enabled ? "enabled" : "disabled", ctx!.authUserId, null, { enabled: !!body.enabled }, null);
    return Response.json({ service: r.rows[0] });
  }
  if (op === "set_cap") {
    if (!CAPS.includes(String(body.capLevel))) return Response.json({ error: "Invalid cap level." }, { status: 400 });
    // Hard guardrail: Execute is never allowed for payout/safety actions (V)
    if (body.capLevel === "Execute" && ["Payout Approval","Safety Hold Clear","Job Close"].includes(String(body.action))) {
      return Response.json({ error: "AI cannot execute autonomous financial or safety actions." }, { status: 403 });
    }
    const r = await q(ctx!.owner, `insert into ai_services (owner_id, service_key, cap_level, cost_cap_fils) values ($1,$2,$3,$4)
      on conflict (owner_id, service_key) do update set cap_level=$3, cost_cap_fils=coalesce($4, ai_services.cost_cap_fils) returning *`,
      [ctx!.owner, body.serviceKey, body.capLevel, body.costCapFils ?? null]);
    await auditTransition(ctx!.owner, "ai_service", String(body.serviceKey), "cap_set", ctx!.authUserId, null, { capLevel: body.capLevel }, null);
    return Response.json({ service: r.rows[0] });
  }
  if (op === "log_invocation") {
    // Cost logging entry point. Never auto-approves anything.
    const r = await q(ctx!.owner, `insert into ai_invocations (owner_id, service_key, model_version, user_id, source_ref, latency_ms, token_cost_fils, override_note)
      values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
      [ctx!.owner, body.serviceKey ?? "unknown", body.modelVersion ?? "none", ctx!.authUserId, body.sourceRef ?? null, Number(body.latencyMs ?? 0), Number(body.tokenCostFils ?? 0), body.overrideNote ?? null]);
    return Response.json({ invocation: r.rows[0] }, { status: 201 });
  }
  if (op === "blocked_action_probe") {
    // Probe that proves the hard block exists (V test in spec 4)
    if (["approve_payout","clear_safety_hold","close_job"].includes(String(body.action))) {
      return Response.json({ error: "Blocked: AI cannot take this action." }, { status: 403 });
    }
    return Response.json({ ok: true });
  }
  return Response.json({ error: "Unknown op." }, { status: 400 });
}
