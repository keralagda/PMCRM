"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { moneyAed, timeDubai } from "@/lib/format";

type TabKey = "overview" | "leads" | "opportunities" | "customers" | "quotes" | "tickets" | "contracts" | "activities";

const TABS: { key: TabKey; label: string }[] = [
  { key: "overview", label: "Overview & 360" },
  { key: "leads", label: "Leads" },
  { key: "opportunities", label: "Opportunities" },
  { key: "customers", label: "Customers & Sites" },
  { key: "quotes", label: "Quotations" },
  { key: "tickets", label: "Support Tickets" },
  { key: "contracts", label: "AMC Contracts" },
  { key: "activities", label: "Activities" },
];

const OPP_STAGES = ["New", "Qualification", "Site Visit / Demo", "Proposal Sent", "Negotiation", "Won", "Lost"];
const DEAL_TYPES = ["New Machine Sale", "Used Equipment", "Rental", "Service / AMC", "Spare Parts"];
const SOURCES = ["Direct", "Website", "Referral", "Walk-In", "Exhibition", "Zoho / Import", "Phone"];
const TICKET_CATS = ["Breakdown", "Maintenance", "Warranty", "Billing", "Complaint", "General"];
const CONTRACT_TYPES = ["Full AMC", "Preventive Only", "Labour Only", "Warranty"];
const ACT_KINDS = ["Call", "Email", "Meeting", "Site Visit", "WhatsApp", "Note"];

export default function CrmConsole() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as TabKey | null) ?? "overview";
  const [tab, setTab] = useState<TabKey>(TABS.some((t) => t.key === initialTab) ? initialTab : "overview");
  const [d, setD] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  // Forms
  const [leadForm, setLeadForm] = useState({ companyName: "", contactName: "", phone: "", email: "", emirate: "Dubai", source: "Direct", interest: "", estimatedAed: "" });
  const [oppForm, setOppForm] = useState({ title: "", customerId: "", dealType: "Service / AMC", stage: "New", valueAed: "", expectedCloseDate: "", nextAction: "" });
  const [custForm, setCustForm] = useState({ name: "", emirate: "Dubai", phone: "", email: "" });
  const [contactForm, setContactForm] = useState({ customerId: "", name: "", role: "", phone: "", email: "" });
  const [siteForm, setSiteForm] = useState({ customerId: "", name: "", address: "", emirate: "Dubai" });
  const [quoteForm, setQuoteForm] = useState({ title: "", customerId: "", opportunityId: "", subtotalAed: "", validUntil: "", notes: "" });
  const [ticketForm, setTicketForm] = useState({ subject: "", customerId: "", machineId: "", category: "Breakdown", priority: "normal", description: "" });
  const [contractForm, setContractForm] = useState({ title: "", customerId: "", coverageType: "Full AMC", startDate: "", endDate: "", valueAed: "", visitsPerYear: "4", exclusions: "" });
  const [actForm, setActForm] = useState({ customerId: "", opportunityId: "", kind: "Call", summary: "", details: "" });

  useEffect(() => {
    const t = searchParams.get("tab") as TabKey | null;
    if (t && TABS.some((x) => x.key === t)) setTab(t);
  }, [searchParams]);

  async function load() {
    const r = await fetch("/api/admin/crm");
    const b = await r.json();
    if (!r.ok) return setErr(b.error ?? "Failed to load CRM.");
    setErr("");
    setD(b);
  }
  useEffect(() => { load(); }, []);

  async function act(body: Record<string, unknown>, okMsg: string) {
    const r = await fetch("/api/admin/crm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const b = await r.json();
    if (!r.ok) {
      setErr(b.error ?? "Action failed.");
      return false;
    }
    setErr("");
    setMsg(okMsg);
    await load();
    return true;
  }

  const k = (d?.kpis ?? {}) as Record<string, number>;
  const customers = (d?.customers ?? []) as Record<string, unknown>[];
  const contacts = (d?.contacts ?? []) as Record<string, unknown>[];
  const sites = (d?.sites ?? []) as Record<string, unknown>[];
  const machines = (d?.machines ?? []) as Record<string, unknown>[];
  const leads = (d?.leads ?? []) as Record<string, unknown>[];
  const opps = (d?.opportunities ?? []) as Record<string, unknown>[];
  const quotes = (d?.quotes ?? []) as Record<string, unknown>[];
  const tickets = (d?.tickets ?? []) as Record<string, unknown>[];
  const contracts = (d?.contracts ?? []) as Record<string, unknown>[];
  const activities = (d?.activities ?? []) as Record<string, unknown>[];

  return (
    <section className="console">
      <div className="module-head">
        <h1>CRM Workspace</h1>
        <p className="module-sub">Leads, Opportunities Pipeline, Customer 360, Quotations, Support Tickets, AMC Contracts &amp; Activity Timeline.</p>
      </div>

      {/* KPI Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Customers</span><span className="kpi-dot" /></div>
          <strong className="kpi-value">{k.customers ?? 0}</strong>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Open Leads</span><span className="kpi-dot" /></div>
          <strong className="kpi-value">{k.openLeads ?? 0}</strong>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Open Pipeline</span><span className="kpi-dot" /></div>
          <strong className="kpi-value" style={{ fontSize: 20 }}>{moneyAed(k.pipelineValueFils ?? 0)}</strong>
          <span className="kpi-note">{k.openOpportunities ?? 0} deals · Weighted {moneyAed(k.weightedPipelineFils ?? 0)}</span>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Quotes Pending</span><span className="kpi-dot" /></div>
          <strong className="kpi-value">{k.quotesPending ?? 0}</strong>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Open Tickets</span><span className="kpi-dot" /></div>
          <strong className="kpi-value">{k.openTickets ?? 0}</strong>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Active AMCs</span><span className="kpi-dot" /></div>
          <strong className="kpi-value">{k.activeContracts ?? 0}</strong>
        </div>
      </div>

      {err && <p role="alert" className="msg-err">{err}</p>}
      {msg && <p className="msg-ok">{msg}</p>}

      {/* CRM Tab Strip */}
      <div className="console-tabs" role="tablist" aria-label="CRM sections">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            className="console-tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {tab === "overview" && (
        <div className="cc-bento-2">
          <div className="console-card">
            <h2>Pipeline Summary</h2>
            <div className="cc-mini-list">
              {OPP_STAGES.map((st) => {
                const matching = opps.filter((o) => o.stage === st);
                const val = matching.reduce((s, o) => s + Number(o.value_fils ?? 0), 0);
                return (
                  <div key={st} className="cc-mini-item">
                    <span>{st} <span style={{ color: "#8fa9c4" }}>({matching.length})</span></span>
                    <strong className="mono-cell">{moneyAed(val)}</strong>
                  </div>
                );
              })}
            </div>
            <div className="btn-row" style={{ marginTop: 12 }}>
              <button type="button" className="btn btn-primary" onClick={() => setTab("leads")}>+ New Lead</button>
              <button type="button" className="btn" onClick={() => setTab("opportunities")}>Open Kanban</button>
              <button type="button" className="btn" onClick={() => setTab("quotes")}>New Quote</button>
            </div>
          </div>

          <div className="console-card">
            <h2>Recent Customer 360 Activity</h2>
            {activities.length === 0 ? (
              <p className="empty-state">No activities logged yet. Use the Activities tab or convert a lead to start building the timeline.</p>
            ) : (
              activities.slice(0, 8).map((a) => (
                <div key={String(a.id)} className="cc-telemetry-row" style={{ fontFamily: "inherit" }}>
                  <div>
                    <span className="pill pill-blue" style={{ marginRight: 6 }}>{String(a.kind)}</span>
                    <strong>{String(a.summary)}</strong>
                    <div style={{ fontSize: 11.5, color: "#8fa9c4" }}>
                      {String(a.customer_name ?? a.lead_company ?? "General")} {a.opportunity_ref ? `· ${String(a.opportunity_ref)}` : ""}
                    </div>
                  </div>
                  <span style={{ color: "#8fa9c4", fontSize: 11.5, whiteSpace: "nowrap" }}>{timeDubai(String(a.occurred_at))}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* LEADS */}
      {tab === "leads" && (
        <>
          <div className="console-card">
            <h2>Capture New Lead</h2>
            <form
              className="console-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await act({ op: "create_lead", ...leadForm }, "Lead captured.");
                if (ok) setLeadForm({ companyName: "", contactName: "", phone: "", email: "", emirate: "Dubai", source: "Direct", interest: "", estimatedAed: "" });
              }}
            >
              <label className="field">Company Name *<input required value={leadForm.companyName} onChange={(e) => setLeadForm({ ...leadForm, companyName: e.target.value })} /></label>
              <label className="field">Contact Person<input value={leadForm.contactName} onChange={(e) => setLeadForm({ ...leadForm, contactName: e.target.value })} /></label>
              <label className="field">Phone<input value={leadForm.phone} onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })} /></label>
              <label className="field">Email<input type="email" value={leadForm.email} onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })} /></label>
              <label className="field">Emirate<input value={leadForm.emirate} onChange={(e) => setLeadForm({ ...leadForm, emirate: e.target.value })} /></label>
              <label className="field">Source<select value={leadForm.source} onChange={(e) => setLeadForm({ ...leadForm, source: e.target.value })}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select></label>
              <label className="field">Equipment / Service Interest<input value={leadForm.interest} onChange={(e) => setLeadForm({ ...leadForm, interest: e.target.value })} placeholder="e.g. 2x 3-ton Forklifts AMC" /></label>
              <label className="field">Est. Value (AED)<input type="number" min="0" step="0.01" value={leadForm.estimatedAed} onChange={(e) => setLeadForm({ ...leadForm, estimatedAed: e.target.value })} /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary">+ Save Lead</button></div>
            </form>
          </div>

          <div className="console-table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Company</th><th>Contact</th><th>Source</th><th>Interest</th><th className="col-num">Est. AED</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {leads.length === 0 ? (
                  <tr><td colSpan={7} style={{ textAlign: "center", color: "#8fa9c4" }}>No leads captured yet.</td></tr>
                ) : (
                  leads.map((l) => (
                    <tr key={String(l.id)}>
                      <td className="col-wrap"><strong>{String(l.company_name)}</strong><br /><span style={{ color: "#8fa9c4", fontSize: 11.5 }}>{String(l.emirate ?? "—")}</span></td>
                      <td>{String(l.contact_name ?? "—")}<br /><span style={{ color: "#8fa9c4", fontSize: 11.5 }}>{String(l.phone ?? l.email ?? "")}</span></td>
                      <td>{String(l.source)}</td>
                      <td className="col-wrap">{String(l.interest ?? "—")}</td>
                      <td className="col-num">{moneyAed(Number(l.estimated_value_fils ?? 0))}</td>
                      <td><span className={statusPill(String(l.status))}>{String(l.status)}</span></td>
                      <td>
                        <div className="btn-row">
                          {l.status !== "Converted" && l.status !== "Lost" && (
                            <>
                              {l.status === "New" && <button type="button" className="btn btn-sm" onClick={() => act({ op: "update_lead_status", id: l.id, status: "Contacted" }, "Marked Contacted.")}>Contacted</button>}
                              {l.status !== "Qualified" && <button type="button" className="btn btn-sm" onClick={() => act({ op: "update_lead_status", id: l.id, status: "Qualified" }, "Lead Qualified.")}>Qualify</button>}
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => act({ op: "convert_lead", id: l.id }, "Lead converted to Customer & Opportunity.")}>Convert</button>
                              <button type="button" className="btn btn-danger btn-sm" onClick={() => {
                                const r = prompt("Lost reason (required):") ?? "";
                                if (r.trim()) act({ op: "update_lead_status", id: l.id, status: "Lost", lostReason: r }, "Lead marked Lost.");
                              }}>Lost</button>
                            </>
                          )}
                          {l.status === "Lost" && l.lost_reason ? <span style={{ color: "#ff9b9b", fontSize: 11.5 }}>{String(l.lost_reason)}</span> : null}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* OPPORTUNITIES KANBAN */}
      {tab === "opportunities" && (
        <>
          <div className="console-card">
            <h2>New Opportunity / Deal</h2>
            <form
              className="console-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await act({ op: "create_opportunity", ...oppForm }, "Opportunity created.");
                if (ok) setOppForm({ title: "", customerId: "", dealType: "Service / AMC", stage: "New", valueAed: "", expectedCloseDate: "", nextAction: "" });
              }}
            >
              <label className="field">Deal Title *<input required value={oppForm.title} onChange={(e) => setOppForm({ ...oppForm, title: e.target.value })} placeholder="e.g. Fleet AMC Renewal 2027" /></label>
              <label className="field">Customer<select value={oppForm.customerId} onChange={(e) => setOppForm({ ...oppForm, customerId: e.target.value })}><option value="">— Select —</option>{customers.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
              <label className="field">Deal Type<select value={oppForm.dealType} onChange={(e) => setOppForm({ ...oppForm, dealType: e.target.value })}>{DEAL_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
              <label className="field">Stage<select value={oppForm.stage} onChange={(e) => setOppForm({ ...oppForm, stage: e.target.value })}>{OPP_STAGES.map((s) => <option key={s}>{s}</option>)}</select></label>
              <label className="field">Deal Value (AED)<input type="number" min="0" step="0.01" value={oppForm.valueAed} onChange={(e) => setOppForm({ ...oppForm, valueAed: e.target.value })} /></label>
              <label className="field">Expected Close<input type="date" value={oppForm.expectedCloseDate} onChange={(e) => setOppForm({ ...oppForm, expectedCloseDate: e.target.value })} /></label>
              <label className="field">Next Action<input value={oppForm.nextAction} onChange={(e) => setOppForm({ ...oppForm, nextAction: e.target.value })} /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary">+ Add Deal</button></div>
            </form>
          </div>

          <div className="kanban-board">
            {OPP_STAGES.map((stage) => {
              const items = opps.filter((o) => o.stage === stage);
              const stageVal = items.reduce((s, o) => s + Number(o.value_fils ?? 0), 0);
              return (
                <div key={stage} className="kanban-col">
                  <div className="kanban-head">
                    <strong>{stage}</strong>
                    <span className="pill pill-gray">{items.length}</span>
                  </div>
                  <div className="kanban-sum">{moneyAed(stageVal)}</div>
                  {items.map((o) => (
                    <div key={String(o.id)} className="kanban-card">
                      <div className="mono-cell" style={{ fontSize: 11, color: "#8fd0ff" }}>{String(o.ref)}</div>
                      <strong>{String(o.title)}</strong>
                      <div style={{ fontSize: 11.5, color: "#8fa9c4" }}>
                        {String(o.customer_name ?? "No customer")} · {String(o.deal_type)}
                      </div>
                      <div style={{ fontSize: 12.5, fontFamily: "JetBrains Mono, ui-monospace, monospace", marginTop: 4 }}>
                        {moneyAed(Number(o.value_fils ?? 0))} · {String(o.probability)}%
                      </div>
                      {o.lost_reason ? <div style={{ fontSize: 11, color: "#ff9b9b", marginTop: 4 }}>Lost: {String(o.lost_reason)}</div> : null}
                      <select
                        aria-label="Move stage"
                        className="inline-input"
                        style={{ width: "100%", marginTop: 8 }}
                        value={String(o.stage)}
                        onChange={(e) => {
                          const next = e.target.value;
                          if (next === "Lost") {
                            const r = prompt("Lost reason (required):") ?? "";
                            if (!r.trim()) return;
                            act({ op: "update_opportunity_stage", id: o.id, stage: next, lostReason: r }, "Deal marked Lost.");
                          } else {
                            act({ op: "update_opportunity_stage", id: o.id, stage: next }, `Moved to ${next}.`);
                          }
                        }}
                      >
                        {OPP_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                  ))}
                  {items.length === 0 && <div className="kanban-empty">No deals</div>}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* CUSTOMERS, CONTACTS & SITES */}
      {tab === "customers" && (
        <>
          <div className="cc-bento-3" style={{ marginBottom: 16 }}>
            <div className="console-card" style={{ marginBottom: 0 }}>
              <h2>Add Customer</h2>
              <form onSubmit={async (e) => { e.preventDefault(); if (await act({ op: "create_customer", ...custForm }, "Customer added.")) setCustForm({ name: "", emirate: "Dubai", phone: "", email: "" }); }} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <label className="field">Name *<input required value={custForm.name} onChange={(e) => setCustForm({ ...custForm, name: e.target.value })} /></label>
                <label className="field">Emirate<input value={custForm.emirate} onChange={(e) => setCustForm({ ...custForm, emirate: e.target.value })} /></label>
                <label className="field">Phone<input value={custForm.phone} onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })} /></label>
                <label className="field">Email<input type="email" value={custForm.email} onChange={(e) => setCustForm({ ...custForm, email: e.target.value })} /></label>
                <button type="submit" className="btn btn-primary">+ Save Customer</button>
              </form>
            </div>
            <div className="console-card" style={{ marginBottom: 0 }}>
              <h2>Add Contact</h2>
              <form onSubmit={async (e) => { e.preventDefault(); if (await act({ op: "create_contact", ...contactForm }, "Contact added.")) setContactForm({ customerId: "", name: "", role: "", phone: "", email: "" }); }} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <label className="field">Customer *<select required value={contactForm.customerId} onChange={(e) => setContactForm({ ...contactForm, customerId: e.target.value })}><option value="">— Select —</option>{customers.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
                <label className="field">Contact Name *<input required value={contactForm.name} onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} /></label>
                <label className="field">Role<input value={contactForm.role} onChange={(e) => setContactForm({ ...contactForm, role: e.target.value })} /></label>
                <label className="field">Phone / Email<input value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} placeholder="Phone" /></label>
                <button type="submit" className="btn btn-primary">+ Save Contact</button>
              </form>
            </div>
            <div className="console-card" style={{ marginBottom: 0 }}>
              <h2>Add Site</h2>
              <form onSubmit={async (e) => { e.preventDefault(); if (await act({ op: "create_site", ...siteForm }, "Site added.")) setSiteForm({ customerId: "", name: "", address: "", emirate: "Dubai" }); }} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <label className="field">Customer *<select required value={siteForm.customerId} onChange={(e) => setSiteForm({ ...siteForm, customerId: e.target.value })}><option value="">— Select —</option>{customers.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
                <label className="field">Site Name *<input required value={siteForm.name} onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })} /></label>
                <label className="field">Address<input value={siteForm.address} onChange={(e) => setSiteForm({ ...siteForm, address: e.target.value })} /></label>
                <label className="field">Emirate<input value={siteForm.emirate} onChange={(e) => setSiteForm({ ...siteForm, emirate: e.target.value })} /></label>
                <button type="submit" className="btn btn-primary">+ Save Site</button>
              </form>
            </div>
          </div>

          <div className="console-table-wrap" style={{ marginBottom: 16 }}>
            <table className="data-table">
              <thead><tr><th>Customer</th><th>Emirate</th><th>Phone</th><th>Email</th><th className="col-num">Contacts</th><th className="col-num">Sites</th><th className="col-num">Machines</th><th className="col-num">Jobs</th></tr></thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={String(c.id)}>
                    <td><strong>{String(c.name)}</strong></td>
                    <td>{String(c.emirate ?? "—")}</td>
                    <td>{String(c.phone ?? "—")}</td>
                    <td>{String(c.email ?? "—")}</td>
                    <td className="col-num">{String(c.contacts_count ?? 0)}</td>
                    <td className="col-num">{String(c.sites_count ?? 0)}</td>
                    <td className="col-num">{String(c.machines_count ?? 0)}</td>
                    <td className="col-num">{String(c.jobs_count ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {contacts.length > 0 && (
            <div className="console-card">
              <h2>Contacts ({contacts.length})</h2>
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Customer</th><th>Name</th><th>Role</th><th>Phone</th><th>Email</th></tr></thead>
                  <tbody>{contacts.map((c) => <tr key={String(c.id)}><td>{String(c.customer_name)}</td><td>{String(c.name)}</td><td>{String(c.role ?? "—")}</td><td>{String(c.phone ?? "—")}</td><td>{String(c.email ?? "—")}</td></tr>)}</tbody>
                </table>
              </div>
            </div>
          )}
          {sites.length > 0 && (
            <div className="console-card">
              <h2>Sites ({sites.length})</h2>
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Customer</th><th>Site</th><th>Address</th><th>Emirate</th></tr></thead>
                  <tbody>{sites.map((s) => <tr key={String(s.id)}><td>{String(s.customer_name)}</td><td>{String(s.name)}</td><td className="col-wrap">{String(s.address ?? "—")}</td><td>{String(s.emirate ?? "—")}</td></tr>)}</tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* QUOTATIONS */}
      {tab === "quotes" && (
        <>
          <div className="console-card">
            <h2>Create Quotation / Estimate (VAT {k.vatRate ?? 0}% from Field Settings)</h2>
            <form className="console-grid" onSubmit={async (e) => { e.preventDefault(); if (await act({ op: "create_quote", ...quoteForm }, "Quotation created.")) setQuoteForm({ title: "", customerId: "", opportunityId: "", subtotalAed: "", validUntil: "", notes: "" }); }}>
              <label className="field">Title *<input required value={quoteForm.title} onChange={(e) => setQuoteForm({ ...quoteForm, title: e.target.value })} /></label>
              <label className="field">Customer<select value={quoteForm.customerId} onChange={(e) => setQuoteForm({ ...quoteForm, customerId: e.target.value })}><option value="">— Select —</option>{customers.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
              <label className="field">Opportunity<select value={quoteForm.opportunityId} onChange={(e) => setQuoteForm({ ...quoteForm, opportunityId: e.target.value })}><option value="">— Select —</option>{opps.map((o) => <option key={String(o.id)} value={String(o.id)}>{String(o.ref)} · {String(o.title)}</option>)}</select></label>
              <label className="field">Subtotal (AED) *<input required type="number" min="0.01" step="0.01" value={quoteForm.subtotalAed} onChange={(e) => setQuoteForm({ ...quoteForm, subtotalAed: e.target.value })} /></label>
              <label className="field">Valid Until<input type="date" value={quoteForm.validUntil} onChange={(e) => setQuoteForm({ ...quoteForm, validUntil: e.target.value })} /></label>
              <label className="field">Notes<input value={quoteForm.notes} onChange={(e) => setQuoteForm({ ...quoteForm, notes: e.target.value })} /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary">+ Create Quote</button></div>
            </form>
          </div>
          <div className="console-table-wrap">
            <table className="data-table">
              <thead><tr><th>Quote #</th><th>Title</th><th>Customer</th><th className="col-num">Subtotal</th><th className="col-num">VAT</th><th className="col-num">Total</th><th>Valid Until</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {quotes.length === 0 ? <tr><td colSpan={9} style={{ textAlign: "center", color: "#8fa9c4" }}>No quotations yet.</td></tr> : quotes.map((q) => (
                  <tr key={String(q.id)}>
                    <td className="mono">{String(q.quote_no)}</td>
                    <td className="col-wrap">{String(q.title)}</td>
                    <td>{String(q.customer_name ?? "—")}</td>
                    <td className="col-num">{moneyAed(Number(q.subtotal_fils ?? 0))}</td>
                    <td className="col-num">{moneyAed(Number(q.vat_fils ?? 0))}</td>
                    <td className="col-num"><strong>{moneyAed(Number(q.total_fils ?? 0))}</strong></td>
                    <td>{String(q.valid_until ?? "—")}</td>
                    <td><span className={statusPill(String(q.status))}>{String(q.status)}</span></td>
                    <td>
                      <div className="btn-row">
                        {q.status === "Draft" && <button type="button" className="btn btn-sm" onClick={() => act({ op: "update_quote_status", id: q.id, status: "Sent" }, "Quote sent.")}>Send</button>}
                        {(q.status === "Draft" || q.status === "Sent") && (
                          <>
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => act({ op: "update_quote_status", id: q.id, status: "Approved" }, "Quote approved.")}>Approve</button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => act({ op: "update_quote_status", id: q.id, status: "Rejected" }, "Quote rejected.")}>Reject</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* SUPPORT TICKETS */}
      {tab === "tickets" && (
        <>
          <div className="console-card">
            <h2>Log Support Ticket</h2>
            <form className="console-grid" onSubmit={async (e) => { e.preventDefault(); if (await act({ op: "create_ticket", ...ticketForm }, "Ticket opened.")) setTicketForm({ subject: "", customerId: "", machineId: "", category: "Breakdown", priority: "normal", description: "" }); }}>
              <label className="field">Subject *<input required value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} /></label>
              <label className="field">Customer<select value={ticketForm.customerId} onChange={(e) => setTicketForm({ ...ticketForm, customerId: e.target.value })}><option value="">— Select —</option>{customers.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
              <label className="field">Machine<select value={ticketForm.machineId} onChange={(e) => setTicketForm({ ...ticketForm, machineId: e.target.value })}><option value="">— Select —</option>{machines.map((m) => <option key={String(m.id)} value={String(m.id)}>{String(m.serial)} · {String(m.model)}</option>)}</select></label>
              <label className="field">Category<select value={ticketForm.category} onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}>{TICKET_CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
              <label className="field">Priority<select value={ticketForm.priority} onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}><option value="low">low</option><option value="normal">normal</option><option value="high">high</option><option value="emergency">emergency</option></select></label>
              <label className="field">Description<input value={ticketForm.description} onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })} /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary">+ Open Ticket</button></div>
            </form>
          </div>
          <div className="console-table-wrap">
            <table className="data-table">
              <thead><tr><th>Ticket #</th><th>Subject</th><th>Customer</th><th>Machine</th><th>Category</th><th>Priority</th><th>Status</th><th>Update</th></tr></thead>
              <tbody>
                {tickets.length === 0 ? <tr><td colSpan={8} style={{ textAlign: "center", color: "#8fa9c4" }}>No tickets logged.</td></tr> : tickets.map((t) => (
                  <tr key={String(t.id)}>
                    <td className="mono">{String(t.ticket_no)}</td>
                    <td className="col-wrap">{String(t.subject)}</td>
                    <td>{String(t.customer_name ?? "—")}</td>
                    <td className="mono">{String(t.machine_serial ?? "—")}</td>
                    <td>{String(t.category)}</td>
                    <td><span className={t.priority === "emergency" ? "pill pill-red" : t.priority === "high" ? "pill pill-amber" : "pill pill-gray"}>{String(t.priority)}</span></td>
                    <td><span className={statusPill(String(t.status))}>{String(t.status)}</span></td>
                    <td>
                      <select className="inline-input" style={{ width: 140 }} value={String(t.status)} onChange={(e) => act({ op: "update_ticket_status", id: t.id, status: e.target.value }, "Ticket updated.")}>
                        {["Open", "In Progress", "Waiting Customer", "Resolved", "Closed"].map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* AMC CONTRACTS */}
      {tab === "contracts" && (
        <>
          <div className="console-card">
            <h2>New AMC / Service Contract</h2>
            <form className="console-grid" onSubmit={async (e) => { e.preventDefault(); if (await act({ op: "create_contract", ...contractForm }, "Contract created.")) setContractForm({ title: "", customerId: "", coverageType: "Full AMC", startDate: "", endDate: "", valueAed: "", visitsPerYear: "4", exclusions: "" }); }}>
              <label className="field">Title *<input required value={contractForm.title} onChange={(e) => setContractForm({ ...contractForm, title: e.target.value })} /></label>
              <label className="field">Customer<select value={contractForm.customerId} onChange={(e) => setContractForm({ ...contractForm, customerId: e.target.value })}><option value="">— Select —</option>{customers.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
              <label className="field">Coverage<select value={contractForm.coverageType} onChange={(e) => setContractForm({ ...contractForm, coverageType: e.target.value })}>{CONTRACT_TYPES.map((c) => <option key={c}>{c}</option>)}</select></label>
              <label className="field">Start Date *<input required type="date" value={contractForm.startDate} onChange={(e) => setContractForm({ ...contractForm, startDate: e.target.value })} /></label>
              <label className="field">End Date *<input required type="date" value={contractForm.endDate} onChange={(e) => setContractForm({ ...contractForm, endDate: e.target.value })} /></label>
              <label className="field">Value (AED)<input type="number" min="0" step="0.01" value={contractForm.valueAed} onChange={(e) => setContractForm({ ...contractForm, valueAed: e.target.value })} /></label>
              <label className="field">Visits / Year<input type="number" min="1" value={contractForm.visitsPerYear} onChange={(e) => setContractForm({ ...contractForm, visitsPerYear: e.target.value })} /></label>
              <label className="field">Exclusions<input value={contractForm.exclusions} onChange={(e) => setContractForm({ ...contractForm, exclusions: e.target.value })} /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary">+ Create Contract</button></div>
            </form>
          </div>
          <div className="console-table-wrap">
            <table className="data-table">
              <thead><tr><th>Contract #</th><th>Title</th><th>Customer</th><th>Coverage</th><th>Start</th><th>End</th><th className="col-num">Value</th><th>Status</th><th>Update</th></tr></thead>
              <tbody>
                {contracts.length === 0 ? <tr><td colSpan={9} style={{ textAlign: "center", color: "#8fa9c4" }}>No contracts yet.</td></tr> : contracts.map((c) => (
                  <tr key={String(c.id)}>
                    <td className="mono">{String(c.contract_no)}</td>
                    <td className="col-wrap">{String(c.title)}</td>
                    <td>{String(c.customer_name ?? "—")}</td>
                    <td>{String(c.coverage_type)}</td>
                    <td>{String(c.start_date)}</td>
                    <td>{String(c.end_date)}</td>
                    <td className="col-num">{moneyAed(Number(c.value_fils ?? 0))}</td>
                    <td><span className={statusPill(String(c.status))}>{String(c.status)}</span></td>
                    <td>
                      <select className="inline-input" style={{ width: 135 }} value={String(c.status)} onChange={(e) => act({ op: "update_contract_status", id: c.id, status: e.target.value }, "Contract updated.")}>
                        {["Draft", "Active", "Expiring Soon", "Expired", "Renewed", "Cancelled"].map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ACTIVITIES */}
      {tab === "activities" && (
        <>
          <div className="console-card">
            <h2>Log Interaction / Activity</h2>
            <form className="console-grid" onSubmit={async (e) => { e.preventDefault(); if (await act({ op: "create_activity", ...actForm }, "Activity logged.")) setActForm({ customerId: "", opportunityId: "", kind: "Call", summary: "", details: "" }); }}>
              <label className="field">Type<select value={actForm.kind} onChange={(e) => setActForm({ ...actForm, kind: e.target.value })}>{ACT_KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
              <label className="field">Customer<select value={actForm.customerId} onChange={(e) => setActForm({ ...actForm, customerId: e.target.value })}><option value="">— Select —</option>{customers.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
              <label className="field">Opportunity<select value={actForm.opportunityId} onChange={(e) => setActForm({ ...actForm, opportunityId: e.target.value })}><option value="">— Select —</option>{opps.map((o) => <option key={String(o.id)} value={String(o.id)}>{String(o.ref)} · {String(o.title)}</option>)}</select></label>
              <label className="field">Summary *<input required value={actForm.summary} onChange={(e) => setActForm({ ...actForm, summary: e.target.value })} placeholder="e.g. Discussed 500h PM kit pricing" /></label>
              <label className="field">Details<input value={actForm.details} onChange={(e) => setActForm({ ...actForm, details: e.target.value })} /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary">+ Log Activity</button></div>
            </form>
          </div>
          <div className="console-card">
            <h2>Timeline ({activities.length})</h2>
            {activities.length === 0 ? <p className="empty-state">No activities logged yet.</p> : activities.map((a) => (
              <div key={String(a.id)} className="cc-telemetry-row" style={{ fontFamily: "inherit" }}>
                <div>
                  <span className="pill pill-blue" style={{ marginRight: 6 }}>{String(a.kind)}</span>
                  <strong>{String(a.summary)}</strong>
                  {a.details ? <div style={{ fontSize: 12, color: "#8fa9c4" }}>{String(a.details)}</div> : null}
                  <div style={{ fontSize: 11.5, color: "#8fa9c4" }}>
                    {String(a.customer_name ?? a.lead_company ?? "General")} {a.opportunity_ref ? `· ${String(a.opportunity_ref)}` : ""}
                  </div>
                </div>
                <span style={{ color: "#8fa9c4", fontSize: 11.5, whiteSpace: "nowrap" }}>{timeDubai(String(a.occurred_at))}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function statusPill(status: string): string {
  const s = status.toLowerCase();
  if (["won", "approved", "converted", "active", "renewed", "resolved", "closed"].includes(s)) return "pill pill-green";
  if (["lost", "rejected", "expired", "cancelled"].includes(s)) return "pill pill-red";
  if (["qualified", "expiring soon", "waiting customer", "negotiation"].includes(s)) return "pill pill-amber";
  return "pill pill-blue";
}
