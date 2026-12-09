// Paused by Elliot (CTO), 9 Dec 2026 — T7 review.
// Not scheduled and not called by any app. The old code was public (anyone could trigger AI calls on the candidates mailbox) and failed to create candidates.
// The previous version is in git history (commit before this one). Rebuild before switching back on.
Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  return new Response(JSON.stringify({ error: "This endpoint is paused" }), { status: 503, headers: { "Content-Type": "application/json" } });
});
