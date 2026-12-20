import { Hono } from 'hono'

import { privateJson } from '../auth'
import { id, now } from '../db'
import type { AppContext } from '../env'

// Powerline Platform Core: canonical masters, work orders (5-step job
// workspace), append-only audit trail, in-app notifications, UAE settings.
// Every route is signed-in (requireUser) and scoped by owner_sub (V: D1 has
// no RLS, so the check is enforced here, server-side).
export const powerline = new Hono<AppContext>()

async function audit(db: D1Database, owner: string, actor: string, entity: string, entityId: string, action: string) {
  await db.prepare(`INSERT INTO audit_log (id, owner_sub, entity, entity_id, action, actor, at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(id(), owner, entity, entityId, action, actor, now()).run()
}
async function notify(db: D1Database, owner: string, title: string, body = '') {
  await db.prepare(`INSERT INTO notifications (id, owner_sub, title, body, created_at) VALUES (?, ?, ?, ?, ?)`)
    .bind(id(), owner, title, body, now()).run()
}
const text = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

// --- Settings (UAE localisation + experience level) ---
powerline.get('/settings/pl', async (c) => {
  const owner = c.get('user').sub
  const row = await c.get('db').prepare(`SELECT * FROM pl_settings WHERE owner_sub = ?`).bind(owner).first<Record<string, unknown>>()
  if (!row) {
    await c.get('db').prepare(`INSERT INTO pl_settings (owner_sub) VALUES (?)`).bind(owner).run()
    return privateJson(c, { currency: 'AED', vatRate: 0, vatRecoverable: false, timezone: 'Asia/Dubai', experience: 'standard', theme: 'light' })
  }
  return privateJson(c, { currency: row.currency, vatRate: Number(row.vat_rate), vatRecoverable: Boolean(row.vat_recoverable), timezone: row.timezone, experience: row.experience, theme: row.theme })
})
powerline.patch('/settings/pl', async (c) => {
  const b = await c.req.json<Record<string, unknown>>()
  const owner = c.get('user').sub
  const currency = text(b.currency, 6) || 'AED'
  const vatRate = num(b.vatRate) ?? 0
  const timezone = text(b.timezone, 64) || 'Asia/Dubai'
  const experience = ['basic', 'standard', 'advanced', 'architect'].includes(String(b.experience)) ? String(b.experience) : 'standard'
  const theme = b.theme === 'dark' ? 'dark' : 'light'
  await c.get('db').prepare(`INSERT INTO pl_settings (owner_sub, currency, vat_rate, vat_recoverable, timezone, experience, theme) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(owner_sub) DO UPDATE SET currency=excluded.currency, vat_rate=excluded.vat_rate, vat_recoverable=excluded.vat_recoverable, timezone=excluded.timezone, experience=excluded.experience, theme=excluded.theme`)
    .bind(owner, currency, vatRate, b.vatRecoverable ? 1 : 0, timezone, experience, theme).run()
  await audit(c.get('db'), owner, c.get('user').sub, 'settings', owner, 'update')
  return privateJson(c, { ok: true })
})

// --- Canonical masters ---
async function listMaster(c: any, table: string, cols: string, order = 'name') {
  const rows = await c.get('db').prepare(`SELECT ${cols} FROM ${table} WHERE owner_sub = ? ORDER BY ${order}`).bind(c.get('user').sub).all()
  return privateJson(c, { items: rows.results })
}
powerline.get('/customers-pl', (c) => listMaster(c, 'pl_customers', `id, name, emirate, phone, email, created_at AS createdAt`))
powerline.post('/customers-pl', async (c) => {
  const b = await c.req.json<Record<string, unknown>>()
  const name = text(b.name, 120)
  if (!name) return c.json({ error: 'Name is required.' }, 400)
  const row = { id: id(), name, emirate: text(b.emirate, 80) || null, phone: text(b.phone, 40) || null, email: text(b.email, 120) || null, createdAt: now() }
  await c.get('db').prepare(`INSERT INTO pl_customers (id, owner_sub, name, emirate, phone, email, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(row.id, c.get('user').sub, row.name, row.emirate, row.phone, row.email, row.createdAt).run()
  await audit(c.get('db'), c.get('user').sub, c.get('user').sub, 'customer', row.id, 'create')
  return privateJson(c, { item: row }, 201)
})
powerline.get('/machines', async (c) => {
  const rows = await c.get('db').prepare(`SELECT m.id, m.customer_id AS customerId, cu.name AS customerName, m.name, m.serial, m.make, m.model, m.year, m.meter, m.status, m.next_service_at AS nextServiceAt FROM machines m LEFT JOIN pl_customers cu ON cu.id = m.customer_id AND cu.owner_sub = m.owner_sub WHERE m.owner_sub = ? ORDER BY m.serial`).bind(c.get('user').sub).all()
  return privateJson(c, { items: rows.results })
})
powerline.post('/machines', async (c) => {
  const b = await c.req.json<Record<string, unknown>>()
  const serial = text(b.serial, 80); const name = text(b.name, 120)
  if (!serial || !name) return c.json({ error: 'Machine name and serial number are required.' }, 400)
  const row = { id: id(), customerId: text(b.customerId, 80) || null, name, serial, make: text(b.make, 80) || null, model: text(b.model, 80) || null, year: num(b.year), meter: num(b.meter), status: text(b.status, 40) || 'active', nextServiceAt: num(b.nextServiceAt) }
  await c.get('db').prepare(`INSERT INTO machines (id, owner_sub, customer_id, name, serial, make, model, year, meter, status, next_service_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(row.id, c.get('user').sub, row.customerId, row.name, row.serial, row.make, row.model, row.year, row.meter, row.status, row.nextServiceAt, now(), now()).run()
  await audit(c.get('db'), c.get('user').sub, c.get('user').sub, 'machine', row.id, 'create')
  return privateJson(c, { item: row }, 201)
})
powerline.get('/products', async (c) => {
  const rows = await c.get('db').prepare(`SELECT id, sku, name, unit, stock, reorder_at AS reorderAt, cost FROM products WHERE owner_sub = ? ORDER BY name`).bind(c.get('user').sub).all()
  return privateJson(c, { items: rows.results })
})
powerline.post('/products', async (c) => {
  const b = await c.req.json<Record<string, unknown>>()
  const sku = text(b.sku, 60); const name = text(b.name, 160)
  if (!sku || !name) return c.json({ error: 'Part number and name are required.' }, 400)
  const row = { id: id(), sku, name, unit: text(b.unit, 20) || 'pc', stock: num(b.stock) ?? 0, reorderAt: num(b.reorderAt) ?? 0, cost: num(b.cost) ?? 0 }
  await c.get('db').prepare(`INSERT INTO products (id, owner_sub, sku, name, unit, stock, reorder_at, cost, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(row.id, c.get('user').sub, row.sku, row.name, row.unit, row.stock, row.reorderAt, row.cost, now()).run()
  await audit(c.get('db'), c.get('user').sub, c.get('user').sub, 'product', row.id, 'create')
  return privateJson(c, { item: row }, 201)
})
powerline.get('/staff', async (c) => {
  const rows = await c.get('db').prepare(`SELECT id, name, role, phone, auth_sub AS authSub FROM staff WHERE owner_sub = ? ORDER BY name`).bind(c.get('user').sub).all()
  return privateJson(c, { items: rows.results })
})
powerline.post('/staff', async (c) => {
  const b = await c.req.json<Record<string, unknown>>()
  const name = text(b.name, 120); const role = text(b.role, 80)
  if (!name || !role) return c.json({ error: 'Name and role are required.' }, 400)
  const row = { id: id(), name, role, phone: text(b.phone, 40) || null, authSub: null }
  await c.get('db').prepare(`INSERT INTO staff (id, owner_sub, name, role, phone, auth_sub, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(row.id, c.get('user').sub, row.name, row.role, row.phone, null, now()).run()
  await audit(c.get('db'), c.get('user').sub, c.get('user').sub, 'staff', row.id, 'create')
  return privateJson(c, { item: row }, 201)
})

// --- Work orders: 5-step job workspace ---
const WO_SELECT = `SELECT w.id, w.ref, w.title, w.customer_id AS customerId, cu.name AS customerName, w.machine_id AS machineId, m.name AS machineName, w.assigned_to AS assignedTo, w.status, w.step, w.priority, w.details, w.work_notes AS workNotes, w.evidence, w.report, w.due_at AS dueAt, w.created_at AS createdAt, w.updated_at AS updatedAt FROM work_orders w LEFT JOIN pl_customers cu ON cu.id = w.customer_id AND cu.owner_sub = w.owner_sub LEFT JOIN machines m ON m.id = w.machine_id AND m.owner_sub = w.owner_sub`
powerline.get('/jobs', async (c) => {
  const rows = await c.get('db').prepare(`${WO_SELECT} WHERE w.owner_sub = ? ORDER BY w.created_at DESC`).bind(c.get('user').sub).all()
  return privateJson(c, { items: rows.results })
})
powerline.get('/jobs/:id', async (c) => {
  const row = await c.get('db').prepare(`${WO_SELECT} WHERE w.owner_sub = ? AND w.id = ?`).bind(c.get('user').sub, c.req.param('id')).first()
  if (!row) return c.json({ error: 'Job not found.' }, 404)
  const auditRows = await c.get('db').prepare(`SELECT id, entity, entity_id AS entityId, action, actor, at FROM audit_log WHERE owner_sub = ? AND entity_id = ? ORDER BY at DESC LIMIT 50`).bind(c.get('user').sub, c.req.param('id')).all()
  return privateJson(c, { item: row, audit: auditRows.results })
})
powerline.post('/jobs', async (c) => {
  const b = await c.req.json<Record<string, unknown>>()
  const title = text(b.title, 200)
  if (!title) return c.json({ error: 'Job title is required.' }, 400)
  const row = { id: id(), ref: `JOB-${new Date().getFullYear()}-${String(now()).slice(-6)}`, title, customerId: text(b.customerId, 80) || null, machineId: text(b.machineId, 80) || null, assignedTo: text(b.assignedTo, 120) || null, status: 'open', step: 1, priority: ['normal', 'urgent', 'emergency'].includes(String(b.priority)) ? String(b.priority) : 'normal', details: text(b.details, 2000), dueAt: num(b.dueAt) }
  await c.get('db').prepare(`INSERT INTO work_orders (id, owner_sub, ref, title, customer_id, machine_id, assigned_to, status, step, priority, details, due_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(row.id, c.get('user').sub, row.ref, row.title, row.customerId, row.machineId, row.assignedTo, row.status, row.step, row.priority, row.details, row.dueAt, now(), now()).run()
  await audit(c.get('db'), c.get('user').sub, c.get('user').sub, 'job', row.id, 'create')
  await notify(c.get('db'), c.get('user').sub, 'New job created', `${row.ref} - ${row.title}`)
  return privateJson(c, { item: row }, 201)
})
powerline.patch('/jobs/:id', async (c) => {
  const b = await c.req.json<Record<string, unknown>>()
  const owner = c.get('user').sub; const jid = c.req.param('id')
  const existing = await c.get('db').prepare(`SELECT step, status FROM work_orders WHERE owner_sub = ? AND id = ?`).bind(owner, jid).first<{ step: number; status: string }>()
  if (!existing) return c.json({ error: 'Job not found.' }, 404)
  const step = num(b.step) !== null ? Math.min(5, Math.max(1, Math.round(num(b.step)!))) : existing.step
  const status = ['open', 'in_progress', 'submitted', 'closed', 'blocked'].includes(String(b.status)) ? String(b.status) : existing.status
  await c.get('db').prepare(`UPDATE work_orders SET step = ?, status = ?, work_notes = COALESCE(?, work_notes), evidence = COALESCE(?, evidence), report = COALESCE(?, report), details = COALESCE(?, details), updated_at = ? WHERE owner_sub = ? AND id = ?`)
    .bind(step, status, b.workNotes !== undefined ? text(b.workNotes, 4000) : null, b.evidence !== undefined ? text(b.evidence, 4000) : null, b.report !== undefined ? text(b.report, 4000) : null, b.details !== undefined ? text(b.details, 2000) : null, now(), owner, jid).run()
  await audit(c.get('db'), owner, c.get('user').sub, 'job', jid, `step:${step} status:${status}`)
  if (status === 'submitted') await notify(c.get('db'), owner, 'Job submitted for review', jid)
  if (status === 'closed') await notify(c.get('db'), owner, 'Job closed', jid)
  return privateJson(c, { ok: true })
})

// --- Audit + notifications (in-app first) ---
powerline.get('/audit', async (c) => {
  const rows = await c.get('db').prepare(`SELECT id, entity, entity_id AS entityId, action, actor, at FROM audit_log WHERE owner_sub = ? ORDER BY at DESC LIMIT 100`).bind(c.get('user').sub).all()
  return privateJson(c, { items: rows.results })
})
powerline.get('/notifications', async (c) => {
  const rows = await c.get('db').prepare(`SELECT id, title, body, is_read AS read, created_at AS createdAt FROM notifications WHERE owner_sub = ? ORDER BY created_at DESC LIMIT 50`).bind(c.get('user').sub).all()
  return privateJson(c, { items: rows.results })
})
powerline.patch('/notifications/read', async (c) => {
  await c.get('db').prepare(`UPDATE notifications SET is_read = 1 WHERE owner_sub = ?`).bind(c.get('user').sub).run()
  return privateJson(c, { ok: true })
})
