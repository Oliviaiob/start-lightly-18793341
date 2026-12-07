import { test } from "node:test";
import { deepStrictEqual, strictEqual } from "node:assert";
import {
  buildCandidateCancelledMessage,
  buildShiftCancelledByRecruiterMessage,
  buildShiftConfirmedMessage,
  buildShiftRejectedMessage,
  deriveBookingStatus,
  deriveShiftRowStatus,
  getCandidateShiftChipState,
} from "./booking-workflow";

test("deriveBookingStatus returns Cancelled, Open, Partially Filled, or Filled", () => {
  strictEqual(deriveBookingStatus("cancelled", [{ status: "confirmed", shift_status: "confirmed" }]), "Cancelled");
  strictEqual(deriveBookingStatus("active", [{ status: "unfilled", shift_status: "unfilled" }]), "Open");
  strictEqual(deriveBookingStatus("active", []), "Open");
  strictEqual(
    deriveBookingStatus("active", [
      { status: "confirmed", shift_status: "confirmed" },
      { status: "unfilled", shift_status: "unfilled" },
    ]),
    "Partially Filled",
  );
  strictEqual(
    deriveBookingStatus("active", [
      { status: "confirmed", shift_status: "confirmed" },
      { status: "cancelled", shift_status: "cancelled" },
    ]),
    "Filled",
  );
});

test("deriveShiftRowStatus returns Confirmed, Pending (n), or Unfilled", () => {
  deepStrictEqual(deriveShiftRowStatus({ status: "confirmed", shift_status: "confirmed" }, 2), {
    kind: "confirmed",
    label: "Confirmed",
  });
  deepStrictEqual(deriveShiftRowStatus({ status: "unfilled", shift_status: "unfilled" }, 3), {
    kind: "pending",
    label: "Pending (3)",
    count: 3,
  });
  deepStrictEqual(deriveShiftRowStatus({ status: "unfilled", shift_status: "unfilled" }, 0), {
    kind: "unfilled",
    label: "Unfilled",
  });
});

test("getCandidateShiftChipState distinguishes invites, pending, confirmed, and rejected", () => {
  strictEqual(getCandidateShiftChipState({ source: "crm_invite", status: "offered" }, false), null);
  strictEqual(getCandidateShiftChipState({ source: "crm_invite", status: "accepted" }, false), "pending");
  strictEqual(getCandidateShiftChipState({ source: "self_application", status: "pending" }, false), "pending");
  strictEqual(getCandidateShiftChipState({ source: "self_application", status: "unavailable" }, false), "rejected");
  strictEqual(getCandidateShiftChipState({ source: "crm_invite", status: "offered" }, true), "confirmed");
});

test("notification message builders format confirm, reject, recruiter-cancel, and candidate-cancel messages", () => {
  strictEqual(
    buildShiftConfirmedMessage("2026-12-14", "Little Stars"),
    "Your shift on Mon, 14 Dec at Little Stars has been confirmed!",
  );
  strictEqual(
    buildShiftRejectedMessage("2026-12-14", "Little Stars"),
    "Your application for Mon, 14 Dec at Little Stars was not successful. We hope to find you another shift soon.",
  );
  strictEqual(
    buildShiftCancelledByRecruiterMessage("2026-12-14", "Little Stars"),
    "Your confirmed shift on Mon, 14 Dec at Little Stars has been cancelled. We're sorry for any inconvenience.",
  );
  strictEqual(
    buildCandidateCancelledMessage("Jake Morrison", "2026-12-14", "Little Stars"),
    "Jake Morrison has cancelled their confirmed shift on Mon, 14 Dec at Little Stars.",
  );
});

test("CRM confirmed and cancelled shifts leave candidate alerts to the shared database", async () => {
  const { readFileSync } = await import("node:fs");
  const bookingSource = readFileSync(new URL("../routes/_authenticated/bookings.$id.tsx", import.meta.url), "utf8");
  const cancellationSource = readFileSync(
    new URL("../../supabase/functions/cancel-shift-booking/index.ts", import.meta.url),
    "utf8",
  );

  strictEqual(bookingSource.includes('type: "shift_confirmed"'), false);
  strictEqual(bookingSource.includes('type: "shift_cancelled"'), false);
  strictEqual(bookingSource.includes('functions.invoke("confirm-shift-booking"'), false);
  strictEqual(cancellationSource.includes("candidate_notifications"), false);
  strictEqual(cancellationSource.includes("push_tokens"), false);
  strictEqual(cancellationSource.includes("fcm.googleapis.com"), false);
});
