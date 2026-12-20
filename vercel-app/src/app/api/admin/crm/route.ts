import { q, tx } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";

export const dynamic = "force-dynamic";

const LEAD_STATUSES = ["New", "Contacted", "Qualified", "Converted", "Lost"];
const OPP_STAGES = ["New", "Qualification", "Site Visit / Demo", "Proposal Sent", "Negotiation", "Won", "Lost"];
const QUOTE_STATUSES = ["Draft", "Sent", "Approved", "Rejected", "Expired"];
const TICKET_STATUSES = ["Open", "In Progress", "Waiting Customer", "Resolved", "Closed"];
const CONTRACT_STATUSES = ["Draft", "Active", "Expiring Soon", "Expired", "Renewed", "Cancelled"];

function refCode(prefix: string): string {
  const y = new Date().getFullYear();
  const n = Math.floor(100000 + Math.random() * 899999);
  return `${prefix}-${y}-${n}`;
}

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const o = ctx!.owner;

  const [customers, contacts, sites, machines, leads, opportunities, quotes, tickets, contracts, activities, settings] =
    await Promise.all([
      q(o, `select c.id, c.name, c.emirate, c.phone, c.email, c.created_at,
        (select count(*)::int from customer_contacts cc where cc.owner_id=$1 and cc.customer_id=c.id) as contacts_count,
        (select count(*)::int from customer_sites s where s.owner_id=$1 and s.customer_id=c.id) as sites_count,
        (select count(*)::int from machines m where m.owner_id=$1 and m.customer_id=c.id) as machines_count,
        (select count(*)::int from work_orders w where w.owner_id=$1 and w.customer_id=c.id) as jobs_count
        from customers c where c.owner_id=$1 order by c.name`, [o]),
      q(o, `select cc.id, cc.customer_id, c.name as customer_name, cc.name, cc.role, cc.phone, cc.email
        from customer_contacts cc join customers c on c.id=cc.customer_id
        where cc.owner_id=$1 order by c.name, cc.name`, [o]),
      q(o, `select s.id, s.customer_id, c.name as customer_name, s.name, s.address, s.emirate
        from customer_sites s join customers c on c.id=s.customer_id
        where s.owner_id=$1 order by c.name, s.name`, [o]),
      q(o, `select id, serial, make, model, customer_id from machines where owner_id=$1 order by serial`, [o]),
      q(o, `select * from crm_leads where owner_id=$1 order by created_at desc`, [o]),
      q(o, `select op.*, c.name as customer_name
        from crm_opportunities op left join customers c on c.id=op.customer_id
        where op.owner_id=$1 order by op.created_at desc`, [o]),
      q(o, `select qt.*, c.name as customer_name, op.ref as opportunity_ref
        from crm_quotes qt
        left join customers c on c.id=qt.customer_id
        left join crm_opportunities op on op.id=qt.opportunity_id
        where qt.owner_id=$1 order by qt.created_at desc`, [o]),
      q(o, `select t.*, c.name as customer_name, m.serial as machine_serial, m.model as machine_model
        from crm_tickets t
        left join customers c on c.id=t.customer_id
        left join machines m on m.id=t.machine_id
        where t.owner_id=$1 order by t.created_at desc`, [o]),
      q(o, `select ct.*, c.name as customer_name
        from crm_contracts ct left join customers c on c.id=ct.customer_id
        where ct.owner_id=$1 order by ct.end_date asc`, [o]),
      q(o, `select a.*, c.name as customer_name, l.company_name as lead_company, op.ref as opportunity_ref
        from crm_activities a
        left join customers c on c.id=a.customer_id
        left join crm_leads l on l.id=a.lead_id
        left join crm_opportunities op on op.id=a.opportunity_id
        where a.owner_id=$1 order by a.occurred_at desc limit 60`, [o]),
      q<{ vat_rate: string; vat_recoverable: boolean }>(o, `select vat_rate::text, vat_recoverable from tenant_settings where owner_id=$1 limit 1`, [o]),
    ]);

  const leadRows = leads.rows as Record<string, unknown>[];
  const oppRows = opportunities.rows as Record<string, unknown>[];
  const quoteRows = quotes.rows as Record<string, unknown>[];
  const ticketRows = tickets.rows as Record<string, unknown>[];
  const contractRows = contracts.rows as Record<string, unknown>[];

  const openOpps = oppRows.filter((r) => !["Won", "Lost"].includes(String(r.stage)));
  const pipelineValueFils = openOpps.reduce((s, r) => s + Number(r.value_fils ?? 0), 0);
  const weightedPipelineFils = openOpps.reduce(
    (s, r) => s + Math.round((Number(r.value_fils ?? 0) * Number(r.probability ?? 0)) / 100),
    0
  );
  const wonValueFils = oppRows
    .filter((r) => r.stage === "Won")
    .reduce((s, r) => s + Number(r.value_fils ?? 0), 0);

  return Response.json({
    kpis: {
      customers: customers.rows.length,
      openLeads: leadRows.filter((l) => !["Converted", "Lost"].includes(String(l.status))).length,
      openOpportunities: openOpps.length,
      pipelineValueFils,
      weightedPipelineFils,
      wonValueFils,
      quotesPending: quoteRows.filter((x) => ["Draft", "Sent"].includes(String(x.status))).length,
      openTickets: ticketRows.filter((x) => !["Resolved", "Closed"].includes(String(x.status))).length,
      activeContracts: contractRows.filter((x) => ["Active", "Expiring Soon"].includes(String(x.status))).length,
      vatRate: Number(settings.rows[0]?.vat_rate ?? 0),
    },
    customers: customers.rows,
    contacts: contacts.rows,
    sites: sites.rows,
    machines: machines.rows,
    leads: leads.rows,
    opportunities: opportunities.rows,
    quotes: quotes.rows,
    tickets: tickets.rows,
    contracts: contracts.rows,
    activities: activities.rows,
  });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const o = ctx!.owner;
  const actor = ctx!.authUserId;
  const body = await req.json().catch(() => null);
  const op = String(body?.op ?? "");

  if (op === "create_customer") {
    const name = String(body?.name ?? "").trim();
    if (!name) return Response.json({ error: "Customer name is required." }, { status: 400 });
    const r = await q(o, `insert into customers (owner_id, name, emirate, phone, email) values ($1,$2,$3,$4,$5) returning *`, [
      o, name, body?.emirate || null, body?.phone || null, body?.email || null,
    ]);
    await auditTransition(o, "customer", String((r.rows[0] as Record<string, unknown>).id), "created", actor, null, { name }, null);
    return Response.json({ customer: r.rows[0] }, { status: 201 });
  }

  if (op === "create_contact") {
    const name = String(body?.name ?? "").trim();
    if (!body?.customerId || !name) return Response.json({ error: "Customer and contact name required." }, { status: 400 });
    const r = await q(o, `insert into customer_contacts (owner_id, customer_id, name, role, phone, email) values ($1,$2,$3,$4,$5,$6) returning *`, [
      o, body.customerId, name, body?.role || null, body?.phone || null, body?.email || null,
    ]);
    await auditTransition(o, "customer_contact", String((r.rows[0] as Record<string, unknown>).id), "created", actor, null, { name }, null);
    return Response.json({ contact: r.rows[0] }, { status: 201 });
  }

  if (op === "create_site") {
    const name = String(body?.name ?? "").trim();
    if (!body?.customerId || !name) return Response.json({ error: "Customer and site name required." }, { status: 400 });
    const r = await q(o, `insert into customer_sites (owner_id, customer_id, name, address, emirate) values ($1,$2,$3,$4,$5) returning *`, [
      o, body.customerId, name, body?.address || null, body?.emirate || null,
    ]);
    await auditTransition(o, "customer_site", String((r.rows[0] as Record<string, unknown>).id), "created", actor, null, { name }, null);
    return Response.json({ site: r.rows[0] }, { status: 201 });
  }

  if (op === "create_lead") {
    const companyName = String(body?.companyName ?? "").trim();
    if (!companyName) return Response.json({ error: "Company name is required." }, { status: 400 });
    const estFils = Math.max(0, Math.round(Number(body?.estimatedAed ?? 0) * 100));
    const r = await q(o, `insert into crm_leads (owner_id, company_name, contact_name, phone, email, emirate, source, interest, estimated_value_fils, notes)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`, [
      o, companyName, body?.contactName || null, body?.phone || null, body?.email || null,
      body?.emirate || null, body?.source || "Direct", body?.interest || null, estFils, body?.notes || null,
    ]);
    await auditTransition(o, "crm_lead", String((r.rows[0] as Record<string, unknown>).id), "created", actor, null, { companyName }, null);
    return Response.json({ lead: r.rows[0] }, { status: 201 });
  }

  if (op === "update_lead_status") {
    const status = String(body?.status ?? "");
    if (!LEAD_STATUSES.includes(status)) return Response.json({ error: "Invalid lead status." }, { status: 400 });
    if (status === "Lost" && !String(body?.lostReason ?? "").trim()) {
      return Response.json({ error: "Lost reason is required when marking a lead Lost." }, { status: 400 });
    }
    const r = await q(o, `update crm_leads set status=$1, lost_reason=coalesce($2, lost_reason), updated_at=now() where id=$3 and owner_id=$4 returning *`, [
      status, body?.lostReason || null, body.id, o,
    ]);
    if (!r.rows[0]) return Response.json({ error: "Lead not found." }, { status: 404 });
    await auditTransition(o, "crm_lead", String(body.id), `status_${status}`, actor, null, { status, lostReason: body?.lostReason ?? null }, body?.lostReason ?? null);
    return Response.json({ lead: r.rows[0] });
  }

  if (op === "convert_lead") {
    const leadId = String(body?.id ?? "");
    if (!leadId) return Response.json({ error: "Lead id required." }, { status: 400 });
    try {
      const out = await tx(o, async (client) => {
        const lr = await client.query(`select * from crm_leads where id=$1 and owner_id=$2 for update`, [leadId, o]);
        const lead = lr.rows[0] as Record<string, unknown> | undefined;
        if (!lead) throw Object.assign(new Error("Lead not found."), { status: 404 });
        if (lead.status === "Converted") throw Object.assign(new Error("Lead is already converted."), { status: 409 });

        const cr = await client.query(
          `insert into customers (owner_id, name, emirate, phone, email) values ($1,$2,$3,$4,$5) returning *`,
          [o, lead.company_name, lead.emirate, lead.phone, lead.email]
        );
        const customer = cr.rows[0] as Record<string, unknown>;

        if (lead.contact_name) {
          await client.query(
            `insert into customer_contacts (owner_id, customer_id, name, phone, email) values ($1,$2,$3,$4,$5)`,
            [o, customer.id, lead.contact_name, lead.phone, lead.email]
          );
        }

        const oppRef = refCode("OPP");
        const or = await client.query(
          `insert into crm_opportunities (owner_id, ref, title, customer_id, lead_id, deal_type, stage, value_fils, probability, notes)
           values ($1,$2,$3,$4,$5,$6,'Qualification',$7,30,$8) returning *`,
          [o, oppRef, String(lead.interest || `${lead.company_name} Opportunity`), customer.id, leadId, body?.dealType || "Service / AMC", Number(lead.estimated_value_fils ?? 0), lead.notes]
        );
        const opportunity = or.rows[0] as Record<string, unknown>;

        await client.query(
          `update crm_leads set status='Converted', converted_customer_id=$1, converted_opportunity_id=$2, updated_at=now() where id=$3 and owner_id=$4`,
          [customer.id, opportunity.id, leadId, o]
        );
        await client.query(
          `insert into crm_activities (owner_id, customer_id, lead_id, opportunity_id, kind, summary, created_by)
           values ($1,$2,$3,$4,'Note',$5,$6)`,
          [o, customer.id, leadId, opportunity.id, `Lead converted to customer & opportunity ${oppRef}`, actor]
        );
        return { customer, opportunity };
      });
      await auditTransition(o, "crm_lead", leadId, "converted", actor, null, { customerId: out.customer.id, opportunityId: out.opportunity.id }, null);
      return Response.json(out, { status: 201 });
    } catch (e: unknown) {
      const err = e as { status?: number; message?: string };
      return Response.json({ error: err.message ?? "Conversion failed." }, { status: err.status ?? 500 });
    }
  }

  if (op === "create_opportunity") {
    const title = String(body?.title ?? "").trim();
    if (!title) return Response.json({ error: "Opportunity title is required." }, { status: 400 });
    const stage = OPP_STAGES.includes(String(body?.stage)) ? String(body.stage) : "New";
    const valueFils = Math.max(0, Math.round(Number(body?.valueAed ?? 0) * 100));
    const prob = Math.min(100, Math.max(0, Number(body?.probability ?? 20)));
    const r = await q(o, `insert into crm_opportunities (owner_id, ref, title, customer_id, deal_type, stage, value_fils, probability, expected_close_date, next_action, notes)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`, [
      o, refCode("OPP"), title, body?.customerId || null, body?.dealType || "Service / AMC",
      stage, valueFils, prob, body?.expectedCloseDate || null, body?.nextAction || null, body?.notes || null,
    ]);
    await auditTransition(o, "crm_opportunity", String((r.rows[0] as Record<string, unknown>).id), "created", actor, null, { title, stage }, null);
    return Response.json({ opportunity: r.rows[0] }, { status: 201 });
  }

  if (op === "update_opportunity_stage") {
    const stage = String(body?.stage ?? "");
    if (!OPP_STAGES.includes(stage)) return Response.json({ error: "Invalid stage." }, { status: 400 });
    if (stage === "Lost" && !String(body?.lostReason ?? "").trim()) {
      return Response.json({ error: "Lost reason is required when marking a deal Lost." }, { status: 400 });
    }
    const probMap: Record<string, number> = { New: 10, Qualification: 25, "Site Visit / Demo": 45, "Proposal Sent": 65, Negotiation: 80, Won: 100, Lost: 0 };
    const r = await q(o, `update crm_opportunities set stage=$1, probability=$2, lost_reason=coalesce($3, lost_reason), updated_at=now() where id=$4 and owner_id=$5 returning *`, [
      stage, probMap[stage] ?? 50, body?.lostReason || null, body.id, o,
    ]);
    if (!r.rows[0]) return Response.json({ error: "Opportunity not found." }, { status: 404 });
    await auditTransition(o, "crm_opportunity", String(body.id), `stage_${stage}`, actor, null, { stage, lostReason: body?.lostReason ?? null }, body?.lostReason ?? null);
    return Response.json({ opportunity: r.rows[0] });
  }

  if (op === "create_quote") {
    const title = String(body?.title ?? "").trim();
    const subtotalFils = Math.max(0, Math.round(Number(body?.subtotalAed ?? 0) * 100));
    if (!title || subtotalFils <= 0) return Response.json({ error: "Title and positive subtotal required." }, { status: 400 });
    const sr = await q<{ vat_rate: string }>(o, `select vat_rate::text from tenant_settings where owner_id=$1 limit 1`, [o]);
    const vatRate = Number(sr.rows[0]?.vat_rate ?? 0);
    const vatFils = Math.round((subtotalFils * vatRate) / 100);
    const totalFils = subtotalFils + vatFils;
    const r = await q(o, `insert into crm_quotes (owner_id, quote_no, title, customer_id, opportunity_id, valid_until, subtotal_fils, vat_rate, vat_fils, total_fils, notes)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`, [
      o, refCode("QT"), title, body?.customerId || null, body?.opportunityId || null,
      body?.validUntil || null, subtotalFils, vatRate, vatFils, totalFils, body?.notes || null,
    ]);
    await auditTransition(o, "crm_quote", String((r.rows[0] as Record<string, unknown>).id), "created", actor, null, { title, totalFils, vatRate }, null);
    return Response.json({ quote: r.rows[0] }, { status: 201 });
  }

  if (op === "update_quote_status") {
    const status = String(body?.status ?? "");
    if (!QUOTE_STATUSES.includes(status)) return Response.json({ error: "Invalid quote status." }, { status: 400 });
    const approved = status === "Approved";
    const r = await q(o, `update crm_quotes set status=$1, approved_by=case when $2 then $3::uuid else approved_by end, approved_at=case when $2 then now() else approved_at end, updated_at=now() where id=$4 and owner_id=$5 returning *`, [
      status, approved, actor, body.id, o,
    ]);
    if (!r.rows[0]) return Response.json({ error: "Quote not found." }, { status: 404 });
    await auditTransition(o, "crm_quote", String(body.id), `status_${status}`, actor, null, { status }, null);
    return Response.json({ quote: r.rows[0] });
  }

  if (op === "create_ticket") {
    const subject = String(body?.subject ?? "").trim();
    if (!subject) return Response.json({ error: "Ticket subject is required." }, { status: 400 });
    const r = await q(o, `insert into crm_tickets (owner_id, ticket_no, subject, customer_id, machine_id, category, priority, description)
      values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`, [
      o, refCode("TKT"), subject, body?.customerId || null, body?.machineId || null,
      body?.category || "General", body?.priority || "normal", body?.description || null,
    ]);
    await auditTransition(o, "crm_ticket", String((r.rows[0] as Record<string, unknown>).id), "created", actor, null, { subject }, null);
    return Response.json({ ticket: r.rows[0] }, { status: 201 });
  }

  if (op === "update_ticket_status") {
    const status = String(body?.status ?? "");
    if (!TICKET_STATUSES.includes(status)) return Response.json({ error: "Invalid ticket status." }, { status: 400 });
    const r = await q(o, `update crm_tickets set status=$1, resolution=coalesce($2, resolution), updated_at=now() where id=$3 and owner_id=$4 returning *`, [
      status, body?.resolution || null, body.id, o,
    ]);
    if (!r.rows[0]) return Response.json({ error: "Ticket not found." }, { status: 404 });
    await auditTransition(o, "crm_ticket", String(body.id), `status_${status}`, actor, null, { status }, body?.resolution ?? null);
    return Response.json({ ticket: r.rows[0] });
  }

  if (op === "create_contract") {
    const title = String(body?.title ?? "").trim();
    if (!title || !body?.startDate || !body?.endDate) {
      return Response.json({ error: "Title, start date, and end date are required." }, { status: 400 });
    }
    const valueFils = Math.max(0, Math.round(Number(body?.valueAed ?? 0) * 100));
    const r = await q(o, `insert into crm_contracts (owner_id, contract_no, title, customer_id, coverage_type, start_date, end_date, value_fils, visits_per_year, exclusions)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`, [
      o, refCode("AMC"), title, body?.customerId || null, body?.coverageType || "Full AMC",
      body.startDate, body.endDate, valueFils, Number(body?.visitsPerYear ?? 4), body?.exclusions || null,
    ]);
    await auditTransition(o, "crm_contract", String((r.rows[0] as Record<string, unknown>).id), "created", actor, null, { title }, null);
    return Response.json({ contract: r.rows[0] }, { status: 201 });
  }

  if (op === "update_contract_status") {
    const status = String(body?.status ?? "");
    if (!CONTRACT_STATUSES.includes(status)) return Response.json({ error: "Invalid contract status." }, { status: 400 });
    const r = await q(o, `update crm_contracts set status=$1, updated_at=now() where id=$2 and owner_id=$3 returning *`, [
      status, body.id, o,
    ]);
    if (!r.rows[0]) return Response.json({ error: "Contract not found." }, { status: 404 });
    await auditTransition(o, "crm_contract", String(body.id), `status_${status}`, actor, null, { status }, null);
    return Response.json({ contract: r.rows[0] });
  }

  if (op === "create_activity") {
    const summary = String(body?.summary ?? "").trim();
    if (!summary) return Response.json({ error: "Activity summary is required." }, { status: 400 });
    const r = await q(o, `insert into crm_activities (owner_id, customer_id, lead_id, opportunity_id, kind, summary, details, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`, [
      o, body?.customerId || null, body?.leadId || null, body?.opportunityId || null,
      body?.kind || "Note", summary, body?.details || null, actor,
    ]);
    await auditTransition(o, "crm_activity", String((r.rows[0] as Record<string, unknown>).id), "logged", actor, null, { summary, kind: body?.kind ?? "Note" }, null);
    return Response.json({ activity: r.rows[0] }, { status: 201 });
  }

  return Response.json({ error: "Unknown CRM operation." }, { status: 400 });
}
