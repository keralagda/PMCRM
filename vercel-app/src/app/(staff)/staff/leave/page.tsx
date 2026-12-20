"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

export default function LeavePage() {
  const [leave, setLeave] = useState<Record<string, unknown>[]>([]);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [reason, setReason] = useState("");
  async function load() {
    const r = await fetch("/api/staff/leave"); const b = await r.json();
    if (b.error) setErr(b.error); else setLeave(b.leave ?? []);
  }
  useEffect(() => { load(); }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/staff/leave", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fromDate: from, toDate: to, reason }) });
    const b = await r.json();
    if (!r.ok) return setErr(b.error ?? "Failed.");
    setErr(""); setMsg("Leave request submitted."); setFrom(""); setTo(""); setReason(""); load();
  }
  return (
    <section>
      <h1>My Leave</h1>
      <p><Link href="/staff/schedule">← Back to schedule</Link></p>
      {err && <p role="alert">{err}</p>}{msg && <p>{msg}</p>}
      <form onSubmit={submit} style={{ display: "grid", gap: 8, maxWidth: 480 }}>
        <label>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} required style={{ minHeight: 44 }} /></label>
        <label>To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} required style={{ minHeight: 44 }} /></label>
        <label>Reason <textarea value={reason} onChange={(e) => setReason(e.target.value)} required rows={3} style={{ width: "100%" }} /></label>
        <button type="submit" style={{ minHeight: 44 }}>Submit Leave Request</button>
      </form>
      <h2>My Leave Requests</h2>
      {leave.length === 0 && <p>None.</p>}
      {leave.map((l) => (
        <p key={String(l.id)} style={{ borderBottom: "1px solid #e2e8f0", padding: 6 }}>
          {String(l.from_date)} → {String(l.to_date)} · <strong>{String(l.status)}</strong> · {String(l.reason)}
          {l.decision_reason ? ` · ${String(l.decision_reason)}` : ""}
        </p>
      ))}
    </section>
  );
}
