import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { lookupMachineForStaff } from "@/lib/machine-profile";

export const dynamic = "force-dynamic";

/**
 * Staff QR lookup. Accepts the full QR payload or a plain serial.
 * Only machines on a job assigned to the signed-in staff member.
 * Returns no price or cost fields.
 */
export async function GET(req: Request) {
  const ctx = await getStaffContext();
  const denied = guardStaff(ctx);
  if (denied) return denied;
  const code = new URL(req.url).searchParams.get("code") ?? "";
  if (!code.trim()) return Response.json({ error: "Enter or scan a QR code." }, { status: 400 });
  const result = await lookupMachineForStaff(ctx!.owner, ctx!.staffId, code);
  if (result.status === "not_found") return Response.json({ error: "Machine not found. Check the code and try again." }, { status: 404 });
  if (result.status === "not_assigned") return Response.json({ error: "You have no assigned job for this machine." }, { status: 403 });
  return Response.json({ machine: result.profile.machine, latestMeter: result.profile.latestMeter, kits: result.profile.kits, jobs: result.jobs });
}
