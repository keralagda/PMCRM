import pg, { Pool, type PoolClient } from "pg";

// Keep DATE columns as plain YYYY-MM-DD strings (no timezone shift).
pg.types.setTypeParser(1082, (v: string) => v);

const url = process.env.DATABASE_URL;

export const pool = url ? new Pool({ connectionString: url, max: 5 }) : null;

export async function dbCheck(): Promise<boolean> {
  if (!pool) return false;
  try {
    await pool.query("select 1");
    return true;
  } catch {
    return false;
  }
}

/**
 * Owner-scoped query. Sets app.owner_id on the client before querying, so
 * RLS policies (auth.uid() shim) only see this owner's rows. Every owner
 * query must go through this helper. The local Postgres superuser used by
 * cron/service code bypasses RLS (standard Postgres behaviour for owners).
 */
/**
 * Transaction helper. Runs fn inside BEGIN/COMMIT with app.owner_id set.
 * Use for multi-statement writes (stock ledger, PO state, journal posting).
 */
export async function tx<T>(owner: string, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  if (!pool) throw new Error("Database not connected.");
  const client = await pool.connect();
  try {
    await client.query("select set_config('app.owner_id', $1, false)", [owner]);
    await client.query("begin");
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function q<T extends Record<string, unknown> = Record<string, unknown>>(
  owner: string,
  text: string,
  params: unknown[] = []
): Promise<{ rows: T[] }> {
  if (!pool) throw new Error("Database not connected.");
  const client = await pool.connect();
  try {
    await client.query("select set_config('app.owner_id', $1, false)", [owner]);
    const r = await client.query(text, params);
    return r as unknown as { rows: T[] };
  } finally {
    client.release();
  }
}
