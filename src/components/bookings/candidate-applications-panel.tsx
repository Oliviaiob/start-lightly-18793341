import { useState } from "react";
import { Bell, CheckCircle, Phone, Smartphone, XCircle } from "lucide-react";
import { getCandidateShiftChipState } from "@/lib/booking-workflow";
import { QUAL_OPTIONS } from "./add-shift-dates-modal";

function fmtQual(q: string | null) {
  return QUAL_OPTIONS.find((o) => o.value === q)?.label ?? q ?? "—";
}

function dayChip(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short",
  });
}

export type ApplicationCandidate = {
  candidate_id: string;
  name: string;
  initials: string;
  qual: string | null;
  phone: string | null;
  has_dbs: boolean | null;
  source: "app" | "invited";
  unansweredInvite: boolean;
  offersByShift: Map<string, { id?: string; source: string | null; status: string }>;
};

export type ApplicationShift = {
  id: string;
  shift_date: string;
  shift_status: string | null;
  status: string | null;
  candidate_id: string | null;
};

export function CandidateApplicationsPanel({
  candidates,
  shifts,
  isActive,
  onCandidateClick,
  onConfirmShift,
  onRejectShift,
  onRejectAll,
}: {
  candidates: ApplicationCandidate[];
  shifts: ApplicationShift[];
  isActive: boolean;
  onCandidateClick: (candidateId: string) => void;
  onConfirmShift: (shiftId: string, candidateId: string) => Promise<void>;
  onRejectShift: (shiftId: string, candidateId: string) => Promise<void>;
  onRejectAll: (candidateId: string, pendingShiftIds: string[]) => Promise<void>;
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const activeShifts = shifts.filter((s) => (s.shift_status ?? s.status) !== "cancelled");

  return (
    <div className="bg-card rounded-2xl shadow-[var(--shadow-card)] overflow-hidden">
      <div className="flex items-center justify-between px-6 py-4 border-b">
        <h2 className="font-semibold text-sm">
          Candidate Applications
          <span className="text-muted-foreground font-normal ml-1">({candidates.length})</span>
        </h2>
      </div>

      <div className="p-4 space-y-3">
        {candidates.length === 0 ? (
          <div className="text-xs text-muted-foreground border border-dashed rounded-xl px-4 py-8 text-center">
            No candidates have been invited or applied yet. Use Smart Match above to invite temp candidates.
          </div>
        ) : (
          candidates.map((cand) => {
            const shiftChips = activeShifts
              .map((s) => {
                const offer = cand.offersByShift.get(s.id);
                const isConfirmedOnShift =
                  s.candidate_id === cand.candidate_id && (s.shift_status ?? s.status) === "confirmed";
                const state = getCandidateShiftChipState(offer, isConfirmedOnShift);
                const shiftTakenByOther =
                  (s.shift_status ?? s.status) === "confirmed" && s.candidate_id !== cand.candidate_id;
                return { shift: s, state, shiftTakenByOther };
              })
              .filter((x) => x.state !== null);

            const pendingShiftIds = shiftChips
              .filter((x) => x.state === "pending")
              .map((x) => x.shift.id);

            return (
              <div key={cand.candidate_id} className="rounded-xl border border-border/60 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`h-9 w-9 rounded-full flex items-center justify-center flex-shrink-0 ${cand.source === "app" ? "bg-teal" : "bg-navy"}`}>
                      <span className={`text-[10px] font-bold ${cand.source === "app" ? "text-teal-foreground" : "text-white"}`}>
                        {cand.initials}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onCandidateClick(cand.candidate_id)}
                        className="text-sm font-semibold hover:text-teal transition-colors truncate block text-left"
                      >
                        {cand.name}
                      </button>
                      <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                        <span>{fmtQual(cand.qual)}</span>
                        {cand.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-2.5 w-2.5" />{cand.phone}
                          </span>
                        )}
                        {cand.has_dbs && <span className="text-green-600 font-medium">✓ DBS</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {cand.source === "app" ? (
                      <span className="inline-flex items-center gap-1 h-5 px-2.5 rounded-full text-[10px] font-semibold bg-teal/15 text-teal-foreground">
                        <Smartphone className="h-2.5 w-2.5" /> App
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 h-5 px-2.5 rounded-full text-[10px] font-semibold bg-navy/10 text-navy">
                        <Bell className="h-2.5 w-2.5" /> Invited
                      </span>
                    )}
                  </div>
                </div>

                {shiftChips.length > 0 ? (
                  <div className="flex flex-wrap gap-2.5 pt-2 border-t border-border/40">
                    {shiftChips.map(({ shift, state, shiftTakenByOther }) => {
                      const confirmKey = `confirm:${cand.candidate_id}:${shift.id}`;
                      const rejectKey = `reject:${cand.candidate_id}:${shift.id}`;
                      return (
                        <div key={shift.id} className="flex flex-col items-start gap-1.5">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                            state === "confirmed"
                              ? "bg-green-100 text-green-700 border-green-200"
                              : state === "rejected"
                              ? "bg-red-100 text-red-700 border-red-200"
                              : "bg-amber-100 text-amber-800 border-amber-200"
                          }`}>
                            {state === "confirmed" && <CheckCircle className="h-3 w-3" />}
                            {state === "rejected" && <XCircle className="h-3 w-3" />}
                            <span>{dayChip(shift.shift_date)}</span>
                            <span className="opacity-75">· {state === "confirmed" ? "Confirmed" : state === "rejected" ? "Rejected" : "Pending"}</span>
                          </span>

                          {state === "pending" && isActive && (
                            <div className="flex items-center gap-1.5 pl-0.5">
                              <button
                                type="button"
                                disabled={shiftTakenByOther || busyKey === confirmKey}
                                onClick={async () => {
                                  setBusyKey(confirmKey);
                                  await onConfirmShift(shift.id, cand.candidate_id);
                                  setBusyKey(null);
                                }}
                                title={shiftTakenByOther ? "Shift already confirmed with another candidate" : "Confirm candidate for this shift"}
                                className="h-6 px-2.5 rounded-full bg-green-600 text-white text-[11px] font-medium hover:bg-green-700 disabled:opacity-40 transition-colors"
                              >
                                {busyKey === confirmKey ? "…" : "Confirm"}
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === rejectKey}
                                onClick={async () => {
                                  setBusyKey(rejectKey);
                                  await onRejectShift(shift.id, cand.candidate_id);
                                  setBusyKey(null);
                                }}
                                className="h-6 px-2.5 rounded-full border border-red-200 text-red-600 text-[11px] font-medium hover:bg-red-50 disabled:opacity-40 transition-colors"
                              >
                                {busyKey === rejectKey ? "…" : "Reject"}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : cand.unansweredInvite ? (
                  <p className="text-xs text-muted-foreground pt-1 border-t border-border/40">
                    Invited, awaiting response
                  </p>
                ) : null}

                {pendingShiftIds.length > 0 && isActive && (
                  <div className="flex justify-end pt-1 border-t border-border/30">
                    <button
                      type="button"
                      disabled={busyKey === `rejectAll:${cand.candidate_id}`}
                      onClick={async () => {
                        setBusyKey(`rejectAll:${cand.candidate_id}`);
                        await onRejectAll(cand.candidate_id, pendingShiftIds);
                        setBusyKey(null);
                      }}
                      className="h-7 px-3 rounded-full text-[11px] font-medium border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors"
                    >
                      {busyKey === `rejectAll:${cand.candidate_id}` ? "Rejecting…" : "Reject all"}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}