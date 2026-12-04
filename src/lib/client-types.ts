/** Shared selectable client types used across Add Client, Client Profile, filters, and Map view. */
export const CLIENT_TYPES = [
  { value: "nursery", label: "Nursery & Early Years" },
  { value: "school", label: "School" },
  { value: "send_specialist", label: "SEND & Specialist Provision" },
  { value: "private_family", label: "Private Family" },
  { value: "tuition_learning", label: "Tuition & Learning Centre" },
  { value: "therapy_wellbeing", label: "Therapy & Wellbeing Practice" },
  { value: "sports_activity", label: "Sports Club & Activity Camp" },
  { value: "workshop_training", label: "Workshop & Training Provider" },
  { value: "other", label: "Other" },
] as const;

export type ClientTypeValue = (typeof CLIENT_TYPES)[number]["value"];

const CLIENT_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  CLIENT_TYPES.map((t) => [t.value, t.label]),
);

/** Human-readable label for a stored `clients.client_type` value. */
export function clientTypeLabel(value: string | null | undefined, fallback = "—"): string {
  if (!value) return fallback;
  return CLIENT_TYPE_LABELS[value] ?? value;
}