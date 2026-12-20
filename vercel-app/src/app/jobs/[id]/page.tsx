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

  if (error) return <p role="alert">{error}</p>;
  if (!job) return <p>Loading…</p>;

  return (
    <section>
      <h1>{job.ref}: {job.title}</h1>
      <p>
        Status {job.status} · Step {job.step}/5 · Priority {job.priority} ·{" "}
        Due {timeDubai(job.due_at)} · Created {timeDubai(job.created_at)}
      </p>
      <ol style={{ display: "flex", gap: 8, listStyle: "none", padding: 0 }}>
        {JOB_STEPS.map((label, i) => (
          <li key={label} aria-current={job.step === i + 1 ? "step" : undefined}>
            <button type="button" onClick={() => saveStep(i + 1)}>
              {i + 1}. {label}{job.step === i + 1 ? " (current)" : ""}
            </button>
          </li>
        ))}
      </ol>
      <label style={{ display: "block", marginTop: 16 }}>
        Work notes
        <textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={5} style={{ width: "100%" }} />
      </label>
      <p style={{ display: "flex", gap: 8 }}>
        <button type="button" onClick={() => saveStep(job.step)}>Save notes</button>
        <button type="button" onClick={close}>Review &amp; Close (step 5)</button>
        <button type="button" onClick={() => fetch(`/api/work-orders/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "blocked" }) }).then(() => load())}>
          Request Expert Help
        </button>
      </p>
      <p>Last update: {timeDubai(job.updated_at)}</p>
    </section>
  );
}
