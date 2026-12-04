export const ROLE_TITLE_MAX_LENGTH = 120;

/** Validates and trims the required booking job position / role title. Throws with a user-facing message. */
export function normalizeRoleTitle(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim().replace(/\s+/g, " ");
  if (!trimmed) throw new Error("Enter a job position / role title");
  if (trimmed.length > ROLE_TITLE_MAX_LENGTH) {
    throw new Error(`Job position / role title must be ${ROLE_TITLE_MAX_LENGTH} characters or fewer`);
  }
  return trimmed;
}