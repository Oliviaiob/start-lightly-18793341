import { readFileSync } from "node:fs";
import { strictEqual } from "node:assert";
import { describe, it } from "node:test";

// Exercise the detail page's actual predicates without importing its router or
// changing shared helpers used outside this narrowly scoped page amendment.
const source = readFileSync(new URL("../routes/_authenticated/timesheets.$id.tsx", import.meta.url), "utf8");
function pagePredicate(name: string, sub: { status: string }, log: { new_status: string }[]) {
  const expression = source.match(new RegExp(`const ${name} = (.+);`))?.[1];
  if (!expression) throw new Error(`Missing detail-page predicate: ${name}`);
  return new Function("sub", "log", `return (${expression});`)(sub, log) as boolean;
}

describe("timesheet detail manager send rules", () => {
  it("allows every ready_to_review timesheet, with or without a rejection", () => {
    for (const log of [[], [{ new_status: "manager_rejected" }]]) {
      strictEqual(pagePredicate("showManagerSend", { status: "ready_to_review" }, log), true);
    }
  });
  it("does not expose this action for other statuses", () => {
    for (const status of ["in_progress", "awaiting_manager", "manager_rejected", "submitted_to_soar", "approved", "paid", "void"]) {
      strictEqual(pagePredicate("showManagerSend", { status }, [{ new_status: "manager_rejected" }]), false);
    }
  });
  it("recognises any previous manager rejection, not just the latest entry", () => {
    const sub = { status: "ready_to_review" };
    strictEqual(pagePredicate("hasManagerRejection", sub, []), false);
    strictEqual(pagePredicate("hasManagerRejection", sub, [{ new_status: "ready_to_review" }]), false);
    strictEqual(pagePredicate("hasManagerRejection", sub, [{ new_status: "manager_rejected" }, { new_status: "ready_to_review" }]), true);
  });
});