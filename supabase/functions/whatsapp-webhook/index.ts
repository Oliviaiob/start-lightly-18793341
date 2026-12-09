// Paused by Elliot (CTO), 9 Dec 2026 — T7 review.
// WhatsApp is used manually for now. The old code did not check messages really came from Twilio, so anyone could add fake messages to a candidate's thread. Rebuild with Twilio signature checks when WhatsApp goes into the app.
// The previous version is in git history (commit before this one). Rebuild before switching back on.
Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  return new Response("<Response></Response>", { headers: { "Content-Type": "text/xml" } });
});
