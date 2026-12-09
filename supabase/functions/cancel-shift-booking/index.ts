import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { identify, deny } from "./auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  // Staff only: cancelling a candidate's shift is a CRM action.
  const caller = await identify(req);
  if (!caller || (caller.kind === "user" && !caller.isStaff)) return deny(401, "Staff sign-in required");

  try {
    const { shift_id, booking_id } = await req.json();
    if (!shift_id || !booking_id) {
      return new Response(JSON.stringify({ error: "shift_id and booking_id required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Get the assignment and date needed to cancel the app-side offer.
    const { data: shift } = await supabase
      .from("temp_shifts")
      .select("candidate_id, shift_date")
      .eq("id", shift_id)
      .single();

    if (!shift) {
      return new Response(JSON.stringify({ error: "Shift not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const candidateId = shift.candidate_id;
    const shiftDate: string = shift.shift_date;

    // Cancel the app-side shift_offer if a candidate was assigned
    if (candidateId) {
      const shiftDateObj = new Date(shiftDate + "T00:00:00");
      const hoursUntilShift = (shiftDateObj.getTime() - Date.now()) / (1000 * 60 * 60);
      const within24h = hoursUntilShift >= 0 && hoursUntilShift < 24;

      await supabase
        .from("shift_offers")
        .update({
          status: "cancelled",
          cancelled_at: new Date().toISOString(),
          cancellation_within_24h: within24h,
        })
        .eq("booking_group_id", booking_id)
        .eq("candidate_id", candidateId)
        .eq("shift_date", shiftDate);

      // Also cancel their shortlist entry
      await supabase
        .from("shift_shortlist")
        .update({ status: "cancelled" })
        .eq("shift_id", shift_id)
        .eq("candidate_id", candidateId);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
