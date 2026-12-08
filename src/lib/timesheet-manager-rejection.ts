type RejectionLog = { new_status: string; note: string | null; changed_by: string | null; created_at: string };

/** The manager site records "Rejected by <name>: <reason>" in the status log. */
export function latestManagerRejection(log: RejectionLog[]) {
  const latest = log.filter(entry => entry.new_status === "manager_rejected")
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  if (!latest) return null;
  const note = latest.note?.trim() ?? "";
  const match = /^Rejected by (.+?):\s*([\s\S]*)$/i.exec(note);
  return {
    managerName: match?.[1]?.trim() || (latest.changed_by && latest.changed_by !== "manager" ? latest.changed_by : "Not recorded"),
    reason: match?.[2]?.trim() || note || "Not recorded",
  };
}
