// deno-lint-ignore-file no-explicit-any
export type Admin = any;
export type DeliveryChannel = "email" | "whatsapp" | "sms";
export type WindowKind = "standard" | "urgent_cover" | "push";
export type DeliveryResult = { status: "sent" | "blocked_testing_mode" | "held_hours" | "failed"; detail?: string; ref?: string };

async function readSetting(admin: Admin, key: string): Promise<unknown | undefined> {
  const { data, error } = await admin.from("system_settings").select("value").eq("key", key).maybeSingle();
  if (error || !data) return undefined;
  return data.value;
}

export async function testingModeOn(admin: Admin): Promise<boolean> {
  const v = await readSetting(admin, "testing_mode");
  return !(v === false || v === "false");
}

export async function hoursEnforced(admin: Admin): Promise<boolean> {
  const v = await readSetting(admin, "hours_enforced");
  return v === true || v === "true";
}

function normPhone(s: string): string {
  return (s ?? "").replace(/^whatsapp:/i, "").replace(/[^\d+]/g, "");
}

export async function isAllowlisted(admin: Admin, channel: DeliveryChannel | "candidate_app", target: { address?: string | null; candidateId?: string | null }): Promise<boolean> {
  const { data } = await admin.from("test_allowlist").select("address, candidate_id").eq("active", true).eq("channel", channel);
  const rows: Array<{ address: string | null; candidate_id: string | null }> = data ?? [];
  if (channel === "candidate_app") {
    return !!target.candidateId && rows.some((r) => r.candidate_id === target.candidateId);
  }
  const addr = (target.address ?? "").trim();
  if (!addr) return false;
  if (channel === "email") return rows.some((r) => (r.address ?? "").trim().toLowerCase() === addr.toLowerCase());
  return rows.some((r) => normPhone(r.address ?? "") === normPhone(addr));
}

export async function logDelivery(admin: Admin, row: {
  source: string; channel: string; recipient?: string | null; outbox_id?: string | null;
  result: "sent" | "blocked_testing_mode" | "held_hours" | "failed" | "skipped";
  subject?: string | null; body?: string | null; detail?: Record<string, unknown> | null;
}) {
  try {
    await admin.from("delivery_log").insert({
      source: row.source, channel: row.channel, recipient: row.recipient ?? null, outbox_id: row.outbox_id ?? null,
      result: row.result, subject: row.subject ?? null,
      body_preview: row.body ? String(row.body).slice(0, 200) : null, detail: row.detail ?? null,
    });
  } catch (e) { console.error("delivery_log insert failed:", e); }
}

function londonParts(d: Date) {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(d)) p[part.type] = part.value;
  return { weekday: p.weekday, ymd: `${p.year}-${p.month}-${p.day}`, minutes: (parseInt(p.hour, 10) % 24) * 60 + parseInt(p.minute, 10) };
}

export async function checkWindow(admin: Admin, kind: WindowKind, now: Date = new Date()): Promise<{ allowed: boolean; reason?: string }> {
  if (!(await hoursEnforced(admin))) return { allowed: true };
  const { weekday, ymd, minutes } = londonParts(now);
  if (weekday === "Sat" || weekday === "Sun") return { allowed: false, reason: "weekend" };
  const { data, error } = await admin.from("bank_holidays").select("holiday_date").eq("holiday_date", ymd).maybeSingle();
  if (error) return { allowed: false, reason: "bank holiday calendar unavailable - holding to be safe" };
  if (data) return { allowed: false, reason: "bank holiday" };
  const [start, end] = kind === "standard" ? [9 * 60, 18 * 60] : [7 * 60, 19 * 60];
  if (minutes >= start && minutes < end) return { allowed: true };
  return { allowed: false, reason: `outside permitted hours (${kind})` };
}

export async function sendEmailProvider(to: string, subject: string, html: string): Promise<{ ok: boolean; ref?: string; error?: string }> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, error: "RESEND_API_KEY not set" };
  const from = Deno.env.get("FROM_EMAIL") ?? "Burro Staffing <noreply@burrostaffing.co.uk>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  const text = await res.text();
  if (!res.ok) return { ok: false, error: `Resend ${res.status}: ${text.slice(0, 200)}` };
  let id: string | undefined;
  try { id = JSON.parse(text).id; } catch { /* ignore */ }
  return { ok: true, ref: id };
}

async function sendTwilio(to: string, body: string, whatsapp: boolean): Promise<{ ok: boolean; ref?: string; error?: string }> {
  const sid = Deno.env.get("TWILIO_ACCOUNT_SID");
  const token = Deno.env.get("TWILIO_AUTH_TOKEN");
  if (!sid || !token) return { ok: false, error: "Twilio not configured" };
  const from = whatsapp ? (Deno.env.get("TWILIO_WHATSAPP_FROM") ?? "whatsapp:+14155238886") : Deno.env.get("TWILIO_SMS_FROM");
  if (!from) return { ok: false, error: "SMS sender (TWILIO_SMS_FROM) not configured" };
  const clean = normPhone(to);
  const dest = whatsapp ? `whatsapp:${clean}` : clean;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${btoa(`${sid}:${token}`)}` },
    body: new URLSearchParams({ From: from, To: dest, Body: body }),
  });
  const data = await res.json().catch(() => ({}));
  if (data?.sid) return { ok: true, ref: data.sid };
  return { ok: false, error: `Twilio: ${JSON.stringify(data).slice(0, 200)}` };
}

export async function deliver(admin: Admin, m: {
  source: string; channel: DeliveryChannel; to: string; subject?: string; body?: string; html?: string;
  outboxId?: string | null; windowKind?: WindowKind; skipWindow?: boolean;
}): Promise<DeliveryResult> {
  const preview = m.body ?? (m.html ? m.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "");
  if (await testingModeOn(admin)) {
    const ok = await isAllowlisted(admin, m.channel, { address: m.to });
    if (!ok) {
      await logDelivery(admin, { source: m.source, channel: m.channel, recipient: m.to, outbox_id: m.outboxId, result: "blocked_testing_mode", subject: m.subject, body: preview });
      return { status: "blocked_testing_mode", detail: "testing mode: recipient not on the allowlist" };
    }
  }
  if (!m.skipWindow) {
    const w = await checkWindow(admin, m.windowKind ?? "standard");
    if (!w.allowed) {
      await logDelivery(admin, { source: m.source, channel: m.channel, recipient: m.to, outbox_id: m.outboxId, result: "held_hours", subject: m.subject, body: preview, detail: { reason: w.reason } });
      return { status: "held_hours", detail: w.reason };
    }
  }
  let r: { ok: boolean; ref?: string; error?: string };
  if (m.channel === "email") {
    r = await sendEmailProvider(m.to, m.subject ?? "(no subject)", m.html ?? `<p>${(m.body ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`);
  } else {
    r = await sendTwilio(m.to, m.body ?? "", m.channel === "whatsapp");
  }
  if (r.ok) {
    await logDelivery(admin, { source: m.source, channel: m.channel, recipient: m.to, outbox_id: m.outboxId, result: "sent", subject: m.subject, body: preview, detail: { ref: r.ref ?? null } });
    return { status: "sent", ref: r.ref };
  }
  await logDelivery(admin, { source: m.source, channel: m.channel, recipient: m.to, outbox_id: m.outboxId, result: "failed", subject: m.subject, body: preview, detail: { error: r.error ?? null } });
  return { status: "failed", detail: r.error };
}
