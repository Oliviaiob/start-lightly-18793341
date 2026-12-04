export type BookingDisplayStatus = "Open" | "Partially Filled" | "Filled" | "Cancelled";

export type ShiftStatusLike = {
  status: string | null;
  shift_status: string | null;
};

export function deriveBookingStatus(
  bookingStatus: string | null | undefined,
  shifts: ShiftStatusLike[],
): BookingDisplayStatus {
  if (bookingStatus === "cancelled") return "Cancelled";
  const active = shifts.filter((s) => (s.shift_status ?? s.status) !== "cancelled");
  if (active.length === 0) return "Open";
  const confirmed = active.filter((s) => (s.shift_status ?? s.status) === "confirmed").length;
  if (confirmed === 0) return "Open";
  if (confirmed < active.length) return "Partially Filled";
  return "Filled";
}

export type ShiftRowDisplayStatus =
  | { kind: "confirmed"; label: "Confirmed" }
  | { kind: "pending"; label: string; count: number }
  | { kind: "unfilled"; label: "Unfilled" };

export function deriveShiftRowStatus(
  shift: ShiftStatusLike,
  pendingApplicantCount: number,
): ShiftRowDisplayStatus {
  const raw = shift.shift_status ?? shift.status ?? "unfilled";
  if (raw === "confirmed") return { kind: "confirmed", label: "Confirmed" };
  if (pendingApplicantCount > 0) {
    return { kind: "pending", label: `Pending (${pendingApplicantCount})`, count: pendingApplicantCount };
  }
  return { kind: "unfilled", label: "Unfilled" };
}

export type CandidateShiftChipState = "confirmed" | "pending" | "rejected" | null;

export function getCandidateShiftChipState(
  offer: { source: string | null; status: string | null } | undefined,
  isConfirmedOnShift: boolean,
): CandidateShiftChipState {
  if (isConfirmedOnShift) return "confirmed";
  if (!offer || !offer.status) return null;
  if (offer.status === "confirmed" || offer.status === "completed") return "confirmed";
  if (offer.status === "accepted") return "pending";
  if (offer.status === "pending" && (offer.source === "self_application" || offer.source === null)) {
    return "pending";
  }
  if (["declined", "unavailable", "rejected"].includes(offer.status)) return "rejected";
  // Unanswered crm_invite ("offered") has not applied yet -> no chip
  return null;
}

export function formatNotificationDate(isoDate: string): string {
  if (!isoDate) return "—";
  const normalized = isoDate.includes("T") ? isoDate : `${isoDate}T00:00:00`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return isoDate;
  const weekday = d.toLocaleDateString("en-GB", { weekday: "short" });
  const dayMonth = d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${weekday}, ${dayMonth}`;
}

export function buildShiftConfirmedMessage(shiftDate: string, clientName: string): string {
  return `Your shift on ${formatNotificationDate(shiftDate)} at ${clientName || "the client"} has been confirmed!`;
}

export function buildShiftRejectedMessage(shiftDate: string, clientName: string): string {
  return `Your application for ${formatNotificationDate(shiftDate)} at ${clientName || "the client"} was not successful. We hope to find you another shift soon.`;
}

export function buildShiftCancelledByRecruiterMessage(shiftDate: string, clientName: string): string {
  return `Your confirmed shift on ${formatNotificationDate(shiftDate)} at ${clientName || "the client"} has been cancelled. We're sorry for any inconvenience.`;
}

export function buildCandidateCancelledMessage(
  candidateName: string,
  shiftDate: string,
  clientName: string,
): string {
  return `${candidateName || "Candidate"} has cancelled their confirmed shift on ${formatNotificationDate(shiftDate)} at ${clientName || "the client"}.`;
}