"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { timeDubai } from "@/lib/format";

export default function StaffHome() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState("");
  useEffect(() => { fetch("/api/staff/dashboard").then(r=>r.json()).then(b=>{ if(b.error) setErr(b.error); else setD(b); }).catch(()=>setErr("Load failed.")); }, []);
  async function punch(kind: string) {
    const r = await fetch("/api/staff/attendance", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({ kind }) });
    const b = await r.json(); if(!r.ok) return setErr(b.error ?? "Failed."); location.reload();
  }
  if (err) return <p role="alert">{err}</p>;
  if (!d) return <p>Loading…</p>;
  const j = d.activeJob;
  const cta = !j ? "" : j.visit_state==="SCHEDULED" ? "Accept Job" : j.visit_state==="ACCEPTED" ? "Start Travel" : j.visit_state==="TRAVELLING" ? "Check In on Site" : "Continue Work";
  return (
    <section>
      <h1>My Dashboard</h1>
      <p>Shift: <strong>{d.shiftStatus}</strong></p>
      <p style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
        <button type="button" onClick={()=>punch("CHECK_IN")} style={{minHeight:44}}>Check In</button>
        <button type="button" onClick={()=>punch("CHECK_OUT")} style={{minHeight:44}}>Check Out</button>
      </p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:8}}>
        <Link href="/staff/jobs"><div style={{border:"1px solid #cbd5e1",padding:12}}>My Jobs Today<strong style={{display:"block"}}>{d.kpi.today}</strong></div></Link>
        <Link href="/staff/jobs"><div style={{border:"1px solid #cbd5e1",padding:12}}>In Progress<strong style={{display:"block"}}>{d.kpi.inProgress}</strong></div></Link>
        <Link href="/staff/jobs"><div style={{border:"1px solid #cbd5e1",padding:12}}>Awaiting Review<strong style={{display:"block"}}>{d.kpi.awaitingReview}</strong></div></Link>
        <Link href="/staff/jobs"><div style={{border:"1px solid #cbd5e1",padding:12}}>Overdue / Urgent<strong style={{display:"block"}}>{d.kpi.overdueUrgent}</strong></div></Link>
      </div>
      <h2>Active / Next Job</h2>
      {!j ? <p>No active job.</p> : (
        <div style={{border:"1px solid #2563EB",padding:12}}>
          <p><Link href={`/staff/jobs/${j.id}`}><strong>{j.ref}</strong></Link> {j.make} {j.model} · Serial {j.serial}</p>
          <p>{j.customer} · Priority {j.priority} · Due {timeDubai(j.due_at)} · State {j.visit_state}</p>
          <Link href={`/staff/jobs/${j.id}`} style={{minHeight:44,display:"inline-flex",alignItems:"center",background:"#2563EB",color:"#fff",padding:"0 12px"}}>{cta || "Open Job"}</Link>
        </div>
      )}
      <h2>Quick Actions</h2>
      <p style={{display:"flex",gap:8,flexWrap:"wrap"}}>
        <Link href="/staff/jobs" style={{minHeight:44,border:"1px solid #2563EB",padding:"0 12px",display:"inline-flex",alignItems:"center"}}>Scan Machine QR</Link>
        <Link href="/staff/work-logs" style={{minHeight:44,border:"1px solid #2563EB",padding:"0 12px",display:"inline-flex",alignItems:"center"}}>Add Work Log</Link>
        <Link href="/staff/evidence" style={{minHeight:44,border:"1px solid #2563EB",padding:"0 12px",display:"inline-flex",alignItems:"center"}}>Upload Photos</Link>
        <Link href="/staff/escalations" style={{minHeight:44,border:"1px solid #2563EB",padding:"0 12px",display:"inline-flex",alignItems:"center"}}>Report Blocker / Request Help</Link>
      </p>
      <h2>Action Needed</h2>
      {d.actionNeeded.length===0 ? <p>Nothing needs action.</p> : d.actionNeeded.map((a:any)=><p key={a.ref}>{a.ref}: {a.title} — needs review</p>)}
    </section>
  );
}
