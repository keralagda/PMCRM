"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { timeDubai } from "@/lib/format";
export default function MyJobs() {
  const [jobs, setJobs] = useState<any[]>([]); const [err, setErr] = useState("");
  useEffect(() => { fetch("/api/staff/jobs").then(r=>r.json()).then(b=>{ if(b.error) setErr(b.error); else setJobs(b.jobs); }); }, []);
  if (err) return <p role="alert">{err}</p>;
  return <section><h1>My Jobs</h1>{jobs.map(j=><p key={j.id}><Link href={`/staff/jobs/${j.id}`}>{j.ref}: {j.title}</Link> · {j.visit_state} · {j.make} {j.model} · Due {timeDubai(j.due_at)}</p>)}{jobs.length===0 && <p>No assigned jobs yet.</p>}</section>;
}
