"use client";
import { useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const b = await r.json();
      if (!r.ok) {
        setErr(b.error ?? "Login failed.");
        return;
      }
      window.location.href = "/admin";
    } catch {
      setErr("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#0b1220", color: "#eaf4ff", fontFamily: "system-ui, sans-serif" }}>
      <form onSubmit={submit} style={{ width: "min(92vw, 380px)", background: "#101b30", border: "1px solid #22385c", borderRadius: 12, padding: 24 }}>
        <h1 style={{ margin: "0 0 4px", fontSize: 20 }}>Powerline Machinery</h1>
        <p style={{ margin: "0 0 16px", color: "#8fa9c4", fontSize: 13 }}>Sign in to continue.</p>
        {err && <p role="alert" style={{ color: "#ff9a9a", fontSize: 13 }}>{err}</p>}
        <label style={{ display: "block", fontSize: 13, marginBottom: 10 }}>
          Email
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} style={{ display: "block", width: "100%", marginTop: 4, padding: 8, borderRadius: 6, border: "1px solid #33507c", background: "#0b1220", color: "#eaf4ff" }} />
        </label>
        <label style={{ display: "block", fontSize: 13, marginBottom: 16 }}>
          Password
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} style={{ display: "block", width: "100%", marginTop: 4, padding: 8, borderRadius: 6, border: "1px solid #33507c", background: "#0b1220", color: "#eaf4ff" }} />
        </label>
        <button type="submit" disabled={busy} style={{ width: "100%", padding: 10, borderRadius: 8, border: 0, background: "#0b6bcb", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
