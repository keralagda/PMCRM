"use client";
import { useEffect, useState } from "react";

type User = { id: string; name: string; employee_no: string | null; role: string; status: string; auth_user_id: string | null; team: string | null };
type Perm = { id: string; role: string; module: string; action: string; field_group: string };

const ROLES = ["super_admin", "admin", "ops_manager", "technician", "field_staff", "mechanic", "accountant", "hr", "readonly"];
const ACTIONS = ["view", "create", "edit", "approve", "delete/archive", "export"];

export default function Access() {
  const [users, setUsers] = useState<User[]>([]);
  const [perms, setPerms] = useState<Perm[]>([]);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [email, setEmail] = useState(""); const [role, setRole] = useState("field_staff");
  const [pRole, setPRole] = useState("field_staff"); const [pMod, setPMod] = useState("work_orders"); const [pAct, setPAct] = useState("view"); const [pGroup, setPGroup] = useState("general");
  const [thrMod, setThrMod] = useState("Purchase Orders"); const [thrLimit, setThrLimit] = useState("500000");

  async function load() {
    const r = await fetch("/api/admin/access"); const b = await r.json();
    if (b.error) return setErr(b.error);
    setUsers(b.users); setPerms(b.permissions);
  }
  useEffect(() => { load(); }, []);

  async function op(body: Record<string, unknown>, ok: string) {
    const r = await fetch("/api/admin/access", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json(); if (!r.ok) return setErr(b.error ?? "Failed.");
    setErr(""); setMsg(ok); load();
  }

  return (
    <section>
      <h1>Identity, Roles & Access</h1>
      {err && <p role="alert">{err}</p>}{msg && <p>{msg}</p>}
      <h2>Users & Staff</h2>
      {users.map((u) => (
        <p key={u.id}>{u.name} · {u.role} · {u.status} · <button type="button" onClick={() => op({ op: "suspend", staffId: u.id }, "Suspended.")}>Suspend</button> <button type="button" onClick={() => op({ op: "reactivate", staffId: u.id }, "Reactivated.")}>Reactivate</button> <button type="button" onClick={() => op({ op: "offboard", staffId: u.id }, "Offboarded.")}>Offboard</button></p>
      ))}
      <h2>Invite</h2>
      <p><input placeholder="Email / name" value={email} onChange={(e) => setEmail(e.target.value)} /> <select value={role} onChange={(e) => setRole(e.target.value)}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select> <button type="button" onClick={() => op({ op: "invite", email, role }, "Invited.")}>Invite</button></p>
      <h2>Role & Permission Matrix</h2>
      <p><select value={pRole} onChange={(e) => setPRole(e.target.value)}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select> <input value={pMod} onChange={(e) => setPMod(e.target.value)} placeholder="module" /> <select value={pAct} onChange={(e) => setPAct(e.target.value)}>{ACTIONS.map((a) => <option key={a}>{a}</option>)}</select> <input value={pGroup} onChange={(e) => setPGroup(e.target.value)} placeholder="field group" /> <button type="button" onClick={() => op({ op: "set_permission", role: pRole, module: pMod, action: pAct, fieldGroup: pGroup }, "Permission granted.")}>Grant</button></p>
      {perms.map((p) => <p key={p.id} style={{ fontFamily: "monospace", fontSize: 12 }}>{p.role} · {p.module} · {p.action} · {p.field_group}</p>)}
      <h2>Approval Thresholds & Delegation</h2>
      <p><select value={thrMod} onChange={(e) => setThrMod(e.target.value)}><option>Purchase Orders</option><option>Expenses</option><option>Overtime</option><option>Reward Settlements</option></select> <input value={thrLimit} onChange={(e) => setThrLimit(e.target.value)} /> <button type="button" onClick={() => op({ op: "set_threshold", module: thrMod, limitFils: Number(thrLimit) }, "Threshold saved.")}>Save Threshold</button></p>
      <p><a href="/admin/system">Open Audit Log Explorer</a></p>
    </section>
  );
}
