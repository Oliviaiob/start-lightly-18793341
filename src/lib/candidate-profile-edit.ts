import type { Database } from "@/integrations/supabase/types";

export const PROFILE_TEXT_FIELDS = [
  ["first_name", "First name", "text"],
  ["last_name", "Last name", "text"],
  ["email", "Email", "email"],
  ["phone", "Phone", "tel"],
  ["date_of_birth", "Date of birth", "date"],
  ["national_insurance_number", "NI number", "text"],
  ["current_position", "Current position", "text"],
  ["current_employer", "Current employer", "text"],
  ["address_line1", "Address line 1", "text"],
  ["address_line2", "Address line 2", "text"],
  ["town", "Location / Town", "text"],
  ["county", "County", "text"],
  ["postcode", "Postcode", "text"],
  ["commute_radius", "Max commute", "text"],
] as const;
const EXTRA_TEXT_FIELDS = ["qualification_level", "qualifications_text", "experience_summary", "profile_summary"] as const;
export type ProfileTextKey = typeof PROFILE_TEXT_FIELDS[number][0] | typeof EXTRA_TEXT_FIELDS[number];
export type ProfileEdit = Pick<Database["public"]["Tables"]["candidates"]["Row"], ProfileTextKey | "drives" | "expected_salary" | "hourly_rate" | "languages">;

/** Only profile inputs can be written; record identifiers and workflow fields stay untouched. */
export function profileEditValues(candidate: Partial<ProfileEdit>): ProfileEdit {
  const text = Object.fromEntries(
    [...PROFILE_TEXT_FIELDS.map(([key]) => key), ...EXTRA_TEXT_FIELDS]
      .map(key => [key, candidate[key]?.trim() || null]),
  ) as Pick<ProfileEdit, ProfileTextKey>;
  return {
    ...text,
    drives: candidate.drives ?? null,
    expected_salary: candidate.expected_salary ?? null,
    hourly_rate: candidate.hourly_rate ?? null,
    languages: candidate.languages?.map(value => value.trim()).filter(Boolean) ?? null,
  };
}
