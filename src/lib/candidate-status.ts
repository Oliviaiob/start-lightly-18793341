// Single source of truth for candidate status labels (Olivia, 15 Dec 2026).
// Temp / compliance: Pending, Active, Inactive, Blocked. Perm: Not contacted, Active, Placed, Inactive.
export const TEMP_STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "blocked", label: "Blocked" },
];

export const PERM_STATUS_OPTIONS = [
  { value: "not_contacted", label: "Not contacted" },
  { value: "active", label: "Active" },
  { value: "placed", label: "Placed" },
  { value: "inactive", label: "Inactive" },
];

export function tempStatusLabel(v?: string | null) {
  return TEMP_STATUS_OPTIONS.find((o) => o.value === v)?.label ?? (v || "—");
}

export function permStatusLabel(v?: string | null) {
  return PERM_STATUS_OPTIONS.find((o) => o.value === (v || "not_contacted"))?.label ?? (v || "Not contacted");
}
