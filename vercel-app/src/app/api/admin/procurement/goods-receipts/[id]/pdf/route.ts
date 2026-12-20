import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { ApiError } from "@/lib/accounting";
import { goodsReceiptPdf } from "@/lib/pdf";

export const dynamic = "force-dynamic";

/** PDF goods receipt. Admin only, owner-scoped. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const { id } = await params;
  try {
    const { buf, filename } = await goodsReceiptPdf(ctx!.owner, id);
    return new Response(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename.replace(/"/g, "")}"`,
        "Content-Length": String(buf.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof ApiError) return Response.json({ error: e.message }, { status: e.status });
    console.error("goods receipt pdf error", e);
    return Response.json({ error: "Server error." }, { status: 500 });
  }
}
