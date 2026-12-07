export function formatBookingLocation(
  branchName: string | null,
  postcode: string | null,
  branchCount: number,
): string | null {
  const name = branchName?.trim() || null;
  const postalCode = postcode?.trim() || null;

  if (postalCode) {
    return branchCount > 1 && name ? `${name}, ${postalCode}` : postalCode;
  }

  return branchCount > 1 ? name : null;
}
