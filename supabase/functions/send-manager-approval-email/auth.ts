import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-internal-secret",
};

export type Caller =
  | { kind: "internal" }
  | { kind: "user"; userId: string; isStaff: boolean };

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export function adminClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
}

// Who is calling? internal (service key or shared vault secret), a signed-in user, or nobody.
export async function identify(req: Request): Promise<Caller | null> {
  const admin = adminClient();
  const authHeader = req.headers.get("Authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (bearer && serviceKey && safeEqual(bearer, serviceKey)) return { kind: "internal" };

  const headerSecret = req.headers.get("x-internal-secret") ?? "";
  if (headerSecret) {
    const { data } = await admin.rpc("get_internal_secret");
    if (typeof data === "string" && data && safeEqual(headerSecret, data)) return { kind: "internal" };
    return null;
  }

  if (!bearer) return null;
  const { data: u, error } = await admin.auth.getUser(bearer);
  if (error || !u?.user) return null;
  const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", u.user.id);
  const isStaff = (roles ?? []).some((r: { role: string }) => r.role === "admin" || r.role === "owner");
  return { kind: "user", userId: u.user.id, isStaff };
}

// Is this signed-in user the candidate with this id?
export async function ownsCandidate(userId: string, candidateId: string): Promise<boolean> {
  if (!userId || !candidateId) return false;
  const { data } = await adminClient()
    .from("candidates")
    .select("id")
    .eq("id", candidateId)
    .or(`candidate_user_id.eq.${userId},user_id.eq.${userId}`)
    .maybeSingle();
  return !!data;
}

export function deny(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
