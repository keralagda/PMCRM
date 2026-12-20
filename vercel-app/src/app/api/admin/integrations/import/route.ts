import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";

export const dynamic = "force-dynamic";

type Row = Record<string, string>;

function parseCsv(text: string): { headers: string[]; rows: Row[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 0) return { headers: [], rows: [] };
  const split = (line: string): string[] => {
    const out: string[] = []; let cur = ""; let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
      else if (ch === "," && !inQ) { out.push(cur); cur = ""; }
      else cur += ch;
    }
    out.push(cur); return out;
  };
  const headers = split(lines[0]).map((h) => h.trim().toLowerCase());
  const rows = lines.slice(1).map((l) => { const cells = split(l); const r: Row = {}; headers.forEach((h, i) => { r[h] = (cells[i] ?? "").trim(); }); return r; });
  return { headers, rows };
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  const op = String(body?.op ?? "");
  const csv = String(body?.csv ?? "");
  const mapping = (body?.mapping ?? {}) as Record<string, string>;

  if (op === "dry_run") {
    const { headers, rows } = parseCsv(csv);
    const errors: string[] = [];
    const dupes: string[] = [];
    const valid: Row[] = [];
    const seen = new Set<string>();
    for (const [i, r] of rows.entries()) {
      const name = mapping.name ? r[mapping.name] : "";
      const serial = mapping.serial ? r[mapping.serial] : "";
      if (!name && !serial) { errors.push(`Row ${i + 2}: empty name and serial.`); continue; }
      if (serial) {
        if (seen.has(serial.toLowerCase())) { dupes.push(`Row ${i + 2}: duplicate serial ${serial}.`); continue; }
        const ex = await q(ctx!.owner, "select 1 from machines where owner_id=$1 and lower(serial)=lower($2) limit 1", [ctx!.owner, serial]);
        if (ex.rows[0]) { dupes.push(`Row ${i + 2}: serial ${serial} already exists.`); continue; }
        seen.add(serial.toLowerCase());
      }
      valid.push(r);
    }
    const s = await q(ctx!.owner, "insert into import_sessions (owner_id, file_name, mapping, status, row_count, error_report) values ($1,$2,$3::jsonb,'Dry Run',$4,$5::jsonb) returning *",
      [ctx!.owner, body.fileName ?? "import.csv", JSON.stringify(mapping), rows.length, JSON.stringify([...errors, ...dupes])]);
    return Response.json({ session: s.rows[0], headers, preview: rows.slice(0, 5), validCount: valid.length, errors, duplicates: dupes }, { status: 201 });
  }

  if (op === "execute") {
    const sessRow = await q(ctx!.owner, "select * from import_sessions where id=$1 and owner_id=$2", [body.sessionId, ctx!.owner]);
    if (!sessRow.rows[0]) return Response.json({ error: "Dry-run session not found." }, { status: 404 });
    const { rows } = parseCsv(csv);
    const inserted: { type: string; id: string; key: string }[] = [];
    for (const r of rows) {
      const name = mapping.name ? r[mapping.name] : "";
      const serial = mapping.serial ? r[mapping.serial] : "";
      const customer = mapping.customer ? r[mapping.customer] : "";
      if (!name && !serial) continue;
      let custId: string | null = null;
      if (customer) {
        const ex = await q<{ id: string }>(ctx!.owner, "select id from customers where owner_id=$1 and lower(name)=lower($2) limit 1", [ctx!.owner, customer]);
        if (ex.rows[0]) custId = ex.rows[0].id;
        else { const c = await q<{ id: string }>(ctx!.owner, "insert into customers (owner_id, name) values ($1,$2) returning id", [ctx!.owner, customer]); custId = c.rows[0].id; }
      }
      if (serial && name) {
        const ex = await q(ctx!.owner, "select 1 from machines where owner_id=$1 and lower(serial)=lower($2) limit 1", [ctx!.owner, serial]);
        if (ex.rows[0]) continue;
        const m = await q<{ id: string }>(ctx!.owner, "insert into machines (owner_id, customer_id, name, serial) values ($1,$2,$3,$4) returning id", [ctx!.owner, custId, name, serial]);
        inserted.push({ type: "machine", id: m.rows[0].id, key: serial });
      }
    }
    await q(ctx!.owner, "update import_sessions set status='Imported', row_count=$1 where id=$2 and owner_id=$3", [inserted.length, body.sessionId, ctx!.owner]);
    await auditTransition(ctx!.owner, "import", String(body.sessionId), "imported", ctx!.authUserId, null, { inserted: inserted.length }, null);
    return Response.json({ inserted });
  }

  if (op === "rollback") {
    const rows = (body.inserted ?? []) as { type: string; id: string }[];
    let removed = 0;
    for (const r of rows) {
      if (r.type === "machine") { await q(ctx!.owner, "delete from machines where id=$1 and owner_id=$2", [r.id, ctx!.owner]); removed++; }
    }
    await q(ctx!.owner, "update import_sessions set status='Rolled Back' where id=$1 and owner_id=$2", [body.sessionId, ctx!.owner]);
    await auditTransition(ctx!.owner, "import", String(body.sessionId), "rolled_back", ctx!.authUserId, null, { removed }, null);
    return Response.json({ removed });
  }

  return Response.json({ error: "Unknown op." }, { status: 400 });
}
