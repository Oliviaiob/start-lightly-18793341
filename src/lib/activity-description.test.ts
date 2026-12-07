import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatActivityDescription } from "./activity-description";

describe("activity metadata formatting", () => {
  const activity = { activity_type: "candidate_application", entity_type: "booking", description: null as string | null };

  it("consumes app metadata instead of displaying its JSON", () => {
    const result = formatActivityDescription({ ...activity, description: JSON.stringify({ source: "app", shift_date: "2026-12-05", within_24h: false, client_name: "Little Cubs SEND" }) });
    assert.ok(result.includes("Little Cubs SEND"));
    assert.ok(result.includes("5 Dec"));
    assert.ok(!result.includes("{") && !result.includes("within_24h"));
  });

  it("preserves the cancellation event rather than treating it as an application", () => {
    const result = formatActivityDescription({ ...activity, activity_type: "candidate_cancellation", description: JSON.stringify({ candidate_name: "Test Candidate", client_name: "Test Client", shift_date: "2026-12-05" }) });
    assert.ok(result.includes("cancelled"));
    assert.ok(!result.includes("applied"));
  });

  it("preserves existing plain-text descriptions", () => {
    const description = "Existing recruiter activity";
    assert.equal(formatActivityDescription({ ...activity, description }), description);
    assert.equal(formatActivityDescription({ ...activity, description }, "candidate"), description);
  });

  it("formats candidate app applications with client, full date and source", () => {
    const description = JSON.stringify({ source: "app", shift_date: "2026-12-05", within_24h: false, client_name: "Little Cubs SEND" });
    assert.equal(formatActivityDescription({ ...activity, description }, "candidate"), "Applied for shift at Little Cubs SEND on 5 Dec 2026 (via app)");
    assert.equal(formatActivityDescription({ ...activity, description }, "notification"), "Applied for shift at Little Cubs SEND on 5 Dec 2026 (via app)");
  });

  it("keeps notification cancellation wording unchanged", () => {
    const description = JSON.stringify({ candidate_name: "Test Candidate", shift_date: "2026-12-05", client_name: "Little Cubs SEND", source: "app" });
    assert.equal(formatActivityDescription({ ...activity, activity_type: "candidate_cancellation", description }, "notification"), "Test Candidate has cancelled their confirmed shift on Sat, 5 Dec at Little Cubs SEND.");
  });

  it("preserves notification plain text and missing-description fallback", () => {
    assert.equal(formatActivityDescription({ ...activity, description: "Existing recruiter activity" }, "notification"), "Existing recruiter activity");
    assert.equal(formatActivityDescription(activity, "notification"), "candidate_application booking");
    const result = formatActivityDescription({ ...activity, description: '{"client_name":' }, "notification");
    assert.equal(result, "candidate_application booking");
  });

  it("preserves candidate event types and only marks app activity as via app", () => {
    const description = JSON.stringify({ source: "crm", shift_date: "2026-12-05", client_name: "Little Cubs SEND" });
    assert.equal(formatActivityDescription({ ...activity, activity_type: "candidate_cancellation", description }, "candidate"), "Cancelled shift at Little Cubs SEND on 5 Dec 2026");
    assert.equal(formatActivityDescription({ ...activity, description: null }, "candidate"), "candidate_application");
  });

  it("handles incomplete and malformed metadata without leaking JSON or invalid dates", () => {
    for (const description of ['{"client_name":', '{"shift_date":"invalid"}', '{}']) {
      const result = formatActivityDescription({ ...activity, description });
      assert.ok(result.length > 0);
      assert.ok(!result.includes("{") && !result.includes("Invalid Date"));
    }
  });
});