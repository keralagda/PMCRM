import { q } from "@/lib/db";
import { getStaffContext } from "@/lib/auth-field";

export const dynamic = "force-dynamic";

const ALLOWED = ["kpi_card", "data_table", "filter", "chart", "form", "action_button"];

export default async function PublishedPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getStaffContext();
  if (!ctx) return <main style={{ padding: 24 }}><h1>403 Forbidden</h1><p>Sign in to view this page.</p></main>;
  const r = await q(ctx.owner, "select name, status, layout, allowed_roles from custom_pages where id=$1 and owner_id=$2 and status='Published' limit 1", [id, ctx.owner]);
  const page = r.rows[0] as { name: string; layout: { components?: { type: string; source?: string }[] }; allowed_roles: string[] } | undefined;
  if (!page) return <main style={{ padding: 24 }}><h1>Not found</h1><p>This page is not published.</p></main>;
  const roles = Array.isArray(page.allowed_roles) ? page.allowed_roles : ["admin", "super_admin"];
  if (!roles.includes(ctx.role)) return <main style={{ padding: 24 }}><h1>403 Forbidden</h1><p>This page is not available for your role.</p></main>;
  const comps = Array.isArray(page.layout?.components) ? page.layout.components : [];
  return (
    <main style={{ padding: 24 }}>
      <h1>{page.name}</h1>
      {comps.map((c, i) => ALLOWED.includes(c?.type) ? (
        <div key={i} style={{ border: "1px solid #cbd5e1", padding: 12, marginBottom: 8 }}>
          <strong>{c.type}</strong> · data source: {c.source ?? "not bound"}
          <p style={{ fontSize: 12 }}>Live values load from the bound source. No sample values shown.</p>
        </div>
      ) : null)}
      {comps.length === 0 && <p>This page has no components.</p>}
    </main>
  );
}
