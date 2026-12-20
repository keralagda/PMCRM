import Link from "next/link";
import { moneyAed, timeDubai } from "@/lib/format";
import type { Column, ColKind, ModuleData } from "@/lib/admin-modules";

function fmt(value: unknown, kind?: ColKind): string {
  if (value === null || value === undefined || value === "") return "—";
  if (kind === "money") return moneyAed(Number(value));
  if (kind === "time") return timeDubai(value instanceof Date ? value.toISOString() : String(value));
  if (kind === "date") return value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
  if (kind === "percent") return `${Number(value)}%`;
  if (kind === "number") return String(Number(value));
  if (kind === "bool") return value ? "Yes" : "No";
  return String(value);
}

const PILL_KEYS = new Set(["status", "visit_state", "lifecycle_state", "stage", "stock_status", "priority", "urgency", "coverage_badge"]);

function isPillColumn(col: Column): boolean {
  return PILL_KEYS.has(col.key);
}

function colClass(col: Column): string {
  const parts: string[] = [];
  if (col.wrap) parts.push("col-wrap");
  if (col.kind === "money" || col.kind === "number" || col.kind === "percent") parts.push("col-num");
  if (col.kind === "time" || col.kind === "date") parts.push("col-time");
  return parts.join(" ");
}

type Tone = "green" | "red" | "amber" | "blue" | "gray";

const GREEN = new Set(["active", "approved", "ok", "paid", "completed", "fixed", "supplied", "customer linked", "threshold qualified", "reward approved", "reconciled", "closed", "verified", "covered"]);
const RED = new Set(["rejected", "blocked", "escalation_requested", "emergency", "high", "low stock", "failed", "overdue", "error", "dead letter"]);
const AMBER = new Set(["pending", "submitted", "under review", "requested", "draft", "scheduled", "paused_waiting", "awaiting", "waiting for parts", "needs attention", "medium", "unknown", "queued", "validate", "preview", "returned", "submitted_for_review"]);
const BLUE = new Set(["in_progress", "accepted", "travelling", "arrived", "assigned", "in progress", "billable"]);

function tone(value: string): Tone {
  const v = value.trim().toLowerCase();
  if (GREEN.has(v)) return "green";
  if (RED.has(v)) return "red";
  if (AMBER.has(v)) return "amber";
  if (BLUE.has(v)) return "blue";
  return "gray";
}

export default function ModuleView({ data }: { data: ModuleData }) {
  return (
    <section className="module-view">
      <header className="module-head">
        <h1>{data.title}</h1>
        <p className="module-sub">{data.subtitle}</p>
      </header>

      <div className="kpi-grid">
        {data.stats.map((s) => (
          <div key={s.label} className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">{s.label}</span>
              <span className="kpi-dot" aria-hidden="true" />
            </div>
            <strong className="kpi-value">{s.value}</strong>
          </div>
        ))}
      </div>

      {data.tables.map((t) => (
        <section key={t.title} className="data-panel">
          <h2>{t.title}</h2>
          {t.rows.length === 0 ? (
            <p className="empty-state">{t.empty}</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    {t.columns.map((c) => (
                      <th key={c.key} scope="col" className={colClass(c)}>{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {t.rows.map((r, i) => (
                    <tr key={String(r.id ?? i)}>
                      {t.columns.map((c) => {
                        const raw = r[c.key];
                        const text = fmt(raw, c.kind);
                        const pill = isPillColumn(c) && raw !== null && raw !== undefined && raw !== "";
                        const href = c.linkBase && r.id ? `${c.linkBase}/${String(r.id)}` : null;
                        return (
                          <td key={c.key} className={colClass(c)}>
                            {pill ? (
                              <span className={`pill pill-${tone(text)}`}>{text}</span>
                            ) : href && raw !== null && raw !== undefined && raw !== "" ? (
                              <Link className="table-link" href={href}>{text}</Link>
                            ) : (
                              text
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </section>
  );
}
