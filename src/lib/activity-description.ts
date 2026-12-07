type ActivityDescription = {
  activity_type: string | null;
  description: string | null;
  entity_type: string | null;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Activity descriptions can be plain text or JSON metadata from the app. */
export function formatActivityDescription(activity: ActivityDescription): string {
  const fallback = `${(activity.activity_type || "Updated").replace(/_/g, " ")} ${activity.entity_type || ""}`.trim();
  if (!activity.description) return fallback;
  let metadata: unknown;
  try {
    metadata = JSON.parse(activity.description);
  } catch {
    return activity.description.trimStart().startsWith("{") ? fallback : activity.description;
  }
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return activity.description;
  const data = metadata as Record<string, unknown>;
  const name = text(data["candidate_name"]) || "Candidate";
  const client = text(data["client_name"]);
  const rawDate = text(data["shift_date"]);
  const date = rawDate ? new Date(rawDate) : null;
  const when = date && Number.isFinite(date.getTime())
    ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
    : "";
  const type = activity.activity_type || "";
  const action = /cancel/i.test(type) ? "cancelled a shift"
    : /appl/i.test(type) ? "applied for a shift"
    : /accept/i.test(type) ? "accepted a shift"
    : /declin|reject/i.test(type) ? "declined a shift"
    : "";
  if (!action) return text(data["message"]) || text(data["summary"]) || fallback;
  return `${name} ${action}${client ? ` at ${client}` : ""}${when ? ` on ${when}` : ""}.`;
}