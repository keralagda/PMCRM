"use client";
import { useEffect, useState } from "react";
export default function Schedule() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState("");
  useEffect(()=>{ fetch("/api/staff/profile").then(r=>r.json()).then(b=> b.error ? setErr(b.error) : setD(b)); },[]);
  if (err) return <p role="alert">{err}</p>;
  if (!d) return <p>Loading…</p>;
  return <section><h1>My Schedule</h1><p>Shift: {d.profile?.shift_name ?? "—"}</p><p>Leave balance: {d.profile?.leave_balance ?? 0} days</p><h2>Leave Requests</h2>{d.leave.map((l:any)=><p key={l.id}>{l.from_date} to {l.to_date} · {l.status} · {l.reason}</p>)}</section>;
}
