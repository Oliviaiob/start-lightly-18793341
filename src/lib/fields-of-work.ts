/** Human labels for the snake_case `fields_of_work` values stored on candidates. */
export const FIELDS_OF_WORK_LABELS: Record<string, string> = {
  early_years: "Early Years",
  private_nanny: "Private Nanny",
  send_support: "SEND Support",
  tutoring: "Tutoring",
  sports_enrichment: "Sports & Enrichment",
  pastoral_behavioural: "Pastoral & Behavioural",
  childrens_health_therapy: "Children's Health & Therapy",
};

/** Work types offered in candidate filters alongside the selectable sectors. */
export const WORK_TYPE_FILTER_OPTIONS: { value: string; label: string }[] = [
  { value: "tutoring", label: "Tutoring" },
  { value: "sports_enrichment", label: "Sports & Enrichment" },
  { value: "pastoral_behavioural", label: "Pastoral & Behavioural" },
  { value: "childrens_health_therapy", label: "Children's Health & Therapy" },
];

/**
 * Display label for a stored fields_of_work value. Values with no entry keep the
 * previous Title Case treatment so existing free-text data is unchanged.
 */
export function fieldsOfWorkLabel(value: string): string {
  const mapped = FIELDS_OF_WORK_LABELS[value];
  if (mapped) return mapped;
  return value.replace(/_/g, " ").replace(/\w/g, (ch: string) => ch.toUpperCase());
}
