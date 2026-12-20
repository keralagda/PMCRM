"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { timeDubai } from "@/lib/format";

export default function MyJobs() {
  const [jobs, setJobs] = useState<any[]>([]);
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch("/api/staff/jobs")
      .then((r) => r.json())
      .then((b) => { if (b.error) setErr(b.error); else setJobs(b.jobs); })
      .catch(() => setErr("Load failed."));
  }, []);

  if (err) return <p role="alert" className="msg-err">{err}</p>;

  return (
    <section>
      <div className="staff-dash-head">
        <div>
          <h1>My Jobs</h1>
          <p className="staff-shift-line">{jobs.length} assigned work order{jobs.length === 1 ? "" : "s"}</p>
        </div>
        <Link href="/staff/scan" className="staff-btn staff-btn-primary">Scan Machine QR</Link>
      </div>
      <div className="staff-list">
        {jobs.length === 0 ? (
          <div className="staff-list-row" style={{ color: "#8fa9c4" }}>No assigned jobs yet.</div>
        ) : (
          jobs.map((j) => (
            <div key={j.id} className="staff-list-row">
              <div>
                <Link href={`/staff/jobs/${j.id}`} style={{ fontWeight: 600 }}>
                  <span style={{ fontFamily: "JetBrains Mono, ui-monospace, monospace" }}>{j.ref}</span>: {j.title}
                </Link>
                <div style={{ fontSize: 12, color: "#8fa9c4", marginTop: 2 }}>
                  {j.make} {j.model} · Due {timeDubai(j.due_at)}
                </div>
              </div>
              <span className="staff-pill">{j.visit_state}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
