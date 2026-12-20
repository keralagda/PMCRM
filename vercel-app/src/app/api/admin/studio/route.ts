import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";

const KINDS = new Set(["text","number","currency","date","duration","select","multi_select","dependent_dropdown","entity_ref","calculated"]);
const CLASSES = new Set(["Configurable Standard","Custom","System-Critical"]);

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const [fields, forms, pages, versions] = await Promise.all([
    q(ctx!.owner, "select * from custom_fields where owner_id=$1 order by created_at desc", [ctx!.owner]),
    q(ctx!.owner, "select * from custom_forms where owner_id=$1 order by created_at desc", [ctx!.owner]),
    q(ctx!.owner, "select * from custom_pages where owner_id=$1 order by created_at desc", [ctx!.owner]),
    q(ctx!.owner, "select * from studio_versions where owner_id=$1 order by created_at desc limit 50", [ctx!.owner]),
  ]);
  return Response.json({ fields: fields.rows, forms: forms.rows, pages: pages.rows, versions: versions.rows });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  const op = String(body?.op ?? "");

  // ---- Field Builder ----
  if (op === "create_field") {
    const key = String(body.fieldKey ?? "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
    if (!key || !body.displayLabel) return Response.json({ error: "Field key and display label required." }, { status: 400 });
    if (!KINDS.has(String(body.kind))) return Response.json({ error: "Invalid field kind." }, { status: 400 });
    const cls = CLASSES.has(String(body.classification)) ? body.classification : "Custom";
    const r = await q(ctx!.owner, `insert into custom_fields (owner_id, field_key, display_label, kind, classification, options)
      values ($1,$2,$3,$4,$5,coalesce($6::jsonb,'{}'::jsonb)) returning *`,
      [ctx!.owner, key, String(body.displayLabel).trim(), body.kind, cls, body.options ? JSON.stringify(body.options) : null]);
    await auditTransition(ctx!.owner, "custom_field", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { field_key: key, kind: body.kind }, null);
    return Response.json({ field: r.rows[0] }, { status: 201 });
  }
  if (op === "update_field") {
    const before = await q(ctx!.owner, "select * from custom_fields where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
    if (!before.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
    const f = before.rows[0] as Record<string, unknown>;
    // System-Critical fields are locked against retyping/deletion (V)
    if (f.classification === "System-Critical" && body.kind && body.kind !== f.kind) {
      return Response.json({ error: "System-Critical field cannot change type." }, { status: 403 });
    }
    // Impact analysis before publish (V)
    const impact = await q<{ n: string }>(ctx!.owner, "select count(*)::text as n from studio_versions where owner_id=$1 and entity_type='custom_field' and entity_id=$2", [ctx!.owner, body.id]);
    await q(ctx!.owner, `insert into studio_versions (owner_id, entity_type, entity_id, version, snapshot) values ($1,'custom_field',$2,$3,$4::jsonb)`,
      [ctx!.owner, body.id, Number(f.version ?? 1), JSON.stringify(f)]);
    const r = await q(ctx!.owner, `update custom_fields set display_label=coalesce($1, display_label), options=coalesce($2::jsonb, options),
      status=coalesce($3, status), version=version+1, updated_at=now() where id=$4 and owner_id=$5 returning *`,
      [body.displayLabel ?? null, body.options ? JSON.stringify(body.options) : null, body.status ?? null, body.id, ctx!.owner]);
    await auditTransition(ctx!.owner, "custom_field", body.id, "updated", ctx!.authUserId, { version: f.version }, { impactRefs: impact.rows[0].n }, null);
    return Response.json({ field: r.rows[0], impact: { historicalVersions: Number(impact.rows[0].n) } });
  }
  if (op === "delete_field") {
    const before = await q(ctx!.owner, "select * from custom_fields where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
    if (!before.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
    const f = before.rows[0] as Record<string, unknown>;
    if (f.classification === "System-Critical") return Response.json({ error: "System-Critical field cannot be deleted." }, { status: 403 });
    await q(ctx!.owner, "update custom_fields set status='Archived', updated_at=now() where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
    await auditTransition(ctx!.owner, "custom_field", body.id, "archived", ctx!.authUserId, null, { field_key: f.field_key }, null);
    return Response.json({ ok: true });
  }

  // ---- Form Builder ----
  if (op === "create_form" || op === "save_form") {
    if (!body.name) return Response.json({ error: "Form name required." }, { status: 400 });
    const schema = JSON.stringify(body.schema ?? {});
    if (op === "create_form") {
      const r = await q(ctx!.owner, "insert into custom_forms (owner_id, name, schema) values ($1,$2,$3::jsonb) returning *", [ctx!.owner, body.name, schema]);
      await auditTransition(ctx!.owner, "custom_form", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { name: body.name }, null);
      return Response.json({ form: r.rows[0] }, { status: 201 });
    }
    const r = await q(ctx!.owner, "update custom_forms set name=coalesce($1,name), schema=$2::jsonb, version=version+1, updated_at=now() where id=$3 and owner_id=$4 returning *", [body.name ?? null, schema, body.id, ctx!.owner]);
    await auditTransition(ctx!.owner, "custom_form", String(body.id), "saved", ctx!.authUserId, null, { name: body.name }, null);
    return Response.json({ form: r.rows[0] });
  }
  if (op === "publish_form") {
    const r = await q(ctx!.owner, "update custom_forms set status='Published', updated_at=now() where id=$1 and owner_id=$2 returning *", [body.id, ctx!.owner]);
    await auditTransition(ctx!.owner, "custom_form", String(body.id), "published", ctx!.authUserId, null, { status: "Published" }, null);
    return Response.json({ form: r.rows[0] });
  }

  // ---- Page Builder (Draft -> Validate -> Preview -> Publish -> Rollback) ----
  if (op === "create_page") {
    if (!body.name) return Response.json({ error: "Page name required." }, { status: 400 });
    const r = await q(ctx!.owner, "insert into custom_pages (owner_id, name, layout, allowed_roles) values ($1,$2,$3::jsonb,$4::jsonb) returning *",
      [ctx!.owner, body.name, JSON.stringify(body.layout ?? {}), JSON.stringify(body.allowedRoles ?? ["admin","super_admin"])]);
    await auditTransition(ctx!.owner, "custom_page", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { name: body.name }, null);
    return Response.json({ page: r.rows[0] }, { status: 201 });
  }
  if (op === "page_status") {
    const STATUSES = ["Draft","Validate","Preview","Published","Rolled Back"];
    if (!STATUSES.includes(String(body.status))) return Response.json({ error: "Invalid page status." }, { status: 400 });
    // Validate before publish: every component must be in allowlist (V)
    if (body.status === "Published") {
      const p = await q(ctx!.owner, "select layout from custom_pages where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
      if (!p.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
      const layout = (p.rows[0] as Record<string, unknown>).layout as Record<string, unknown> | undefined;
      const comps = Array.isArray(layout?.components) ? (layout!.components as Record<string, unknown>[]) : [];
      const ALLOWED = ["kpi_card","data_table","filter","chart","form","action_button"];
      if (comps.some((c) => !ALLOWED.includes(String(c?.type ?? "")))) return Response.json({ error: "Page has a component that is not on the allowlist." }, { status: 400 });
      const snap = await q(ctx!.owner, "select * from custom_pages where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
      await q(ctx!.owner, "insert into studio_versions (owner_id, entity_type, entity_id, version, snapshot) values ($1,'custom_page',$2,$3,$4::jsonb)",
        [ctx!.owner, body.id, Number((snap.rows[0] as Record<string, unknown>).version ?? 1), JSON.stringify(snap.rows[0])]);
    }
    const r = await q(ctx!.owner, "update custom_pages set status=$1, updated_at=now() where id=$2 and owner_id=$3 returning *", [body.status, body.id, ctx!.owner]);
    await auditTransition(ctx!.owner, "custom_page", String(body.id), `status_${body.status}`, ctx!.authUserId, null, { status: body.status }, null);
    return Response.json({ page: r.rows[0] });
  }
  if (op === "rollback_page") {
    const v = await q(ctx!.owner, "select snapshot from studio_versions where owner_id=$1 and entity_type='custom_page' and entity_id=$2 order by version desc, created_at desc limit 1", [ctx!.owner, body.id]);
    if (!v.rows[0]) return Response.json({ error: "No earlier version to roll back to." }, { status: 404 });
    const snap = (v.rows[0] as Record<string, unknown>).snapshot as Record<string, unknown>;
    const r = await q(ctx!.owner, `update custom_pages set layout=coalesce($1::jsonb, layout), status='Rolled Back', version=version+1, updated_at=now()
      where id=$2 and owner_id=$3 returning *`, [JSON.stringify(snap.layout ?? {}), body.id, ctx!.owner]);
    await auditTransition(ctx!.owner, "custom_page", String(body.id), "rolled_back", ctx!.authUserId, null, { status: "Rolled Back" }, null);
    return Response.json({ page: r.rows[0] });
  }

  return Response.json({ error: "Unknown op." }, { status: 400 });
}
