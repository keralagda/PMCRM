"use client";
import { useEffect, useState } from "react";
import { timeDubai } from "@/lib/format";
export default function WorkLogs() {
  const [logs, setLogs] = useState<any[]>([]); const [err, setErr] = useState("");
  const [jobId, setJobId] = useState(""); const [body, setBody] = useState(""); const [cat, setCat] = useState("Work Performed");
  async function load() { const r = await fetch("/api/staff/worklogs"); const b = await r.json(); b.error ? setErr(b.error) : setLogs(b.logs); }
  useEffect(()=>{load();},[]);
  if (err) return <p role="alert">{err}</p>;
  return (
    <section>
      <h1>Daily Work Log (append-only)</h1>
      <form onSubmit={async(e)=>{e.preventDefault(); const r=await fetch("/api/staff/worklogs",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({workOrderId:jobId,body,category:cat})}); const b=await r.json(); if(!r.ok) return setErr(b.error); setBody(""); load();}}>
        <input placeholder="Job ID (uuid)" value={jobId} onChange={e=>setJobId(e.target.value)} required />
        <select value={cat} onChange={e=>setCat(e.target.value)}><option>Work Performed</option><option>Labour</option><option>Travel</option><option>Waiting</option><option>Diagnosis</option><option>Parts</option><option>Blocker</option></select>
        <input placeholder="Log entry" value={body} onChange={e=>setBody(e.target.value)} required />
        <button type="submit" style={{minHeight:44}}>Add Work Log</button>
      </form>
      {logs.map((l:any)=><p key={l.id}>[{l.category}] {l.body} · {timeDubai(l.at)}</p>)}
    </section>
  );
}
