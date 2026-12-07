import { buildCandidateCancelledMessage } from "./booking-workflow";

type ActivityDescription = {
  activity_type: string | null;
  description: string | null;
  entity_type: string | null;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Activity descriptions can be plain text or JSON metadata from the app. */
export function formatActivityDescription(activity: ActivityDescription, context: "dashboard" | "candidate" | "notification" = "dashboard"): string {
  const fallback = context === "candidate"
    ? activity.activity_type || "Activity"
    : context === "notification"
      ? `${activity.activity_type || "updated"} ${activity.entity_type || ""}`.trim()
      : `${(activity.activity_type || "Updated").replace(/_/g, " ")} ${activity.entity_type || ""}`.trim();
  if (!activity.description) return fallback;
  let metadata: unknown;
  try {
    metadata = JSON.parse(activity.description);
  } catch {
    return activity.description.trimStart().startsWith("{") ? fallback : activity.description;
  }
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return activity.description;
  const data = metadata as Record<string, unknown>;
  if (context === "notification" && activity.activity_type === "candidate_cancellation") {
    return buildCandidateCancelledMessage(
      text(data["candidate_name"]) || "Candidate",
      text(data["shift_date"]),
      text(data["client_name"]) || "the client",
    );
  }
  const name = text(data["candidate_name"]) || "Candidate";
  const client = text(data["client_name"]);
  const rawDate = text(data["shift_date"]);
  const date = rawDate ? new Date(rawDate) : null;
  const when = date && Number.isFinite(date.getTime())
    ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(context !== "dashboard" ? { year: "numeric" } as const : {}), timeZone: "UTC" })
    : "";
  const type = activity.activity_type || "";
  const action = /cancel/i.test(type) ? "cancelled a shift"
    : /appl/i.test(type) ? "applied for a shift"
    : /accept/i.test(type) ? "accepted a shift"
    : /declin|reject/i.test(type) ? "declined a shift"
    : "";
  if (!action) return text(data["message"]) || text(data["summary"]) || fallback;
  if (context !== "dashboard") {
    const candidateAction = action.replace("a shift", "shift");
    return `${candidateAction.charAt(0).toUpperCase()}${candidateAction.slice(1)}${client ? ` at ${client}` : ""}${when ? ` on ${when}` : ""}${data["source"] === "app" ? " (via app)" : ""}`;
  }
  return `${name} ${action}${client ? ` at ${client}` : ""}${when ? ` on ${when}` : ""}.`;
}