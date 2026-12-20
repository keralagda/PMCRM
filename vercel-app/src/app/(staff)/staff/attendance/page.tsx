"use client";
import { useEffect, useState } from "react";
import { timeDubai } from "@/lib/format";
export default function Attendance() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(""); const [reason, setReason] = useState("");
  const [corrPunch, setCorrPunch] = useState(""); const [corrReason, setCorrReason] = useState("");
  const [corrMsg, setCorrMsg] = useState("");
  async function load() { const r = await fetch("/api/staff/attendance"); const b = await r.json(); if(!r.ok) setErr(b.error); else setD(b); }
  useEffect(() => { load(); }, []);
  async function punch(kind: string, exception = false) {
    const body:any = { kind };
    if (exception) { body.exception = true; body.reason = reason; }
    const r = await fetch("/api/staff/attendance", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify(body) });
    const b = await r.json(); if(!r.ok) return setErr(b.error ?? "Failed."); setErr(""); load();
  }
  if (err) return <p role="alert">{err}</p>;
  if (!d) return <p>Loading…</p>;
  return (
    <section>
      <h1>Attendance</h1>
      <p>Today: Gross {d.grossMinutes} min · Net {d.netMinutes} min · Job Labour {d.labourMinutes} min · Week Net {d.weekNetMinutes} min</p>
      <p style={{display:"flex",gap:8,flexWrap:"wrap"}}>
        <button type="button" onClick={()=>punch("CHECK_IN")} style={{minHeight:44}}>Check In</button>
        <button type="button" onClick={()=>punch("BREAK_START")} style={{minHeight:44}}>Start Break</button>
        <button type="button" onClick={()=>punch("BREAK_END")} style={{minHeight:44}}>End Break</button>
        <button type="button" onClick={()=>punch("CHECK_OUT")} style={{minHeight:44}}>Check Out</button>
      </p>
      <h2>Selfie Check-In</h2>
      <p>Privacy notice: selfie is stored privately. Only HR/Admin can view it.</p>
      <input type="file" accept="image/*" capture="user" id="selfie" />
      <button type="button" onClick={async()=>{const f=(document.getElementById("selfie") as HTMLInputElement).files?.[0]; if(!f) return setErr("Choose a selfie first."); const up=await fetch("/api/uploads",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:f.name,mime:f.type,sizeBytes:f.size,entityType:"attendance"})}); const b=await up.json(); if(!up.ok) return setErr(b.error); const r=await fetch("/api/staff/attendance",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({kind:"CHECK_IN",selfieFileId:b.file.id})}); const rb=await r.json(); if(!r.ok) return setErr(rb.error); setErr(""); load();}}>Check In with Selfie</button>
      <h2>Exception Check-In</h2>
      <input placeholder="Reason (required for supervisor review)" value={reason} onChange={e=>setReason(e.target.value)} />
      <button type="button" onClick={()=>punch("CHECK_IN", true)} style={{minHeight:44}}>Exception Check-In</button>
      <h2>Recent Punches</h2>
      {d.punches.map((p:any)=><p key={p.id}>{p.kind} · {p.status} · {timeDubai(p.at)} {p.exception_reason ? `· ${p.exception_reason}`:""}</p>)}
      <h2>Correction Request</h2>
      <p>Historical punches are never overwritten. Request a correction with a reason for supervisor review.</p>
      <p style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
        <select value={corrPunch} onChange={(e)=>setCorrPunch(e.target.value)} style={{minHeight:44}}>
          <option value="">No specific punch</option>
          {(d.punches ?? []).map((p:any)=><option key={p.id} value={p.id}>{p.kind} · {timeDubai(p.at)}</option>)}
        </select>
        <input placeholder="Reason (required)" value={corrReason} onChange={(e)=>setCorrReason(e.target.value)} style={{minWidth:220}} />
        <button type="button" style={{minHeight:44}} onClick={async()=>{
          const r=await fetch("/api/staff/attendance",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({correction:true,punchId:corrPunch||undefined,reason:corrReason})});
          const b=await r.json(); if(!r.ok) return setErr(b.error??"Failed."); setErr(""); setCorrMsg("Correction request submitted."); setCorrReason(""); load();
        }}>Submit Correction</button>
      </p>
      {corrMsg && <p>{corrMsg}</p>}
      <h3>My Correction Requests</h3>
      {(d.corrections ?? []).length === 0 && <p>None.</p>}
      {(d.corrections ?? []).map((c:any)=><p key={c.id}>{c.punch_kind ?? "—"} · {c.reason} · <strong>{c.status}</strong>{c.decision_reason ? ` · ${c.decision_reason}` : ""}</p>)}
    </section>
  );
}
