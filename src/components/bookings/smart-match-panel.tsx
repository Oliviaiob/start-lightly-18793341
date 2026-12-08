import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Bell, ChevronDown, ChevronUp, MapPin, Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { QUAL_OPTIONS } from "./add-shift-dates-modal";

const QUAL_RANK: Record<string, number> = {
  unqualified: 0, level_2: 1, level_3: 2, room_leader: 3, deputy_manager: 4, manager: 5,
};

function fmtQual(q: string | null) {
  return QUAL_OPTIONS.find((o) => o.value === q)?.label ?? q ?? "—";
}

function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseCommuteMiles(s: string | null): number | null {
  if (!s) return null;
  const m = s.match(/(\d+(?:\.\d+)?)\s*mile/i);
  return m && m[1] ? parseFloat(m[1]) : null;
}

function shiftDayName(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short" });
}

function normDay(s: string): string {
  return s.trim().toLowerCase().slice(0, 3);
}

type SmartMatchCandidate = {
  id: string;
  name: string;
  initials: string;
  qual: string | null;
  has_dbs: boolean | null;
  distance_miles: number | null;
  avail_overlap: number;
  commute_radius: string | null;
  ai_score: number | null;
  ai_reason: string | null;
  _pos: string | null;
  _employer: string | null;
  _notes: string | null;
};

export type SmartMatchInteractionStatus = "Invited" | "Applied" | "Confirmed" | null;

export function SmartMatchPanel({
  booking,
  shifts,
  isActive,
  interactionStatusByCandidate,
  onCandidateClick,
  onInvited,
}: {
  booking: {
    id: string;
    client_id: string | null;
    client_name: string | null;
    branch_id: string | null;
    branch_name: string | null;
    qualification_required: string | null;
  };
  shifts: { id: string; shift_date: string }[];
  isActive: boolean;
  interactionStatusByCandidate: Map<string, SmartMatchInteractionStatus>;
  onCandidateClick: (id: string) => void;
  onInvited: () => void;
}) {
  const [open, setOpen] = useState(true);
  const [phase, setPhase] = useState<"idle" | "loading" | "scoring" | "done">("idle");
  const [candidates, setCandidates] = useState<SmartMatchCandidate[]>([]);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [locallyInvited, setLocallyInvited] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setPhase("loading");
      let shiftLat: number | null = null;
      let shiftLon: number | null = null;
      if (booking.branch_id) {
        const { data: br } = await supabase
          .from("client_branches")
          .select("latitude,longitude")
          .eq("id", booking.branch_id)
          .maybeSingle();
        shiftLat = (br as any)?.latitude ?? null;
        shiftLon = (br as any)?.longitude ?? null;
      }
      if ((shiftLat == null || shiftLon == null) && booking.client_id) {
        const { data: cl } = await supabase
          .from("clients")
          .select("latitude,longitude")
          .eq("id", booking.client_id)
          .maybeSingle();
        shiftLat = (cl as any)?.latitude ?? null;
        shiftLon = (cl as any)?.longitude ?? null;
      }

      const { data: rawCands } = await supabase
        .from("candidates")
        .select("id,first_name,last_name,qualification_level,has_dbs,latitude,longitude,commute_radius,available_days,preferred_age_groups,current_position,current_employer,notes").is("archived_at", null)
        .in("status_temp", ["active", "compliance_review"])
        .in("candidate_type", ["temp", "both"]);

      if (cancelled) return;

      const shiftDays = Array.from(new Set(shifts.map((s) => normDay(shiftDayName(s.shift_date)))));
      const reqRank = QUAL_RANK[booking.qualification_required ?? ""] ?? 0;

      const enriched: SmartMatchCandidate[] = ((rawCands ?? []) as any[])
        .filter((c) => (QUAL_RANK[c.qualification_level ?? ""] ?? 0) >= reqRank)
        .reduce((acc: SmartMatchCandidate[], c) => {
          const fn = c.first_name ?? "";
          const ln = c.last_name ?? "";
          let distance_miles: number | null = null;
          if (shiftLat != null && shiftLon != null && c.latitude != null && c.longitude != null) {
            distance_miles = Math.round(haversineMiles(c.latitude, c.longitude, shiftLat, shiftLon) * 10) / 10;
          }
          const commuteMiles = parseCommuteMiles(c.commute_radius);
          if (distance_miles != null && commuteMiles != null && distance_miles > commuteMiles) return acc;

          const candDays = (c.available_days ?? []).map((d: string) => normDay(d));
          const overlap = shiftDays.filter((d) => candDays.includes(d)).length;
          const availPercent = shiftDays.length > 0 ? Math.round((overlap / shiftDays.length) * 100) : 100;

          acc.push({
            id: c.id,
            name: `${fn} ${ln}`.trim(),
            initials: `${fn[0] ?? ""}${ln[0] ?? ""}`.toUpperCase(),
            qual: c.qualification_level,
            has_dbs: c.has_dbs,
            distance_miles,
            avail_overlap: availPercent,
            commute_radius: c.commute_radius,
            ai_score: null,
            ai_reason: null,
            _pos: c.current_position ?? null,
            _employer: c.current_employer ?? null,
            _notes: c.notes ?? null,
          });
          return acc;
        }, [])
        .sort((a, b) => (a.distance_miles ?? 999) - (b.distance_miles ?? 999));

      setCandidates(enriched);
      setPhase("scoring");

      try {
        const top = enriched.slice(0, 30);
        const firstShift = shifts[0];
        const lastShift = shifts[shifts.length - 1];
        const shiftDesc =
          shifts.length > 0 && firstShift && lastShift
            ? `${shifts.length} shifts from ${firstShift.shift_date}${shifts.length > 1 ? ` to ${lastShift.shift_date}` : ""}`
            : "Various dates";

        const { data: fnRes } = await supabase.functions.invoke("ai-smart-match", {
          body: {
            job: {
              title: "Temp Childcare Worker",
              qualification_required: booking.qualification_required,
              location: [booking.client_name, booking.branch_name].filter(Boolean).join(", "),
              description: `Temp booking at ${booking.client_name ?? "client"}. ${shiftDesc}.`,
            },
            candidates: top.map((c) => ({
              id: c.id,
              name: c.name,
              current_position: c._pos ?? "",
              current_employer: c._employer ?? "",
              qualifications_text: fmtQual(c.qual),
              notes: c._notes ?? "",
              availability_notes:
                c.avail_overlap > 0
                  ? `Available for ${c.avail_overlap}% of shift days`
                  : "Limited availability overlap with shift days",
              commute_radius: c.commute_radius ?? "unknown",
            })),
          },
        });

        if (cancelled) return;
        const scores: { id: string; ai_score: number; reason: string }[] = fnRes?.scores ?? [];
        const scoreMap = new Map(scores.map((s) => [s.id, s]));

        setCandidates((prev) =>
          [...prev]
            .map((c) => {
              const sc = scoreMap.get(c.id);
              return sc ? { ...c, ai_score: sc.ai_score, ai_reason: sc.reason } : c;
            })
            .sort((a, b) => (b.ai_score ?? 0) - (a.ai_score ?? 0)),
        );
      } catch (e) {
        console.error("AI scoring failed:", e);
      }
      if (!cancelled) setPhase("done");
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [booking.id, booking.branch_id, booking.client_id, booking.qualification_required, shifts.length]);

  const sendInvite = async (candidateId: string) => {
    setInvitingId(candidateId);
    const { error } = await supabase.rpc("invite_candidate_to_booking", {
      p_booking_id: booking.id,
      p_candidate_id: candidateId,
    });
    setInvitingId(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    setLocallyInvited((prev) => new Set([...prev, candidateId]));
    toast.success("Invite sent");
    onInvited();
  };

  const filtered = candidates.filter((c) => !search || c.name.toLowerCase().includes(search.toLowerCase()));

  const scoreColor = (score: number | null) => {
    if (score == null) return "bg-muted/60 text-muted-foreground";
    if (score >= 75) return "bg-green-500 text-white";
    if (score >= 50) return "bg-amber-400 text-white";
    return "bg-muted text-muted-foreground";
  };

  return (
    <div className="bg-card rounded-2xl shadow-[var(--shadow-card)] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-6 py-4 border-b hover:bg-muted/20 transition-colors text-left"
      >
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-teal" />
          <h2 className="font-semibold text-sm">
            Smart Match
            <span className="text-muted-foreground font-normal ml-1.5">
              ({candidates.length} matched{phase !== "done" && phase !== "idle" ? " · scoring…" : ""})
            </span>
          </h2>
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
      </button>

      {open && (
        <div className="p-4 space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter matched candidates by name…"
              className="w-full h-9 pl-9 pr-3 text-sm rounded-lg bg-muted/40 border border-transparent focus:outline-none focus:ring-2 focus:ring-teal/40"
            />
          </div>

          {(phase === "loading" || phase === "scoring") && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <div className="h-3 w-3 rounded-full border-2 border-teal border-t-transparent animate-spin" />
              {phase === "loading" ? "Finding matching candidates…" : "Scoring with AI…"}
            </div>
          )}

          <div className="max-h-96 overflow-y-auto space-y-1.5">
            {phase === "done" && filtered.length === 0 && (
              <div className="py-8 text-center text-sm text-muted-foreground">
                No candidates match the booking requirements.
              </div>
            )}
            {filtered.map((c) => {
              const interaction = interactionStatusByCandidate.get(c.id) ?? (locallyInvited.has(c.id) ? "Invited" : null);
              const isInvited = interaction === "Invited" || locallyInvited.has(c.id);
              const isInviting = invitingId === c.id;

              return (
                <div key={c.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-border/50 hover:bg-muted/20 transition-colors">
                  <div className="relative flex-shrink-0">
                    <div className="h-9 w-9 rounded-full bg-navy flex items-center justify-center">
                      <span className="text-[10px] font-bold text-white">{c.initials}</span>
                    </div>
                    {c.ai_score != null && (
                      <div className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-4 min-w-[24px] rounded-full text-[8px] font-bold flex items-center justify-center px-1 ${scoreColor(c.ai_score)}`}>
                        {c.ai_score}
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button type="button" onClick={() => onCandidateClick(c.id)} className="text-sm font-semibold hover:text-teal transition-colors">
                        {c.name}
                      </button>
                      {c.has_dbs && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-green-100 text-green-700 font-semibold">✓ DBS</span>
                      )}
                      {interaction && (
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                          interaction === "Confirmed"
                            ? "bg-green-100 text-green-700"
                            : interaction === "Applied"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-teal/15 text-teal-foreground"
                        }`}>
                          {interaction}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap mt-0.5">
                      <span>{fmtQual(c.qual)}</span>
                      {c.distance_miles != null && (
                        <span className="inline-flex items-center gap-0.5">
                          <MapPin className="h-2.5 w-2.5" />{c.distance_miles} mi
                        </span>
                      )}
                      {c.avail_overlap > 0 ? (
                        <span className="text-emerald-600 font-medium">{c.avail_overlap}% available</span>
                      ) : (
                        <span className="text-amber-600">0% availability match</span>
                      )}
                    </div>
                    {c.ai_reason && (
                      <div className="text-[11px] text-muted-foreground/70 mt-0.5 line-clamp-1">{c.ai_reason}</div>
                    )}
                  </div>

                  <div className="flex items-center flex-shrink-0">
                    {isInvited || interaction === "Confirmed" || interaction === "Applied" ? (
                      <button type="button" disabled
                        className="h-7 px-3 rounded-full text-[11px] font-medium bg-muted text-muted-foreground cursor-not-allowed inline-flex items-center gap-1 whitespace-nowrap">
                        <Bell className="h-2.5 w-2.5" /> {interaction ?? "Invited"}
                      </button>
                    ) : isActive ? (
                      <button type="button" onClick={() => sendInvite(c.id)} disabled={isInviting}
                        className="h-7 px-3 rounded-full text-[11px] font-medium bg-teal text-teal-foreground hover:opacity-90 disabled:opacity-50 transition-colors inline-flex items-center gap-1 whitespace-nowrap">
                        {isInviting ? "Sending…" : <><Bell className="h-2.5 w-2.5" />Invite</>}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}