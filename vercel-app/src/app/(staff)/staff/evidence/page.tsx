"use client";
import { useEffect, useState } from "react";
import { timeDubai } from "@/lib/format";
export default function Evidence() {
  const [items, setItems] = useState<any[]>([]); const [err, setErr] = useState("");
  useEffect(()=>{ fetch("/api/staff/evidence").then(r=>r.json()).then(b=> b.error ? setErr(b.error) : setItems(b.evidence)); },[]);
  if (err) return <p role="alert">{err}</p>;
  return <section><h1>Photos & Reports</h1><p>Upload inside the job workspace Step 3 with Before / During / After / Defect / Test Result / Nameplate tags.</p>{items.map((i:any)=><p key={i.id}>{i.stage} · {i.caption ?? ""} · {timeDubai(i.at)}</p>)}</section>;
}
