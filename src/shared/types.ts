// Types shared by the Worker (src/worker) and the app (src/app).

export type ContactStatus = 'lead' | 'active' | 'customer' | 'churned'
export const CONTACT_STATUSES: ContactStatus[] = ['lead', 'active', 'customer', 'churned']

export type DealStage = 'lead' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost'
export const DEAL_STAGES: { key: DealStage; label: string }[] = [
  { key: 'lead', label: 'Lead' },
  { key: 'qualified', label: 'Qualified' },
  { key: 'proposal', label: 'Proposal' },
  { key: 'negotiation', label: 'Negotiation' },
  { key: 'won', label: 'Won' },
  { key: 'lost', label: 'Lost' },
]

export type ActivityKind = 'note' | 'call' | 'email' | 'meeting' | 'stage' | 'file' | 'created'

export interface Company {
  id: string
  name: string
  domain: string | null
  industry: string | null
  size: string | null
  location: string | null
  hue: number
  createdAt: number
  updatedAt: number
  contactCount?: number
  dealCount?: number
  openValue?: number
}

export interface Contact {
  id: string
  companyId: string | null
  companyName?: string | null
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  title: string | null
  status: ContactStatus
  avatarKey: string | null
  hue: number
  lastActivityAt: number
  createdAt: number
  updatedAt: number
}

export interface Deal {
  id: string
  title: string
  companyId: string | null
  companyName?: string | null
  contactId: string | null
  contactName?: string | null
  contactHue?: number | null
  value: number
  stage: DealStage
  position: number
  closeDate: string | null
  createdAt: number
  updatedAt: number
}

export interface Activity {
  id: string
  kind: ActivityKind
  body: string
  contactId: string | null
  dealId: string | null
  companyId: string | null
  contactName?: string | null
  dealTitle?: string | null
  createdAt: number
}

export interface Task {
  id: string
  title: string
  dueAt: number | null
  doneAt: number | null
  contactId: string | null
  dealId: string | null
  contactName?: string | null
  dealTitle?: string | null
  createdAt: number
}

export interface StoredFile {
  id: string
  name: string
  size: number
  mime: string
  contactId: string | null
  dealId: string | null
  companyId: string | null
  createdAt: number
}

export interface Me {
  user: { sub: string; name?: string; email?: string; picture?: string }
  workspace: { name: string; seededAt: number | null }
  capabilities: { database: boolean; files: boolean; auth: 'freebuff' | 'development' }
}

// --- Powerline Machinery Platform (H8-HCM v1, sections 1-3) -----------------
// Canonical masters are shared across modules (see prompt section 2).
// Note (V): this repo runs on Cloudflare D1 with owner_sub scoping, not
// PostgreSQL/RLS, so server-side authorisation lives in the Worker routes.
export type ExperienceLevel = 'basic' | 'standard' | 'advanced' | 'architect'
export const EXPERIENCE_LEVELS: { key: ExperienceLevel; label: string; hint: string }[] = [
  { key: 'basic', label: 'Basic', hint: 'Only the main fields and actions.' },
  { key: 'standard', label: 'Standard', hint: 'Main fields plus history and notes.' },
  { key: 'advanced', label: 'Advanced', hint: 'Adds cost, parts and full history.' },
  { key: 'architect', label: 'Architect', hint: 'Adds audit trail and system fields.' },
]
export type JobStep = 1 | 2 | 3 | 4 | 5
export const JOB_STEPS: { step: JobStep; label: string }[] = [
  { step: 1, label: 'Job Details' },
  { step: 2, label: 'Do the Work' },
  { step: 3, label: 'Record Work & Evidence' },
  { step: 4, label: 'Submit Report' },
  { step: 5, label: 'Review & Close' },
]
export type JobStatus = 'open' | 'in_progress' | 'submitted' | 'closed' | 'blocked'
export interface PLCustomer { id: string; name: string; emirate: string | null; phone: string | null; email: string | null; createdAt: number }
export interface Machine { id: string; customerId: string | null; customerName?: string | null; name: string; serial: string; make: string | null; model: string | null; year: number | null; meter: number | null; status: string; nextServiceAt: number | null }
export interface Product { id: string; sku: string; name: string; unit: string; stock: number; reorderAt: number; cost: number }
export interface StaffProfile { id: string; name: string; role: string; phone: string | null; authSub: string | null }
export interface WorkOrder { id: string; ref: string; title: string; customerId: string | null; customerName?: string | null; machineId: string | null; machineName?: string | null; assignedTo: string | null; status: JobStatus; step: JobStep; priority: 'normal' | 'urgent' | 'emergency'; details: string; workNotes: string; evidence: string; report: string; dueAt: number | null; createdAt: number; updatedAt: number }
export interface AuditEntry { id: string; entity: string; entityId: string; action: string; actor: string; at: number }
export interface PLNotification { id: string; title: string; body: string; read: boolean; createdAt: number }
export interface PLSettings { currency: string; vatRate: number; vatRecoverable: boolean; timezone: string; experience: ExperienceLevel; theme: 'light' | 'dark' }
export interface Overview {
  kpis: {
    pipelineValue: number
    wonThisMonth: number
    wonLastMonth: number
    openDeals: number
    newContacts: number
    tasksDue: number
  }
  revenueSeries: { label: string; value: number }[]
  stageTotals: { stage: DealStage; count: number; value: number }[]
  recentActivity: Activity[]
  upcomingTasks: Task[]
}
