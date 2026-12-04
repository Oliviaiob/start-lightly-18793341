import { test } from "node:test";
import { strictEqual } from "node:assert";
import { hasCandidateResponded } from "./shift-applications";

test("an offered crm_invite is not a candidate application", () => {
  strictEqual(hasCandidateResponded({ source: "crm_invite", status: "offered" }), false);
});
test("even a legacy pending crm_invite is not a self-application", () => {
  strictEqual(hasCandidateResponded({ source: "crm_invite", status: "pending" }), false);
});
test("candidate acceptance makes an invitation eligible for the shortlist", () => {
  strictEqual(hasCandidateResponded({ source: "crm_invite", status: "accepted" }), true);
});
test("explicit self-application makes a pending offer eligible for the shortlist", () => {
  strictEqual(hasCandidateResponded({ source: "self_application", status: "pending" }), true);
});