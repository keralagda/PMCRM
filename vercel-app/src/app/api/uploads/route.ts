import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
export const dynamic = "force-dynamic";

// Presigned-style metadata endpoint (V).
// Prod: Vercel Blob / S3 presigned POST here; direct-to-storage so large
// photos never hit Serverless Function payload limits. Dev: store metadata.
const ALLOWED = new Set(["image/jpeg","image/png","image/webp","application/pdf"]);
const MAX = 15 * 1024 * 1024; // 15 MB

export async function POST(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? "file");
  const mime = String(body?.mime ?? "");
  const size = Number(body?.sizeBytes ?? 0);
  if (!ALLOWED.has(mime)) return Response.json({ error: "Allowed: jpeg, png, webp, pdf." }, { status: 400 });
  if (!(size > 0) || size > MAX) return Response.json({ error: "File must be 1 byte to 15 MB." }, { status: 400 });
  const bucket = process.env.BLOB_READ_WRITE_TOKEN ? "vercel-blob" : "dev-local";
  const objectKey = `${ctx!.owner}/${Date.now()}-${name.replace(/[^A-Za-z0-9._-]/g, "_")}`;
  const r = await q(ctx!.owner, `insert into files (owner_id, bucket, object_key, name, size_bytes, mime, entity_type, entity_id)
    values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
    [ctx!.owner, bucket, objectKey, name, size, mime, body?.entityType ?? null, body?.entityId ?? null]);
  // Prod: return presigned URL here. Dev: client uploads via this metadata record only.
  return Response.json({ file: r.rows[0], uploadUrl: bucket === "dev-local" ? null : "presigned", note: bucket === "dev-local" ? "Dev metadata only." : "Upload directly to signed URL." }, { status: 201 });
}
