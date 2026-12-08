import { test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import { latestManagerRejection } from "../lib/timesheet-manager-rejection";

test("uses the most recent manager rejection rather than a later unrelated status", () => {
  deepStrictEqual(latestManagerRejection([
    { new_status: "manager_rejected", created_at: "2026-12-07T09:00:00Z", changed_by: "manager", note: "Rejected by Old Manager: Old reason" },
    { new_status: "approved", created_at: "2026-12-09T09:00:00Z", changed_by: "crm_staff", note: "Approved" },
    { new_status: "manager_rejected", created_at: "2026-12-08T09:00:00Z", changed_by: "manager", note: "Rejected by Jane Smith: Wrong hours: please correct Tuesday" },
  ]), { managerName: "Jane Smith", reason: "Wrong hours: please correct Tuesday" });
});
test("preserves plain rejection notes and does not invent a manager name", () => {
  deepStrictEqual(latestManagerRejection([{ new_status: "manager_rejected", created_at: "2026-12-08T09:00:00Z", changed_by: "manager", note: "Please correct the hours" }]), { managerName: "Not recorded", reason: "Please correct the hours" });
});
test("does not show rejection details without a rejection log", () => {
  strictEqual(latestManagerRejection([]), null);
});
