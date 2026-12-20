import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";

export const dynamic = "force-dynamic";
const STATUSES = ["Draft", "Uploaded", "Validated", "Approved", "Finalized", "Archived"];

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const o = ctx!.owner;
  const [docs, customers, legacy] = await Promise.all([
    q(o, `select d.*, c.name as customer_name from dms_documents d left join customers c on c.id=d.customer_id where d.owner_id=$1 order by d.updated_at desc`, [o]),
    q(o, "select id, name from customers where owner_id=$1 order by name", [o]),
    q(o, "select id, title, entity_type as doc_type, version, lifecycle_state as status, created_at from documents where owner_id=$1 order by created_at desc limit 30", [o]),
  ]);
  return Response.json({ documents: docs.rows, legacyDocuments: legacy.rows, customers: customers.rows });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const o = ctx!.owner;
  const actor = ctx!.authUserId;
  const body = await req.json().catch(() => null);
  const op = String(body?.op ?? "");

  if (op === "create") {
    const title = String(body?.title ?? "").trim();
    if (!title) return Response.json({ error: "Document title required." }, { status: 400 });
    const docNo = `DOC-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 899999)}`;
    const r = await q(
      o,
      `insert into dms_documents (owner_id, doc_no, title, doc_type, customer_id, content_json, notes, created_by)
       values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8) returning *`,
      [o, docNo, title, body?.docType || "Proposal", body?.customerId || null, JSON.stringify(body?.contentJson ?? {}), body?.notes || null, actor]
    );
    await auditTransition(o, "dms_document", String((r.rows[0] as Record<string, unknown>).id), "created", actor, null, { title, docNo }, null);
    return Response.json({ document: r.rows[0] }, { status: 201 });
  }

  if (op === "set_status") {
    const status = String(body?.status ?? "");
    if (!STATUSES.includes(status)) return Response.json({ error: "Invalid DMS status." }, { status: 400 });
    const r = await q(o, "update dms_documents set status=$1, updated_at=now() where id=$2 and owner_id=$3 returning *", [status, body.id, o]);
    if (!r.rows[0]) return Response.json({ error: "Document not found." }, { status: 404 });
    await auditTransition(o, "dms_document", String(body.id), `status_${status}`, actor, null, { status }, null);
    return Response.json({ document: r.rows[0] });
  }

  if (op === "new_version") {
    const cur = await q<{ version: number }>(o, "select version from dms_documents where id=$1 and owner_id=$2", [body.id, o]);
    if (!cur.rows[0]) return Response.json({ error: "Document not found." }, { status: 404 });
    const nextV = Number(cur.rows[0].version) + 1;
    const r = await q(
      o,
      "update dms_documents set version=$1, content_json=coalesce($2::jsonb, content_json), status='Draft', updated_at=now() where id=$3 and owner_id=$4 returning *",
      [nextV, body?.contentJson ? JSON.stringify(body.contentJson) : null, body.id, o]
    );
    await auditTransition(o, "dms_document", String(body.id), "new_version", actor, null, { version: nextV }, null);
    return Response.json({ document: r.rows[0] });
  }

  return Response.json({ error: "Unknown op." }, { status: 400 });
}
