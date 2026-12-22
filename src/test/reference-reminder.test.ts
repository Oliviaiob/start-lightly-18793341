import { strictEqual } from "node:assert";
import { describe, it } from "node:test";
import { REFERENCE_REMINDER_CONFIRMATION, referenceReminderOutcome } from "../lib/reference-reminder.ts";

describe("reference reminder responses", () => {
  it("uses the exact confirmation question", () => {
    strictEqual(REFERENCE_REMINDER_CONFIRMATION, "Email this referee a reminder now?");
  });

  it("shows the response message as a success only when success is true", () => {
    strictEqual(referenceReminderOutcome({ success: true, message: "Reminder emailed" }, null).success, true);
    strictEqual(referenceReminderOutcome({ success: true, message: "Reminder emailed" }, null).message, "Reminder emailed");
    strictEqual(referenceReminderOutcome({ success: false, message: "Reminder not emailed" }, null).success, false);
    strictEqual(referenceReminderOutcome({ success: false, message: "Reminder not emailed" }, null).message, "Reminder not emailed");
  });

  it("uses the response error before the invocation error", () => {
    strictEqual(
      referenceReminderOutcome({ success: false, error: "Referee has no email" }, { message: "Request failed" }).message,
      "Referee has no email",
    );
    strictEqual(referenceReminderOutcome(null, { message: "Request failed" }).message, "Request failed");
  });
});
