export const REFERENCE_REMINDER_CONFIRMATION = "Email this referee a reminder now?";

type ReferenceReminderData = {
  success?: unknown;
  message?: unknown;
  error?: unknown;
} | null | undefined;

function messageText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function errorMessage(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("message" in error)) return null;
  return messageText(error.message);
}

export function referenceReminderOutcome(
  data: ReferenceReminderData,
  error: unknown,
): { success: boolean; message: string } {
  const success = data?.success === true;
  const message =
    messageText(data?.message) ??
    messageText(data?.error) ??
    errorMessage(error) ??
    (success ? "Reminder sent" : "Failed to send reminder");

  return { success, message };
}
