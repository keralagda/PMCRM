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
      <h1>Field Settings</h1>
      <form onSubmit={save}>
        <label style={{ display: "block" }}>
          VAT rate (%)
          <input type="number" step="0.01" min="0" value={vat} onChange={(e) => setVat(e.target.value)} />
        </label>
        <label style={{ display: "block" }}>
          <input type="checkbox" checked={recoverable} onChange={(e) => setRecoverable(e.target.checked)} /> VAT recoverable
        </label>
        <button type="submit">Save</button>
      </form>
      {message && <p>{message}</p>}
      <p>Currency: AED (fixed). Timezone: Asia/Dubai (fixed).</p>
    </section>
  );
}
