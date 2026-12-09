// Paused by Elliot (CTO), 9 Dec 2026 — T7 review.
// Not used by the jobs site (it saves applications itself). The old code was public, could change existing candidates' details and failed on every new application.
// The previous version is in git history (commit before this one). Rebuild before switching back on.
Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  return new Response(JSON.stringify({ error: "This endpoint is paused" }), { status: 503, headers: { "Content-Type": "application/json" } });
});
