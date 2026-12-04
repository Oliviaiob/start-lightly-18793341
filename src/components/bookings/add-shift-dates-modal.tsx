import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { QuarterHourTimeInput } from "@/components/bookings/quarter-hour-time-input";

export const QUAL_OPTIONS = [
  { value: "unqualified", label: "Unqualified" },
  { value: "level_2", label: "Level 2" },
  { value: "level_3", label: "Level 3" },
  { value: "room_leader", label: "Room Leader" },
  { value: "deputy_manager", label: "Deputy Manager" },
  { value: "manager", label: "Manager" },
];

export const SHIFT_TYPES = [
  { value: "full_day", label: "Full Day" },
  { value: "morning", label: "Morning" },
  { value: "afternoon", label: "Afternoon" },
  { value: "evening", label: "Evening" },
  { value: "overnight", label: "Overnight" },
  { value: "lunch_cover", label: "Lunch Cover" },
  { value: "school_hours", label: "School Hours" },
];

const DOW = [
  { key: 1, label: "Mon" }, { key: 2, label: "Tue" }, { key: 3, label: "Wed" },
  { key: 4, label: "Thu" }, { key: 5, label: "Fri" }, { key: 6, label: "Sat" },
  { key: 0, label: "Sun" },
];

type DayRow = {
  shift_date: string;
  start_time: string;
  end_time: string;
  shift_type: string;
  qualification_required: string;
  rate_per_hour: string;
  charge_rate: string;
};

function calcHours(start: string | null, end: string | null) {
  if (!start || !end) return null;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if (sh == null || sm == null || eh == null || em == null) return null;
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? Math.round((diff / 60) * 10) / 10 : null;
}

function genDatesInRange(start: string, end: string, days: number[]): string[] {
  const results: string[] = [];
  if (!start || !end || days.length === 0) return results;
  const cur = new Date(start + "T00:00:00");
  const last = new Date(end + "T00:00:00");
  while (cur <= last) {
    if (days.includes(cur.getDay())) {
      const y = cur.getFullYear();
      const mo = String(cur.getMonth() + 1).padStart(2, "0");
      const dy = String(cur.getDate()).padStart(2, "0");
      results.push(`${y}-${mo}-${dy}`);
    }
    cur.setDate(cur.getDate() + 1);
  }
  return results;
}

function fmtShortDate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short",
  });
}

export function AddShiftDatesModal({
  bookingId,
  defaultQual,
  open,
  onClose,
  onCreated,
}: {
  bookingId: string;
  defaultQual: string | null;
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [mode, setMode] = useState<"single" | "range">("single");
  const [form, setForm] = useState({
    shift_date: "",
    start_time: "",
    end_time: "",
    shift_type: "full_day",
    qualification_required: defaultQual ?? "__none__",
    notes: "",
    rate_per_hour: "",
    charge_rate: "",
  });
  const [range, setRange] = useState({ start: "", end: "" });
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [dayRows, setDayRows] = useState<DayRow[]>([]);
  const [saving, setSaving] = useState(false);

  const previewDates = useMemo(
    () => (mode === "range" ? genDatesInRange(range.start, range.end, selectedDays) : []),
    [mode, range.start, range.end, selectedDays],
  );

  useEffect(() => {
    if (open) {
      setMode("single");
      setForm({
        shift_date: "",
        start_time: "",
        end_time: "",
        shift_type: "full_day",
        qualification_required: defaultQual ?? "__none__",
        notes: "",
        rate_per_hour: "",
        charge_rate: "",
      });
      setRange({ start: "", end: "" });
      setSelectedDays([1, 2, 3, 4, 5]);
      setDayRows([]);
    }
  }, [open, defaultQual]);

  // Keep Step 2 rows synced with selected dates while preserving per-row edits
  useEffect(() => {
    if (mode !== "range") {
      setDayRows([]);
      return;
    }
    setDayRows((prev) => {
      const byDate = new Map(prev.map((r) => [r.shift_date, r]));
      return previewDates.map((d) => {
        const existing = byDate.get(d);
        if (existing) return existing;
        return {
          shift_date: d,
          start_time: form.start_time,
          end_time: form.end_time,
          shift_type: form.shift_type,
          qualification_required: form.qualification_required,
          rate_per_hour: form.rate_per_hour,
          charge_rate: form.charge_rate,
        };
      });
    });
  }, [mode, previewDates]);

  const set = (k: keyof typeof form, v: string) => {
    setForm((prev) => {
      const oldVal = prev[k];
      if (mode === "range" && k !== "shift_date" && k !== "notes") {
        setDayRows((rows) =>
          rows.map((r) => (r[k as keyof DayRow] === oldVal ? { ...r, [k]: v } : r)),
        );
      }
      return { ...prev, [k]: v };
    });
  };

  const updateRow = (shiftDate: string, field: keyof DayRow, value: string) => {
    setDayRows((rows) =>
      rows.map((r) => (r.shift_date === shiftDate ? { ...r, [field]: value } : r)),
    );
  };

  const toggleDay = (d: number) =>
    setSelectedDays((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d]));

  const saveSingle = async () => {
    if (!form.shift_date) {
      toast.error("Select a date");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("temp_shifts").insert({
      booking_id: bookingId,
      shift_date: form.shift_date,
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      shift_type: form.shift_type,
      qualification_required:
        form.qualification_required === "__none__" ? null : form.qualification_required,
      notes: form.notes || null,
      rate_per_hour: form.rate_per_hour ? parseFloat(form.rate_per_hour) : null,
      charge_rate: form.charge_rate ? parseFloat(form.charge_rate) : null,
      total_hours: calcHours(form.start_time || null, form.end_time || null),
      status: "unfilled",
      shift_status: "unfilled",
    });
    setSaving(false);
    if (error) {
      toast.error("Failed: " + error.message);
      return;
    }
    toast.success("Shift date added");
    onCreated();
  };

  const saveRange = async () => {
    if (dayRows.length === 0) {
      toast.error("No dates match — check your range and day selection");
      return;
    }
    setSaving(true);
    const rows = dayRows.map((r) => ({
      booking_id: bookingId,
      shift_date: r.shift_date,
      start_time: r.start_time || null,
      end_time: r.end_time || null,
      shift_type: r.shift_type,
      qualification_required:
        r.qualification_required === "__none__" ? null : r.qualification_required,
      notes: form.notes || null,
      rate_per_hour: r.rate_per_hour ? parseFloat(r.rate_per_hour) : null,
      charge_rate: r.charge_rate ? parseFloat(r.charge_rate) : null,
      total_hours: calcHours(r.start_time || null, r.end_time || null),
      status: "unfilled",
      shift_status: "unfilled",
    }));
    const { error } = await supabase.from("temp_shifts").insert(rows);
    setSaving(false);
    if (error) {
      toast.error("Failed: " + error.message);
      return;
    }
    toast.success(`${rows.length} shift${rows.length > 1 ? "s" : ""} added`);
    onCreated();
  };

  const sharedFields = (
    <div className="grid grid-cols-2 gap-3">
      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Start time</label>
        <QuarterHourTimeInput label="Start time" value={form.start_time} onChange={(value) => set("start_time", value)} />
      </div>
      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">End time</label>
        <QuarterHourTimeInput label="End time" value={form.end_time} onChange={(value) => set("end_time", value)} />
      </div>
      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Shift type</label>
        <Select value={form.shift_type} onValueChange={(v) => set("shift_type", v)}>
          <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
          <SelectContent>
            {SHIFT_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Qualification</label>
        <Select value={form.qualification_required} onValueChange={(v) => set("qualification_required", v)}>
          <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">— Any —</SelectItem>
            {QUAL_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Rate of pay (£/hr)</label>
        <Input type="number" step="0.01" value={form.rate_per_hour} onChange={(e) => set("rate_per_hour", e.target.value)} placeholder="e.g. 13.50" className="h-10" />
      </div>
      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Charge rate (£/hr)</label>
        <Input type="number" step="0.01" value={form.charge_rate} onChange={(e) => set("charge_rate", e.target.value)} placeholder="e.g. 18.00" className="h-10" />
      </div>
      <div className="space-y-1 col-span-2">
        <label className="text-xs font-medium text-muted-foreground">Notes</label>
        <textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={2}
          className="w-full text-sm bg-muted/40 rounded-xl p-3 border-transparent focus:outline-none focus:ring-2 focus:ring-teal/40 resize-none" />
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={mode === "range" && dayRows.length > 0 ? "max-w-4xl max-h-[88vh] overflow-y-auto" : "max-w-lg max-h-[88vh] overflow-y-auto"}>
        <DialogHeader>
          <DialogTitle>Add Shift Date{mode === "range" ? "s" : ""}</DialogTitle>
          <DialogDescription>Add one date or a range of dates to this booking.</DialogDescription>
        </DialogHeader>

        <div className="flex gap-1 p-1 bg-muted rounded-lg w-fit mt-1">
          {(["single", "range"] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)}
              className={`h-7 px-4 rounded-md text-xs font-medium transition-colors ${mode === m ? "bg-card shadow-sm text-navy" : "text-muted-foreground hover:text-foreground"}`}>
              {m === "single" ? "Single date" : "Date range"}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          {mode === "single" ? (
            <>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Date *</label>
                <Input type="date" value={form.shift_date} onChange={(e) => set("shift_date", e.target.value)} className="h-10" />
              </div>
              {sharedFields}
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">Start date *</label>
                  <Input type="date" value={range.start} onChange={(e) => setRange((p) => ({ ...p, start: e.target.value }))} className="h-10" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">End date *</label>
                  <Input type="date" value={range.end} onChange={(e) => setRange((p) => ({ ...p, end: e.target.value }))} className="h-10" />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Days of week</label>
                <div className="flex gap-1.5 flex-wrap">
                  {DOW.map((d) => (
                    <button key={d.key} onClick={() => toggleDay(d.key)}
                      className={`h-7 w-10 rounded-md text-xs font-medium border transition-colors ${selectedDays.includes(d.key) ? "bg-teal text-teal-foreground border-teal" : "border-border text-muted-foreground bg-card hover:bg-muted/40"}`}>
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
              {previewDates.length > 0 && (
                <p className="text-xs text-teal font-medium">
                  {previewDates.length} shift{previewDates.length > 1 ? "s" : ""} will be created
                  {previewDates.length <= 5 && `: ${previewDates.map((d) => new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })).join(", ")}`}
                </p>
              )}
              {sharedFields}

              {dayRows.length > 0 && (
                <div className="space-y-2 pt-2 border-t">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Step 2 — Customise individual dates
                    </span>
                    <span className="text-[11px] text-muted-foreground">Edit any row independently</span>
                  </div>
                  <div className="overflow-x-auto rounded-xl border">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground border-b">
                          <th className="text-left font-semibold py-2 px-2.5">Date</th>
                          <th className="text-left font-semibold py-2 px-2">Start</th>
                          <th className="text-left font-semibold py-2 px-2">End</th>
                          <th className="text-left font-semibold py-2 px-2">Shift Type</th>
                          <th className="text-left font-semibold py-2 px-2">Qualification</th>
                          <th className="text-left font-semibold py-2 px-2">Pay (£/hr)</th>
                          <th className="text-left font-semibold py-2 px-2">Charge (£/hr)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dayRows.map((row) => (
                          <tr key={row.shift_date} className="border-b last:border-0">
                            <td className="py-1.5 px-2.5 font-medium whitespace-nowrap">{fmtShortDate(row.shift_date)}</td>
                            <td className="py-1.5 px-1.5">
                              <QuarterHourTimeInput compact label={`Start time ${row.shift_date}`} value={row.start_time} onChange={(value) => updateRow(row.shift_date, "start_time", value)} />
                            </td>
                            <td className="py-1.5 px-1.5">
                              <QuarterHourTimeInput compact label={`End time ${row.shift_date}`} value={row.end_time} onChange={(value) => updateRow(row.shift_date, "end_time", value)} />
                            </td>
                            <td className="py-1.5 px-1.5">
                              <select value={row.shift_type} onChange={(e) => updateRow(row.shift_date, "shift_type", e.target.value)}
                                className="h-8 rounded-md border border-input bg-background px-2 text-xs min-w-[104px]">
                                {SHIFT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                              </select>
                            </td>
                            <td className="py-1.5 px-1.5">
                              <select value={row.qualification_required} onChange={(e) => updateRow(row.shift_date, "qualification_required", e.target.value)}
                                className="h-8 rounded-md border border-input bg-background px-2 text-xs min-w-[112px]">
                                <option value="__none__">— Any —</option>
                                {QUAL_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                              </select>
                            </td>
                            <td className="py-1.5 px-1.5">
                              <Input type="number" step="0.01" value={row.rate_per_hour} onChange={(e) => updateRow(row.shift_date, "rate_per_hour", e.target.value)} placeholder="0.00" className="h-8 text-xs w-20" />
                            </td>
                            <td className="py-1.5 px-1.5">
                              <Input type="number" step="0.01" value={row.charge_rate} onChange={(e) => updateRow(row.shift_date, "charge_rate", e.target.value)} placeholder="0.00" className="h-8 text-xs w-20" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <button onClick={onClose} className="h-10 px-5 rounded-full border text-sm font-medium hover:bg-muted">Cancel</button>
            <button onClick={mode === "single" ? saveSingle : saveRange} disabled={saving}
              className="h-10 px-5 rounded-full bg-navy text-white text-sm font-medium hover:opacity-90 disabled:opacity-50">
              {saving ? "Adding…" : mode === "single" ? "Add date" : `Add ${previewDates.length > 0 ? previewDates.length + " " : ""}date${previewDates.length !== 1 ? "s" : ""}`}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}