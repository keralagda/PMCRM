"use client";
import { useState } from "react";
// Governed AI Field Helper: badge every output. Manual work always works offline (V).
export default function AiHelper({ jobId }: { jobId?: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  async function analyze() {
    setMsg(text.trim() ? "AI Suggestion — Verify Before Saving: draft saved locally. Review and click Save in Work Log." : "AI Suggestion — Verify Before Saving: type a question first.");
    if (text.trim()) setNote(text);
  }
  if (!open) return <button type="button" onClick={() => setOpen(true)} style={{ minHeight: 44 }}>AI Field Helper</button>;
  return (
    <div role="dialog" aria-label="AI Field Helper" style={{ border: "1px solid #2563EB", padding: 12, marginTop: 8 }}>
      <p><strong>AI Field Helper</strong> <span style={{ fontSize: 12 }}>AI Suggestion — Verify Before Saving</span></p>
      <label style={{ display: "block" }}>Voice-to-Work Log / Defect check / Nameplate OCR / Troubleshooting
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} style={{ width: "100%" }} />
      </label>
      <p style={{ display: "flex", gap: 8 }}>
        <button type="button" onClick={analyze} style={{ minHeight: 44 }}>Analyze</button>
        <button type="button" onClick={() => setOpen(false)} style={{ minHeight: 44 }}>Close</button>
      </p>
      {note && <p>Draft: {note}</p>}
      {msg && <p>{msg}</p>}
      <form onSubmit={async (e) => { e.preventDefault(); if (!jobId) return setMsg("Open a job first."); const r = await fetch("/api/staff/worklogs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ workOrderId: jobId, body: note || text, category: "Work Performed" }) }); setMsg(r.ok ? "AI Suggestion — Verify Before Saving: draft saved to Work Log." : "Save failed."); }}>
        <button type="submit" style={{ minHeight: 44 }}>Save draft as Work Log</button>
      </form>
      <p style={{ fontSize: 12 }}>AI never marks repairs verified, clears safety holds, or submits reports alone.</p>
    </div>
  );
}
