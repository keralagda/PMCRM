import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { getAdminContext } from "@/lib/auth-admin";
import { getMachineProfile } from "@/lib/machine-profile";
import { timeDubai } from "@/lib/format";

export const dynamic = "force-dynamic";

const GREEN = new Set(["covered", "active", "verified"]);
const AMBER = new Set(["billable", "unknown", "due"]);

function pillTone(value: string): string {
  const v = value.trim().toLowerCase();
  if (GREEN.has(v)) return "green";
  if (v === "billable") return "blue";
  if (AMBER.has(v)) return "amber";
  return "gray";
}

export default async function MachineProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getAdminContext();
  if (!ctx) forbidden();
  const { id } = await params;
  const p = await getMachineProfile(ctx.owner, id);
  if (!p) notFound();
  const m = p.machine;

  return (
    <section className="module-view machine-profile">
      <p><Link className="back-link" href="/admin/machines">← Customer Machines &amp; PM</Link></p>
      <header className="module-head">
        <h1>{m.name} <span className="machine-serial">· {m.serial}</span></h1>
        <p className="module-sub">
          {[m.make, m.model, m.year].filter(Boolean).join(" ") || "Make / model not set"}
          {m.engine_model ? ` · Engine ${m.engine_model}` : ""}
          {m.customer_name ? ` · Customer ${m.customer_name}` : " · No customer linked"}
          {m.emirate ? ` · ${m.emirate}` : ""}
        </p>
      </header>

      <h2 className="panel-title">Machine Service Control Card</h2>
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Coverage</span><span className="kpi-dot" aria-hidden="true" /></div>
          <strong className="kpi-value"><span className={`pill pill-${pillTone(m.coverage_badge)}`}>{m.coverage_badge}</span></strong>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Latest Meter Reading</span><span className="kpi-dot" aria-hidden="true" /></div>
          <strong className="kpi-value">{p.latestMeter.meter} <span className="kpi-unit">hrs</span></strong>
          <span className="kpi-note">
            {p.latestMeter.source === "reading"
              ? `Recorded ${timeDubai(p.latestMeter.recorded_at)}`
              : "No reading logged. Value from machine record."}
          </span>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Next Service Due</span><span className="kpi-dot" aria-hidden="true" /></div>
          <strong className="kpi-value">{timeDubai(m.next_service_at)}</strong>
          <span className="kpi-note">Status: {m.status}</span>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Maintenance Kit</span><span className="kpi-dot" aria-hidden="true" /></div>
          <strong className="kpi-value">{p.kits.length > 0 ? p.kits.map((k) => `${k.interval_hours} hr`).join(" · ") : "None"}</strong>
          <span className="kpi-note">{p.kits.length > 0 ? `${p.kits.length} kit linked` : "No kit linked through service plan"}</span>
        </div>
      </div>

      <div className="machine-grid">
        <div>
          <section className="data-panel">
            <h2>Maintenance Kit &amp; Parts</h2>
            {p.kits.length === 0 ? (
              <p className="empty-state">No maintenance kit is linked to this machine yet.</p>
            ) : (
              p.kits.map((k) => (
                <div key={k.id} className="kit-block">
                  <h3>{k.name} <span className="kit-meta">{k.interval_hours}-hr · v{k.version}</span></h3>
                  {k.notes && <p className="kit-notes">{k.notes}</p>}
                  {k.items.length === 0 ? (
                    <p className="empty-state">No parts in this kit yet.</p>
                  ) : (
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col">Part No.</th>
                            <th scope="col">Part</th>
                            <th scope="col" className="col-num">Qty</th>
                            <th scope="col">Alternative No.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {k.items.map((it) => (
                            <tr key={it.sku}>
                              <td className="mono">{it.sku}</td>
                              <td>{it.name ?? "—"}</td>
                              <td className="col-num">{it.qty}</td>
                              <td className="mono">{it.alternative_sku ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))
            )}
            <p className="kit-note">Part numbers and quantities only. No prices are shown on this card.</p>
          </section>

          <section className="data-panel">
            <h2>Meter Reading History</h2>
            {p.meterHistory.length === 0 ? (
              <p className="empty-state">No meter readings logged yet.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col" className="col-num">Meter (hrs)</th>
                      <th scope="col">Recorded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.meterHistory.map((r, i) => (
                      <tr key={`${r.recorded_at}-${i}`}>
                        <td className="col-num">{r.meter}{i === 0 ? " (latest)" : ""}</td>
                        <td className="col-time">{timeDubai(r.recorded_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <aside className="qr-card">
          <h2>Machine QR Code</h2>
          <div className="qr-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/machines/${m.id}/qr`} alt={`QR code for machine ${m.name} serial ${m.serial}`} width={220} height={220} />
          </div>
          <p className="qr-serial mono">{m.serial}</p>
          <p className="qr-payload mono">{p.qrPayload}</p>
          <p className="qr-help">Staff scan this code in the Scan QR tab to open the machine card and assigned jobs.</p>
          <p><a className="back-link" href={`/api/machines/${m.id}/qr`} target="_blank" rel="noreferrer">Open QR image</a></p>
        </aside>
      </div>
    </section>
  );
}
