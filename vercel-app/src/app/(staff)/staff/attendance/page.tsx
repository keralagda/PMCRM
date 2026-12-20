"use client";
import { useEffect, useState } from "react";
import { timeDubai } from "@/lib/format";

export default function Attendance() {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  const [reason, setReason] = useState("");
  const [corrPunch, setCorrPunch] = useState("");
  const [corrReason, setCorrReason] = useState("");
  const [corrMsg, setCorrMsg] = useState("");

  async function load() {
    const r = await fetch("/api/staff/attendance");
    const b = await r.json();
    if (!r.ok) setErr(b.error);
    else setD(b);
  }
  useEffect(() => { load(); }, []);

  async function punch(kind: string, exception = false) {
    const body: any = { kind };
    if (exception) { body.exception = true; body.reason = reason; }
    const r = await fetch("/api/staff/attendance", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const b = await r.json();
    if (!r.ok) return setErr(b.error ?? "Failed.");
    setErr("");
    load();
  }

  if (err) return <p role="alert" className="msg-err">{err}</p>;
  if (!d) return <p style={{ color: "#8fa9c4" }}>Loading…</p>;

  return (
    <section>
      <div className="staff-dash-head">
        <h1>Attendance</h1>
        <div className="staff-btn-row">
          <button type="button" className="staff-btn staff-btn-primary" onClick={() => punch("CHECK_IN")}>Check In</button>
          <button type="button" className="staff-btn" onClick={() => punch("BREAK_START")}>Start Break</button>
          <button type="button" className="staff-btn" onClick={() => punch("BREAK_END")}>End Break</button>
          <button type="button" className="staff-btn" onClick={() => punch("CHECK_OUT")}>Check Out</button>
        </div>
      </div>

      <div className="staff-kpi-grid">
        <div className="staff-kpi-card"><span>Today Gross</span><strong>{d.grossMinutes}m</strong></div>
        <div className="staff-kpi-card"><span>Today Net</span><strong>{d.netMinutes}m</strong></div>
        <div className="staff-kpi-card"><span>Job Labour</span><strong>{d.labourMinutes}m</strong></div>
        <div className="staff-kpi-card"><span>Week Net</span><strong>{d.weekNetMinutes}m</strong></div>
      </div>

      <div className="staff-subpanel">
        <h2>Selfie Check-In</h2>
        <p style={{ fontSize: 12.5, color: "#8fa9c4", marginTop: 0 }}>Privacy notice: selfie is stored privately. Only HR/Admin can view it.</p>
        <div className="staff-btn-row">
          <input type="file" accept="image/*" capture="user" id="selfie" />
          <button type="button" className="staff-btn staff-btn-primary" onClick={async () => {
            const f = (document.getElementById("selfie") as HTMLInputElement).files?.[0];
            if (!f) return setErr("Choose a selfie first.");
            const up = await fetch("/api/uploads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: f.name, mime: f.type, sizeBytes: f.size, entityType: "attendance" }) });
            const b = await up.json();
            if (!up.ok) return setErr(b.error);
            const r = await fetch("/api/staff/attendance", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "CHECK_IN", selfieFileId: b.file.id }) });
            const rb = await r.json();
            if (!r.ok) return setErr(rb.error);
            setErr("");
            load();
          }}>Check In with Selfie</button>
        </div>
        <h3>Exception Check-In</h3>
        <div className="staff-btn-row">
          <input placeholder="Reason (required for supervisor review)" value={reason} onChange={(e) => setReason(e.target.value)} style={{ flex: "1 1 240px" }} />
          <button type="button" className="staff-btn" onClick={() => punch("CHECK_IN", true)}>Exception Check-In</button>
        </div>
      </div>

      <div className="staff-subpanel">
        <h2>Recent Punches</h2>
        <div className="staff-list" style={{ marginBottom: 0 }}>
          {d.punches.length === 0 ? (
            <div className="staff-list-row" style={{ color: "#8fa9c4" }}>No punches recorded yet.</div>
          ) : (
            d.punches.map((p: any) => (
              <div key={p.id} className="staff-list-row">
                <div>
                  <strong>{p.kind}</strong> · <span style={{ color: "#8fa9c4" }}>{timeDubai(p.at)}</span>
                  {p.exception_reason ? <span style={{ color: "#fbbf24" }}> · {p.exception_reason}</span> : null}
                </div>
                <span className="staff-pill">{p.status}</span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="staff-subpanel">
        <h2>Correction Request</h2>
        <p style={{ fontSize: 12.5, color: "#8fa9c4", marginTop: 0 }}>Historical punches are never overwritten. Request a correction with a reason for supervisor review.</p>
        <div className="staff-btn-row" style={{ marginBottom: 12 }}>
          <select value={corrPunch} onChange={(e) => setCorrPunch(e.target.value)}>
            <option value="">No specific punch</option>
            {(d.punches ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.kind} · {timeDubai(p.at)}</option>)}
          </select>
          <input placeholder="Reason (required)" value={corrReason} onChange={(e) => setCorrReason(e.target.value)} style={{ flex: "1 1 220px" }} />
          <button type="button" className="staff-btn staff-btn-primary" onClick={async () => {
            const r = await fetch("/api/staff/attendance", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ correction: true, punchId: corrPunch || undefined, reason: corrReason }) });
            const b = await r.json();
            if (!r.ok) return setErr(b.error ?? "Failed.");
            setErr("");
            setCorrMsg("Correction request submitted.");
            setCorrReason("");
            load();
          }}>Submit Correction</button>
        </div>
        {corrMsg && <p className="msg-ok">{corrMsg}</p>}
        <h3>My Correction Requests</h3>
        <div className="staff-list" style={{ marginBottom: 0 }}>
          {(d.corrections ?? []).length === 0 ? (
            <div className="staff-list-row" style={{ color: "#8fa9c4" }}>None.</div>
          ) : (
            (d.corrections ?? []).map((c: any) => (
              <div key={c.id} className="staff-list-row">
                <div><strong>{c.punch_kind ?? "—"}</strong> · {c.reason}{c.decision_reason ? ` · ${c.decision_reason}` : ""}</div>
                <span className="staff-pill">{c.status}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
