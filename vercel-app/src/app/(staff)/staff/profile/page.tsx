"use client";
import { useEffect, useState } from "react";
import { timeDubai } from "@/lib/format";
export default function Profile() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState("");
  useEffect(()=>{ fetch("/api/staff/profile").then(r=>r.json()).then(b=> b.error ? setErr(b.error) : setD(b)); },[]);
  if (err) return <p role="alert">{err}</p>;
  if (!d) return <p>Loading…</p>;
  const p = d.profile;
  return <section><h1>My Profile</h1>{!p ? <p>No profile.</p> : <><p>Employee: {p.employee_no ?? "—"} · {p.name} · {p.role} · {p.team ?? ""} · {p.shift_name ?? ""}</p><p>Leave balance: {p.leave_balance}</p><h2>Skills & Certifications</h2><pre>{JSON.stringify(p.skills, null, 2)} {JSON.stringify(p.certifications, null, 2)}</pre></>}<h2>Leave Requests</h2>{d.leave.map((l:any)=><p key={l.id}>{l.from_date} to {l.to_date} · {l.status}</p>)}<h2>My Activity</h2>{d.activity.map((a:any,i:number)=><p key={i}>{a.entity} {a.action} · {timeDubai(a.at)}</p>)}</section>;
}
