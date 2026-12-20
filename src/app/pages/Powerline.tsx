import { useState } from 'react'
import { Link, useParams } from 'react-router'

import { useExperience } from '../components/Experience'
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Select, Skeleton, Spinner, Textarea, useToast } from '../components/ui'
import { api, useApiMutation, useJob, useJobs, useMachines, usePLCustomers, usePLSettings, useProducts, useStaff } from '../lib/api'
import { dubaiTime, money } from '../lib/format'
import { EXPERIENCE_LEVELS, JOB_STEPS, type ExperienceLevel, } from '../../shared/types'

// Plain business language (prompt section 3): "Customer Machines", "Check Stock".
const statusTone = (s: string) => (s === 'closed' || s === 'active' ? 'success' : s === 'blocked' || s === 'emergency' ? 'danger' : s === 'submitted' ? 'accent' : 'warning') as 'success' | 'danger' | 'accent' | 'warning'

function AddForm({ title, names, submit, onDone }: { title: string; names: [string, string][]; submit: string; onDone: (values: Record<string, string>) => void }) {
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({})
  if (!open) return <Button variant="primary" onClick={() => setOpen(true)}>+ Add</Button>
  return (
    <Card className="mb-4 p-4">
      <p className="mb-3 font-semibold">{title}</p>
      <div className="grid gap-3 sm:grid-cols-2">{names.map(([k, label]) => <Field key={k} label={label}><Input value={values[k] ?? ''} onChange={(e) => setValues({ ...values, [k]: e.target.value })} /></Field>)}</div>
      <div className="mt-3 flex gap-2"><Button variant="primary" onClick={() => { onDone(values); setOpen(false) }}>{submit}</Button><Button onClick={() => setOpen(false)}>Cancel</Button></div>
    </Card>
  )
}

export function CustomersPL() {
  const { data } = usePLCustomers(); const toast = useToast()
  const create = useApiMutation((v: Record<string, string>) => api('/customers-pl', { method: 'POST', json: v }), ['pl-customers'], { onSuccess: () => toast('Customer saved') })
  if (!data) return <div className="p-6"><Skeleton className="h-40" /></div>
  return (
    <div className="space-y-6 p-6">
      <PageHeader title="Customers" subtitle="Companies you sell to and service." actions={<AddForm title="Add customer" submit="Save customer" names={[['name','Name'],['emirate','Emirate']]} onDone={(v) => create.mutate(v)} />} />
      {!data.items.length ? <EmptyState title="No customers yet" /> : (
        <Card className="divide-y divide-line">{data.items.map((c) => <div key={c.id} className="flex items-center justify-between p-4"><div><p className="font-medium">{c.name}</p><p className="text-[13px] text-muted">{[c.emirate, c.phone, c.email].filter(Boolean).join(' · ')}</p></div></div>)}</Card>
      )}
    </div>
  )
}

export function Machines() {
  const { data } = useMachines(); const { data: customers } = usePLCustomers(); const toast = useToast()
  const create = useApiMutation((v: Record<string, string>) => api('/machines', { method: 'POST', json: { ...v, year: v.year ? Number(v.year) : null, meter: v.meter ? Number(v.meter) : null } }), ['machines'], { onSuccess: () => toast('Machine saved') })
  if (!data) return <div className="p-6"><Skeleton className="h-40" /></div>
  return (
    <div className="space-y-6 p-6">
      <PageHeader title="Customer Machines" subtitle="Every machine by serial number." actions={<AddForm title="Add machine" submit="Save machine" names={[['name','Name (e.g. CAT 320 Excavator)'],['serial','Serial number']]} onDone={(v) => create.mutate(v)} />} />
      <Card className="divide-y divide-line">
        {data.items.map((m) => (
          <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div><p className="font-medium">{m.name}</p><p className="mono text-[12px] text-muted">{m.serial}{m.customerName ? ` · ${m.customerName}` : ''}{m.meter != null ? ` · ${m.meter.toLocaleString()} hrs` : ''}</p></div>
            <Badge tone={statusTone(m.status)}>{m.status}</Badge>
          </div>
        ))}
        {!data.items.length && <EmptyState title="No machines yet" />}
      </Card>
      {customers && <p className="text-[12px] text-faint">{customers.items.length} customers on file.</p>}
    </div>
  )
}

export function Parts() {
  const { data } = useProducts(); const { show } = useExperience(); const toast = useToast()
  const create = useApiMutation((v: Record<string, string>) => api('/products', { method: 'POST', json: { ...v, stock: Number(v.stock) || 0, cost: Number(v.cost) || 0 } }), ['products'], { onSuccess: () => toast('Part saved') })
  if (!data) return <div className="p-6"><Skeleton className="h-40" /></div>
  return (
    <div className="space-y-6 p-6">
      <PageHeader title="Check Stock" subtitle="Parts shared by Workshop and Trading." actions={<AddForm title="Add part" submit="Save part" names={[['sku','Part number'],['name','Name']]} onDone={(v) => create.mutate(v)} />} />
      <Card className="divide-y divide-line">
        {data.items.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div><p className="font-medium">{p.name}</p><p className="mono text-[12px] text-muted">{p.sku}</p></div>
            <div className="flex items-center gap-3">
              {show('advanced') && <span className="mono text-[13px]">{money(p.cost)}</span>}
              <Badge tone={p.stock <= p.reorderAt ? 'warning' : 'success'}>{p.stock} {p.unit}{p.stock <= p.reorderAt ? ' - order more' : ''}</Badge>
            </div>
          </div>
        ))}
        {!data.items.length && <EmptyState title="No parts yet" />}
      </Card>
    </div>
  )
}

export function StaffPage() {
  const { data } = useStaff(); const toast = useToast()
  const create = useApiMutation((v: Record<string, string>) => api('/staff', { method: 'POST', json: v }), ['staff'], { onSuccess: () => toast('Staff member saved') })
  if (!data) return <div className="p-6"><Skeleton className="h-40" /></div>
  return (
    <div className="space-y-6 p-6">
      <PageHeader title="Team" subtitle="Staff profiles. Login details are kept separate." actions={<AddForm title="Add staff member" submit="Save" names={[['name','Name'],['role','Role']]} onDone={(v) => create.mutate(v)} />} />
      <Card className="divide-y divide-line">{data.items.map((s) => <div key={s.id} className="p-4"><p className="font-medium">{s.name}</p><p className="text-[13px] text-muted">{s.role}{s.phone ? ` · ${s.phone}` : ''}</p></div>)}</Card>
    </div>
  )
}

export function Jobs() {
  const { data } = useJobs(); const toast = useToast()
  const create = useApiMutation((v: Record<string, string>) => api('/jobs', { method: 'POST', json: v }), ['jobs'], { onSuccess: () => toast('Job created') })
  if (!data) return <div className="p-6"><Skeleton className="h-40" /></div>
  return (
    <div className="space-y-6 p-6">
      <PageHeader title="Jobs" subtitle="Workshop and field jobs, in one list." actions={<AddForm title="New job" submit="Create job" names={[['title','Job title']]} onDone={(v) => create.mutate(v)} />} />
      <Card className="divide-y divide-line">
        {data.items.map((j) => (
          <Link key={j.id} to={`/jobs/${j.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-surface-2">
            <div><p className="mono text-[12px] text-muted">{j.ref}</p><p className="font-medium">{j.title}</p><p className="text-[13px] text-muted">{j.customerName ?? 'No customer'}{j.machineName ? ` · ${j.machineName}` : ''} · Step {j.step} of 5</p></div>
            <Badge tone={statusTone(j.status)}>{j.status}</Badge>
          </Link>
        ))}
        {!data.items.length && <EmptyState title="No jobs yet" />}
      </Card>
    </div>
  )
}

export function JobDetail() {
  const { id } = useParams(); const { data } = useJob(id); const { show } = useExperience(); const toast = useToast()
  const [notes, setNotes] = useState(''); const [evidence, setEvidence] = useState(''); const [report, setReport] = useState('')
  const save = useApiMutation((v: Record<string, unknown>) => api(`/jobs/${id}`, { method: 'PATCH', json: v }), ['job', 'jobs'], { onSuccess: () => toast('Saved') })
  if (!data) return <div className="grid h-full place-items-center"><Spinner /></div>
  const j = data.item
  const setStep = (step: number) => save.mutate({ step, status: step === 5 ? 'closed' : step === 4 ? 'submitted' : step > 1 ? 'in_progress' : j.status })
  return (
    <div className="space-y-6 p-6">
      <PageHeader title={j.title} subtitle={`${j.ref} · ${dubaiTime(j.createdAt)} (Asia/Dubai)`} actions={<Badge tone={statusTone(j.status)}>{j.status}</Badge>} />
      <ol className="flex flex-wrap gap-2">{JOB_STEPS.map((s) => <li key={s.step}><button type="button" onClick={() => setStep(s.step)} className={`rounded-control px-3 py-2 text-[13px] font-medium ${j.step === s.step ? 'bg-accent text-white' : 'bg-surface-2 text-muted'}`}>{s.step}. {s.label}</button></li>)}</ol>
      <Card className="space-y-4 p-5">
        <Field label="2. Do the Work - notes"><Textarea value={notes || j.workNotes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <Field label="3. Record Work & Evidence"><Textarea value={evidence || j.evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="Photos, meter reading, parts used..." /></Field>
        <Field label="4. Submit Report"><Textarea value={report || j.report} onChange={(e) => setReport(e.target.value)} /></Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate({ step: j.step, status: j.status, workNotes: notes, evidence, report })}>Save</Button>
          {j.step < 5 && <Button onClick={() => setStep(j.step + 1)}>Next: {JOB_STEPS[j.step]?.label}</Button>}
          <Button onClick={() => save.mutate({ status: 'blocked', step: j.step })}>Request Expert Help</Button>
        </div>
      </Card>
      {show('architect') && (
        <Card className="p-5"><p className="mb-2 font-semibold">History (audit trail)</p>{data.audit.map((a) => <p key={a.id} className="mono text-[12px] text-muted">{dubaiTime(a.at)} · {a.action} · {a.actor}</p>)}{!data.audit.length && <p className="text-[13px] text-muted">No history yet.</p>}</Card>
      )}
    </div>
  )
}

export function FieldSettings() {
  const { data } = usePLSettings(); const { level, theme, setLevel, toggleTheme } = useExperience(); const toast = useToast()
  const [vat, setVat] = useState(''); const [currency, setCurrency] = useState('AED')
  const save = useApiMutation((v: Record<string, unknown>) => api('/settings/pl', { method: 'PATCH', json: v }), ['pl-settings'], { onSuccess: () => toast('Field settings saved') })
  if (!data) return <div className="p-6"><Skeleton className="h-40" /></div>
  const apply = (patch: Partial<Record<string, unknown>>) => save.mutate({ currency, vatRate: vat === '' ? data.vatRate : Number(vat) || 0, vatRecoverable: data.vatRecoverable, timezone: data.timezone, experience: level, theme, ...patch })
  return (
    <div className="space-y-6 p-6">
      <PageHeader title="Field Settings" subtitle="Currency, VAT, time zone and how much detail you see." />
      <Card className="space-y-4 p-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Currency"><Input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} /></Field>
          <Field label="VAT rate % (set by your accountant)"><Input type="number" value={vat || String(data.vatRate)} onChange={(e) => setVat(e.target.value)} /></Field>
          <Field label="Time zone"><Input value={data.timezone} readOnly /></Field>
        </div>
        <Field label="Your experience level">
          <Select value={level} onChange={(e) => setLevel(e.target.value as ExperienceLevel)}>{EXPERIENCE_LEVELS.map((l) => <option key={l.key} value={l.key}>{l.label} - {l.hint}</option>)}</Select>
        </Field>
        <div className="flex items-center gap-2">
          <Button variant="primary" loading={save.isPending} onClick={() => apply({})}>Save settings</Button>
          <Button onClick={toggleTheme}>{theme === 'dark' ? 'Light mode' : 'Dark command mode'}</Button>
        </div>
        <p className="text-[12px] text-faint">VAT rate and recoverability are never guessed by the app. Times show in Asia/Dubai.</p>
      </Card>
    </div>
  )
}
