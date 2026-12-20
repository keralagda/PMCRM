import { q } from "@/lib/db";
import { moneyAed } from "@/lib/format";

/**
 * Read-only admin module queries (V design).
 * Every query filters by owner_id = $1 so RLS also applies.
 * No writes happen here. Field roles are blocked before this module is called.
 */
export type ModuleKey =
  | "crm"
  | "machines"
  | "jobs"
  | "dispatch"
  | "inventory"
  | "dms"
  | "accounting"
  | "hrms"
  | "overtime"
  | "referrals";

export type ColKind = "text" | "money" | "time" | "date" | "number" | "percent" | "bool";
export type Column = { key: string; label: string; kind?: ColKind; wrap?: boolean; linkBase?: string };
export type TableBlock = {
  title: string;
  columns: Column[];
  rows: Record<string, unknown>[];
  empty: string;
};
export type Stat = { label: string; value: string };
export type ModuleData = {
  title: string;
  subtitle: string;
  stats: Stat[];
  tables: TableBlock[];
};

const MODULE_KEYS: ModuleKey[] = [
  "crm",
  "machines",
  "jobs",
  "dispatch",
  "inventory",
  "dms",
  "accounting",
  "hrms",
  "overtime",
  "referrals",
];

export function isModuleKey(value: string): value is ModuleKey {
  return (MODULE_KEYS as string[]).includes(value);
}

async function rows(owner: string, sql: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
  const r = await q(owner, sql, params);
  return r.rows as Record<string, unknown>[];
}

function sumFils(list: Record<string, unknown>[], key: string): string {
  return moneyAed(list.reduce((s, r) => s + Number(r[key] ?? 0), 0));
}

export async function getAdminModuleData(module: ModuleKey, owner: string): Promise<ModuleData> {
  switch (module) {
    case "crm": {
      const [customers, contacts, sites] = await Promise.all([
        rows(
          owner,
          `select c.name, c.emirate, c.phone, c.email,
            (select count(*)::int from customer_contacts cc where cc.owner_id=$1 and cc.customer_id=c.id) as contacts,
            (select count(*)::int from customer_sites s where s.owner_id=$1 and s.customer_id=c.id) as sites,
            (select count(*)::int from machines m where m.owner_id=$1 and m.customer_id=c.id) as machines,
            (select count(*)::int from work_orders w where w.owner_id=$1 and w.customer_id=c.id) as jobs,
            c.created_at
          from customers c where c.owner_id=$1 order by c.name`,
          [owner]
        ),
        rows(
          owner,
          `select c.name as customer, cc.name, cc.role, cc.phone, cc.email
           from customer_contacts cc join customers c on c.id=cc.customer_id
           where cc.owner_id=$1 order by c.name, cc.name`,
          [owner]
        ),
        rows(
          owner,
          `select c.name as customer, s.name as site, s.address, s.emirate
           from customer_sites s join customers c on c.id=s.customer_id
           where s.owner_id=$1 order by c.name, s.name`,
          [owner]
        ),
      ]);
      return {
        title: "CRM & Customer 360",
        subtitle: "Live customers, contacts and sites. Read-only.",
        stats: [
          { label: "Customers", value: String(customers.length) },
          { label: "Contacts", value: String(contacts.length) },
          { label: "Sites", value: String(sites.length) },
        ],
        tables: [
          {
            title: "Customers",
            empty: "No customers yet.",
            columns: [
              { key: "name", label: "Customer" },
              { key: "emirate", label: "Emirate" },
              { key: "phone", label: "Phone" },
              { key: "email", label: "Email" },
              { key: "contacts", label: "Contacts", kind: "number" },
              { key: "sites", label: "Sites", kind: "number" },
              { key: "machines", label: "Machines", kind: "number" },
              { key: "jobs", label: "Jobs", kind: "number" },
              { key: "created_at", label: "Created", kind: "time" },
            ],
            rows: customers,
          },
          {
            title: "Contacts",
            empty: "No contacts yet.",
            columns: [
              { key: "customer", label: "Customer" },
              { key: "name", label: "Contact" },
              { key: "role", label: "Role" },
              { key: "phone", label: "Phone" },
              { key: "email", label: "Email" },
            ],
            rows: contacts,
          },
          {
            title: "Sites",
            empty: "No sites yet.",
            columns: [
              { key: "customer", label: "Customer" },
              { key: "site", label: "Site" },
              { key: "address", label: "Address", wrap: true },
              { key: "emirate", label: "Emirate" },
            ],
            rows: sites,
          },
        ],
      };
    }

    case "machines": {
      const [machines, readings] = await Promise.all([
        rows(
          owner,
          `select m.id, m.name, m.serial, m.make, m.model, m.year, m.meter, m.status, m.coverage_badge,
            c.name as customer, m.next_service_at
           from machines m left join customers c on c.id=m.customer_id
           where m.owner_id=$1 order by m.name`,
          [owner]
        ),
        rows(
          owner,
          `select m.name as machine, m.serial, mr.meter, mr.recorded_at
           from meter_readings mr join machines m on m.id=mr.machine_id
           where mr.owner_id=$1 order by mr.recorded_at desc limit 25`,
          [owner]
        ),
      ]);
      const active = machines.filter((m) => m.status === "active").length;
      const due = machines.filter((m) => m.next_service_at instanceof Date && m.next_service_at.getTime() < Date.now()).length;
      return {
        title: "Customer Machines & PM",
        subtitle: "Live machine register and recent meter readings. Read-only.",
        stats: [
          { label: "Machines", value: String(machines.length) },
          { label: "Active", value: String(active) },
          { label: "PM overdue", value: String(due) },
        ],
        tables: [
          {
            title: "Machines",
            empty: "No machines yet.",
            columns: [
              { key: "name", label: "Machine", linkBase: "/admin/machines" },
              { key: "serial", label: "Serial" },
              { key: "customer", label: "Customer" },
              { key: "make", label: "Make" },
              { key: "model", label: "Model" },
              { key: "year", label: "Year" },
              { key: "meter", label: "Meter", kind: "number" },
              { key: "status", label: "Status" },
              { key: "coverage_badge", label: "Coverage" },
              { key: "next_service_at", label: "Next service", kind: "time" },
            ],
            rows: machines,
          },
          {
            title: "Recent Meter Readings",
            empty: "No meter readings yet.",
            columns: [
              { key: "machine", label: "Machine" },
              { key: "serial", label: "Serial" },
              { key: "meter", label: "Meter", kind: "number" },
              { key: "recorded_at", label: "Recorded", kind: "time" },
            ],
            rows: readings,
          },
        ],
      };
    }

    case "jobs": {
      const jobs = await rows(
        owner,
        `select w.ref, w.title, c.name as customer, m.name as machine,
          coalesce(sp.name, sp2.name) as assignee,
          w.visit_state, w.priority, w.step, w.safety_hold, w.blocked_reason, w.due_at, w.created_at
         from work_orders w
         left join customers c on c.id=w.customer_id
         left join machines m on m.id=w.machine_id
         left join staff_profiles sp on sp.id=w.assigned_to
         left join staff_profiles sp2 on sp2.auth_user_id=w.assigned_to
         where w.owner_id=$1 order by w.created_at desc`,
        [owner]
      );
      const closed = jobs.filter((j) => j.visit_state === "APPROVED" || j.visit_state === "RETURNED").length;
      const blocked = jobs.filter((j) => j.visit_state === "BLOCKED" || j.visit_state === "ESCALATION_REQUESTED").length;
      const hold = jobs.filter((j) => j.safety_hold === true).length;
      return {
        title: "Service Desk & Jobs",
        subtitle: "Live work orders with state, priority and safety hold. Read-only.",
        stats: [
          { label: "Total jobs", value: String(jobs.length) },
          { label: "Open", value: String(jobs.length - closed) },
          { label: "Blocked / escalated", value: String(blocked) },
          { label: "Safety holds", value: String(hold) },
        ],
        tables: [
          {
            title: "Work Orders",
            empty: "No work orders yet.",
            columns: [
              { key: "ref", label: "Job #" },
              { key: "title", label: "Title", wrap: true },
              { key: "customer", label: "Customer" },
              { key: "machine", label: "Machine" },
              { key: "assignee", label: "Assignee" },
              { key: "visit_state", label: "State" },
              { key: "priority", label: "Priority" },
              { key: "step", label: "Step", kind: "number" },
              { key: "safety_hold", label: "Safety hold", kind: "bool" },
              { key: "blocked_reason", label: "Blocked reason", wrap: true },
              { key: "due_at", label: "Due", kind: "time" },
            ],
            rows: jobs,
          },
        ],
      };
    }

    case "dispatch": {
      const [escalations, assignments] = await Promise.all([
        rows(
          owner,
          `select w.ref as job_ref, w.title as job_title, w.visit_state, e.blocker_category, e.urgency,
            e.status, e.assigned_to_name, e.created_at
           from escalations e join work_orders w on w.id=e.work_order_id
           where e.owner_id=$1 order by e.created_at desc`,
          [owner]
        ),
        rows(
          owner,
          `select w.ref as job_ref, w.title as job_title, sp.name as staff, ja.role_on_job,
            w.visit_state, w.priority, w.due_at, ja.created_at
           from job_assignments ja
           join work_orders w on w.id=ja.work_order_id
           join staff_profiles sp on sp.id=ja.staff_id
           where ja.owner_id=$1 order by ja.created_at desc`,
          [owner]
        ),
      ]);
      const openEsc = escalations.filter((e) => e.status === "requested").length;
      return {
        title: "Field Dispatch & Escalations",
        subtitle: "Live job assignments and escalation requests. Read-only.",
        stats: [
          { label: "Job assignments", value: String(assignments.length) },
          { label: "Escalations", value: String(escalations.length) },
          { label: "Open escalations", value: String(openEsc) },
        ],
        tables: [
          {
            title: "Escalations",
            empty: "No escalations yet.",
            columns: [
              { key: "job_ref", label: "Job #" },
              { key: "job_title", label: "Title", wrap: true },
              { key: "blocker_category", label: "Blocker" },
              { key: "urgency", label: "Urgency" },
              { key: "status", label: "Status" },
              { key: "assigned_to_name", label: "Assigned to" },
              { key: "visit_state", label: "Job state" },
              { key: "created_at", label: "Requested", kind: "time" },
            ],
            rows: escalations,
          },
          {
            title: "Job Assignments",
            empty: "No job assignments yet.",
            columns: [
              { key: "job_ref", label: "Job #" },
              { key: "job_title", label: "Title", wrap: true },
              { key: "staff", label: "Staff" },
              { key: "role_on_job", label: "Role on job" },
              { key: "visit_state", label: "Job state" },
              { key: "priority", label: "Priority" },
              { key: "due_at", label: "Due", kind: "time" },
            ],
            rows: assignments,
          },
        ],
      };
    }

    case "inventory": {
      const [products, requests, usage] = await Promise.all([
        rows(
          owner,
          `select sku, name, unit, stock, reorder_at, cost_fils,
            case when stock <= reorder_at then 'Low stock' else 'OK' end as stock_status
           from products where owner_id=$1 order by name`,
          [owner]
        ),
        rows(
          owner,
          `select w.ref as job_ref, pr.sku, pr.qty, pr.urgency, pr.status, pr.created_at
           from parts_requests pr left join work_orders w on w.id=pr.work_order_id
           where pr.owner_id=$1 order by pr.created_at desc`,
          [owner]
        ),
        rows(
          owner,
          `select w.ref as job_ref, pu.sku, pu.qty, pu.kind, sp.name as staff, pu.at
           from parts_usage pu
           left join work_orders w on w.id=pu.work_order_id
           left join staff_profiles sp on sp.id=pu.staff_id
           where pu.owner_id=$1 order by pu.at desc`,
          [owner]
        ),
      ]);
      const low = products.filter((p) => p.stock_status === "Low stock").length;
      const openReq = requests.filter((r) => r.status === "Requested").length;
      return {
        title: "Inventory & Procurement",
        subtitle: "Live stock, part requests and parts usage. Read-only.",
        stats: [
          { label: "Products", value: String(products.length) },
          { label: "Low stock", value: String(low) },
          { label: "Open part requests", value: String(openReq) },
        ],
        tables: [
          {
            title: "Products",
            empty: "No products yet.",
            columns: [
              { key: "sku", label: "SKU" },
              { key: "name", label: "Product" },
              { key: "unit", label: "Unit" },
              { key: "stock", label: "Stock", kind: "number" },
              { key: "reorder_at", label: "Reorder at", kind: "number" },
              { key: "stock_status", label: "Stock status" },
              { key: "cost_fils", label: "Cost", kind: "money" },
            ],
            rows: products,
          },
          {
            title: "Part Requests",
            empty: "No part requests yet.",
            columns: [
              { key: "job_ref", label: "Job #" },
              { key: "sku", label: "SKU" },
              { key: "qty", label: "Qty", kind: "number" },
              { key: "urgency", label: "Urgency" },
              { key: "status", label: "Status" },
              { key: "created_at", label: "Requested", kind: "time" },
            ],
            rows: requests,
          },
          {
            title: "Parts Usage",
            empty: "No parts usage yet.",
            columns: [
              { key: "job_ref", label: "Job #" },
              { key: "sku", label: "SKU" },
              { key: "qty", label: "Qty", kind: "number" },
              { key: "kind", label: "Kind" },
              { key: "staff", label: "Staff" },
              { key: "at", label: "Recorded", kind: "time" },
            ],
            rows: usage,
          },
        ],
      };
    }

    case "dms": {
      const [documents, files, reports, signatures] = await Promise.all([
        rows(
          owner,
          `select title, entity_type, entity_id, lifecycle_state, version, updated_at
           from documents where owner_id=$1 order by updated_at desc`,
          [owner]
        ),
        rows(
          owner,
          `select name, bucket, mime, size_bytes, entity_type, created_at
           from files where owner_id=$1 order by created_at desc`,
          [owner]
        ),
        rows(
          owner,
          `select w.ref as job_ref, cr.summary, cr.test_results, cr.meter, cr.status, cr.created_at
           from completion_reports cr left join work_orders w on w.id=cr.work_order_id
           where cr.owner_id=$1 order by cr.created_at desc`,
          [owner]
        ),
        rows(
          owner,
          `select w.ref as job_ref, s.kind, s.signer_name, s.designation, s.acknowledged, s.at
           from signatures s left join work_orders w on w.id=s.work_order_id
           where s.owner_id=$1 order by s.at desc`,
          [owner]
        ),
      ]);
      return {
        title: "Advanced DMS & Proposal Studio",
        subtitle: "Live documents, files, completion reports and signatures. Read-only.",
        stats: [
          { label: "Documents", value: String(documents.length) },
          { label: "Files", value: String(files.length) },
          { label: "Completion reports", value: String(reports.length) },
          { label: "Signatures", value: String(signatures.length) },
        ],
        tables: [
          {
            title: "Documents",
            empty: "No documents yet.",
            columns: [
              { key: "title", label: "Title", wrap: true },
              { key: "entity_type", label: "Entity" },
              { key: "entity_id", label: "Entity ID" },
              { key: "lifecycle_state", label: "State" },
              { key: "version", label: "Version", kind: "number" },
              { key: "updated_at", label: "Updated", kind: "time" },
            ],
            rows: documents,
          },
          {
            title: "Files",
            empty: "No files yet.",
            columns: [
              { key: "name", label: "Name", wrap: true },
              { key: "bucket", label: "Bucket" },
              { key: "mime", label: "Type" },
              { key: "size_bytes", label: "Size (bytes)", kind: "number" },
              { key: "entity_type", label: "Entity" },
              { key: "created_at", label: "Uploaded", kind: "time" },
            ],
            rows: files,
          },
          {
            title: "Completion Reports",
            empty: "No completion reports yet.",
            columns: [
              { key: "job_ref", label: "Job #" },
              { key: "summary", label: "Summary", wrap: true },
              { key: "test_results", label: "Test results", wrap: true },
              { key: "meter", label: "Meter", kind: "number" },
              { key: "status", label: "Status" },
              { key: "created_at", label: "Submitted", kind: "time" },
            ],
            rows: reports,
          },
          {
            title: "Signatures",
            empty: "No signatures yet.",
            columns: [
              { key: "job_ref", label: "Job #" },
              { key: "kind", label: "Kind" },
              { key: "signer_name", label: "Signer" },
              { key: "designation", label: "Designation" },
              { key: "acknowledged", label: "Acknowledged", kind: "bool" },
              { key: "at", label: "Signed", kind: "time" },
            ],
            rows: signatures,
          },
        ],
      };
    }

    case "accounting": {
      const [expenses, purchaseOrders, approvals, accounts, totals] = await Promise.all([
        rows(
          owner,
          `select e.category, e.amount_fils, e.merchant, e.expense_date::text as expense_date, e.status,
            sp.name as staff, w.ref as job_ref, e.created_at
           from expenses e
           left join staff_profiles sp on sp.id=e.staff_id
           left join work_orders w on w.id=e.job_id
           where e.owner_id=$1 order by e.created_at desc`,
          [owner]
        ),
        rows(
          owner,
          `select ref, supplier, total_fils, status, created_at
           from purchase_orders where owner_id=$1 order by created_at desc`,
          [owner]
        ),
        rows(
          owner,
          `select kind, entity_ref, requested_by_name, amount_fils, status, reason, created_at
           from approvals where owner_id=$1 order by created_at desc limit 30`,
          [owner]
        ),
        rows(owner, `select code, name, account_type from chart_of_accounts where owner_id=$1 order by code`, [owner]),
        rows(
          owner,
          `select
            (select coalesce(sum(amount_fils),0)::text from expenses where owner_id=$1) as expense_total,
            (select coalesce(sum(total_fils),0)::text from purchase_orders where owner_id=$1) as po_total,
            (select count(*)::int from approvals where owner_id=$1 and status='Pending') as pending_approvals`,
          [owner]
        ),
      ]);
      const t = totals[0] ?? {};
      return {
        title: "Accounting & Profitability",
        subtitle: "Live expenses, purchase orders, approvals and chart of accounts. Read-only.",
        stats: [
          { label: "Expenses total", value: moneyAed(Number(t.expense_total ?? 0)) },
          { label: "PO commitments", value: moneyAed(Number(t.po_total ?? 0)) },
          { label: "Pending approvals", value: String(Number(t.pending_approvals ?? 0)) },
        ],
        tables: [
          {
            title: "Expenses",
            empty: "No expenses yet.",
            columns: [
              { key: "category", label: "Category" },
              { key: "amount_fils", label: "Amount", kind: "money" },
              { key: "merchant", label: "Merchant" },
              { key: "expense_date", label: "Date", kind: "date" },
              { key: "status", label: "Status" },
              { key: "staff", label: "Staff" },
              { key: "job_ref", label: "Job #" },
              { key: "created_at", label: "Created", kind: "time" },
            ],
            rows: expenses,
          },
          {
            title: "Purchase Orders",
            empty: "No purchase orders yet.",
            columns: [
              { key: "ref", label: "PO #" },
              { key: "supplier", label: "Supplier" },
              { key: "total_fils", label: "Total", kind: "money" },
              { key: "status", label: "Status" },
              { key: "created_at", label: "Created", kind: "time" },
            ],
            rows: purchaseOrders,
          },
          {
            title: "Approvals",
            empty: "No approvals yet.",
            columns: [
              { key: "kind", label: "Kind" },
              { key: "entity_ref", label: "Reference" },
              { key: "requested_by_name", label: "Requested by" },
              { key: "amount_fils", label: "Amount", kind: "money" },
              { key: "status", label: "Status" },
              { key: "reason", label: "Reason", wrap: true },
              { key: "created_at", label: "Created", kind: "time" },
            ],
            rows: approvals,
          },
          {
            title: "Chart of Accounts",
            empty: "No accounts yet.",
            columns: [
              { key: "code", label: "Code" },
              { key: "name", label: "Account" },
              { key: "account_type", label: "Type" },
            ],
            rows: accounts,
          },
        ],
      };
    }

    case "hrms": {
      const [staff, punches, leave] = await Promise.all([
        rows(
          owner,
          `select name, employee_no, role, team, shift_name, status, phone, leave_balance, created_at
           from staff_profiles where owner_id=$1 order by name`,
          [owner]
        ),
        rows(
          owner,
          `select sp.name as staff, ap.kind, ap.status, ap.exception_reason, ap.at
           from attendance_punches ap join staff_profiles sp on sp.id=ap.staff_id
           where ap.owner_id=$1 order by ap.at desc limit 50`,
          [owner]
        ),
        rows(
          owner,
          `select sp.name as staff, lr.from_date::text as from_date, lr.to_date::text as to_date,
            lr.reason, lr.status, lr.created_at
           from leave_requests lr join staff_profiles sp on sp.id=lr.staff_id
           where lr.owner_id=$1 order by lr.created_at desc`,
          [owner]
        ),
      ]);
      const active = staff.filter((s) => s.status === "active").length;
      const pendingLeave = leave.filter((l) => l.status === "Pending").length;
      return {
        title: "HRMS & Attendance",
        subtitle: "Live staff profiles, attendance punches and leave requests. Read-only.",
        stats: [
          { label: "Staff", value: String(staff.length) },
          { label: "Active", value: String(active) },
          { label: "Pending leave", value: String(pendingLeave) },
        ],
        tables: [
          {
            title: "Staff",
            empty: "No staff yet.",
            columns: [
              { key: "name", label: "Name" },
              { key: "employee_no", label: "Employee #" },
              { key: "role", label: "Role" },
              { key: "team", label: "Team" },
              { key: "shift_name", label: "Shift" },
              { key: "status", label: "Status" },
              { key: "phone", label: "Phone" },
              { key: "leave_balance", label: "Leave balance", kind: "number" },
              { key: "created_at", label: "Added", kind: "time" },
            ],
            rows: staff,
          },
          {
            title: "Recent Attendance Punches",
            empty: "No attendance punches yet.",
            columns: [
              { key: "staff", label: "Staff" },
              { key: "kind", label: "Punch" },
              { key: "status", label: "Status" },
              { key: "exception_reason", label: "Exception" },
              { key: "at", label: "Time", kind: "time" },
            ],
            rows: punches,
          },
          {
            title: "Leave Requests",
            empty: "No leave requests yet.",
            columns: [
              { key: "staff", label: "Staff" },
              { key: "from_date", label: "From", kind: "date" },
              { key: "to_date", label: "To", kind: "date" },
              { key: "reason", label: "Reason", wrap: true },
              { key: "status", label: "Status" },
              { key: "created_at", label: "Requested", kind: "time" },
            ],
            rows: leave,
          },
        ],
      };
    }

    case "overtime": {
      const [requests, approvals] = await Promise.all([
        rows(
          owner,
          `select sp.name as staff, w.ref as job_ref, o.date::text as date, o.start_at, o.end_at,
            round(extract(epoch from (o.end_at - o.start_at))/3600.0, 2) as hours,
            o.justification, o.status, o.created_at
           from overtime_requests o
           join staff_profiles sp on sp.id=o.staff_id
           left join work_orders w on w.id=o.job_id
           where o.owner_id=$1 order by o.date desc, o.start_at desc`,
          [owner]
        ),
        rows(
          owner,
          `select entity_ref, requested_by_name, amount_fils, status, reason, created_at
           from approvals where owner_id=$1 and kind='Overtime' order by created_at desc`,
          [owner]
        ),
      ]);
      const submitted = requests.filter((r) => r.status === "Submitted").length;
      const totalHours = requests.reduce((s, r) => s + Number(r.hours ?? 0), 0);
      return {
        title: "Overtime Management",
        subtitle: "Live overtime requests and overtime approvals. Read-only.",
        stats: [
          { label: "Requests", value: String(requests.length) },
          { label: "Submitted", value: String(submitted) },
          { label: "Total hours", value: String(Math.round(totalHours * 100) / 100) },
        ],
        tables: [
          {
            title: "Overtime Requests",
            empty: "No overtime requests yet.",
            columns: [
              { key: "staff", label: "Staff" },
              { key: "job_ref", label: "Job #" },
              { key: "date", label: "Date", kind: "date" },
              { key: "start_at", label: "Start", kind: "time" },
              { key: "end_at", label: "End", kind: "time" },
              { key: "hours", label: "Hours", kind: "number" },
              { key: "justification", label: "Justification", wrap: true },
              { key: "status", label: "Status" },
            ],
            rows: requests,
          },
          {
            title: "Overtime Approvals",
            empty: "No overtime approvals yet.",
            columns: [
              { key: "entity_ref", label: "Reference" },
              { key: "requested_by_name", label: "Requested by" },
              { key: "amount_fils", label: "Amount", kind: "money" },
              { key: "status", label: "Status" },
              { key: "reason", label: "Reason", wrap: true },
              { key: "created_at", label: "Created", kind: "time" },
            ],
            rows: approvals,
          },
        ],
      };
    }

    case "referrals": {
      const [referrals, rewards] = await Promise.all([
        rows(
          owner,
          `select r.company_name, r.contact_person, r.contact_phone, r.contact_email, r.interest,
            r.stage, r.threshold_progress_percent, sp.name as referring_staff, r.created_at
           from referrals r join staff_profiles sp on sp.id=r.referring_staff_id
           where r.owner_id=$1 order by r.created_at desc`,
          [owner]
        ),
        rows(
          owner,
          `select sp.name as staff, r.company_name as referral, rr.amount_fils, rr.status,
            rr.override_policy, rr.settlement_ref, rr.decision_reason, rr.reversal_reason, rr.created_at
           from referral_rewards rr
           join staff_profiles sp on sp.id=rr.staff_id
           left join referrals r on r.id=rr.referral_id
           where rr.owner_id=$1 order by rr.created_at desc`,
          [owner]
        ),
      ]);
      const qualified = referrals.filter((r) => r.stage === "Threshold Qualified" || r.stage === "Reward Approved" || r.stage === "Paid").length;
      return {
        title: "Referrals & Rewards",
        subtitle: "Live staff referrals and reward records. Read-only.",
        stats: [
          { label: "Referrals", value: String(referrals.length) },
          { label: "Qualified", value: String(qualified) },
          { label: "Reward total", value: sumFils(rewards, "amount_fils") },
        ],
        tables: [
          {
            title: "Referrals",
            empty: "No referrals yet.",
            columns: [
              { key: "company_name", label: "Company", wrap: true },
              { key: "contact_person", label: "Contact" },
              { key: "contact_phone", label: "Phone" },
              { key: "contact_email", label: "Email" },
              { key: "referring_staff", label: "Referred by" },
              { key: "stage", label: "Stage" },
              { key: "threshold_progress_percent", label: "Threshold progress", kind: "percent" },
              { key: "created_at", label: "Submitted", kind: "time" },
            ],
            rows: referrals,
          },
          {
            title: "Referral Rewards",
            empty: "No referral rewards yet.",
            columns: [
              { key: "staff", label: "Staff" },
              { key: "referral", label: "Referral", wrap: true },
              { key: "amount_fils", label: "Amount", kind: "money" },
              { key: "status", label: "Status" },
              { key: "settlement_ref", label: "Settlement ref" },
              { key: "decision_reason", label: "Decision reason", wrap: true },
              { key: "reversal_reason", label: "Reversal reason", wrap: true },
              { key: "override_policy", label: "Override policy", kind: "bool" },
              { key: "created_at", label: "Created", kind: "time" },
            ],
            rows: rewards,
          },
        ],
      };
    }
  }
}
