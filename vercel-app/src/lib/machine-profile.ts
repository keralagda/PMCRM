import { q } from "@/lib/db";
import { qrPayload, parseQrCode } from "@/lib/qr";

/**
 * Machine Service Control Card data (V design).
 * Read-only. Owner-scoped. No price or cost fields are selected:
 * kit parts use the public catalog view / kit_items only.
 */
export type KitItemView = { sku: string; name: string | null; qty: number; alternative_sku: string | null };
export type MachineKit = {
  id: string;
  name: string;
  interval_hours: number;
  version: number;
  notes: string | null;
  items: KitItemView[];
};
export type MeterReadingView = { meter: number; recorded_at: string };
export type MachineProfile = {
  machine: {
    id: string;
    name: string;
    serial: string;
    make: string | null;
    model: string | null;
    year: number | null;
    engine_model: string | null;
    coverage_badge: string;
    status: string;
    next_service_at: string | null;
    customer_name: string | null;
    emirate: string | null;
    phone: string | null;
  };
  latestMeter: { meter: number; recorded_at: string | null; source: "reading" | "machine" };
  meterHistory: MeterReadingView[];
  kits: MachineKit[];
  qrPayload: string;
};

type MachineRow = {
  id: string;
  name: string;
  serial: string;
  make: string | null;
  model: string | null;
  year: number | null;
  engine_model: string | null;
  coverage_badge: string;
  status: string;
  next_service_at: Date | string | null;
  meter: string | number;
  customer_name: string | null;
  emirate: string | null;
  phone: string | null;
};

function iso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

async function buildProfile(owner: string, m: MachineRow): Promise<MachineProfile> {
  const [readings, kitRows] = await Promise.all([
    q<{ meter: string | number; recorded_at: Date | string }>(
      owner,
      `select meter, recorded_at from meter_readings
       where owner_id=$1 and machine_id=$2 order by recorded_at desc limit 10`,
      [owner, m.id]
    ),
    q<{
      kit_id: string;
      kit_name: string;
      interval_hours: number;
      version: number;
      notes: string | null;
      sku: string | null;
      qty: string | number | null;
      alternative_sku: string | null;
      part_name: string | null;
    }>(
      owner,
      // Kit linked to this machine through its service plan. No cost fields.
      `select k.id as kit_id, k.name as kit_name, k.interval_hours, k.version, k.notes,
              i.sku, i.qty, i.alternative_sku, p.name as part_name
       from service_plans sp
       join maintenance_kits k on k.id=sp.kit_id and k.owner_id=sp.owner_id
       left join kit_items i on i.kit_id=k.id and i.owner_id=k.owner_id
       left join parts_catalog_public p on p.owner_id=i.owner_id and p.sku=i.sku
       where sp.owner_id=$1 and sp.machine_id=$2
       order by k.interval_hours, k.name, i.sku`,
      [owner, m.id]
    ),
  ]);

  const meterHistory: MeterReadingView[] = readings.rows.map((r) => ({
    meter: Number(r.meter),
    recorded_at: iso(r.recorded_at) ?? "",
  }));
  const latest = meterHistory[0];
  const latestMeter = latest
    ? { meter: latest.meter, recorded_at: latest.recorded_at, source: "reading" as const }
    : { meter: Number(m.meter ?? 0), recorded_at: null, source: "machine" as const };

  const kits = new Map<string, MachineKit>();
  for (const r of kitRows.rows) {
    let kit = kits.get(r.kit_id);
    if (!kit) {
      kit = {
        id: r.kit_id,
        name: r.kit_name,
        interval_hours: Number(r.interval_hours),
        version: Number(r.version),
        notes: r.notes,
        items: [],
      };
      kits.set(r.kit_id, kit);
    }
    if (r.sku && !kit.items.some((x) => x.sku === r.sku)) {
      kit.items.push({
        sku: r.sku,
        name: r.part_name,
        qty: Number(r.qty ?? 0),
        alternative_sku: r.alternative_sku,
      });
    }
  }

  return {
    machine: {
      id: m.id,
      name: m.name,
      serial: m.serial,
      make: m.make,
      model: m.model,
      year: m.year,
      engine_model: m.engine_model,
      coverage_badge: m.coverage_badge ?? "Unknown",
      status: m.status,
      next_service_at: iso(m.next_service_at),
      customer_name: m.customer_name,
      emirate: m.emirate,
      phone: m.phone,
    },
    latestMeter,
    meterHistory,
    kits: [...kits.values()],
    qrPayload: qrPayload(m.serial),
  };
}

const MACHINE_SELECT = `select m.id, m.name, m.serial, m.make, m.model, m.year, m.engine_model,
    m.coverage_badge, m.status, m.next_service_at, m.meter,
    c.name as customer_name, c.emirate, c.phone
  from machines m left join customers c on c.id=m.customer_id and c.owner_id=m.owner_id`;

/** Admin: full profile for any machine of this owner. */
export async function getMachineProfile(owner: string, machineId: string): Promise<MachineProfile | null> {
  const r = await q<MachineRow>(owner, `${MACHINE_SELECT} where m.owner_id=$1 and m.id=$2 limit 1`, [owner, machineId]);
  const m = r.rows[0];
  if (!m) return null;
  return buildProfile(owner, m);
}

export type StaffMachineLookup =
  | { status: "ok"; profile: MachineProfile; jobs: { id: string; ref: string; title: string; visit_state: string; priority: string }[] }
  | { status: "not_found" }
  | { status: "not_assigned" };

/** Staff: QR lookup. Only machines on a job assigned to this staff member. */
export async function lookupMachineForStaff(owner: string, staffId: string | null, code: string): Promise<StaffMachineLookup> {
  const serial = parseQrCode(code);
  if (!serial) return { status: "not_found" };
  const r = await q<MachineRow>(owner, `${MACHINE_SELECT} where m.owner_id=$1 and upper(m.serial)=upper($2) limit 1`, [owner, serial]);
  const m = r.rows[0];
  if (!m) return { status: "not_found" };
  if (!staffId) return { status: "not_assigned" };
  const jobs = await q<{ id: string; ref: string; title: string; visit_state: string; priority: string }>(
    owner,
    `select w.id, w.ref, w.title, w.visit_state, w.priority
     from work_orders w
     join job_assignments a on a.work_order_id=w.id and a.owner_id=w.owner_id
     where w.owner_id=$1 and w.machine_id=$2 and a.staff_id=$3
     order by w.created_at desc`,
    [owner, m.id, staffId]
  );
  if (jobs.rows.length === 0) return { status: "not_assigned" };
  const profile = await buildProfile(owner, m);
  return { status: "ok", profile, jobs: jobs.rows };
}
