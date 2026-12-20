"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { timeDubai } from "@/lib/format";

export default function StaffHome() {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch("/api/staff/dashboard")
      .then((r) => r.json())
      .then((b) => { if (b.error) setErr(b.error); else setD(b); })
      .catch(() => setErr("Load failed."));
  }, []);

  async function punch(kind: string) {
    const r = await fetch("/api/staff/attendance", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind }),
    });
    const b = await r.json();
    if (!r.ok) return setErr(b.error ?? "Failed.");
    location.reload();
  }

  if (err) return <p role="alert" className="msg-err">{err}</p>;
  if (!d) return <p style={{ color: "#8fa9c4" }}>Loading…</p>;
  const j = d.activeJob;
  const cta = !j
    ? ""
    : j.visit_state === "SCHEDULED"
    ? "Accept Job"
    : j.visit_state === "ACCEPTED"
    ? "Start Travel"
    : j.visit_state === "TRAVELLING"
    ? "Check In on Site"
    : "Continue Work";

  return (
    <section>
      <div className="staff-dash-head">
        <div>
          <h1>My Dashboard</h1>
          <p className="staff-shift-line">
            Shift status <span className="staff-pill">{d.shiftStatus}</span>
          </p>
        </div>
        <div className="staff-btn-row">
          <button type="button" className="staff-btn staff-btn-primary" onClick={() => punch("CHECK_IN")}>Check In</button>
          <button type="button" className="staff-btn" onClick={() => punch("CHECK_OUT")}>Check Out</button>
        </div>
      </div>

      <div className="staff-kpi-grid">
        <Link href="/staff/jobs" className="staff-kpi-card">
          <span>My Jobs Today</span>
          <strong>{d.kpi.today}</strong>
        </Link>
        <Link href="/staff/jobs" className="staff-kpi-card">
          <span>In Progress</span>
          <strong>{d.kpi.inProgress}</strong>
        </Link>
        <Link href="/staff/jobs" className="staff-kpi-card">
          <span>Awaiting Review</span>
          <strong>{d.kpi.awaitingReview}</strong>
        </Link>
        <Link href="/staff/jobs" className="staff-kpi-card">
          <span>Overdue / Urgent</span>
          <strong>{d.kpi.overdueUrgent}</strong>
        </Link>
      </div>

      <div className={j ? "staff-panel staff-hero-job" : "staff-panel"}>
        <h2>Active / Next Job</h2>
        {!j ? (
          <p style={{ margin: 0, color: "#8fa9c4" }}>No active job assigned right now.</p>
        ) : (
          <>
            <p className="staff-job-title">
              <Link href={`/staff/jobs/${j.id}`} style={{ fontFamily: "JetBrains Mono, ui-monospace, monospace" }}>{j.ref}</Link>{" "}
              · {j.make} {j.model} · Serial {j.serial}
            </p>
            <p className="staff-job-meta">
              {j.customer} · Priority <strong>{j.priority}</strong> · Due {timeDubai(j.due_at)} · <span className="staff-pill">{j.visit_state}</span>
            </p>
            <Link href={`/staff/jobs/${j.id}`} className="staff-btn staff-btn-primary">{cta || "Open Job"}</Link>
          </>
        )}
      </div>

      <div className="staff-panel">
        <h2>Quick Actions</h2>
        <div className="staff-quick-grid">
          <Link href="/staff/scan" className="staff-action-tile">Scan Machine QR</Link>
          <Link href="/staff/work-logs" className="staff-action-tile">Add Work Log</Link>
          <Link href="/staff/evidence" className="staff-action-tile">Upload Photos</Link>
          <Link href="/staff/escalations" className="staff-action-tile">Report Blocker / Help</Link>
        </div>
      </div>

      <div className="staff-panel">
        <h2>Action Needed</h2>
        {d.actionNeeded.length === 0 ? (
          <p style={{ margin: 0, color: "#8fa9c4" }}>Nothing needs action right now.</p>
        ) : (
          d.actionNeeded.map((a: any) => (
            <p key={a.ref} className="staff-action-item">
              <strong style={{ fontFamily: "JetBrains Mono, ui-monospace, monospace" }}>{a.ref}</strong>: {a.title} — <span className="staff-pill">Needs review</span>
            </p>
          ))
        )}
      </div>
    </section>
  );
}
