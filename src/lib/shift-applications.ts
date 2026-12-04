export type ShiftApplicationState = { source: string | null; status: string | null };

export function hasCandidateResponded(offer: ShiftApplicationState): boolean {
  return offer.status === "accepted" ||
    (offer.status === "pending" && (offer.source === "self_application" || offer.source === null));
}

export function shiftApplicationLabel(offer: ShiftApplicationState): string {
  if (offer.source === "crm_invite") {
    if (offer.status === "accepted") return "Accepted invite";
    if (offer.status === "confirmed") return "Confirmed";
    if (offer.status === "completed") return "Completed";
    if (["declined", "withdrawn", "cancelled", "unavailable"].includes(offer.status ?? "")) {
      return "Invitation closed";
    }
    return "Invited, awaiting response";
  }
  return "Applied";
}