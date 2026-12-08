// send-message is QUEUE-ONLY. It never sends. Non-internal messages go into the outbox as
// pending_approval; only release-outbox sends them, after Olivia approves.
import { adminClient, identify, deny, corsHeaders } from "./auth.ts";

const CHANNEL_MAP: Record<string, string> = {
  whatsapp: "whatsapp",
  sms: "sms",
  email: "email",
  app: "in_app",
  in_app: "in_app",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  // Signed-in CRM staff or internal callers only.
  const caller = await identify(req);
  if (!caller) return deny(401, "Unauthorized");
  if (caller.kind === "user" && !caller.isStaff) return deny(403, "Forbidden");

  try {
    const admin = adminClient();
    const { candidate_id, recruiter_id, content, channel, candidate_phone } = await req.json();
    const ch = String(channel ?? "internal");

    // Internal notes are never delivered to anyone, so they can be stored directly.
    if (ch === "internal") {
      const { data, error } = await admin.from("messages").insert({
        candidate_id, recruiter_id, content, direction: "outbound", channel: "internal", status: "sent",
      }).select().single();
      if (error) throw error;
      return json({ message: data });
    }

    const outboxChannel = CHANNEL_MAP[ch];
    if (!outboxChannel) return json({ error: `Unsupported channel: ${ch}` }, 400);
    if (!candidate_id || !String(content ?? "").trim()) return json({ error: "candidate_id and content are required" }, 400);

    // Who wrote it (for the audit trail)
    let createdBy = "system";
    if (caller.kind === "user") {
      const { data: p } = await admin.from("profiles").select("first_name").eq("id", caller.userId).maybeSingle();
      createdBy = String(p?.first_name ?? "crm").toLowerCase();
    }

    const { data: row, error: obErr } = await admin.from("outbox").insert({
      created_by: createdBy,
      entity_type: "candidate",
      entity_id: candidate_id,
      item_type: "candidate_message",
      channel: outboxChannel,
      recipient_type: "candidate",
      recipient_id: candidate_id,
      recipient_label: candidate_phone ?? "candidate",
      subject: outboxChannel === "email" ? "A message from Burro Staffing" : null,
      body: String(content),
      level: 2,
      status: "pending_approval",
    }).select("id, status").single();
    if (obErr) throw obErr;

    return json({
      queued: true,
      outbox_id: row.id,
      message: {
        id: row.id, candidate_id, recruiter_id: recruiter_id ?? null, content: String(content),
        direction: "outbound", channel: ch, status: "pending_approval",
      },
    });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
