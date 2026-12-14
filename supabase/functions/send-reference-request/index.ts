// send-reference-request — rebuilt 14 Dec 2026 (Elliot). Emails a referee their reference form link.
// Safe pattern (same as update-reference-email): staff or internal callers only; sends through deliver()
// (testing-mode gate + 9am-6pm weekday window); outside hours it queues in reference_send_queue and
// release-outbox sends it when the window opens. The reference is only marked "requested" once the email
// has actually gone. Reminders (chase-references) stay off until Olivia switches them on.
// deno-lint-ignore-file no-explicit-any
import { adminClient, identify, deny, corsHeaders } from "./auth.ts";
import { deliver } from "./deliver.ts";

const BASE_URL = "https://references.burrostaffing.co.uk";
const LOGO = "https://burro-crm.lovable.app/__l5e/assets-v1/14e3f534-7b94-47b0-b220-eb5fe5ff6f8b/burro-logo-light.png";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const caller = await identify(req);
  if (!caller) return deny(401, "Unauthorized");
  if (caller.kind === "user" && !caller.isStaff) return deny(403, "Forbidden");

  try {
    const admin = adminClient();
    const { reference_id, from_queue } = await req.json();
    if (!reference_id) throw new Error("reference_id is required");

    const { data: ref, error: refErr } = await admin
      .from("references")
      .select("id, ref_type, ref_number, referee_name, referee_email, unique_token, short_code, requested_at, status, candidates!candidate_id(first_name, last_name)")
      .eq("id", reference_id)
      .single();
    if (refErr || !ref) throw new Error("Reference not found");
    const to = String(ref.referee_email ?? "").trim();
    if (!to || !to.includes("@")) throw new Error("No valid referee email on this reference");
    if (ref.status === "received") throw new Error("This reference has already been received");

    // Make sure the reference has a form link token and a short code.
    let token: string = ref.unique_token;
    let code: string | null = ref.short_code;
    if (!token || !code) {
      token = token || crypto.randomUUID();
      if (!code) {
        const { data: gen } = await admin.rpc("generate_short_code");
        code = typeof gen === "string" ? gen : null;
      }
      const { error: tErr } = await admin.from("references").update({ unique_token: token, short_code: code }).eq("id", reference_id);
      if (tErr) throw new Error(`Could not prepare the reference link: ${tErr.message}`);
    }

    const cand = ref.candidates as { first_name: string | null; last_name: string | null } | null;
    const candidateName = `${(cand?.first_name ?? "").trim()} ${(cand?.last_name ?? "").trim()}`.trim() || "our candidate";
    const isCharacter = ref.ref_type === "character";
    const typeLabel = isCharacter ? "Character Reference" : "Work Reference";
    const formUrl = `${BASE_URL}/references/${isCharacter ? "character" : "work"}/${token}`;
    const codeUrl = `${BASE_URL}/references/code`;

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f4f6f9;margin:0;padding:32px 16px;">
  <div style="max-width:580px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
    <div style="background:#111D2E;padding:28px 32px;">
      <img src="${LOGO}" alt="Burro Staffing" style="height:64px;object-fit:contain" />
      <p style="margin:4px 0 0;color:#B8A9E3;font-size:13px;">Compliance &amp; Reference Team</p>
    </div>
    <div style="padding:32px;">
      <h2 style="color:#111D2E;font-size:18px;margin:0 0 16px;">Reference Request — ${typeLabel}</h2>
      <p style="color:#111D2E;font-size:15px;line-height:1.6;">Dear ${esc(ref.referee_name ?? "Referee")},</p>
      <p style="color:#111D2E;font-size:15px;line-height:1.6;">You have been named as a <strong>${typeLabel.toLowerCase()}</strong> for <strong>${esc(candidateName)}</strong>, who has applied to work with one of our clients through Burro Staffing.</p>
      <p style="color:#111D2E;font-size:15px;line-height:1.6;">We would be very grateful if you could complete a short online reference form. It takes around 5 minutes.</p>
      <div style="text-align:center;margin:28px 0;">
        <a href="${formUrl}" style="display:inline-block;background:#B8A9E3;color:#111D2E;text-decoration:none;font-weight:700;font-size:15px;padding:14px 32px;border-radius:8px;">Complete Reference Form →</a>
      </div>
      <p style="color:#6B6880;font-size:12px;word-break:break-all;text-align:center;">Or paste this link into your browser:<br>${formUrl}</p>
      ${code ? `<div style="margin:24px 0;padding:16px;background:#f8fafc;border:1px solid #E8E6EF;border-radius:8px;text-align:center;">
        <p style="margin:0 0 6px;color:#6B6880;font-size:12px;">Alternatively, visit <a href="${codeUrl}" style="color:#4A1B6D;">${codeUrl}</a> and enter your reference code:</p>
        <p style="margin:0;font-family:monospace;font-size:26px;font-weight:700;letter-spacing:6px;color:#111D2E;">${code}</p>
      </div>` : ""}
      <hr style="border:none;border-top:1px solid #E8E6EF;margin:24px 0;">
      <p style="color:#6B6880;font-size:12px;margin:0;">This request was sent on behalf of Burro Staffing. If you have any questions please reply to this email. Your reference will be kept confidential.</p>
    </div>
  </div>
</body></html>`;

    const result = await deliver(admin, {
      source: "send-reference-request",
      channel: "email",
      to,
      subject: `Reference request for ${candidateName} — Burro Staffing`,
      html,
      windowKind: "standard",
    });

    if (result.status === "failed") throw new Error(`Email not sent: ${result.detail ?? "unknown error"}`);

    if (result.status === "held_hours") {
      if (!from_queue) {
        const { error: qErr } = await admin.from("reference_send_queue").insert({ reference_id, kind: "request" });
        if (qErr && qErr.code !== "23505") throw new Error(`Could not queue: ${qErr.message}`);
      }
      return json({ success: true, queued: true, delivered: false, message: "Outside sending hours (9am-6pm weekdays). Queued to send at the start of the next window." });
    }

    if (result.status !== "sent") {
      return json({ success: false, delivered: false, blocked: result.status, message: result.detail });
    }

    const now = new Date().toISOString();
    const { error: upErr } = await admin.from("references").update({
      status: "requested",
      requested_at: ref.requested_at ?? now,
      reminder_stage: 0,
      last_reminder_at: now,
      next_reminder_at: new Date(Date.now() + 2 * 86400000).toISOString(),
    }).eq("id", reference_id);
    if (upErr) throw new Error(`Email sent but the reference could not be updated: ${upErr.message}`);

    try {
      await admin.from("reference_activity_log").insert({ reference_id, event_type: "request_sent", metadata: { to, from_queue: !!from_queue } });
    } catch { /* activity log is best-effort */ }

    return json({ success: true, delivered: true, short_code: code });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return json({ error: message }, 400);
  }
});
