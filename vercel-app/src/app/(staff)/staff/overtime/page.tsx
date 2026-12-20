"use client";
import { useEffect, useState } from "react";
export default function Overtime() {
  const [list, setList] = useState<any[]>([]); const [err, setErr] = useState("");
  const [date, setDate] = useState(""); const [start, setStart] = useState(""); const [end, setEnd] = useState(""); const [just, setJust] = useState("");
  async function load() { const r = await fetch("/api/staff/overtime"); const b = await r.json(); b.error ? setErr(b.error) : setList(b.overtime); }
  useEffect(()=>{load();},[]);
  if (err) return <p role="alert">{err}</p>;
  return (
    <section>
      <h1>Overtime</h1>
      <form onSubmit={async(e)=>{e.preventDefault(); const r=await fetch("/api/staff/overtime",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({date,startAt:new Date(start).toISOString(),endAt:new Date(end).toISOString(),justification:just})}); const b=await r.json(); if(!r.ok) return setErr(b.error); setJust(""); load();}}>
        <input type="date" value={date} onChange={e=>setDate(e.target.value)} required />
        <input type="datetime-local" value={start} onChange={e=>setStart(e.target.value)} required />
        <input type="datetime-local" value={end} onChange={e=>setEnd(e.target.value)} required />
        <input placeholder="Justification" value={just} onChange={e=>setJust(e.target.value)} required />
        <button type="submit" style={{minHeight:44}}>Submit Overtime</button>
      </form>
      {list.map((o:any)=><p key={o.id}>{o.date} · {o.status}</p>)}
    </section>
  );
}
