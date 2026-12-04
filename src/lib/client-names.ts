/** Candidate-facing names only. CRM displays must continue using company_name. */
export function candidateClientName(client: {
  company_name?: string | null;
  display_name?: string | null;
} | null | undefined): string | null {
  return client?.display_name?.trim() || client?.company_name || null;
}