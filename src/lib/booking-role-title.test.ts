import { test } from "node:test";
import { strictEqual, throws } from "node:assert";
import { normalizeRoleTitle } from "./booking-role-title";

test("requires a job position / role title", () => {
  throws(() => normalizeRoleTitle("   "), /Enter a job position \/ role title/);
  throws(() => normalizeRoleTitle(null));
});

test("keeps free text, trimmed", () => {
  strictEqual(normalizeRoleTitle("  1:1 Teaching Assistant "), "1:1 Teaching Assistant");
});