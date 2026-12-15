import { brandHead } from "@/lib/brand";
import { TEMP_STATUS_OPTIONS, PERM_STATUS_OPTIONS, tempStatusLabel, permStatusLabel } from "@/lib/candidate-status";
import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef, useCallback } from "react";
import { Send, MessageSquare, Search, Phone, Mail, MessageCircle, CheckCheck, X, ChevronRight, SquarePen, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/inbox")({
  head: () => brandHead("Inbox"), component: InboxPage });

interface Candidate { id: string; first_name: string | null; last_name: string | null; phone: string | null; email: string | null; candidate_type: string | null; }
interface Message { id: string; candidate_id: string; content: string; direction: "inbound" | "outbound"; channel: string; status: string; created_at: string; }
interface Thread { candidate: Candidate; lastMessage: Message | null; unread: number; assignedRecruiter: string | null; }

const CHANNEL_META: Record<string, { label: string; bg: string; icon: React.ReactNode }> = {
  whatsapp: { label: "WhatsApp", bg: "#25D366", icon: <MessageCircle className="h-3 w-3 text-white" /> },
  sms:      { label: "SMS",      bg: "#3B82F6", icon: <Phone className="h-3 w-3 text-white" /> },
  app:      { label: "App",      bg: "#0AB5A3", icon: <Smartphone className="h-3 w-3 text-white" /> },
  email:    { label: "Email",    bg: "#F97316", icon: <Mail className="h-3 w-3 text-white" /> },
};
const ChannelIcon = ({ ch, size = 18 }: { ch: string; size?: number }) => {
  const meta = CHANNEL_META[ch];
  if (!meta) return <MessageSquare style={{ width: size, height: size }} className="text-gray-400" />;
  return (
    <span style={{ width: size, height: size, background: meta.bg }} className="rounded-full inline-flex items-center justify-center shrink-0">
      {meta.icon}
    </span>
  );
};
const ChannelBadge = ({ ch, dir }: { ch: string; dir: string }) => {
  const meta = CHANNEL_META[ch];
  if (!meta) return null;
  return <span className="text-[9px] font-medium px-1.5 py-0.5 rounded-full" style={{ background: meta.bg + "20", color: meta.bg }}>{dir === "inbound" ? "via " : ""}{meta.label}</span>;
};
const channelLabel = (ch: string) => CHANNEL_META[ch]?.label ?? ch;
const fmtTime = (iso: string) => { const d = new Date(iso); const now = new Date(); const diff = (now.getTime() - d.getTime()) / 86400000; return diff < 1 ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : diff < 7 ? d.toLocaleDateString("en-GB", { weekday: "short" }) : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }); };

function InboxPage() {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [allCandidates, setAllCandidates] = useState<Candidate[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [channel, setChannel] = useState<"app" | "whatsapp" | "sms">(
    () => (localStorage.getItem("soar_last_channel") as "app" | "whatsapp" | "sms") ?? "app"
  );
  const [inboxFilter, setInboxFilter] = useState<"all" | "mine">("mine");
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeSearch, setComposeSearch] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const composeRef = useRef<HTMLDivElement>(null);
  const composeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null)); }, []);

  // Load all candidates for compose search
  const loadAllCandidates = useCallback(async () => {
    const { data } = await supabase.from("candidates").select("id,first_name,last_name,phone,email").is("archived_at", null).order("first_name");
    setAllCandidates((data as Candidate[]) ?? []);
  }, []);

  useEffect(() => { loadAllCandidates(); }, [loadAllCandidates]);

  // Load threads
  const loadThreads = useCallback(async () => {
    const { data: msgs } = await (supabase as any).from("messages")
      .select("id,candidate_id,content,direction,channel,status,created_at,recruiter_id")
      .order("created_at", { ascending: false });

    const { data: cands } = await supabase.from("candidates")
      .select("id,first_name,last_name,phone,email,candidate_type");

    if (!msgs || !cands) return;
    const byCandidate: Record<string, Message[]> = {};
    for (const m of msgs) { if (!byCandidate[m.candidate_id]) byCandidate[m.candidate_id] = []; byCandidate[m.candidate_id].push(m); }

    const allCandIds = [...new Set(msgs.map((m: Message) => m.candidate_id))];
    const ts: Thread[] = allCandIds.map(cid => {
      const cand = cands.find((c: Candidate) => c.id === cid);
      if (!cand) return null;
      const candMsgs = byCandidate[cid as string] ?? [];
      const unread = candMsgs.filter((m: Message) => m.direction === "inbound" && m.status !== "read").length;
      // Find assigned recruiter: most recent outbound message's recruiter
      const lastOutbound = candMsgs.find((m: Message) => m.direction === "outbound");
      const assignedRecruiter = (lastOutbound as any)?.recruiter_id ?? null;
      return { candidate: cand, lastMessage: candMsgs[0] ?? null, unread, assignedRecruiter };
    }).filter(Boolean) as Thread[];

    // Sort: unread first, then by most recent message
    ts.sort((a, b) => {
      if ((a.unread > 0) !== (b.unread > 0)) return a.unread > 0 ? -1 : 1;
      const ta = a.lastMessage ? new Date(a.lastMessage.created_at).getTime() : 0;
      const tb = b.lastMessage ? new Date(b.lastMessage.created_at).getTime() : 0;
      return tb - ta;
    });
    setThreads(ts);
  }, []);

  useEffect(() => { loadThreads(); }, [loadThreads]);

  // Load messages for selected thread
  const loadMessages = useCallback(async (cid: string) => {
    const { data } = await (supabase as any).from("messages")
      .select("*").eq("candidate_id", cid).order("created_at", { ascending: true });
    setMessages(data ?? []);
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    await (supabase as any).from("messages").update({ status: "read" }).eq("candidate_id", cid).eq("direction", "inbound").neq("status", "read");
    loadThreads();
  }, [loadThreads]);

  useEffect(() => { if (selected) loadMessages(selected); else setMessages([]); }, [selected, loadMessages]);

  // Realtime subscription
  useEffect(() => {
    const ch = supabase.channel("messages-realtime")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        const msg = payload.new as Message;
        if (msg.candidate_id === selected) setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]);
        loadThreads();
      }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [selected, loadThreads]);

  // Close compose on outside click
  useEffect(() => {
    if (!composeOpen) return;
    const handler = (e: MouseEvent) => {
      if (composeRef.current && !composeRef.current.contains(e.target as Node)) setComposeOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [composeOpen]);

  // Focus compose input when opened
  useEffect(() => {
    if (composeOpen) setTimeout(() => composeInputRef.current?.focus(), 50);
    else setComposeSearch("");
  }, [composeOpen]);

  const selectedThread = threads.find(t => t.candidate.id === selected);
  const selectedCandidate: Candidate | null =
    selectedThread?.candidate ??
    allCandidates.find(c => c.id === selected) ??
    null;

  const sendMsg = async () => {
    if (!input.trim() || !selected || !userId) return;
    setSending(true);
    const content = input.trim();
    try {
      const { error } = await supabase.functions.invoke("send-message", {
        body: { candidate_id: selected, recruiter_id: userId, content, channel, candidate_phone: selectedCandidate?.phone },
      });
      if (error) throw error;
      // Fire push notification for app channel (non-blocking)
      if (channel === "app") {
        supabase.functions.invoke("send-push-notification", {
          body: { candidate_id: selected, title: "New message from Burro Staffing", body: content },
        }).catch(console.error);
      }
      setInput("");
      // realtime subscription adds the message — no loadMessages() needed
    } catch { toast.error("Failed to send message"); }
    finally { setSending(false); }
  };

  const startConversation = (cand: Candidate) => {
    setSelected(cand.id);
    setComposeOpen(false);
  };

  const filtered = threads.filter(t => {
    const name = `${t.candidate.first_name ?? ""} ${t.candidate.last_name ?? ""}`.toLowerCase();
    if (search && !name.includes(search.toLowerCase())) return false;
    if (inboxFilter === "mine" && userId && t.assignedRecruiter !== userId) return false;
    return true;
  });

  const composeFiltered = composeSearch.trim()
    ? allCandidates.filter(c => `${c.first_name ?? ""} ${c.last_name ?? ""}`.toLowerCase().includes(composeSearch.toLowerCase()))
    : allCandidates.slice(0, 20);

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden bg-background">

      {/* ── Thread list ── */}
      <div className="w-80 shrink-0 flex flex-col border-r border-border/40 bg-card/30 relative">
        <div className="px-4 py-4 border-b border-border/40">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1 bg-muted rounded-lg p-0.5">
              <div className="flex items-center gap-0.5 bg-muted/60 rounded-full p-0.5">
                <button onClick={() => setInboxFilter("mine")} className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${inboxFilter === "mine" ? "bg-teal text-teal-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>Mine</button>
                <button onClick={() => setInboxFilter("all")} className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${inboxFilter === "all" ? "bg-teal text-teal-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>All</button>
              </div>
            </div>
            <button
              onClick={() => setComposeOpen(v => !v)}
              title="New conversation"
              className="h-7 w-7 rounded-full hover:bg-muted flex items-center justify-center transition-colors text-muted-foreground hover:text-foreground"
            >
              <SquarePen className="h-4 w-4" />
            </button>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search conversations…"
              className="w-full h-8 pl-8 pr-3 rounded-lg border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-teal/30" />
          </div>
        </div>

        {/* ── Compose dropdown ── */}
        {composeOpen && (
          <div ref={composeRef} className="absolute top-[88px] left-3 right-3 z-50 bg-card border border-border/60 rounded-xl shadow-xl overflow-hidden">
            <div className="p-2 border-b border-border/40">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                <input
                  ref={composeInputRef}
                  value={composeSearch}
                  onChange={e => setComposeSearch(e.target.value)}
                  placeholder="Search candidates…"
                  className="w-full h-8 pl-8 pr-3 rounded-lg bg-muted/40 text-xs focus:outline-none focus:ring-2 focus:ring-teal/30"
                />
              </div>
            </div>
            <div className="max-h-64 overflow-y-auto">
              {composeFiltered.length === 0 && (
                <div className="text-xs text-muted-foreground text-center py-6">No candidates found</div>
              )}
              {composeFiltered.map(c => {
                const name = `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim();
                const initials = name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
                const hasThread = threads.some(t => t.candidate.id === c.id);
                return (
                  <button key={c.id} onClick={() => startConversation(c)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-muted/50 transition-colors text-left">
                    <div className="w-8 h-8 rounded-full bg-navy/10 text-navy grid place-items-center text-xs font-bold shrink-0">
                      {initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium truncate">{name}</div>
                      <div className="text-[10px] text-muted-foreground truncate">{c.phone ?? c.email ?? "No contact info"}</div>
                    </div>
                    {hasThread && <span className="text-[9px] text-muted-foreground shrink-0">existing</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 && (
            <div className="flex flex-col items-center justify-center h-40 text-sm text-muted-foreground gap-2 px-4 text-center">
              <MessageSquare className="h-8 w-8 text-muted-foreground/30" />
              No conversations yet
            </div>
          )}
          {filtered.map(t => {
            const name = `${t.candidate.first_name ?? ""} ${t.candidate.last_name ?? ""}`.trim();
            const initials = name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
            const isActive = selected === t.candidate.id;
            return (
              <button key={t.candidate.id} onClick={() => setSelected(t.candidate.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted/40 transition-colors border-b border-border/30 ${isActive ? "bg-muted/60" : ""}`}>
                <div className="w-9 h-9 rounded-full bg-navy/10 text-navy grid place-items-center text-xs font-bold shrink-0 relative">
                  {initials}
                  {t.unread > 0 && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-teal border-2 border-card" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-xs truncate ${t.unread > 0 ? "font-semibold" : "font-medium"}`}>{name}</span>
                    {t.lastMessage && <span className="text-[10px] text-muted-foreground shrink-0">{fmtTime(t.lastMessage.created_at)}</span>}
                  </div>
                  {t.lastMessage && (
                    <div className="flex items-center gap-1 mt-0.5">
                      <ChannelIcon ch={t.lastMessage.channel} size={14} />
                      <span className="text-[11px] text-muted-foreground truncate">{t.lastMessage.direction === "outbound" ? "You: " : ""}{t.lastMessage.content}</span>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Conversation ── */}
      {selected && selectedCandidate ? (
        <div className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-border/40 bg-card/50 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-navy/10 text-navy grid place-items-center text-xs font-bold">
                {`${selectedCandidate.first_name?.[0] ?? ""}${selectedCandidate.last_name?.[0] ?? ""}`.toUpperCase()}
              </div>
              <div>
                <div className="text-sm font-semibold">{selectedCandidate.first_name} {selectedCandidate.last_name}</div>
                <div className="text-xs text-muted-foreground">{selectedCandidate.phone ?? selectedCandidate.email ?? "No contact info"}</div>
              </div>
            </div>
            <button onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-medium hover:bg-muted transition-colors">
              View profile <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-sm text-muted-foreground gap-2">
                <MessageSquare className="h-8 w-8 text-muted-foreground/30" />
                No messages yet. Send the first one below.
              </div>
            )}
            {messages.map(msg => (
              <div key={msg.id} className={`flex ${msg.direction === "outbound" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[70%] rounded-2xl px-4 py-2.5 text-sm ${msg.direction === "outbound" ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-card border border-border/50 text-foreground rounded-bl-sm shadow-sm"}`}>
                  <p className="leading-relaxed">{msg.content}</p>
                  <div className={`flex items-center gap-1.5 mt-1 ${msg.direction === "outbound" ? "justify-end" : "justify-start"}`}>
                    <span className="text-[10px] opacity-60">{fmtTime(msg.created_at)}</span>
                    <ChannelBadge ch={msg.channel} dir={msg.direction} />
                    {msg.direction === "outbound" && msg.status === "delivered" && <CheckCheck className="h-3 w-3 opacity-60" />}
                    {msg.direction === "outbound" && msg.status === "read" && <CheckCheck className="h-3 w-3 text-teal opacity-80" />}
                  </div>
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {/* Compose */}
          <div className="px-5 py-4 border-t border-border/40 bg-card/50 shrink-0 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-gray-500">Reply via:</span>
              {(selectedCandidate?.candidate_type === "temp" || selectedCandidate?.candidate_type === "both"
                ? (["app", "whatsapp", "sms"] as const)
                : (["whatsapp", "sms"] as const)
              ).map(ch => (
                <button key={ch} onClick={() => { setChannel(ch as any); localStorage.setItem("soar_last_channel", ch); }}
                  className={`inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-[11px] font-medium border transition-colors ${channel === ch ? "bg-navy border-navy text-white" : "border-gray-300 text-gray-700 bg-white hover:bg-gray-50"}`}>
                  <ChannelIcon ch={ch} size={14} />{channelLabel(ch)}
                </button>
              ))}
            </div>
            <div className="flex items-end gap-2 bg-white rounded-xl border border-gray-200 focus-within:border-teal focus-within:ring-2 focus-within:ring-teal/10 transition-all px-4 py-2.5">
              <textarea value={input} onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMsg(); } }}
                placeholder={`Message via ${channelLabel(channel)}…`} rows={1} disabled={sending}
                className="flex-1 resize-none bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none leading-relaxed max-h-28 overflow-y-auto"
                onInput={e => { const t = e.target as HTMLTextAreaElement; t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 112) + "px"; }} />
              <button onClick={sendMsg} disabled={!input.trim() || sending}
                className="h-8 w-8 rounded-full bg-teal grid place-items-center hover:opacity-90 disabled:opacity-40 transition-opacity shrink-0 text-teal-foreground">
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground gap-3">
          <MessageSquare className="h-10 w-10 text-muted-foreground/30" />
          <p className="text-sm">Select a conversation or start a new one</p>
          <button onClick={() => setComposeOpen(true)}
            className="inline-flex items-center gap-2 h-8 px-4 rounded-full border text-xs font-medium hover:bg-muted transition-colors">
            <SquarePen className="h-3.5 w-3.5" /> New conversation
          </button>
        </div>
      )}

      {/* ── Candidate drawer ── */}
      {drawerOpen && selected && <CandidateDrawer candidateId={selected} onClose={() => setDrawerOpen(false)} />}
    </div>
  );
}

// ── CandidateDrawer ────────────────────────────────────────────────────────────
function CandidateDrawer({ candidateId, onClose }: { candidateId: string; onClose: () => void }) {
  const [candidate, setCandidate] = useState<{
    id: string; first_name: string | null; last_name: string | null;
    email: string | null; phone: string | null; qualification_level: string | null;
    candidate_type: string | null; status_perm: string | null; status_temp: string | null;
    postcode: string | null; city: string | null; source: string | null;
    has_dbs: boolean | null; available_days: string[] | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    supabase.from("candidates")
      .select("id,first_name,last_name,email,phone,qualification_level,candidate_type,status_perm,status_temp,postcode,city,source,has_dbs,available_days")
      .eq("id", candidateId).maybeSingle()
      .then(({ data }) => { setCandidate(data as any); setLoading(false); });
  }, [candidateId]);

  const name = candidate ? `${candidate.first_name ?? ""} ${candidate.last_name ?? ""}`.trim() : "";
  const initials = candidate ? `${candidate.first_name?.[0] ?? ""}${candidate.last_name?.[0] ?? ""}`.toUpperCase() : "…";
  const fmtQual = (q: string | null) => q ? q.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()) : "—";
  const typeLabel = (t: string | null) => ({ perm: "Permanent", temp: "Temp", both: "Perm & Temp" }[t ?? ""] ?? t ?? "—");

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/20" onClick={onClose} />
      <div className="fixed inset-y-0 right-0 z-50 w-[400px] bg-card shadow-2xl overflow-y-auto flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b bg-navy shrink-0">
          <span className="text-white font-semibold text-sm">Candidate Profile</span>
          <button onClick={onClose} className="h-7 w-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors">
            <X className="h-4 w-4 text-white" />
          </button>
        </div>

        {loading && <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">Loading…</div>}

        {!loading && candidate && (
          <div className="flex-1 p-6 space-y-5">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-navy flex items-center justify-center shrink-0">
                <span className="text-lg font-bold text-white">{initials}</span>
              </div>
              <div>
                <div className="text-lg font-bold">{name}</div>
                <div className="text-sm text-muted-foreground">{fmtQual(candidate.qualification_level)}</div>
              </div>
            </div>
            <div className="rounded-xl bg-muted/30 p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-1">Contact</div>
              <DrawerRow label="Email" value={candidate.email ?? "—"} />
              <DrawerRow label="Phone" value={candidate.phone ?? "—"} />
            </div>
            <div className="rounded-xl bg-muted/30 p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-1">Location</div>
              <DrawerRow label="City" value={candidate.city ?? "—"} />
              <DrawerRow label="Postcode" value={candidate.postcode ?? "—"} />
            </div>
            <div className="rounded-xl bg-muted/30 p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-1">Status</div>
              <DrawerRow label="Type" value={typeLabel(candidate.candidate_type)} />
              {(candidate.candidate_type === "perm" || candidate.candidate_type === "both") && <DrawerRow label="Perm status" value={candidate.status_perm ?? "—"} />}
              {(candidate.candidate_type === "temp" || candidate.candidate_type === "both") && <DrawerRow label="Temp status" value={tempStatusLabel(candidate.status_temp)} />}
              <DrawerRow label="DBS" value={candidate.has_dbs ? "✓ Valid DBS" : "No DBS"} />
            </div>
            {candidate.available_days && candidate.available_days.length > 0 && (
              <div className="rounded-xl bg-muted/30 p-4">
                <div className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-2">Availability</div>
                <div className="flex flex-wrap gap-1.5">
                  {candidate.available_days.map((d) => (
                    <span key={d} className="text-xs px-2 py-0.5 rounded-full bg-navy/10 text-navy font-medium capitalize">{d}</span>
                  ))}
                </div>
              </div>
            )}
            <a href={`/candidates/${candidate.id}`}
              className="flex items-center justify-center gap-2 w-full h-9 rounded-lg border text-sm font-medium hover:bg-muted transition-colors">
              Open full profile <ChevronRight className="h-4 w-4" />
            </a>
          </div>
        )}
      </div>
    </>
  );
}

function DrawerRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right">{value}</span>
    </div>
  );
}
