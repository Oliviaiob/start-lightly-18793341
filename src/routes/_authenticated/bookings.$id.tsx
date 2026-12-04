import { brandHead } from "@/lib/brand";
import { candidateClientName } from "@/lib/client-names";
import { normalizeRoleTitle } from "@/lib/booking-role-title";
import { hasCandidateResponded, shiftApplicationLabel } from "@/lib/shift-applications";
import {
  buildShiftCancelledByRecruiterMessage,
  buildShiftConfirmedMessage,
  buildShiftRejectedMessage,
  deriveBookingStatus,
  deriveShiftRowStatus,
  getCandidateShiftChipState,
} from "@/lib/booking-workflow";
import { AddShiftDatesModal, QUAL_OPTIONS, SHIFT_TYPES } from "@/components/bookings/add-shift-dates-modal";
import { SmartMatchPanel, type SmartMatchInteractionStatus } from "@/components/bookings/smart-match-panel";
import { CandidateApplicationsPanel, type ApplicationCandidate } from "@/components/bookings/candidate-applications-panel";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  ArrowLeft, Plus, CheckCircle, XCircle, Clock, Smartphone,
  Banknote, X, AlertTriangle, Pencil,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/bookings/$id")({
  head: () => brandHead("Booking Details"),
  component: Page,
});

// ── Types ─────────────────────────────────────────────────────────────────────

type Booking = {
  id: string; client_id: string | null; client_name: string | null;
  candidate_client_name: string | null;
  branch_id: string | null; branch_name: string | null;
  qualification_required: string | null; role_title: string | null; notes: string | null; status: string;
  created_by_name: string | null;
};

type Shift = {
  id: string; shift_date: string; shift_type: string | null;
  start_time: string | null; end_time: string | null;
  qualification_required: string | null; shift_status: string | null;
  status: string | null; candidate_id: string | null;
  confirmed_name: string | null; rate_per_hour: number | null;
  charge_rate: number | null; total_hours: number | null; notes: string | null;
};

type ShortlistEntry = {
  id: string; shift_id: string; candidate_id: string;
  status: string; source: string;
};

type PoolCandidate = {
  candidate_id: string; name: string; initials: string;
  qual: string | null; phone: string | null; has_dbs: boolean | null;
  source: "app" | "manual";
  entries: { shift_id: string; status: string }[];
};

type CandidateFull = {
  id: string; first_name: string | null; last_name: string | null;
  email: string | null; phone: string | null;
  qualification_level: string | null; candidate_type: string | null;
  status_perm: string | null; status_temp: string | null;
  postcode: string | null; city: string | null;
  source: string | null; has_dbs: boolean | null; available_days: string[] | null;
};

type CandidateOption = {
  id: string; first_name: string | null; last_name: string | null;
  qualification_level: string | null; phone: string | null; has_dbs: boolean | null;
};

type ActivityLogEntry = {
  id: string;
  activity_type: string;
  description: string;
  source: string;
  created_at: string;
};

type ShiftOfferSummary = {
  source: string | null;
  status: string;
  temp_shift_id: string | null;
  shift_date: string | null;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtQual(q: string | null) {
  return QUAL_OPTIONS.find((o) => o.value === q)?.label ?? q ?? "—";
}

function shiftTypeLabel(t: string | null) {
  return SHIFT_TYPES.find((s) => s.value === t)?.label ?? t ?? "—";
}

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short",
  });
}

function fmtTime(t: string | null) {
  return t ? t.slice(0, 5) : "";
}

function calcHours(start: string | null, end: string | null) {
  if (!start || !end) return null;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if (sh == null || sm == null || eh == null || em == null) return null;
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? Math.round(diff / 60 * 10) / 10 : null;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right max-w-[220px] truncate">{value}</span>
    </div>
  );
}

// ── Inline Rate/Charge Cell ───────────────────────────────────────────────────

function InlineRateChargeCell({
  shift,
  disabled,
  onSave,
}: {
  shift: Shift;
  disabled: boolean;
  onSave: (shiftId: string, rate: number | null, charge: number | null) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [rateVal, setRateVal] = useState(shift.rate_per_hour != null ? String(shift.rate_per_hour) : "");
  const [chargeVal, setChargeVal] = useState(shift.charge_rate != null ? String(shift.charge_rate) : "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) {
      setRateVal(shift.rate_per_hour != null ? String(shift.rate_per_hour) : "");
      setChargeVal(shift.charge_rate != null ? String(shift.charge_rate) : "");
    }
  }, [shift.rate_per_hour, shift.charge_rate, editing]);

  const commit = async () => {
    if (saving) return;
    const parsedRate = rateVal.trim() === "" ? null : parseFloat(rateVal);
    const parsedCharge = chargeVal.trim() === "" ? null : parseFloat(chargeVal);
    if ((parsedRate != null && (Number.isNaN(parsedRate) || parsedRate < 0)) ||
        (parsedCharge != null && (Number.isNaN(parsedCharge) || parsedCharge < 0))) {
      toast.error("Enter valid non-negative rates");
      return;
    }
    setSaving(true);
    await onSave(shift.id, parsedRate, parsedCharge);
    setSaving(false);
    setEditing(false);
  };

  if (editing) {
    return (
      <div
        className="flex items-center gap-1"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            void commit();
          }
        }}
      >
        <input
          type="number"
          step="0.01"
          min="0"
          autoFocus
          value={rateVal}
          onChange={(e) => setRateVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void commit();
            if (e.key === "Escape") setEditing(false);
          }}
          placeholder="Pay"
          aria-label="Rate of pay per hour"
          className="h-7 w-16 rounded border border-input bg-background px-1.5 text-xs"
        />
        <span className="text-muted-foreground">/</span>
        <input
          type="number"
          step="0.01"
          min="0"
          value={chargeVal}
          onChange={(e) => setChargeVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void commit();
            if (e.key === "Escape") setEditing(false);
          }}
          placeholder="Charge"
          aria-label="Charge rate per hour"
          className="h-7 w-16 rounded border border-input bg-background px-1.5 text-xs"
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => setEditing(true)}
      title="Click to edit pay & charge rates"
      className="group inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground disabled:cursor-default whitespace-nowrap rounded px-1.5 py-1 hover:bg-muted/40 transition-colors"
    >
      <span>
        {shift.rate_per_hour != null ? `£${shift.rate_per_hour}/hr` : "—"}
        {shift.charge_rate != null ? <span className="opacity-60"> / £{shift.charge_rate}</span> : ""}
      </span>
      {!disabled && <Pencil className="h-2.5 w-2.5 opacity-0 group-hover:opacity-60 transition-opacity" />}
    </button>
  );
}

// ── Candidate Drawer ──────────────────────────────────────────────────────────

type PastShift = {
  id: string; shift_date: string; shift_type: string | null;
  start_time: string | null; end_time: string | null; total_hours: number | null;
  client_name: string | null;
};

// Drawer availability types
type DrawerWeeklyAvail = { day_of_week: number; is_available: boolean; all_day: boolean; start_time: string | null; end_time: string | null; };
type DrawerTimeOff = { id: string; title: string; category: string | null; start_date: string; end_date: string; };
const DRAWER_DAYS = [
  { label: "Mon", iso: 1 }, { label: "Tue", iso: 2 }, { label: "Wed", iso: 3 },
  { label: "Thu", iso: 4 }, { label: "Fri", iso: 5 }, { label: "Sat", iso: 6 }, { label: "Sun", iso: 7 },
];

function CandidateDrawer({ candidateId, onClose }: { candidateId: string | null; onClose: () => void }) {
  const [candidate, setCandidate] = useState<CandidateFull | null>(null);
  const [pastShifts, setPastShifts] = useState<PastShift[]>([]);
  const [weeklyAvail, setWeeklyAvail] = useState<DrawerWeeklyAvail[]>([]);
  const [submission, setSubmission] = useState<{ submitted_at: string; has_changes: boolean } | null>(null);
  const [timeOff, setTimeOff] = useState<DrawerTimeOff[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!candidateId) { setCandidate(null); setPastShifts([]); setWeeklyAvail([]); setSubmission(null); setTimeOff([]); return; }
    setLoading(true);
    const today = new Date();
    const dow = today.getDay();
    const diff = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(today);
    monday.setDate(today.getDate() + diff);
    const weekStart = monday.toISOString().slice(0, 10);
    const todayStr = today.toISOString().slice(0, 10);

    Promise.all([
      supabase.from("candidates")
        .select("id,first_name,last_name,email,phone,qualification_level,candidate_type,status_perm,status_temp,postcode,city,source,has_dbs,available_days")
        .eq("id", candidateId).maybeSingle(),
      supabase.from("temp_shifts")
        .select("id,shift_date,shift_type,start_time,end_time,total_hours,booking:bookings!booking_id(client:clients(company_name))")
        .eq("candidate_id", candidateId)
        .eq("shift_status", "confirmed")
        .lt("shift_date", todayStr)
        .order("shift_date", { ascending: false })
        .limit(20),
      (supabase as any).from("candidate_weekly_availability")
        .select("day_of_week,is_available,all_day,start_time,end_time")
        .eq("candidate_id", candidateId),
      (supabase as any).from("candidate_availability_submissions")
        .select("submitted_at,has_changes")
        .eq("candidate_id", candidateId)
        .eq("week_starting", weekStart)
        .maybeSingle(),
      (supabase as any).from("candidate_time_off")
        .select("id,title,category,start_date,end_date")
        .eq("candidate_id", candidateId)
        .gte("end_date", todayStr)
        .order("start_date"),
    ]).then(([candRes, shiftsRes, waRes, subRes, toRes]) => {
      setCandidate(candRes.data as CandidateFull ?? null);
      setPastShifts(((shiftsRes.data ?? []) as any[]).map((s) => ({
        id: s.id, shift_date: s.shift_date, shift_type: s.shift_type,
        start_time: s.start_time, end_time: s.end_time, total_hours: s.total_hours,
        client_name: s.booking?.client?.company_name ?? null,
      })));
      setWeeklyAvail((waRes.data ?? []) as unknown as DrawerWeeklyAvail[]);
      setSubmission(subRes.data as { submitted_at: string; has_changes: boolean } | null);
      setTimeOff((toRes.data ?? []) as unknown as DrawerTimeOff[]);
      setLoading(false);
    });
  }, [candidateId]);

  if (!candidateId) return null;
  const name = candidate ? `${candidate.first_name ?? ""} ${candidate.last_name ?? ""}`.trim() : "";
  const initials = candidate ? `${candidate.first_name?.[0] ?? ""}${candidate.last_name?.[0] ?? ""}`.toUpperCase() : "…";
  const isTemp = candidate?.candidate_type === "temp" || candidate?.candidate_type === "both";

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/20" onClick={onClose} />
      <div className="fixed inset-y-0 right-0 z-50 w-[400px] bg-card shadow-2xl overflow-y-auto flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b bg-navy">
          <span className="text-white font-semibold text-sm">Candidate Profile</span>
          <button onClick={onClose} className="h-7 w-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center">
            <X className="h-4 w-4 text-white" />
          </button>
        </div>
        {loading && <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">Loading…</div>}
        {!loading && candidate && (
          <div className="flex-1 p-6 space-y-5">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-navy flex items-center justify-center flex-shrink-0">
                <span className="text-lg font-bold text-white">{initials}</span>
              </div>
              <div>
                <div className="text-lg font-bold">{name}</div>
                <div className="text-sm text-muted-foreground">{fmtQual(candidate.qualification_level)}</div>
              </div>
            </div>
            <div className="rounded-xl bg-muted/30 p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-1">Contact</div>
              <Row label="Email" value={candidate.email ?? "—"} />
              <Row label="Phone" value={candidate.phone ?? "—"} />
            </div>
            <div className="rounded-xl bg-muted/30 p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-1">Location</div>
              <Row label="City" value={candidate.city ?? "—"} />
              <Row label="Postcode" value={candidate.postcode ?? "—"} />
            </div>
            <div className="rounded-xl bg-muted/30 p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-1">Status</div>
              <Row label="Type" value={candidate.candidate_type === "temp" ? "Temp" : candidate.candidate_type === "perm" ? "Permanent" : candidate.candidate_type ?? "—"} />
              {isTemp && <Row label="Temp status" value={candidate.status_temp ?? "—"} />}
              <Row label="DBS" value={candidate.has_dbs ? "✓ Valid DBS" : "No DBS"} />
            </div>
            {isTemp && (
              <div className="rounded-xl bg-muted/30 p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground">Weekly Availability</div>
                  {submission ? (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold">✓ Submitted</span>
                  ) : (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">Not submitted</span>
                  )}
                </div>
                {weeklyAvail.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No recurring availability set.</p>
                ) : (
                  <div className="grid grid-cols-7 gap-1 mt-1">
                    {DRAWER_DAYS.map((d) => {
                      const row = weeklyAvail.find((r) => r.day_of_week === d.iso);
                      const unavail = row && !row.is_available;
                      const allDay  = row?.all_day;
                      return (
                        <div key={d.iso} className={`rounded-lg p-1.5 text-center text-[10px] font-medium ${
                          !row ? "bg-muted/40 text-muted-foreground/50"
                          : unavail ? "bg-red-100 text-red-600"
                          : allDay ? "bg-emerald-100 text-emerald-700"
                          : "bg-navy/10 text-navy"
                        }`}>
                          <div>{d.label}</div>
                          {row && !unavail && !allDay && (
                            <div className="text-[9px] mt-0.5 opacity-80 tabular-nums">
                              {row.start_time?.slice(0,5)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            {isTemp && timeOff.length > 0 && (
              <div className="rounded-xl bg-muted/30 p-4">
                <div className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-2">Upcoming Time Off</div>
                <div className="space-y-2">
                  {timeOff.map((t) => {
                    const today = new Date().toISOString().slice(0, 10);
                    const isActive = t.start_date <= today && t.end_date >= today;
                    return (
                      <div key={t.id} className={`flex items-center justify-between text-xs rounded-lg px-3 py-2 ${isActive ? "bg-red-100/70 text-red-700" : "bg-amber-50 text-amber-800"}`}>
                        <span className="font-medium truncate">{t.title}</span>
                        <span className="text-[10px] whitespace-nowrap ml-2 opacity-80">
                          {new Date(t.start_date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                          {t.start_date !== t.end_date && ` – ${new Date(t.end_date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {isTemp && (
              <div className="rounded-xl bg-muted/30 p-4">
                <div className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-3">
                  Previous shifts
                  {pastShifts.length > 0 && (
                    <span className="ml-1.5 normal-case tracking-normal font-normal text-muted-foreground/70">({pastShifts.length})</span>
                  )}
                </div>
                {pastShifts.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No shifts completed yet.</p>
                ) : (
                  <div className="space-y-2">
                    {pastShifts.map((s) => {
                      const hrs = s.total_hours ?? calcHours(s.start_time, s.end_time);
                      return (
                        <div key={s.id} className="flex items-start justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-medium">{fmtDate(s.shift_date)}</div>
                            <div className="text-muted-foreground truncate">
                              {s.client_name ?? "—"}
                              {s.shift_type ? ` · ${shiftTypeLabel(s.shift_type)}` : ""}
                            </div>
                          </div>
                          {hrs != null && (
                            <span className="flex-shrink-0 text-[10px] bg-navy/10 text-navy px-1.5 py-0.5 rounded-full font-medium">
                              {hrs}h
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

function Page() {
  const { id } = Route.useParams();
  const navigate = useNavigate();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [shortlist, setShortlist] = useState<ShortlistEntry[]>([]);
  const [candMeta, setCandMeta] = useState<Record<string, { name: string; initials: string; qual: string | null; phone: string | null; has_dbs: boolean | null }>>({});
  const [loading, setLoading] = useState(true);
  const [showAddDate, setShowAddDate] = useState(false);
  const [drawerCandidateId, setDrawerCandidateId] = useState<string | null>(null);
  const [invitedCandidateIds, setInvitedCandidateIds] = useState<Set<string>>(new Set());
  const [editNotes, setEditNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [editRoleTitle, setEditRoleTitle] = useState("");
  const [savingRoleTitle, setSavingRoleTitle] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancellingBooking, setCancellingBooking] = useState(false);
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [candidateOffersMap, setCandidateOffersMap] = useState<Map<string, ShiftOfferSummary[]>>(new Map());

  const loadAll = async () => {
    const [bRes, sRes, slRes, soRes, invRes, actLogRes] = await Promise.all([
      supabase.from("bookings").select(`id,client_id,branch_id,qualification_required,role_title,notes,status,clients(company_name,display_name),client_branches(branch_name),profiles!created_by(first_name,last_name)`).eq("id", id).maybeSingle(),
      supabase.from("temp_shifts").select(`id,shift_date,shift_type,start_time,end_time,qualification_required,status,shift_status,candidate_id,rate_per_hour,charge_rate,total_hours,notes,candidates(first_name,last_name,phone)`).eq("booking_id", id).order("shift_date"),
      supabase.from("shift_shortlist").select(`id,shift_id,candidate_id,status,source,booking_id,candidates(first_name,last_name,phone,qualification_level,has_dbs)`).eq("booking_id", id),
      supabase.from("shift_offers").select("candidate_id,temp_shift_id,shift_date,source,status,candidates(first_name,last_name,phone,qualification_level,has_dbs)").eq("booking_group_id", id).not("status", "in", '("withdrawn","cancelled")'),
      (supabase as any).from("shift_invitations").select("candidate_id,status").eq("booking_id", id),
      (supabase as any).from("activity_log").select("id,activity_type,description,source,created_at").eq("entity_type","booking").eq("entity_id",id).order("created_at",{ascending:false}),
    ]);

    if (bRes.error) { toast.error("Failed to load booking"); setLoading(false); return; }
    const b = bRes.data as any;
    setBooking({
      id: b.id, client_id: b.client_id, client_name: b.clients?.company_name ?? null,
      candidate_client_name: candidateClientName(b.clients),
      branch_id: b.branch_id, branch_name: b.client_branches?.branch_name ?? null,
      qualification_required: b.qualification_required, role_title: b.role_title ?? null, notes: b.notes,
      status: b.status ?? "active",
      created_by_name: b.profiles ? `${b.profiles.first_name ?? ""} ${b.profiles.last_name ?? ""}`.trim() : null,
    });
    setEditNotes(b.notes ?? "");
    setEditRoleTitle(b.role_title ?? "");

    setShifts(((sRes.data ?? []) as any[]).map((s) => ({
      id: s.id, shift_date: s.shift_date, shift_type: s.shift_type,
      start_time: s.start_time, end_time: s.end_time,
      qualification_required: s.qualification_required, status: s.status,
      shift_status: s.shift_status, candidate_id: s.candidate_id,
      confirmed_name: s.candidates ? `${s.candidates.first_name ?? ""} ${s.candidates.last_name ?? ""}`.trim() : null,
      rate_per_hour: s.rate_per_hour, charge_rate: s.charge_rate,
      total_hours: s.total_hours, notes: s.notes,
    })));

    // Build candidate metadata from shortlist
    const meta: typeof candMeta = {};
    ([...(slRes.data ?? []), ...(soRes.data ?? [])] as any[]).forEach((e) => {
      if (!meta[e.candidate_id] && e.candidates) {
        const fn = e.candidates.first_name ?? "";
        const ln = e.candidates.last_name ?? "";
        meta[e.candidate_id] = {
          name: `${fn} ${ln}`.trim(),
          initials: `${fn[0] ?? ""}${ln[0] ?? ""}`.toUpperCase(),
          qual: e.candidates.qualification_level ?? null,
          phone: e.candidates.phone ?? null,
          has_dbs: e.candidates.has_dbs ?? null,
        };
      }
    });
    setCandMeta(meta);

    setShortlist(((slRes.data ?? []) as any[]).map((e) => ({
      id: e.id, shift_id: e.shift_id ?? "", candidate_id: e.candidate_id,
      status: e.status, source: (e as any).source ?? "manual",
    })));

    const offersMap = new Map<string, ShiftOfferSummary[]>();
    ((soRes.data ?? []) as any[]).forEach((o) => {
      if (!offersMap.has(o.candidate_id)) offersMap.set(o.candidate_id, []);
      offersMap.get(o.candidate_id)?.push({
        source: o.source ?? null,
        status: o.status,
        temp_shift_id: o.temp_shift_id ?? null,
        shift_date: o.shift_date ?? null,
      });
    });
    setCandidateOffersMap(offersMap);

    // Build invited candidates set — only active 'invited' status (not withdrawn)
    setInvitedCandidateIds(new Set(
      [...((soRes.data ?? []) as any[]).filter((o) => o.source === "crm_invite" && o.status === "offered").map((o) => o.candidate_id), ...((invRes.data ?? []) as any[])
        .filter((r) => r.status === "invited")
        .map((r) => r.candidate_id)]
    ));
    setActivityLog((actLogRes?.data ?? []) as ActivityLogEntry[]);

    setLoading(false);
  };

  useEffect(() => { loadAll(); }, [id]);

  // Unified Candidate Applications list (invited, applied, confirmed, or rejected)
  const applicationCandidates = useMemo((): ApplicationCandidate[] => {
    const ids = new Set<string>();
    shortlist.forEach((e) => ids.add(e.candidate_id));
    candidateOffersMap.forEach((_, cid) => ids.add(cid));
    invitedCandidateIds.forEach((cid) => ids.add(cid));
    shifts.forEach((s) => { if (s.candidate_id) ids.add(s.candidate_id); });

    const list: ApplicationCandidate[] = [];
    ids.forEach((cid) => {
      const meta = candMeta[cid];
      if (!meta) return;
      const offers = candidateOffersMap.get(cid) ?? [];
      const offersByShift = new Map<string, { source: string | null; status: string }>();
      offers.forEach((o) => {
        const matchedShift = o.temp_shift_id
          ? shifts.find((s) => s.id === o.temp_shift_id)
          : shifts.find((s) => s.shift_date === o.shift_date);
        if (matchedShift) {
          offersByShift.set(matchedShift.id, { source: o.source, status: o.status });
        }
      });
      // Fall back to shortlist entries for any shift without an offer row
      shortlist
        .filter((e) => e.candidate_id === cid && e.shift_id && !offersByShift.has(e.shift_id))
        .forEach((e) => {
          offersByShift.set(e.shift_id, {
            source: e.source === "app" ? "self_application" : "crm_invite",
            status: e.status === "confirmed" ? "confirmed" : e.status === "declined" ? "declined" : "pending",
          });
        });

      const isSelfApp =
        offers.some((o) => o.source === "self_application" || o.source === null) ||
        shortlist.some((e) => e.candidate_id === cid && e.source === "app");
      const hasResponded = offers.some(hasCandidateResponded) || shifts.some((s) => s.candidate_id === cid);
      const unansweredInvite = !hasResponded && (invitedCandidateIds.has(cid) || offers.some((o) => o.source === "crm_invite" && o.status === "offered"));

      list.push({
        candidate_id: cid,
        ...meta,
        source: isSelfApp ? "app" : "invited",
        unansweredInvite,
        offersByShift,
      });
    });
    return list;
  }, [shortlist, candMeta, candidateOffersMap, invitedCandidateIds, shifts]);

  // Per-shift pending applicant counts for Shifts table
  const pendingApplicantsByShift = useMemo(() => {
    const counts = new Map<string, number>();
    shifts.forEach((s) => {
      let n = 0;
      applicationCandidates.forEach((c) => {
        const offer = c.offersByShift.get(s.id);
        const isConf = s.candidate_id === c.candidate_id && (s.shift_status ?? s.status) === "confirmed";
        if (getCandidateShiftChipState(offer, isConf) === "pending") n += 1;
      });
      counts.set(s.id, n);
    });
    return counts;
  }, [shifts, applicationCandidates]);

  // Smart Match interaction status per candidate
  const interactionStatusByCandidate = useMemo(() => {
    const m = new Map<string, SmartMatchInteractionStatus>();
    applicationCandidates.forEach((c) => {
      const isConfirmed = shifts.some((s) => s.candidate_id === c.candidate_id && (s.shift_status ?? s.status) === "confirmed");
      if (isConfirmed) { m.set(c.candidate_id, "Confirmed"); return; }
      const hasPending = Array.from(c.offersByShift.values()).some((o) =>
        getCandidateShiftChipState(o, false) === "pending",
      );
      if (hasPending) { m.set(c.candidate_id, "Applied"); return; }
      if (invitedCandidateIds.has(c.candidate_id) || c.unansweredInvite) {
        m.set(c.candidate_id, "Invited");
      }
    });
    return m;
  }, [applicationCandidates, shifts, invitedCandidateIds]);

  // Confirm: per-shift confirmation from Candidate Applications
  const confirmShiftForCandidate = async (shiftId: string, candidateId: string) => {
    const shift = shifts.find((s) => s.id === shiftId);
    const cand = applicationCandidates.find((c) => c.candidate_id === candidateId);
    const { error: e1 } = await supabase.from("shift_shortlist").upsert(
      { booking_id: id, shift_id: shiftId, candidate_id: candidateId, status: "confirmed", source: cand?.source === "app" ? "app" : "manual" },
      { onConflict: "shift_id,candidate_id" }
    );
    if (e1) { toast.error("Failed: " + e1.message); return; }
    const { error: e2 } = await supabase.from("temp_shifts")
      .update({ candidate_id: candidateId, status: "confirmed", shift_status: "confirmed" })
      .eq("id", shiftId);
    if (e2) { toast.error("Failed to update shift: " + e2.message); return; }
    await supabase.from("shift_offers")
      .update({ status: "confirmed" })
      .eq("booking_group_id", id)
      .eq("candidate_id", candidateId)
      .eq("temp_shift_id", shiftId);
    await (supabase as any).functions.invoke("confirm-shift-booking", {
      body: { shift_id: shiftId, candidate_id: candidateId, booking_id: id },
    });
    if (shift) {
      await supabase.from("candidate_notifications").insert({
        candidate_id: candidateId,
        type: "shift_confirmed",
        title: "Shift Confirmed",
        body: buildShiftConfirmedMessage(shift.shift_date, booking?.candidate_client_name ?? "the client"),
        link_to: "/shifts",
        read: false,
      });
    }
    toast.success("Shift confirmed successfully");
    loadAll();
  };

  const rejectShiftForCandidate = async (shiftId: string, candidateId: string) => {
    const shift = shifts.find((s) => s.id === shiftId);
    await supabase.from("shift_shortlist")
      .update({ status: "declined" })
      .eq("shift_id", shiftId)
      .eq("candidate_id", candidateId);
    await supabase.from("shift_offers")
      .update({ status: "declined" })
      .eq("booking_group_id", id)
      .eq("candidate_id", candidateId)
      .eq("temp_shift_id", shiftId);
    if (shift) {
      await supabase.from("candidate_notifications").insert({
        candidate_id: candidateId,
        type: "shift_rejected",
        title: "Shift Application Update",
        body: buildShiftRejectedMessage(shift.shift_date, booking?.candidate_client_name ?? "the client"),
        link_to: "/shifts",
        read: false,
      });
    }
    toast.success("Candidate rejected for shift");
    loadAll();
  };

  const rejectAllPendingForCandidate = async (candidateId: string, pendingShiftIds: string[]) => {
    if (pendingShiftIds.length === 0) return;
    await supabase.from("shift_shortlist")
      .update({ status: "declined" })
      .eq("booking_id", id)
      .eq("candidate_id", candidateId)
      .in("shift_id", pendingShiftIds);
    await supabase.from("shift_offers")
      .update({ status: "declined" })
      .eq("booking_group_id", id)
      .eq("candidate_id", candidateId)
      .in("temp_shift_id", pendingShiftIds);
    const firstShift = shifts.find((s) => s.id === pendingShiftIds[0]);
    await supabase.from("candidate_notifications").insert({
      candidate_id: candidateId,
      type: "shift_rejected",
      title: "Shift Application Update",
      body: firstShift
        ? buildShiftRejectedMessage(firstShift.shift_date, booking?.candidate_client_name ?? "the client")
        : `Your application at ${booking?.candidate_client_name ?? "the client"} was not successful. We hope to find you another shift soon.`,
      link_to: "/shifts",
      read: false,
    });
    toast.success("All pending shifts rejected for candidate");
    loadAll();
  };

  const unassignCandidate = async (shiftId: string, candidateId: string) => {
    const shift = shifts.find((s) => s.id === shiftId);
    await supabase.from("temp_shifts").update({ shift_status: "unfilled", status: "unfilled", candidate_id: null }).eq("id", shiftId);
    await supabase.from("shift_shortlist").update({ status: "declined" }).eq("shift_id", shiftId).eq("candidate_id", candidateId);
    await supabase.from("shift_offers")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("booking_group_id", id)
      .eq("candidate_id", candidateId)
      .eq("temp_shift_id", shiftId);
    if (shift) {
      await supabase.from("candidate_notifications").insert({
        candidate_id: candidateId,
        type: "shift_cancelled",
        title: "Shift Cancelled",
        body: buildShiftCancelledByRecruiterMessage(shift.shift_date, booking?.candidate_client_name ?? "the client"),
        link_to: "/shifts",
        read: false,
      });
    }
    toast.success("Confirmed shift cancelled — shift returned to unfilled");
    loadAll();
  };

  const updateShiftRates = async (shiftId: string, ratePerHour: number | null, chargeRate: number | null) => {
    const { error } = await supabase
      .from("temp_shifts")
      .update({ rate_per_hour: ratePerHour, charge_rate: chargeRate })
      .eq("id", shiftId);
    if (error) {
      toast.error("Failed to update rates: " + error.message);
      return;
    }
    setShifts((prev) =>
      prev.map((s) => (s.id === shiftId ? { ...s, rate_per_hour: ratePerHour, charge_rate: chargeRate } : s)),
    );
    toast.success("Rates updated");
  };

  const cancelShift = async (shiftId: string) => {
    const { error } = await supabase
      .from("temp_shifts")
      .update({ status: "cancelled", shift_status: "cancelled" })
      .eq("id", shiftId);
    if (error) { toast.error("Failed to cancel shift: " + error.message); return; }
    // Remove from local state immediately
    setShifts((prev) => prev.filter((s) => s.id !== shiftId));
    // Trigger app-side cancellation + push notification
    await (supabase as any).functions.invoke("cancel-shift-booking", {
      body: { shift_id: shiftId, booking_id: id },
    });
    toast.success("Shift date cancelled");
  };

  const saveNotes = async () => {
    setSavingNotes(true);
    await supabase.from("bookings").update({ notes: editNotes || null }).eq("id", id);
    setSavingNotes(false);
    setBooking((prev) => prev ? { ...prev, notes: editNotes } : prev);
    toast.success("Notes saved");
  };

  const saveRoleTitle = async () => {
    let roleTitle: string;
    try { roleTitle = normalizeRoleTitle(editRoleTitle); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Enter a job position / role title"); return; }
    setSavingRoleTitle(true);
    const { error } = await supabase.from("bookings").update({ role_title: roleTitle }).eq("id", id);
    setSavingRoleTitle(false);
    if (error) { toast.error("Failed to save: " + error.message); return; }
    setEditRoleTitle(roleTitle);
    setBooking((prev) => prev ? { ...prev, role_title: roleTitle } : prev);
    toast.success("Role title saved");
  };

  const cancelBooking = async () => {
    setCancellingBooking(true);
    // 1. Cancel all non-cancelled temp_shifts for this booking
    const activeShifts = shifts.filter((s) => (s.shift_status ?? s.status) !== "cancelled");
    const { error: shiftsErr } = await supabase
      .from("temp_shifts")
      .update({ status: "cancelled", shift_status: "cancelled" })
      .eq("booking_id", id)
      .not("shift_status", "eq", "cancelled");
    if (shiftsErr) { toast.error("Failed to cancel shifts: " + shiftsErr.message); setCancellingBooking(false); return; }

    // 2. Cancel the booking record
    const { error: bookingErr } = await supabase.from("bookings").update({ status: "cancelled" }).eq("id", id);
    if (bookingErr) { toast.error("Failed to cancel booking: " + bookingErr.message); setCancellingBooking(false); return; }

    // 3. For assigned shifts — trigger cancellation flow (updates shift_offers + push notification)
    const assignedShifts = activeShifts.filter((s) => s.candidate_id);
    await Promise.all(assignedShifts.map((s) =>
      (supabase as any).functions.invoke("cancel-shift-booking", {
        body: { shift_id: s.id, booking_id: id },
      })
    ));

    // 4. Catch-all: cancel any remaining shift_offers for this booking (pending/unassigned visibility)
    await supabase
      .from("shift_offers")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("booking_group_id", id)
      .not("status", "in", '("cancelled","completed","withdrawn")');

    setShifts([]);
    setBooking((prev) => prev ? { ...prev, status: "cancelled" } : prev);
    setShowCancelConfirm(false);
    setCancellingBooking(false);
    toast.success("Booking cancelled");
  };

  // Financials
  const financials = useMemo(() => {
    const confirmed = shifts.filter((s) => (s.shift_status ?? s.status) === "confirmed");
    let totalPay = 0, totalCharge = 0;
    confirmed.forEach((s) => {
      const hrs = s.total_hours ?? calcHours(s.start_time, s.end_time) ?? 0;
      totalPay += (s.rate_per_hour ?? 0) * hrs;
      totalCharge += (s.charge_rate ?? 0) * hrs;
    });
    const gp = totalCharge - totalPay;
    const margin = totalCharge > 0 ? Math.round((gp / totalCharge) * 100) : 0;
    return { confirmed: confirmed.length, totalPay, totalCharge, gp, margin };
  }, [shifts]);

  if (loading) return <div className="max-w-[1200px] mx-auto pt-16 text-center text-muted-foreground">Loading…</div>;
  if (!booking) return <div className="max-w-[1200px] mx-auto pt-16 text-center text-muted-foreground">Booking not found.</div>;

  const isActive = booking.status === "active";
  const bookingDisplayStatus = deriveBookingStatus(booking.status, shifts);
  const bookingStatusBadgeClass =
    bookingDisplayStatus === "Filled"
      ? "bg-green-100 text-green-700"
      : bookingDisplayStatus === "Partially Filled"
      ? "bg-amber-100 text-amber-800"
      : bookingDisplayStatus === "Cancelled"
      ? "bg-muted text-muted-foreground"
      : "bg-teal/15 text-teal-foreground";
  const activeShifts = shifts.filter((s) => (s.shift_status ?? s.status) !== "cancelled");
  const bookingTypeLabel = activeShifts.length > 1 ? "Multi-day Temp" : "Temp Booking";

  return (
    <div className="max-w-[1200px] mx-auto space-y-6 pt-2">

      {/* Section A: Booking Header */}
      <div>
        <button onClick={() => navigate({ to: "/bookings" })}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-2 transition-colors">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Booking Board
        </button>
        <div className="bg-card rounded-2xl shadow-[var(--shadow-card)] px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold">{booking.client_name ?? "Unknown client"}</h1>
              <div className="flex items-center gap-2 text-sm text-muted-foreground mt-0.5 flex-wrap">
                {booking.branch_name && <span>{booking.branch_name}</span>}
                {booking.role_title && <><span>·</span><span className="font-medium text-foreground">{booking.role_title}</span></>}
                {booking.qualification_required && <><span>·</span><span>{fmtQual(booking.qualification_required)}</span></>}
                <span>·</span>
                <span>{bookingTypeLabel}</span>
                {booking.created_by_name && <><span>·</span><span>Created by {booking.created_by_name}</span></>}
              </div>
            </div>
            <span className={`inline-flex items-center h-6 px-3 rounded-full text-xs font-semibold ${bookingStatusBadgeClass}`}>
              {bookingDisplayStatus}
            </span>
          </div>
          <div className="mt-4 space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Job position / Role title *</label>
            <div className="flex gap-2">
              <input value={editRoleTitle} onChange={(e) => setEditRoleTitle(e.target.value)} maxLength={120}
                placeholder="e.g. Nursery Practitioner, Private Nanny, Tutor"
                className="flex-1 h-9 text-sm bg-muted/40 rounded-xl px-3 border-transparent focus:outline-none focus:ring-2 focus:ring-teal/40" />
              <button onClick={saveRoleTitle} disabled={savingRoleTitle || editRoleTitle.trim() === (booking.role_title ?? "")}
                className="h-8 px-3 rounded-full bg-navy text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 self-center">
                {savingRoleTitle ? "Saving…" : "Save"}
              </button>
            </div>
            {!booking.role_title && <p className="text-xs text-destructive">Required — add a role title so candidates can see it.</p>}
          </div>
          <div className="mt-4 space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Notes</label>
            <div className="flex gap-2">
              <textarea value={editNotes} onChange={(e) => setEditNotes(e.target.value)} rows={2} placeholder="Booking notes…"
                className="flex-1 text-sm bg-muted/40 rounded-xl p-3 border-transparent focus:outline-none focus:ring-2 focus:ring-teal/40 resize-none" />
              <button onClick={saveNotes} disabled={savingNotes}
                className="h-8 px-3 rounded-full bg-navy text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 self-end">
                {savingNotes ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Shifts Table ── */}
      <div className="bg-card rounded-2xl shadow-[var(--shadow-card)] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="font-semibold text-sm">Shifts <span className="text-muted-foreground font-normal">({shifts.length})</span></h2>
          {isActive && (
            <button onClick={() => setShowAddDate(true)}
              className="h-8 px-3.5 rounded-full bg-navy text-white text-xs font-medium hover:opacity-90 inline-flex items-center gap-1.5">
              <Plus className="h-3 w-3" /> Add Date
            </button>
          )}
        </div>

        {activeShifts.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            No shifts added yet.{" "}
            {isActive && <button onClick={() => setShowAddDate(true)} className="text-teal underline">Add a date</button>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-widest text-muted-foreground border-b">
                  <th className="text-left font-semibold py-3 px-4">Date</th>
                  <th className="text-left font-semibold py-3 px-3">Time</th>
                  <th className="text-left font-semibold py-3 px-3">Type</th>
                  <th className="text-left font-semibold py-3 px-3">Qualification</th>
                  <th className="text-left font-semibold py-3 px-3">Status</th>
                  <th className="text-left font-semibold py-3 px-3">Candidate</th>
                  <th className="text-left font-semibold py-3 px-3">Rate / Charge</th>
                  <th className="text-right font-semibold py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {activeShifts.map((s) => {
                  const hours = s.total_hours ?? calcHours(s.start_time, s.end_time);
                  const isConfirmed = (s.shift_status ?? s.status) === "confirmed";
                  const pendingCount = pendingApplicantsByShift.get(s.id) ?? 0;
                  const rowStatus = deriveShiftRowStatus(s, pendingCount);
                  return (
                    <tr key={s.id} className="border-b last:border-0 hover:bg-muted/10 transition-colors">
                      <td className="py-3 px-4 text-sm font-medium whitespace-nowrap">{fmtDate(s.shift_date)}</td>
                      <td className="py-3 px-3 text-sm text-muted-foreground whitespace-nowrap">
                        {s.start_time && s.end_time
                          ? `${fmtTime(s.start_time)}–${fmtTime(s.end_time)}${hours ? ` (${hours}h)` : ""}`
                          : "—"}
                      </td>
                      <td className="py-3 px-3 text-xs text-muted-foreground">{shiftTypeLabel(s.shift_type)}</td>
                      <td className="py-3 px-3 text-xs text-muted-foreground">{fmtQual(s.qualification_required)}</td>
                      <td className="py-3 px-3">
                        {rowStatus.kind === "confirmed" ? (
                          <span className="inline-flex items-center gap-1 h-5 px-2 rounded-full text-[10px] font-semibold bg-green-100 text-green-700">
                            <CheckCircle className="h-3 w-3" />Confirmed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 h-5 px-2 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                            <Clock className="h-3 w-3" />{rowStatus.label}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {isConfirmed ? (
                          <div className="flex items-center gap-2">
                            <button onClick={() => setDrawerCandidateId(s.candidate_id)}
                              className="text-sm font-medium text-green-700 hover:text-green-900 transition-colors">
                              {s.confirmed_name}
                            </button>
                            {isActive && s.candidate_id && (
                              <button onClick={() => unassignCandidate(s.id, s.candidate_id!)}
                                className="h-5 px-2 rounded-full border border-muted text-[10px] text-muted-foreground hover:border-destructive/50 hover:text-destructive transition-colors">
                                Unassign
                              </button>
                            )}
                          </div>
                        ) : pendingCount > 0 ? (
                          <span className="text-xs text-muted-foreground">
                            {pendingCount} applicant{pendingCount !== 1 ? "s" : ""}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <InlineRateChargeCell shift={s} disabled={!isActive} onSave={updateShiftRates} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button onClick={() => cancelShift(s.id)}
                          className="text-[10px] text-muted-foreground hover:text-destructive px-2 py-1 rounded transition-colors">
                          Cancel date
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section B: Smart Match — Inline Panel */}
      <SmartMatchPanel
        booking={booking}
        shifts={activeShifts}
        isActive={isActive}
        interactionStatusByCandidate={interactionStatusByCandidate}
        onCandidateClick={setDrawerCandidateId}
        onInvited={() => { void loadAll(); }}
      />

      {/* Section C: Candidate Applications */}
      <CandidateApplicationsPanel
        candidates={applicationCandidates}
        shifts={shifts}
        isActive={isActive}
        onCandidateClick={setDrawerCandidateId}
        onConfirmShift={confirmShiftForCandidate}
        onRejectShift={rejectShiftForCandidate}
        onRejectAll={rejectAllPendingForCandidate}
      />

      {/* Financials */}
      <div className="bg-card rounded-2xl shadow-[var(--shadow-card)] px-6 py-5">
        <h2 className="font-semibold text-sm mb-4 flex items-center gap-2">
          <Banknote className="h-4 w-4 text-muted-foreground" /> Financials
          <span className="text-muted-foreground font-normal">({financials.confirmed} confirmed shift{financials.confirmed !== 1 ? "s" : ""})</span>
        </h2>
        {financials.confirmed === 0 ? (
          <p className="text-sm text-muted-foreground">Financials will appear once candidates are confirmed.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: "Total pay", value: `£${financials.totalPay.toFixed(2)}`, sub: "candidate cost" },
              { label: "Total charge", value: `£${financials.totalCharge.toFixed(2)}`, sub: "client invoice" },
              { label: "Gross profit", value: `£${financials.gp.toFixed(2)}`, sub: "charge − pay" },
              { label: "Margin", value: `${financials.margin}%`, sub: "GP / charge" },
            ].map((stat) => (
              <div key={stat.label} className="bg-muted/30 rounded-xl px-4 py-3">
                <div className="text-xs text-muted-foreground">{stat.label}</div>
                <div className="text-xl font-bold mt-0.5">{stat.value}</div>
                <div className="text-[10px] text-muted-foreground/70">{stat.sub}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cancellation Activity Log */}
      {activityLog.filter((e) => e.activity_type === "candidate_cancellation").length > 0 && (
        <div className="bg-card rounded-2xl shadow-[var(--shadow-card)] px-6 py-5">
          <h2 className="font-semibold text-sm mb-4 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" /> Cancellations
          </h2>
          <div className="space-y-3">
            {activityLog
              .filter((e) => e.activity_type === "candidate_cancellation")
              .map((entry) => {
                let parsed: any = {};
                try { parsed = JSON.parse(entry.description); } catch {}
                const shiftDate = parsed.shift_date
                  ? new Date(parsed.shift_date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
                  : "—";
                const cancelledAt = new Date(entry.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
                const wasConfirmed = parsed.original_status === "confirmed";
                return (
                  <div key={entry.id} className="flex items-start gap-3 text-sm py-2 border-b last:border-0">
                    <div className="flex-1">
                      <span className="font-medium">{parsed.candidate_name ?? "Candidate"}</span>
                      <span className="text-muted-foreground"> cancelled their {wasConfirmed ? <span className="text-destructive font-medium">confirmed</span> : "pending"} booking for </span>
                      <span className="font-medium">{shiftDate}</span>
                      {parsed.cancellation_reason && (
                        <span className="text-muted-foreground"> · "{parsed.cancellation_reason}"</span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground whitespace-nowrap">{cancelledAt}</div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Footer */}
      {isActive && (
        <div className="flex justify-between pb-6">
          {showCancelConfirm ? (
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground">Cancel this entire booking?</span>
              <button
                onClick={cancelBooking}
                disabled={cancellingBooking}
                className="h-9 px-4 rounded-lg bg-destructive text-white text-sm font-medium hover:bg-destructive/90 disabled:opacity-50">
                {cancellingBooking ? "Cancelling…" : "Yes, cancel booking"}
              </button>
              <button
                onClick={() => setShowCancelConfirm(false)}
                disabled={cancellingBooking}
                className="h-9 px-4 rounded-lg border text-sm font-medium hover:bg-muted/30">
                Keep booking
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowCancelConfirm(true)}
              className="h-10 px-5 rounded-full border border-destructive/40 text-destructive text-sm font-medium hover:bg-destructive/5">
              Cancel entire booking
            </button>
          )}
        </div>
      )}

      {/* Modals */}
      <AddShiftDatesModal bookingId={id} defaultQual={booking.qualification_required}
        open={showAddDate} onClose={() => setShowAddDate(false)}
        onCreated={() => { setShowAddDate(false); loadAll(); }} />

      <CandidateDrawer candidateId={drawerCandidateId} onClose={() => setDrawerCandidateId(null)} />
    </div>
  );
}
