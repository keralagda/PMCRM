export const JOB_STEPS = [
  "Job Details",
  "Do the Work",
  "Record Work & Evidence",
  "Submit Report",
  "Review & Close",
] as const;

export const EXPERIENCE_LEVELS = ["basic", "standard", "advanced", "architect"] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export function moneyAed(fils: number): string {
  return new Intl.NumberFormat("en-AE", {
    style: "currency",
    currency: "AED",
    minimumFractionDigits: 2,
  }).format(fils / 100);
}

/** Date-only value as YYYY-MM-DD in Asia/Dubai (pg date fields arrive as ISO strings). */
export function dubaiDay(v: unknown): string {
  if (!v) return "-";
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) return String(v).slice(0, 10);
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" });
}

export function timeDubai(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-AE", {
    timeZone: "Asia/Dubai",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function statusBadge(status: string): { label: string; color: string } {
  switch (status) {
    case "closed":
    case "verified":
      return { label: status, color: "emerald" };
    case "blocked":
      return { label: status, color: "crimson" };
    case "due":
    case "overdue":
      return { label: status, color: "amber" };
    default:
      return { label: status, color: "slate" };
  }
}
