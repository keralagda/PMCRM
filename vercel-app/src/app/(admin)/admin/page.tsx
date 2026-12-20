"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { timeDubai } from "@/lib/format";

type Job = { id: string; ref: string; title: string; visit_state: string; priority: string; due_at: string | null; customer: string | null; machine: string | null; step: number };
type Data = {
  kpis: { activeFleet: number; openJobs: number; blockedJobs: number; emergencyJobs: number; activeEscalations: number; pendingApprovals: number; monthlyRevenueFils: string; stockShortages: number; pmComplianceNote: string };
  queues: Record<string, Job[]>;
  telemetry: { entity: string; action: string; at: string }[];
};

const QUEUES = ["NewJobs", "Upcoming", "InProgress", "Blocked", "AwaitingReview", "Completed"];

export default function CommandCenter() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("NewJobs");
  useEffect(() => { fetch("/api/admin/dashboard").then((r) => r.json()).then((b) => { if (b.error) setErr(b.error); else setD(b); }).catch(() => setErr("Load failed.")); }, []);
  if (err) return <p role="alert">{err}</p>;
  if (!d) return <p>Loading…</p>;
  const k = d.kpis;
  return (
    <section>
      <h1>Executive Command Center</h1>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10 }}>
        <Card label="Active Fleet" value={String(k.activeFleet)} href="/admin/machines" />
        <Card label="Open Work Orders" value={String(k.openJobs)} href="/admin/jobs" />
        <Card label="Emergency / Blocked" value={`${k.emergencyJobs} / ${k.blockedJobs}`} href="/admin/dispatch" />
        <Card label="Active Escalations" value={String(k.activeEscalations)} href="/admin/dispatch" />
        <Card label="Pending Approvals" value={String(k.pendingApprovals)} href="/admin/approvals" />
        <Card label="PO Commitments (AED)" value={k.monthlyRevenueFils} href="/admin/accounting" />
        <Card label="Critical Stock Shortages" value={String(k.stockShortages)} href="/admin/inventory" />
      </div>
      <p style={{ fontSize: 12 }}>{k.pmComplianceNote}</p>
      <h2>Operational Queues</h2>
      <p style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {QUEUES.map((x) => <button key={x} type="button" onClick={() => setTab(x)} aria-pressed={tab === x} style={{ minHeight: 44 }}>{x} ({d.queues[x]?.length ?? 0})</button>)}
      </p>
      {(d.queues[tab] ?? []).map((j) => (
        <div key={j.id} style={{ borderBottom: "1px solid #e2e8f0", padding: 8 }}>
          <strong style={{ fontFamily: "monospace" }}>{j.ref}</strong> · {j.customer ?? "—"} · {j.machine ?? "—"} · {j.priority} · due {timeDubai(j.due_at)}
          <span> · {j.visit_state}</span> <Link href="/admin/jobs">Open</Link>
          <p style={{ fontSize: 12 }}>Next action: {nextAction(j.visit_state)}</p>
        </div>
      ))}
      {(d.queues[tab] ?? []).length === 0 && <p>No rows.</p>}
      <h2>Recent Critical Audit Events</h2>
      {d.telemetry.length === 0 ? <p>No events yet.</p> : d.telemetry.map((e, i) => <p key={i} style={{ fontFamily: "monospace", fontSize: 12 }}>{e.entity}.{e.action} · {timeDubai(e.at)}</p>)}
    </section>
  );
}

function nextAction(state: string): string {
  if (state === "SCHEDULED") return "Dispatch assignee";
  if (state === "ACCEPTED" || state === "TRAVELLING") return "Confirm arrival";
  if (state === "IN_PROGRESS" || state === "PAUSED_WAITING") return "Monitor work";
  if (state === "BLOCKED" || state === "ESCALATION_REQUESTED") return "Resolve escalation";
  if (state === "SUBMITTED_FOR_REVIEW") return "Supervisor review";
  return "Close / archive";
}

function Card({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <Link href={href} style={{ border: "1px solid #cbd5e1", padding: 12, background: "#fff", color: "#0f172a", display: "block" }}>
      <span>{label}</span>
      <strong style={{ display: "block", fontSize: 22, fontFamily: "JetBrains Mono, monospace" }}>{value}</strong>
    </Link>
  );
}
