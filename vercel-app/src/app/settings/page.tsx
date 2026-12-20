"use client";

import { useEffect, useState } from "react";
import { timeDubai } from "@/lib/format";

export default function SettingsPage() {
  const [vat, setVat] = useState("0");
  const [recoverable, setRecoverable] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((b) => {
        if (b.settings) {
          setVat(String(b.settings.vat_rate ?? "0"));
          setRecoverable(!!b.settings.vat_recoverable);
        }
      })
      .catch(() => {});
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ vatRate: vat, vatRecoverable: recoverable }),
    });
    const body = await res.json();
    setMessage(res.ok ? `Saved. Updated ${timeDubai(body.settings?.updated_at ?? null)}` : (body.error ?? "Save failed."));
  }

  return (
    <section>
      <h1 style={{ marginTop: 0, fontSize: 24 }}>Field Settings</h1>
      <div className="card" style={{ maxWidth: 520 }}>
        <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, color: "var(--muted)" }}>
            VAT rate (%)
            <input type="number" step="0.01" min="0" value={vat} onChange={(e) => setVat(e.target.value)} />
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input type="checkbox" checked={recoverable} onChange={(e) => setRecoverable(e.target.checked)} />
            VAT recoverable
          </label>
          <div>
            <button type="submit" className="btn btn-primary">Save Settings</button>
          </div>
        </form>
        {message && <p className={message.startsWith("Saved") ? "msg-ok" : "msg-err"}>{message}</p>}
        <p style={{ marginBottom: 0, marginTop: 14, fontSize: 12, color: "var(--muted)" }}>
          Currency: AED (fixed) · Timezone: Asia/Dubai (fixed)
        </p>
      </div>
    </section>
  );
}
