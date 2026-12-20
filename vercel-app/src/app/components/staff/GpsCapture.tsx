"use client";
import { useState } from "react";
export type Gps = { lat: number; lng: number; accuracy: number; capturedAt: string };
export default function GpsCapture({ onCapture, onException }: { onCapture: (g: Gps) => void; onException: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  function capture() {
    if (!navigator.geolocation) return setMsg("GPS is not available on this device. Enter exception reason.");
    navigator.geolocation.getCurrentPosition(
      (p) => onCapture({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, capturedAt: new Date().toISOString() }),
      () => setMsg("GPS denied. Enter exception reason."),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }
  return (
    <div>
      <button type="button" onClick={capture} style={{ minHeight: 44 }}>Capture GPS</button>
      <label style={{ display: "block", marginTop: 8 }}>GPS exception reason
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why GPS is unavailable" />
      </label>
      <button type="button" disabled={!reason.trim()} onClick={() => onException(reason.trim())} style={{ minHeight: 44 }}>Use exception reason</button>
      {msg && <p>{msg}</p>}
    </div>
  );
}
