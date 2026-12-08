import { describe, it } from "node:test";
import { deepStrictEqual, match, strictEqual } from "node:assert";
const expect = (v: unknown) => ({ toEqual: (e: unknown) => deepStrictEqual(v, e), toBe: (e: unknown) => strictEqual(v, e), toMatch: (r: RegExp) => match(String(v), r) });
import { applyEdits, canEditHours, canResendToManager, canVoid, changedShiftIds, hoursCorrectionNote, resendMessage, submissionTotals } from "../lib/timesheet-hours-edit";

const shifts = [
  { id: "a", shift_date: "2026-12-01", scheduled_start: "08:00:00", scheduled_end: "16:00:00", submitted_start: "08:00:00", submitted_end: "16:00:00", break_minutes: 30 },
  { id: "b", shift_date: "2026-12-02", scheduled_start: "09:00:00", scheduled_end: "17:00:00", submitted_start: "09:00:00", submitted_end: "17:00:00", break_minutes: 60 },
];

describe("timesheet hours correction", () => {
  it("recalculates totals as end − start − break summed", () => {
    const after = applyEdits(shifts, { b: { submitted_start: "09:00", submitted_end: "17:45", break_minutes: 45 } });
    expect(submissionTotals(after)).toEqual({ total_submitted_hours: 15.5, total_break_minutes: 75, hours_discrepancy: true });
    expect(submissionTotals(shifts).hours_discrepancy).toBe(false);
  });
  it("detects only changed shifts and writes the correction note", () => {
    const edits = { a: { submitted_start: "08:00", submitted_end: "16:00", break_minutes: 30 }, b: { submitted_start: "09:15", submitted_end: "17:00", break_minutes: 60 } };
    expect(changedShiftIds(shifts, edits)).toEqual(["b"]);
    const note = hoursCorrectionNote("Olivia", "late start", shifts, applyEdits(shifts, edits).filter(s => s.id === "b"));
    expect(note).toBe("Hours corrected by Olivia: late start. 2 Dec 09:00–17:00, 60m break → 09:15–17:00, 60m break");
  });
  it("shows buttons only for allowed statuses", () => {
    expect(["manager_rejected", "ready_to_review", "submitted_to_soar", "approved"].map(canEditHours)).toEqual([true, true, true, false]);
    expect(["paid", "void", "approved"].map(canVoid)).toEqual([false, false, true]);
    expect(canResendToManager("ready_to_review", [{ new_status: "manager_rejected" }])).toBe(true);
    expect(canResendToManager("ready_to_review", [])).toBe(false);
  });
  it("maps send replies", () => {
    expect(resendMessage({ ok: true, sent_to: "m@x.com" }).text).toBe("Sent to m@x.com");
    expect(resendMessage({ blocked: "held_hours" }).text).toMatch(/outside sending hours/);
    expect(resendMessage({ blocked: "blocked_testing_mode" }).text).toMatch(/testing mode/);
    expect(resendMessage({ error: "boom" }).text).toBe("Not sent: boom");
  });
});
