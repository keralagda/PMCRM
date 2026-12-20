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
      <h1>Jobs</h1>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={create} style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New job title" required />
        <button type="submit">New Job</button>
      </form>
      <ul>
        {jobs.map((j) => (
          <li key={j.id}>
            <Link href={`/jobs/${j.id}`}>{j.ref}: {j.title}</Link>{" "}
            <span>step {j.step}/5 · {j.status} · due {timeDubai(j.due_at)}</span>
          </li>
        ))}
      </ul>
      {jobs.length === 0 && !error && <p>No jobs yet.</p>}
    </section>
  );
}
