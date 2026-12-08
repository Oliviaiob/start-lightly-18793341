// TEMPORARILY DISABLED (8 Dec 2026, Elliot). A Lovable redeploy replaced the gated version of this
// function with an old one that sent without the testing-mode, hours and login checks. Until the gated
// version is restored, this refuses every call so nothing can be sent. Reference requests can be re-sent
// from the CRM once it is back. See burro_system-techplan.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-internal-secret" };
Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  return new Response(JSON.stringify({ success: false, disabled: true, error: "Reference requests are temporarily paused. Please try again later." }), {
    status: 503, headers: { ...cors, "Content-Type": "application/json" },
  });
});
