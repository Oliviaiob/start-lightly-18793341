// submit-manager-approval: public (token is the protection). Records a client manager's decision on one
// timesheet. decision = "approve" (default, for the old page) or "reject". The update only succeeds while the
// timesheet is still awaiting_manager, so a decision can never be changed or recorded twice.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const token = body.token;
    const decision = body.decision === "reject" ? "reject" : body.decision === undefined || body.decision === "approve" ? "approve" : null;
    const managerName = clean(body.manager_name, 120);
    const managerPosition = clean(body.manager_position, 120) || null;
    const signature = typeof body.manager_signature === "string" ? body.manager_signature : "";
    const reason = clean(body.reason, 2000);

    if (typeof token !== "string" || !UUID.test(token)) return json({ error: "link_expired" }, 404);
    if (!decision) return json({ error: "invalid_decision" }, 400);
    if (!managerName) return json({ error: "manager_name required" }, 400);
    if (decision === "approve" && !signature.startsWith("data:image/png;base64,")) return json({ error: "manager_signature required" }, 400);
    if (decision === "approve" && signature.length > 500_000) return json({ error: "signature too large" }, 400);
    if (decision === "reject" && !reason) return json({ error: "reason required" }, 400);

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: sub, error: subErr } = await supabase
      .from("timesheet_submissions")
      .select("id, status, manager_approval_token_expires_at, status_history")
      .eq("manager_approval_token", token)
      .maybeSingle();

    if (subErr) { console.error("timesheet lookup failed:", subErr.message); return json({ error: "server_error" }, 500); }
    if (!sub) return json({ error: "link_expired" }, 404);
    if (sub.status !== "awaiting_manager") {
      return json({ error: "already_actioned", final_status: sub.status === "manager_rejected" ? "rejected" : "approved" }, 400);
    }
    if (sub.manager_approval_token_expires_at && new Date(sub.manager_approval_token_expires_at) < new Date()) {
      return json({ error: "link_expired" }, 400);
    }

    const now = new Date().toISOString();
    const history = (sub.status_history as unknown[]) ?? [];
    let update: Record<string, unknown>;
    let newStatus: string;
    let note: string;

    if (decision === "approve") {
      const { data: shifts } = await supabase.from("timesheet_submission_shifts").select("submitted_start, submitted_end, break_minutes").eq("submission_id", sub.id);
      let totalMins = 0; let totalBreak = 0;
      for (const s of (shifts ?? []) as Array<{ submitted_start: string | null; submitted_end: string | null; break_minutes: number | null }>) {
        if (s.submitted_start && s.submitted_end) {
          const [sh, sm] = s.submitted_start.split(":").map(Number);
          const [eh, em] = s.submitted_end.split(":").map(Number);
          totalMins += (eh * 60 + em) - (sh * 60 + sm);
          totalBreak += s.break_minutes ?? 0;
        }
      }
      newStatus = "submitted_to_soar"; // database value kept as-is; label rename is on the parked list
      note = `Approved by ${managerName}`;
      update = {
        manager_name: managerName, manager_position: managerPosition, manager_signature: signature, manager_signed_at: now,
        status: newStatus, approval_method: "email_link",
        total_submitted_hours: Math.round(Math.max(0, (totalMins - totalBreak) / 60) * 100) / 100,
        total_break_minutes: totalBreak,
      };
    } else {
      newStatus = "manager_rejected";
      note = `Rejected by ${managerName}: ${reason}`;
      update = { manager_name: managerName, manager_position: managerPosition, status: newStatus, approval_method: "email_link" };
    }

    // One step: only succeeds if still awaiting_manager, so a second click or a race cannot change the decision.
    const { data: changed, error: updErr } = await supabase
      .from("timesheet_submissions")
      .update({ ...update, status_history: [...history, { status: newStatus, changed_at: now, changed_by: "manager", note }], updated_at: now })
      .eq("id", sub.id)
      .eq("status", "awaiting_manager")
      .select("id");
    if (updErr) return json({ error: "server_error" }, 500);
    if (!changed || changed.length === 0) return json({ error: "already_actioned" }, 400);

    await supabase.from("timesheet_status_log").insert({
      submission_id: sub.id, previous_status: "awaiting_manager", new_status: newStatus, changed_by: "manager", note,
    });

    if (decision === "approve") {
      const { data: shifts } = await supabase.from("timesheet_submission_shifts")
        .select("id, submitted_start, submitted_end, scheduled_start, scheduled_end").eq("submission_id", sub.id);
      const disc = ((shifts ?? []) as Array<Record<string, string | null>>).filter((s) => s.submitted_start !== s.scheduled_start || s.submitted_end !== s.scheduled_end);
      if (disc.length) {
        await supabase.from("timesheet_submissions").update({ hours_discrepancy: true }).eq("id", sub.id);
        for (const s of disc) await supabase.from("timesheet_submission_shifts").update({ hours_discrepancy_flagged: true }).eq("id", s.id);
      }
    }

    return json({ ok: true, decision, manager_name: managerName });
  } catch (_err) {
    return json({ error: "server_error" }, 500);
  }
});
