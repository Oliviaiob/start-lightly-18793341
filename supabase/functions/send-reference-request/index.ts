import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { reference_id } = await req.json();
    if (!reference_id) throw new Error("reference_id is required");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: ref, error: refErr } = await supabase
      .from("references")
      .select("*, candidates!candidate_id(first_name, last_name)")
      .eq("id", reference_id)
      .single();

    if (refErr || !ref) throw new Error("Reference not found");
    if (!ref.referee_email) throw new Error("No referee email on this reference");

    const cand = ref.candidates as { first_name: string | null; last_name: string | null } | null;
    const candidateName = `${cand?.first_name ?? ""} ${cand?.last_name ?? ""}`.trim() || "our candidate";
    const refTypeLabel = ref.ref_type === "character" ? "Character Reference" : "Work Reference";
    const refTypePath = ref.ref_type === "character" ? "character" : "work";
    const formUrl = `https://jobs.burrostaffing.co.uk/references/${refTypePath}/${ref.unique_token}`;
    const codeEntryUrl = `https://jobs.burrostaffing.co.uk/references/code`;
    const fromEmail = Deno.env.get("FROM_EMAIL") ?? "noreply@burrostaffing.co.uk";

    const emailBody = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#f4f6f9; margin:0; padding:32px 16px;">
  <div style="max-width:580px; margin:0 auto; background:#fff; border-radius:12px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.08);">
    <div style="background:#111D2E; padding:28px 32px;">
      <img src="https://burro-crm.lovable.app/__l5e/assets-v1/14e3f534-7b94-47b0-b220-eb5fe5ff6f8b/burro-logo-light.png" alt="Burro Staffing" style="height:64px;object-fit:contain" />
      <p style="margin:4px 0 0; color:#E8653A; font-size:13px;">Compliance &amp; Reference Team</p>
    </div>
    <div style="padding:32px;">
      <h2 style="color:#111D2E; font-size:18px; margin:0 0 16px;">Reference Request — ${refTypeLabel}</h2>
      <p style="color:#111D2E; font-size:15px; line-height:1.6;">Dear ${ref.referee_name ?? "Referee"},</p>
      <p style="color:#111D2E; font-size:15px; line-height:1.6;">
        You have been named as a <strong>${refTypeLabel}</strong> for <strong>${candidateName}</strong>,
        who has applied to work with one of our clients through Burro Staffing.
      </p>
      <p style="color:#111D2E; font-size:15px; line-height:1.6;">
        We would be very grateful if you could complete a short online reference form — it takes around 5 minutes.
      </p>
      <div style="text-align:center; margin:28px 0;">
        <a href="${formUrl}"
           style="display:inline-block; background:#E8653A; color:#111D2E; text-decoration:none;
                  font-weight:700; font-size:15px; padding:14px 32px; border-radius:8px;">
          Complete Reference Form →
        </a>
      </div>
      <p style="color:#6B6880; font-size:12px; word-break:break-all; text-align:center;">
        Or paste this link into your browser:<br>${formUrl}
      </p>
      ${ref.short_code ? `
      <div style="margin:24px 0; padding:16px; background:#f8fafc; border:1px solid #E8E6EF; border-radius:8px; text-align:center;">
        <p style="margin:0 0 6px; color:#6B6880; font-size:12px;">Alternatively, visit <a href="${codeEntryUrl}" style="color:#E8653A;">${codeEntryUrl}</a> and enter your reference code:</p>
        <p style="margin:0; font-family:monospace; font-size:26px; font-weight:700; letter-spacing:6px; color:#111D2E;">${ref.short_code}</p>
      </div>` : ""}
      <hr style="border:none; border-top:1px solid #E8E6EF; margin:24px 0;">
      <p style="color:#6B6880; font-size:12px; margin:0;">
        This request was sent on behalf of Burro Staffing. If you have any questions please reply to this email.
        Your reference will be kept confidential.
      </p>
    </div>
  </div>
</body>
</html>`;

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [ref.referee_email],
        subject: `Reference request for ${candidateName} — Burro Staffing`,
        html: emailBody,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text();
      throw new Error(`Resend API error: ${errText}`);
    }

    // Mark as requested, set reminder tracking
    const now = new Date();
    const nextReminder = new Date(now);
    nextReminder.setDate(nextReminder.getDate() + 2);

    await supabase
      .from("references")
      .update({
        status: "requested",
        requested_at: ref.requested_at ?? now.toISOString(), // don't overwrite on resend
        reminder_stage: 0,
        next_reminder_at: nextReminder.toISOString(),
      })
      .eq("id", reference_id);

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
