import QRCode from "qrcode";
import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { qrPayload } from "@/lib/qr";

export const dynamic = "force-dynamic";

/** SVG QR code for a machine. Admin only. Payload is the machine serial. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const { id } = await params;
  const r = await q<{ serial: string }>(ctx!.owner, "select serial from machines where owner_id=$1 and id=$2 limit 1", [ctx!.owner, id]);
  const serial = r.rows[0]?.serial;
  if (!serial) return Response.json({ error: "Machine not found." }, { status: 404 });
  const svg = await QRCode.toString(qrPayload(serial), { type: "svg", errorCorrectionLevel: "M", margin: 1, width: 240 });
  return new Response(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
