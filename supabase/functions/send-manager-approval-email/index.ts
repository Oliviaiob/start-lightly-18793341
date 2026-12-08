import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { identify, deny } from "./auth.ts";
import { deliver } from "./deliver.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  // CRM staff or internal callers only.
  const caller = await identify(req);
  if (!caller) return deny(401, "Unauthorized");
  if (caller.kind === "user" && !caller.isStaff) return deny(403, "Forbidden");

  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { submission_id } = await req.json();
    if (!submission_id) return json({ error: "submission_id required" }, 400);

    // clients has company_name / display_name (not "name"): the old lookup failed for every timesheet.
    const { data: sub, error: subErr } = await supabase
      .from("timesheet_submissions")
      .select("*, candidates(first_name, last_name), clients(company_name, display_name, contact_email, contact_name)")
      .eq("id", submission_id)
      .single();
    if (subErr || !sub) return json({ error: "Submission not found" }, 404);
    const clientName = sub.clients?.display_name?.trim() || sub.clients?.company_name || "";

    // Never send for a finished or voided timesheet.
    const BLOCKED = ["void", "approved", "paid", "submitted_to_soar"];
    if (BLOCKED.includes(String(sub.status))) {
      return json({ error: `This timesheet is ${sub.status} and cannot be sent to a manager` }, 409);
    }

    // A fresh link on every send: any earlier link stops working once this one is sent.
    const token = crypto.randomUUID();
    const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const managerEmail = sub.manager_email ?? sub.clients?.contact_email;
    if (!managerEmail) return json({ error: "No manager email on record" }, 400);

    const candidateName = `${sub.candidates?.first_name ?? ""} ${sub.candidates?.last_name ?? ""}`.trim();
    const weekLabel = new Date(sub.week_ending).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const approvalUrl = `https://clients.burrostaffing.co.uk/timesheets/${token}`;

    const { count } = await supabase.from("timesheet_submission_shifts").select("id", { count: "exact", head: true }).eq("submission_id", submission_id);

    const emailHtml = `
<!DOCTYPE html><html><body style="font-family:sans-serif;background:#F5F4F7;margin:0;padding:0;">
<div style="max-width:560px;margin:40px auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #E8E6EF;">
  <div style="background:#111D2E;padding:28px 32px;">
    <img src="https://burro-crm.lovable.app/__l5e/assets-v1/14e3f534-7b94-47b0-b220-eb5fe5ff6f8b/burro-logo-light.png" alt="Burro Staffing" style="height:64px;object-fit:contain" />
    <div style="color:#6B6880;font-size:12px;margin-top:4px;">Timesheet approval request</div>
  </div>
  <div style="padding:32px;">
    <p style="color:#111D2E;font-size:15px;margin:0 0 8px;">Hi ${sub.clients?.contact_name ?? "there"},</p>
    <p style="color:#475569;font-size:14px;line-height:1.6;margin:0 0 24px;">
      <strong style="color:#111D2E;">${candidateName}</strong> has submitted their timesheet for your review and approval.
    </p>
    <div style="background:#F5F4F7;border-radius:12px;padding:20px;margin-bottom:24px;">
      <table style="width:100%;font-size:13px;border-collapse:collapse;">
        <tr><td style="color:#6B6880;padding:4px 0;">Setting</td><td style="color:#111D2E;font-weight:500;text-align:right;">${clientName}</td></tr>
        <tr><td style="color:#6B6880;padding:4px 0;">Role</td><td style="color:#111D2E;font-weight:500;text-align:right;">${sub.role ?? "—"}</td></tr>
        <tr><td style="color:#6B6880;padding:4px 0;">Week ending</td><td style="color:#111D2E;font-weight:500;text-align:right;">${weekLabel}</td></tr>
        <tr><td style="color:#6B6880;padding:4px 0;">Booking ref</td><td style="color:#111D2E;font-weight:500;font-family:monospace;text-align:right;">${sub.booking_reference ?? "—"}</td></tr>
        <tr><td style="color:#6B6880;padding:4px 0;">Shifts</td><td style="color:#111D2E;font-weight:500;text-align:right;">${count ?? "—"}</td></tr>
      </table>
    </div>
    <a href="${approvalUrl}" style="display:block;text-align:center;background:#B8A9E3;color:#111D2E;font-weight:600;font-size:15px;padding:14px 24px;border-radius:10px;text-decoration:none;margin-bottom:20px;">
      Review &amp; approve timesheet →
    </a>
    <p style="color:#6B6880;font-size:11px;text-align:center;line-height:1.5;margin:0;">
      This link is secure and unique to you. Please do not share it.<br>
      It will expire on ${new Date(expires).toLocaleDateString("en-GB", { day:"numeric",month:"long",year:"numeric" })}.
    </p>
  </div>
  <div style="background:#F5F4F7;padding:16px 32px;border-top:1px solid #E8E6EF;">
    <p style="color:#6B6880;font-size:11px;margin:0;">Burro Staffing · <a href="mailto:hello@burrostaffing.co.uk" style="color:#4A1B6D;">hello@burrostaffing.co.uk</a></p>
  </div>
</div>
</body></html>`;

    // Exempt from approval (decided by Olivia). Testing-mode gate + standard hours window via deliver().
    const result = await deliver(supabase, {
      source: "send-manager-approval-email",
      channel: "email",
      to: managerEmail,
      subject: `Timesheet approval request — ${candidateName} · Week ending ${weekLabel}`,
      html: emailHtml,
      windowKind: "standard",
    });

    if (result.status === "failed") return json({ error: `Email not sent: ${result.detail ?? "unknown error"}` }, 502);
    if (result.status !== "sent") {
      // Nothing changed on the submission: it stays as it was and can be re-sent later.
      return json({ ok: false, delivered: false, blocked: result.status, message: result.detail }, 200);
    }

    await supabase.from("timesheet_submissions").update({
      manager_approval_token: token,
      manager_approval_token_expires_at: expires,
      manager_email: managerEmail,
      // Clear any previous manager decision so the manager signs afresh.
      manager_name: null,
      manager_position: null,
      manager_signature: null,
      manager_signed_at: null,
      status: "awaiting_manager",
      approval_method: "email_link",
      updated_at: new Date().toISOString(),
    }).eq("id", submission_id);

    await supabase.from("timesheet_status_log").insert({
      submission_id, previous_status: sub.status, new_status: "awaiting_manager",
      changed_by: "crm_staff", note: `Approval email sent to ${managerEmail}`,
    });

    return json({ ok: true, sent_to: managerEmail });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
