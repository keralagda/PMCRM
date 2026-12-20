import { cookies } from "next/headers";

/**
 * Production login (Supabase Auth).
 * - The login API stores the access token in the `sb-access-token` cookie.
 * - Every request verifies the token against Supabase.
 * - OWNER_ID is the single tenant for this deployment.
 * Local dev keeps the DEV_OWNER_ID stub and never needs this file.
 */

export function supabaseConfigured(): boolean {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export async function verifySupabaseUser(token: string): Promise<{ id: string; email?: string } | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || !token) return null;
  try {
    const r = await fetch(`${url.replace(/\/$/, "")}/auth/v1/user`, {
      headers: { apikey: anon, Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!r.ok) return null;
    const user = (await r.json()) as { id?: string; email?: string };
    if (!user.id) return null;
    return { id: user.id, email: user.email };
  } catch {
    return null;
  }
}

export async function getAccessToken(): Promise<string | null> {
  try {
    const store = await cookies();
    const t = store.get("sb-access-token")?.value;
    if (t) return t;
  } catch {
    /* cookies() outside request scope */
  }
  return null;
}

export function productionOwner(): string | null {
  return process.env.OWNER_ID ?? null;
}
