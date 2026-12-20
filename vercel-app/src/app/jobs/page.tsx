"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { timeDubai } from "@/lib/format";

type Job = {
  id: string;
  ref: string;
  title: string;
  status: string;
  step: number;
  priority: string;
  due_at: string | null;
  created_at: string;
};

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");

  async function load() {
    const res = await fetch("/api/work-orders");
    const body = await res.json();
    if (!res.ok) return setError(body.error ?? "Load failed.");
    setError("");
    setJobs(body.workOrders);
  }

  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/work-orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title }),
    });
    const body = await res.json();
    if (!res.ok) return setError(body.error ?? "Create failed.");
    setTitle("");
    load();
  }

  return (
    <section>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <h1 style={{ margin: 0, fontSize: 24 }}>Work Orders</h1>
        <span className="badge-pill">{jobs.length} total</span>
      </div>
      {error && <p role="alert" className="msg-err">{error}</p>}
      <div className="card" style={{ marginBottom: 16 }}>
        <form onSubmit={create} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="New work order title…"
            required
            style={{ flex: "1 1 240px" }}
          />
          <button type="submit" className="btn btn-primary">+ Create Job</button>
        </form>
      </div>
      <div className="cmd-list">
        {jobs.map((j) => (
          <div key={j.id} className="cmd-row">
            <div>
              <Link href={`/jobs/${j.id}`} style={{ fontWeight: 600 }}>
                <span style={{ fontFamily: "JetBrains Mono, ui-monospace, monospace" }}>{j.ref}</span>: {j.title}
              </Link>
              <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                Step {j.step}/5 · Due {timeDubai(j.due_at)}
              </div>
            </div>
            <span className="badge-pill">{j.status}</span>
          </div>
        ))}
        {jobs.length === 0 && !error && (
          <p style={{ margin: 0, padding: 16, color: "var(--muted)", fontSize: 13 }}>No jobs yet.</p>
        )}
      </div>
    </section>
  );
}
