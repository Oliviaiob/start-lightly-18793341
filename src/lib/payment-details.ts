export type PaymentDetailsStatus = "Outstanding" | "Submitted";

export function getPaymentDetailsStatus(details: { id: string } | null): PaymentDetailsStatus {
  return details ? "Submitted" : "Outstanding";
}
