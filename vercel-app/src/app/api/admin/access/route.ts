import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const [users, roles, perms, thresholds] = await Promise.all([
    q(ctx!.owner, "select id, name, employee_no, role, auth_user_id, status, team from staff_profiles where owner_id=$1 order by created_at desc", [ctx!.owner]),
    q(ctx!.owner, "select auth_user_id, role from user_roles where owner_id=$1", [ctx!.owner]),
    q(ctx!.owner, "select * from role_permissions where owner_id=$1 order by role, module", [ctx!.owner]),
    q(ctx!.owner, "select * from approval_thresholds where owner_id=$1", [ctx!.owner]),
  ]);
  return Response.json({ users: users.rows, roles: roles.rows, permissions: perms.rows, thresholds: thresholds.rows });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (body?.op === "invite") {
    if (!body.email || !body.role) return Response.json({ error: "Email and role required." }, { status: 400 });
    const r = await q(ctx!.owner, `insert into staff_profiles (owner_id, name, role, status) values ($1,$2,$3,'invited') returning *`, [ctx!.owner, body.email, body.role]);
    await auditTransition(ctx!.owner, "staff", String((r.rows[0] as Record<string, unknown>).id), "invited", ctx!.authUserId, null, { email: body.email, role: body.role }, null);
    return Response.json({ user: r.rows[0] }, { status: 201 });
  }
  if (body?.op === "suspend" || body?.op === "reactivate") {
    const st = body.op === "suspend" ? "suspended" : "active";
    const r = await q(ctx!.owner, "update staff_profiles set status=$1 where id=$2 and owner_id=$3 returning *", [st, body.staffId, ctx!.owner]);
    await auditTransition(ctx!.owner, "staff", String(body.staffId), body.op, ctx!.authUserId, null, { status: st }, null);
    return Response.json({ user: r.rows[0] });
  }
  if (body?.op === "offboard") {
    const r = await q(ctx!.owner, "update staff_profiles set status='offboarded' where id=$1 and owner_id=$2 returning *", [body.staffId, ctx!.owner]);
    await auditTransition(ctx!.owner, "staff", String(body.staffId), "offboarded", ctx!.authUserId, null, { status: "offboarded" }, null);
    return Response.json({ user: r.rows[0] });
  }
  if (body?.op === "set_role") {
    if (!["super_admin","admin","ops_manager","technician","field_staff","mechanic","accountant","hr","readonly"].includes(String(body.role))) return Response.json({ error: "Invalid role." }, { status: 400 });
    const r = await q(ctx!.owner, "insert into user_roles (owner_id, auth_user_id, role) values ($1,$2,$3) on conflict (owner_id, auth_user_id) do update set role=$3 returning *", [ctx!.owner, body.authUserId, body.role]);
    await auditTransition(ctx!.owner, "user_role", String(body.authUserId), "role_set", ctx!.authUserId, null, { role: body.role }, null);
    return Response.json({ role: r.rows[0] });
  }
  if (body?.op === "set_permission") {
    const r = await q(ctx!.owner, `insert into role_permissions (owner_id, role, module, action, field_group) values ($1,$2,$3,$4,$5)
      on conflict (owner_id, role, module, action, field_group) do nothing returning *`, [ctx!.owner, body.role, body.module, body.action, body.fieldGroup ?? "general"]);
    await auditTransition(ctx!.owner, "role_permission", String(body.role), "granted", ctx!.authUserId, null, { module: body.module, action: body.action, field_group: body.fieldGroup }, null);
    return Response.json({ permission: r.rows[0] }, { status: 201 });
  }
  if (body?.op === "set_threshold") {
    const r = await q(ctx!.owner, "insert into approval_thresholds (owner_id, module, limit_fils, delegation_to, delegation_until) values ($1,$2,$3,nullif($4,'')::uuid,nullif($5,'')::timestamptz) returning *",
      [ctx!.owner, body.module, Number(body.limitFils ?? 0), body.delegationTo ?? "", body.delegationUntil ?? ""]);
    await auditTransition(ctx!.owner, "approval_threshold", String(body.module), "set", ctx!.authUserId, null, { limitFils: body.limitFils }, null);
    return Response.json({ threshold: r.rows[0] }, { status: 201 });
  }
  return Response.json({ error: "Unknown op." }, { status: 400 });
}
