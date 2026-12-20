import { supabaseConfigured } from "@/lib/auth-supabase";

export const dynamic = "force-dynamic";

/** Production login: checks email + password with Supabase and stores the token in a cookie. */
export async function POST(req: Request) {
  if (!supabaseConfigured()) {
    return Response.json({ error: "Login is not set up. Add Supabase settings first." }, { status: 503 });
  }
  const body = (await req.json().catch(() => null)) as { email?: string; password?: string } | null;
  const email = body?.email?.trim();
  const password = body?.password;
  if (!email || !password) return Response.json({ error: "Email and password are required." }, { status: 400 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/$/, "");
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const r = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anon, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
  });
  const data = (await r.json().catch(() => null)) as { access_token?: string; expires_in?: number; msg?: string; message?: string } | null;
  if (!r.ok || !data?.access_token) {
    return Response.json({ error: data?.msg ?? data?.message ?? "Login failed. Check email and password." }, { status: 401 });
  }
  const maxAge = Math.max(Number(data.expires_in ?? 3600), 60);
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "set-cookie": `sb-access-token=${encodeURIComponent(data.access_token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}`,
    },
  });
}
