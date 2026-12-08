export type EditableShift = {
  id: string; shift_date: string;
  scheduled_start: string; scheduled_end: string;
  submitted_start: string; submitted_end: string; break_minutes: number;
};
export type ShiftEdit = { submitted_start: string; submitted_end: string; break_minutes: number };

const hm = (t: string | null | undefined) => (t ?? "").slice(0, 5);
function toMinutes(t: string) {
  const [h, m] = hm(t).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** Worked minutes for one shift: end − start − break. */
export function shiftWorkedMinutes(start: string, end: string, breakMin: number) {
  return toMinutes(end) - toMinutes(start) - (Number(breakMin) || 0);
}

/** A shift is flagged when its submitted start or end differs from the scheduled times. */
export function isDiscrepant(s: Pick<EditableShift, "scheduled_start" | "scheduled_end" | "submitted_start" | "submitted_end">) {
  return hm(s.submitted_start) !== hm(s.scheduled_start) || hm(s.submitted_end) !== hm(s.scheduled_end);
}

export function applyEdits(shifts: EditableShift[], edits: Record<string, ShiftEdit>) {
  return shifts.map(s => (edits[s.id] ? { ...s, ...edits[s.id] } : s));
}

export function changedShiftIds(shifts: EditableShift[], edits: Record<string, ShiftEdit>) {
  return shifts.filter(s => {
    const e = edits[s.id];
    return e && (hm(e.submitted_start) !== hm(s.submitted_start) || hm(e.submitted_end) !== hm(s.submitted_end)
      || Number(e.break_minutes) !== Number(s.break_minutes));
  }).map(s => s.id);
}

export function submissionTotals(shifts: EditableShift[]) {
  const minutes = shifts.reduce((sum, s) => sum + shiftWorkedMinutes(s.submitted_start, s.submitted_end, s.break_minutes), 0);
  return {
    total_submitted_hours: Math.round((minutes / 60) * 100) / 100,
    total_break_minutes: shifts.reduce((sum, s) => sum + (Number(s.break_minutes) || 0), 0),
    hours_discrepancy: shifts.some(isDiscrepant),
  };
}

function fmtDay(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
const desc = (start: string, end: string, br: number) => `${hm(start)}–${hm(end)}, ${br}m break`;

export function hoursCorrectionNote(staffFirstName: string, reason: string, before: EditableShift[], after: EditableShift[]) {
  const changes = after.map(a => {
    const b = before.find(x => x.id === a.id)!;
    return `${fmtDay(a.shift_date)} ${desc(b.submitted_start, b.submitted_end, b.break_minutes)} → ${desc(a.submitted_start, a.submitted_end, a.break_minutes)}`;
  });
  return `Hours corrected by ${staffFirstName}: ${reason.trim()}. ${changes.join("; ")}`;
}

export const EDIT_HOURS_STATUSES = ["manager_rejected", "ready_to_review", "submitted_to_soar"];
export const canEditHours = (status: string) => EDIT_HOURS_STATUSES.includes(status);
export const canVoid = (status: string) => status !== "paid" && status !== "void";
export const canResendToManager = (status: string, log: { new_status: string }[]) =>
  status === "ready_to_review" && log.some(l => l.new_status === "manager_rejected");

export type ResendReply = { ok?: boolean; sent_to?: string; blocked?: string; error?: string } | null;
export function resendMessage(reply: ResendReply, fallbackError?: string) {
  if (reply?.ok) return { ok: true, text: `Sent to ${reply.sent_to ?? "manager"}` };
  if (reply?.blocked === "blocked_testing_mode") return { ok: false, text: "Not sent: testing mode is on and this address is not on the test list" };
  if (reply?.blocked === "held_hours") return { ok: false, text: "Not sent: outside sending hours. Try again during business hours" };
  return { ok: false, text: `Not sent: ${reply?.error ?? fallbackError ?? "unknown error"}` };
}
