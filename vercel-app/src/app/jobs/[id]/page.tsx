"use client";

import { use, useEffect, useState } from "react";
import { JOB_STEPS, timeDubai } from "@/lib/format";

type Job = {
  id: string;
  ref: string;
  title: string;
  status: string;
  step: number;
  priority: string;
  details: string;
  due_at: string | null;
  created_at: string;
  updated_at: string;
};

export default function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState("");
  const [details, setDetails] = useState("");

  async function load() {
    const res = await fetch(`/api/work-orders/${id}`);
    const body = await res.json();
    if (!res.ok) return setError(body.error ?? "Load failed.");
    setJob(body.workOrder);
    setDetails(body.workOrder.details ?? "");
  }

  useEffect(() => { load(); }, [id]);

  async function saveStep(step: number) {
    const res = await fetch(`/api/work-orders/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ step, details }),
    });
    const body = await res.json();
    if (!res.ok) return setError(body.error ?? "Save failed.");
    setJob(body.workOrder);
  }

  async function close() {
    const res = await fetch(`/api/work-orders/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ step: 5, status: "closed", details }),
    });
    const body = await res.json();
    if (!res.ok) return setError(body.error ?? "Close failed.");
    setJob(body.workOrder);
  }

  if (error) return <p role="alert" className="msg-err">{error}</p>;
  if (!job) return <p style={{ color: "var(--muted)" }}>Loading…</p>;

  return (
    <section>
      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>
            <span style={{ fontFamily: "JetBrains Mono, ui-monospace, monospace" }}>{job.ref}</span>: {job.title}
          </h1>
          <span className="badge-pill">{job.status}</span>
        </div>
        <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--muted)" }}>
          Step {job.step}/5 · Priority <strong>{job.priority}</strong> · Due {timeDubai(job.due_at)} · Created {timeDubai(job.created_at)}
        </p>
      </div>

      <ol style={{ display: "flex", flexWrap: "wrap", gap: 8, listStyle: "none", padding: 0, margin: "0 0 16px" }}>
        {JOB_STEPS.map((label, i) => (
          <li key={label} aria-current={job.step === i + 1 ? "step" : undefined}>
            <button
              type="button"
              className={job.step === i + 1 ? "btn btn-primary" : "btn"}
              onClick={() => saveStep(i + 1)}
            >
              {i + 1}. {label}
            </button>
          </li>
        ))}
      </ol>

      <div className="card">
        <label style={{ display: "block", fontSize: 13, color: "var(--muted)", marginBottom: 12 }}>
          Work notes
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={5}
            style={{ width: "100%", marginTop: 6 }}
          />
        </label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button type="button" className="btn btn-primary" onClick={() => saveStep(job.step)}>Save notes</button>
          <button type="button" className="btn" onClick={close}>Review &amp; Close (step 5)</button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() =>
              fetch(`/api/work-orders/${id}`, {
                method: "PATCH",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ status: "blocked" }),
              }).then(() => load())
            }
          >
            Request Expert Help
          </button>
        </div>
        <p style={{ marginBottom: 0, marginTop: 12, fontSize: 12, color: "var(--muted)" }}>
          Last update: {timeDubai(job.updated_at)}
        </p>
      </div>
    </section>
  );
}
