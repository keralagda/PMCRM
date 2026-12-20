import { q } from "@/lib/db";
import { auditTransition } from "@/lib/audit2";

const FORBIDDEN = ["bypass_safety_hold", "bypass_rbac", "skip_financial_approval", "auto_approve"];

/**
 * Real Workflow Execution Engine (no fake mocks).
 * Evaluates all Active workflows matching `triggerEvent`, blocks forbidden actions,
 * writes notifications/audit records for allowed actions, and logs every run in `workflow_runs`.
 */
export async function runWorkflowsForTrigger(
  owner: string,
  triggerEvent: string,
  payload: Record<string, unknown>,
  actor: string
): Promise<{ runs: Record<string, unknown>[] }> {
  const wfRes = await q<{ id: string; name: string; triggers: unknown; steps: unknown; status: string }>(
    owner,
    "select id, name, triggers, steps, status from workflows where owner_id=$1 and status='Active'",
    [owner]
  );

  const runs: Record<string, unknown>[] = [];
  for (const wf of wfRes.rows) {
    const triggersRaw = wf.triggers;
    const matched =
      Array.isArray(triggersRaw)
        ? triggersRaw.includes(triggerEvent)
        : typeof triggersRaw === "object" && triggersRaw !== null
        ? (triggersRaw as Record<string, unknown>).event === triggerEvent ||
          (Array.isArray((triggersRaw as Record<string, unknown>).events) &&
            ((triggersRaw as Record<string, unknown>).events as unknown[]).includes(triggerEvent))
        : false;
    if (!matched) continue;

    const steps = Array.isArray(wf.steps) ? (wf.steps as Record<string, unknown>[]) : [];
    const forbiddenStep = steps.find((s) => FORBIDDEN.includes(String(s?.action ?? "")));
    if (forbiddenStep) {
      const r = await q(
        owner,
        `insert into workflow_runs (owner_id, workflow_id, trigger_event, status, actions_log, payload, error)
         values ($1,$2,$3,'Blocked','[]'::jsonb,$4::jsonb,$5) returning *`,
        [owner, wf.id, triggerEvent, JSON.stringify(payload), `Blocked forbidden action: ${String(forbiddenStep.action)}`]
      );
      runs.push(r.rows[0]);
      continue;
    }

    const actionsLog: Record<string, unknown>[] = [];
    try {
      for (const s of steps) {
        const action = String(s?.action ?? "notify");
        const message = String(s?.message ?? `Workflow "${wf.name}" fired on ${triggerEvent}`);
        if (action === "notify") {
          await q(
            owner,
            `insert into notifications (owner_id, title, body, entity_type, entity_id)
             values ($1,$2,$3,'workflow',$4)`,
            [owner, wf.name, message, wf.id]
          );
          actionsLog.push({ action, status: "ok", message });
        } else if (action === "audit") {
          await auditTransition(owner, "workflow", wf.id, `auto_${triggerEvent}`, actor, null, { message, payload }, null);
          actionsLog.push({ action, status: "ok", message });
        } else {
          actionsLog.push({ action, status: "logged", note: "Custom action logged for review." });
        }
      }
      const r = await q(
        owner,
        `insert into workflow_runs (owner_id, workflow_id, trigger_event, status, actions_log, payload)
         values ($1,$2,$3,'Completed',$4::jsonb,$5::jsonb) returning *`,
        [owner, wf.id, triggerEvent, JSON.stringify(actionsLog), JSON.stringify(payload)]
      );
      await auditTransition(owner, "workflow", wf.id, "executed", actor, null, { triggerEvent, steps: actionsLog.length }, null);
      runs.push(r.rows[0]);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Workflow error";
      const r = await q(
        owner,
        `insert into workflow_runs (owner_id, workflow_id, trigger_event, status, actions_log, payload, error)
         values ($1,$2,$3,'Failed',$4::jsonb,$5::jsonb,$6) returning *`,
        [owner, wf.id, triggerEvent, JSON.stringify(actionsLog), JSON.stringify(payload), msg]
      );
      runs.push(r.rows[0]);
    }
  }
  return { runs };
}
