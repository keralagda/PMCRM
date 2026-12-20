import { Database } from 'bun:sqlite'
import { expect, test } from 'bun:test'
import { Hono } from 'hono'

import { ensureSchema } from '../src/worker/db'
import type { AppContext, Env } from '../src/worker/env'
import { powerline } from '../src/worker/routes/powerline'

// Equivalent two-account test: the real Powerline routes run against one
// shared database. Identity is injected by test-only middleware (in
// production Freebuff auth sets c.get('user')), exactly as auth.test.ts
// injects requests. What is under test is owner_sub isolation of every
// Customer / Machine / Job / Product query and mutation.

// Minimal D1 shim over bun:sqlite (D1 .first/.all/.run/.batch semantics).
function makeDb() {
  const sqlite = new Database(':memory:')
  const wrap = (sql: string) => {
    // Lazy prepare: bun:sqlite validates at prepare time, D1 does not, and
    // ensureSchema batches CREATE statements in order.
    let stmt: ReturnType<typeof sqlite.prepare> | undefined
    const get = () => (stmt ??= sqlite.prepare(sql))
    const bound = (args: unknown[]) => ({
      first: async () => get().get(...(args as never[])) ?? null,
      all: async () => ({ results: get().all(...(args as never[])), success: true, meta: {} }),
      run: async () => { get().run(...(args as never[])); return { success: true, meta: {} } },
    })
    return { bind: (...args: unknown[]) => bound(args), ...bound([]) }
  }
  return {
    prepare: (sql: string) => wrap(sql),
    batch: async (stmts: { run: () => Promise<unknown> }[]) => { for (const s of stmts) await s.run(); return [] },
  }
}

async function setup() {
  const db = makeDb()
  await ensureSchema(db as never)
  const app = new Hono<AppContext>()
  app.use('*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    const sub = c.req.header('x-test-user')
    if (!sub) return c.json({ error: 'Sign in required.' }, 401)
    c.set('user', { sub, name: sub, email: `${sub}@test`, email_verified: true } as never)
    c.set('db', db as never)
    await next()
  })
  app.route('/', powerline)
  const call = (user: string, path: string, init: RequestInit = {}) =>
    app.request(`http://localhost:5173${path}`, { ...init, headers: { 'x-test-user': user, Origin: 'http://localhost:5173', 'content-type': 'application/json', ...(init.headers ?? {}) } }, {} as Env)
  const create = async (user: string, path: string, body: unknown) => {
    const res = await call(user, path, { method: 'POST', body: JSON.stringify(body) })
    expect(res.status).toBe(201)
    return (await res.json()) as { item: { id: string } }
  }
  return { call, create }
}

test('user B cannot read or mutate user A customers, machines, jobs or parts', async () => {
  const { call, create } = await setup()
  const customer = await create('user-a', '/customers-pl', { name: 'A Customer', emirate: 'Dubai' })
  const machine = await create('user-a', '/machines', { name: 'A Machine', serial: 'A-001' })
  const product = await create('user-a', '/products', { sku: 'A-001', name: 'A Part', stock: 9 })
  const job = await create('user-a', '/jobs', { title: 'A Job', customerId: customer.item.id, machineId: machine.item.id })

  // User A sees own records.
  for (const path of ['/customers-pl', '/machines', '/products', '/jobs']) {
    const res = await call('user-a', path)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { items: unknown[] }
    expect(body.items.length).toBe(1)
  }
  const ownJob = await call('user-a', `/jobs/${job.item.id}`)
  expect(ownJob.status).toBe(200)

  // User B sees none of them.
  for (const path of ['/customers-pl', '/machines', '/products', '/jobs', '/audit', '/notifications']) {
    const res = await call('user-b', path)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { items: unknown[] }
    expect(body.items.length).toBe(0)
  }

  // User B cannot read user A's job by id.
  expect((await call('user-b', `/jobs/${job.item.id}`)).status).toBe(404)

  // User B cannot mutate user A's job.
  const patch = await call('user-b', `/jobs/${job.item.id}`, { method: 'PATCH', body: JSON.stringify({ step: 5, status: 'closed', workNotes: 'hacked' }) })
  expect(patch.status).toBe(404)

  // User A's job is unchanged.
  const after = (await (await call('user-a', `/jobs/${job.item.id}`)).json()) as { item: { step: number; status: string; workNotes: string } }
  expect(after.item.step).toBe(1)
  expect(after.item.status).toBe('open')
  expect(after.item.workNotes).toBe('')

  // User B creates own records; user A does not see them.
  await create('user-b', '/customers-pl', { name: 'B Customer' })
  const aCustomers = (await (await call('user-a', '/customers-pl')).json()) as { items: { name: string }[] }
  expect(aCustomers.items.map((c) => c.name)).toEqual(['A Customer'])
  const bCustomers = (await (await call('user-b', '/customers-pl')).json()) as { items: { name: string }[] }
  expect(bCustomers.items.map((c) => c.name)).toEqual(['B Customer'])

  // Anonymous requests are refused.
  const anon = await call('', '/jobs')
  expect(anon.status).toBe(401)
})
