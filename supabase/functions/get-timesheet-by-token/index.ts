// get-timesheet-by-token: public (token is the protection). Returns ONLY what a client manager needs
// to review one timesheet. Wrong, unknown or expired tokens all get the same "link_expired" reply.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function finalStatus(status: string): "approved" | "rejected" {
  return status === "manager_rejected" ? "rejected" : "approved";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { token } = await req.json().catch(() => ({}));
    if (typeof token !== "string" || !UUID.test(token)) return json({ error: "link_expired" }, 404);

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: sub, error: subErr } = await supabase
      .from("timesheet_submissions")
      .select("id, status, week_ending, role, booking_reference, manager_approval_token_expires_at, candidates(first_name, last_name), clients(company_name, display_name)")
      .eq("manager_approval_token", token)
      .maybeSingle();

    // A database fault must not look like a bad link (that hid a broken lookup before 8 Dec 2026).
    if (subErr) { console.error("timesheet lookup failed:", subErr.message); return json({ error: "server_error" }, 500); }
    if (!sub) return json({ error: "link_expired" }, 404);
    if (sub.status !== "awaiting_manager") return json({ error: "already_actioned", final_status: finalStatus(sub.status) }, 400);
    if (sub.manager_approval_token_expires_at && new Date(sub.manager_approval_token_expires_at) < new Date()) {
      return json({ error: "link_expired" }, 400);
    }

    const { data: shifts } = await supabase
      .from("timesheet_submission_shifts")
      .select("id, shift_date, submitted_start, submitted_end, break_minutes")
      .eq("submission_id", sub.id)
      .order("shift_date");

    return json({
      submission: {
        week_ending: sub.week_ending,
        role: sub.role,
        booking_reference: sub.booking_reference,
        candidates: sub.candidates,
        // Managers see the client's candidate-facing display name, falling back to the company name.
        clients: sub.clients ? { name: (sub.clients as any).display_name?.trim() || (sub.clients as any).company_name || null } : null,
      },
      shifts: shifts ?? [],
    });
  } catch (_err) {
    return json({ error: "server_error" }, 500);
  }
});
