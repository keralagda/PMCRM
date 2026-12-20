"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { timeDubai } from "@/lib/format";

type KitItem = { sku: string; name: string | null; qty: number; alternative_sku: string | null };
type Kit = { id: string; name: string; interval_hours: number; version: number; notes: string | null; items: KitItem[] };
type Lookup = {
  machine: {
    id: string; name: string; serial: string; make: string | null; model: string | null; year: number | null;
    engine_model: string | null; coverage_badge: string; status: string; customer_name: string | null;
  };
  latestMeter: { meter: number; recorded_at: string | null; source: "reading" | "machine" };
  kits: Kit[];
  jobs: { id: string; ref: string; title: string; visit_state: string; priority: string }[];
};

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts?: { formats?: string[] }) => Detector;

function coverageColor(value: string): { color: string; bg: string } {
  const v = value.toLowerCase();
  if (v === "covered") return { color: "#065f46", bg: "#d1fae5" };
  if (v === "billable") return { color: "#1e40af", bg: "#dbeafe" };
  return { color: "#92400e", bg: "#fef3c7" };
}

export default function ScanPage() {
  const [code, setCode] = useState("");
  const [res, setRes] = useState<Lookup | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (timerRef.current !== null) { window.clearInterval(timerRef.current); timerRef.current = null; }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  }, []);

  async function lookup(raw: string) {
    const value = raw.trim();
    if (!value) { setErr("Enter or scan a QR code."); return; }
    setBusy(true); setErr(""); setRes(null);
    try {
      const r = await fetch(`/api/staff/machines/lookup?code=${encodeURIComponent(value)}`);
      const b = await r.json();
      if (!r.ok) { setErr(b.error ?? "Lookup failed."); return; }
      setRes(b as Lookup);
    } catch {
      setErr("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function startCamera() {
    setErr(""); setScanNote("");
    const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (!Ctor) { setScanNote("Camera scan is not supported in this browser. Type the serial number below."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setScanning(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      const detector = new Ctor({ formats: ["qr_code"] });
      timerRef.current = window.setInterval(async () => {
        const video = videoRef.current;
        if (!video || video.readyState < 2) return;
        try {
          const hits = await detector.detect(video);
          if (hits.length > 0) {
            const raw = hits[0].rawValue;
            stopCamera();
            setCode(raw);
            await lookup(raw);
          }
        } catch { /* frame not ready */ }
      }, 400);
    } catch {
      setScanNote("Camera is not available or was denied. Type the serial number below.");
      stopCamera();
    }
  }

  useEffect(() => stopCamera, [stopCamera]);

  return (
    <section>
      <h1>Scan QR</h1>
      <p>Scan the machine QR code or type the serial number. You see machines on your assigned jobs only. No prices are shown.</p>

      <p style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {!scanning ? (
          <button type="button" onClick={startCamera} style={{ minHeight: 44 }}>Open Camera</button>
        ) : (
          <button type="button" onClick={stopCamera} style={{ minHeight: 44 }}>Stop Camera</button>
        )}
      </p>
      <video ref={videoRef} muted playsInline style={{ display: scanning ? "block" : "none", width: "100%", maxWidth: 360, borderRadius: 8, background: "#0f172a" }} />
      {scanNote && <p style={{ color: "#92400e" }}>{scanNote}</p>}

      <form onSubmit={(e) => { e.preventDefault(); lookup(code); }} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <label style={{ flex: "1 1 200px" }}>QR code or serial number
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="SN-DX140-001" style={{ width: "100%", minHeight: 44 }} />
        </label>
        <button type="submit" disabled={busy} style={{ minHeight: 44, alignSelf: "flex-end" }}>{busy ? "Looking up…" : "Look up"}</button>
      </form>
      {err && <p role="alert" style={{ color: "#b91c1c" }}>{err}</p>}

      {res && (
        <article style={{ border: "1px solid #cbd5e1", borderRadius: 10, padding: 14, marginTop: 16 }}>
          <h2 style={{ margin: "0 0 4px" }}>Service Control Card: {res.machine.name}</h2>
          <p style={{ fontFamily: "monospace", margin: "0 0 8px", color: "#475569" }}>Serial {res.machine.serial}</p>
          <p style={{ margin: "0 0 10px" }}>
            {[res.machine.make, res.machine.model, res.machine.year].filter(Boolean).join(" ") || "Make / model not set"}
            {res.machine.engine_model ? ` · Engine ${res.machine.engine_model}` : ""}
            {res.machine.customer_name ? ` · ${res.machine.customer_name}` : ""}
          </p>

          <p style={{ display: "flex", gap: 16, flexWrap: "wrap", margin: "0 0 10px" }}>
            <span>Coverage:{" "}
              <strong style={{ color: coverageColor(res.machine.coverage_badge).color, background: coverageColor(res.machine.coverage_badge).bg, padding: "2px 8px", borderRadius: 999, fontSize: 13 }}>
                {res.machine.coverage_badge}
              </strong>
            </span>
            <span>Latest meter: <strong>{res.latestMeter.meter} hrs</strong>
              <span style={{ color: "#64748b", fontSize: 13 }}>
                {res.latestMeter.source === "reading" ? ` · ${timeDubai(res.latestMeter.recorded_at)}` : " · no reading logged"}
              </span>
            </span>
          </p>

          <h3>Maintenance Kit</h3>
          {res.kits.length === 0 ? (
            <p style={{ color: "#64748b" }}>No maintenance kit is linked to this machine.</p>
          ) : (
            res.kits.map((k) => (
              <div key={k.id}>
                <p style={{ margin: "6px 0" }}><strong>{k.name}</strong> · {k.interval_hours}-hr · v{k.version}</p>
                {k.items.length === 0 ? (
                  <p style={{ color: "#64748b" }}>No parts in this kit.</p>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 14 }}>
                      <thead>
                        <tr>
                          <th style={{ textAlign: "left", borderBottom: "1px solid #cbd5e1", padding: "6px 4px" }}>Part No.</th>
                          <th style={{ textAlign: "left", borderBottom: "1px solid #cbd5e1", padding: "6px 4px" }}>Part</th>
                          <th style={{ textAlign: "right", borderBottom: "1px solid #cbd5e1", padding: "6px 4px" }}>Qty</th>
                          <th style={{ textAlign: "left", borderBottom: "1px solid #cbd5e1", padding: "6px 4px" }}>Alt. No.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {k.items.map((it) => (
                          <tr key={it.sku}>
                            <td style={{ padding: "6px 4px", fontFamily: "monospace" }}>{it.sku}</td>
                            <td style={{ padding: "6px 4px" }}>{it.name ?? "—"}</td>
                            <td style={{ padding: "6px 4px", textAlign: "right", fontFamily: "monospace" }}>{it.qty}</td>
                            <td style={{ padding: "6px 4px", fontFamily: "monospace" }}>{it.alternative_sku ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))
          )}

          <h3>My Jobs for This Machine</h3>
          {res.jobs.map((j) => (
            <p key={j.id} style={{ margin: "6px 0" }}>
              <Link href={`/staff/jobs/${j.id}`} style={{ color: "#2563EB", fontWeight: 600 }}>{j.ref}</Link>{" "}
              · {j.title} · {j.visit_state} · {j.priority}
            </p>
          ))}
        </article>
      )}
    </section>
  );
}
