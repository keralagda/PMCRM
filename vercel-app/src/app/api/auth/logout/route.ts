export const dynamic = "force-dynamic";

/** Clears the login cookie. */
export async function POST() {
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "set-cookie": "sb-access-token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0",
    },
  });
}
