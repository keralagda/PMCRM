import { q } from "@/lib/db";
import { getStaffContext } from "@/lib/auth-field";
export const dynamic = "force-dynamic";

// Private files: authenticated access only. No public URL (V).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getStaffContext();
  if (!ctx) return Response.json({ error: "Not signed in." }, { status: 401 });
  const { id } = await params;
  const r = await q(ctx.owner, "select id, bucket, object_key, name, mime, size_bytes, entity_type, entity_id from files where id=$1 and owner_id=$2 limit 1", [id, ctx.owner]);
  if (!r.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
  // Local/dev: return metadata. Prod: mint short-lived Vercel Blob / S3 signed URL here.
  return Response.json({ file: r.rows[0], url: null, note: "Metadata only in dev. Prod mints signed URL." });
}
