"use client";
import { useEffect, useState } from "react";
export default function Escalations() {
  const [list, setList] = useState<any[]>([]); const [err, setErr] = useState("");
  const [jobId, setJobId] = useState(""); const [category, setCategory] = useState("Missing Parts"); const [diag, setDiag] = useState("");
  async function load() { const r = await fetch("/api/staff/escalations"); const b = await r.json(); b.error ? setErr(b.error) : setList(b.escalations); }
  useEffect(()=>{load();},[]);
  if (err) return <p role="alert">{err}</p>;
  return (
    <section>
      <h1>Request Help</h1>
      <form onSubmit={async(e)=>{e.preventDefault(); const r=await fetch("/api/staff/escalations",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({workOrderId:jobId,category,diagnostics:diag})}); const b=await r.json(); if(!r.ok) return setErr(b.error); load();}}>
        <input placeholder="Job ID" value={jobId} onChange={e=>setJobId(e.target.value)} required />
        <select value={category} onChange={e=>setCategory(e.target.value)}><option>Specialist Expertise Needed</option><option>Missing Parts</option><option>Special Tools Required</option><option>Site Access Denied</option><option>Customer Approval Needed</option><option>Safety Hazard</option><option>Repeat Unresolved Failure</option></select>
        <input placeholder="Diagnostics attempted" value={diag} onChange={e=>setDiag(e.target.value)} />
        <button type="submit" style={{minHeight:44}}>Request Help</button>
      </form>
      {list.map((e:any)=><p key={e.id}>{e.ref ?? e.work_order_id}: {e.blocker_category} · {e.status}</p>)}
    </section>
  );
}
