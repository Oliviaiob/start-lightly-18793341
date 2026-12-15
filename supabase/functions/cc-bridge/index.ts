// Command Centre bridge (Elliot, 14 Dec 2026).
// The Command Centre has its own database. This is the ONLY way it reaches Burro, and only for three things:
//   whoami       - confirm a Burro login belongs to a human admin (Olivia), for Command Centre sign-in
//   email_draft  - put a Burro agent's email into the outbox as pending_approval (never sent without Olivia)
//   owner_alert  - email Olivia's alert contacts (e.g. "Sophie needs your decision")
//   agent_status - the agent's pause switch (agent_status table, the single source of truth)
// Every call must carry the shared bridge password. The Command Centre keeps the password in its Vault; Burro keeps
// only its SHA-256 fingerprint (system_settings 'cc_bridge_secret_sha256'), so the password exists in one place only.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

function sameSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const sent = (req.headers.get("x-cc-bridge-secret") ?? "").trim();
  const { data: fp } = await db.from("system_settings").select("value").eq("key", "cc_bridge_secret_sha256").maybeSingle();
  const expected = typeof fp?.value === "string" ? fp.value : "";
  const sentHash = sent ? hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sent))) : "";
  if (!expected || !sameSecret(sentHash, expected)) return json({ error: "Unauthorized" }, 401);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }

  if (b.action === "whoami") {
    const token = str(b.token, 5000);
    if (!token) return json({ ok: false });
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return json({ ok: false });
    const { data: human } = await db.rpc("is_human_admin", { p_uid: data.user.id });
    return json({ ok: human === true, user_id: data.user.id, email: data.user.email });
  }

  if (b.action === "agent_status") {
    const agent = str(b.agent_id, 40);
    if (!agent) return json({ error: "Missing agent" }, 400);
    const { data, error } = await db.from("agent_status").select("execution_status").eq("agent_id", agent).maybeSingle();
    if (error) { console.error("[cc-bridge] agent_status", error); return json({ error: "Could not check" }, 500); }
    // Agents without a row (e.g. IO agents) have no Burro pause switch: active.
    return json({ ok: true, execution_status: data?.execution_status ?? "active" });
  }

  if (b.action === "email_draft") {
    const agent = str(b.agent_id, 40);
    const to = str(b.to_email, 200);
    const rtype = b.recipient_type as string;
    const subject = str(b.subject, 300);
    const body = str(b.body, 20000);
    if (!agent || !to || !subject || !body || !["candidate", "client", "referee"].includes(rtype)) return json({ error: "Missing fields" }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json({ error: "Invalid email" }, 400);
    const candidateId = typeof b.candidate_id === "string" && UUID.test(b.candidate_id) ? b.candidate_id : null;
    const name = str(b.recipient_name, 200);
    const { data, error } = await db.from("outbox").insert({
      created_by: agent, entity_type: candidateId ? "candidate" : "cc_agent_draft", entity_id: candidateId,
      item_type: rtype === "client" ? "client_message" : rtype === "candidate" ? "candidate_message" : "other",
      channel: "email", recipient_type: rtype, recipient_id: rtype === "candidate" ? candidateId : null,
      recipient_label: to, subject, body, level: 2, status: "pending_approval",
      review_notes: name ? `To: ${name}` : null,
    }).select("id,status").single();
    if (error) { console.error("[cc-bridge] email_draft", error); return json({ error: "Could not queue" }, 500); }
    return json({ ok: true, id: data.id, status: data.status });
  }

  if (b.action === "owner_alert") {
    const subject = str(b.subject, 200);
    const body = str(b.body, 8000);
    const ref = typeof b.ref_id === "string" && UUID.test(b.ref_id) ? b.ref_id : null;
    if (!subject || !body) return json({ error: "Missing fields" }, 400);
    const { data: s } = await db.from("system_settings").select("value").eq("key", "owner_alert_contacts").maybeSingle();
    const contacts = Array.isArray(s?.value) ? (s!.value as string[]) : [];
    let queued = 0;
    for (const c of contacts) {
      const { error } = await db.from("outbox").insert({
        created_by: "system", entity_type: "cc_decision", entity_id: ref, item_type: "internal_notice",
        channel: c.includes("@") ? "email" : "whatsapp", recipient_type: "olivia", recipient_label: c,
        subject, body, level: 1, status: "approved",
      });
      if (!error) queued++; else console.error("[cc-bridge] owner_alert", error);
    }
    return json({ ok: queued > 0, queued });
  }

  return json({ error: "Unknown action" }, 400);
});
