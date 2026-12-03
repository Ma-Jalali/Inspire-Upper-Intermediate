// Inspire account function: student sign-in, "My account" data, and the Google Sheet sync.
//
//   POST { action: "login",  username, password }  -> { token, profile }
//   POST { action: "me",     token }               -> { profile }
//   POST { action: "logout", token }               -> { ok }
//   POST { action: "avatar", token, avatar }       -> { profile }   (the student's own picture)
//   POST { action: "sync",   secret, config?, students: [...] } -> { results }   (Google Sheet only)
//   POST { action: "prune",  secret, keep: [usernames] }       -> { removed }    (Google Sheet only)
//   POST { action: "idea",   token, text }         -> { ideas }     (a student's idea for the app)
//   POST { action: "ideas",  secret, after }       -> { ideas }     (Google Sheet only: ideas newer than id `after`)
//
// All data lives in private tables (acct_students, acct_sessions, acct_config) that the
// app's public key cannot read. Passwords are kept as PBKDF2 hashes; the phone only ever
// holds a random session token. Setup: see ACCOUNTS-SETUP.md in the repository root.
import { createClient } from "jsr:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const SESSION_DAYS = 180;
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
const ITER = 100_000;
const GRACE_MONTHS = 1;

/* ---------------- small helpers ---------------- */
const enc = new TextEncoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (u: Uint8Array) => b64(u).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function sha256(s: string) {
  return b64(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))));
}
async function pbkdf2(password: string, salt: Uint8Array, iter: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256));
}
async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(await pbkdf2(password, salt, ITER))}`;
}
function sameBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
async function checkPassword(password: string, stored: string | null) {
  if (!stored) return false;
  const [kind, iter, salt, hash] = stored.split("$");
  if (kind !== "pbkdf2") return false;
  return sameBytes(await pbkdf2(password, unb64(salt), Number(iter)), unb64(hash));
}
function sameText(a: string, b: string) {
  return sameBytes(enc.encode(a), enc.encode(b));
}

/* ---------------- dates (plain yyyy-mm-dd strings, no time zones inside) ---------------- */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isIso = (s: unknown): s is string => typeof s === "string" && ISO.test(s) && !isNaN(Date.parse(s + "T00:00:00Z"));
const toDate = (s: string) => new Date(s + "T00:00:00Z");
const iso = (d: Date) => d.toISOString().slice(0, 10);
function addDays(s: string, n: number) { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
function addMonths(s: string, n: number) {
  const d = toDate(s); const day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return iso(d);
}
function todayIn(tz: string) {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
  catch { return iso(new Date()); }
}
function validTz(tz: string) {
  try { new Intl.DateTimeFormat("en-CA", { timeZone: tz }); return true; } catch { return false; }
}
const mondayOf = (s: string) => addDays(s, -((toDate(s).getUTCDay() + 6) % 7));

/* ---------------- class settings ---------------- */
type ClassCfg = { hoursPerDay: number; classDays: number[]; daysOff: string[]; holidayNames: Record<string, string>; tz: string };
const DEFAULT_CFG: ClassCfg = { hoursPerDay: 4, classDays: [1, 2, 3, 4, 5], daysOff: [], holidayNames: {}, tz: "Australia/Sydney" };
async function classCfg(): Promise<ClassCfg> {
  const { data } = await sb.from("acct_config").select("value").eq("id", "class").maybeSingle();
  return { ...DEFAULT_CFG, ...(data?.value ?? {}) };
}
function cleanCfg(c: any): ClassCfg {
  const hpd = Number(c?.hoursPerDay);
  const days = Array.isArray(c?.classDays) ? c.classDays.map(Number).filter((n: number) => n >= 0 && n <= 6) : [];
  const daysOff: string[] = Array.isArray(c?.daysOff) ? c.daysOff.filter(isIso).slice(0, 2000) : [];
  const holidayNames: Record<string, string> = {};
  for (const d of daysOff) {
    const n = c?.holidayNames?.[d];
    if (typeof n === "string" && n.trim()) holidayNames[d] = n.trim().slice(0, 60);
  }
  return {
    hoursPerDay: hpd > 0 && hpd <= 12 ? hpd : DEFAULT_CFG.hoursPerDay,
    classDays: days.length ? [...new Set<number>(days)] : DEFAULT_CFG.classDays,
    daysOff, holidayNames,
    tz: typeof c?.tz === "string" && c.tz.length < 64 && validTz(c.tz) ? c.tz : DEFAULT_CFG.tz,
  };
}

/* ---------------- attendance and access ---------------- */
// deno-lint-ignore no-explicit-any
type Student = any;

/** The last day that counts: the end day, today, or the last day the register is filled in,
 *  whichever comes first. A day nobody has marked yet (often today) isn't counted as "in class". */
function countedTo(st: Student, today: string) {
  let last = st.end_date && st.end_date < today ? st.end_date : today;
  if (isIso(st.marked_to) && st.marked_to < last) last = st.marked_to;
  return last;
}
/** Hours the student was expected in class, from their start day to their end day (or today),
 *  leaving out days that aren't class days, the class's days off and the student's own
 *  excused leave. Attendance = (expected - absent) / expected. */
function attendance(st: Student, cfg: ClassCfg, today: string) {
  const start = isIso(st.start_date) ? st.start_date : null;
  if (!start) return null;
  const last = countedTo(st, today);
  const off = new Set(cfg.daysOff);
  const leave = new Set<string>(Array.isArray(st.leave_days) ? st.leave_days : []);
  const abs: Record<string, number> = st.absences ?? {};
  let expected = 0, absent = 0, classDays = 0, holidays = 0, leaveDays = 0;
  const weeks: Record<string, { week: string; expected: number; absent: number }> = {};
  const missed: { date: string; hours: number }[] = [];
  for (let d = start, guard = 0; d <= last && guard < 1500; d = addDays(d, 1), guard++) {
    if (!cfg.classDays.includes(toDate(d).getUTCDay())) continue;
    if (off.has(d)) { holidays++; continue; }
    if (leave.has(d)) { leaveDays++; continue; }
    const a = Math.max(0, Math.min(cfg.hoursPerDay, Number(abs[d]) || 0));
    classDays++; expected += cfg.hoursPerDay; absent += a;
    const wk = mondayOf(d);
    (weeks[wk] ??= { week: wk, expected: 0, absent: 0 });
    weeks[wk].expected += cfg.hoursPerDay; weeks[wk].absent += a;
    if (a > 0) missed.push({ date: d, hours: a });
  }
  return {
    percent: expected ? Math.round(((expected - absent) / expected) * 1000) / 10 : null,
    expectedHours: expected, absentHours: absent, attendedHours: expected - absent,
    classDays, holidays, leaveDays, from: start, through: last, hoursPerDay: cfg.hoursPerDay,
    weeks: Object.values(weeks).sort((a, b) => (a.week < b.week ? 1 : -1)).slice(0, 26),
    missed: missed.reverse().slice(0, 30),
  };
}

/** The last six weeks, one entry per class day, for the calendar on "My account":
 *  s = here | part | away | leave | off | out (before start / after end) | wait (not filled in yet) | soon (later this week). */
function recentDays(st: Student, cfg: ClassCfg, today: string) {
  const start = isIso(st.start_date) ? st.start_date : null;
  const off = new Set(cfg.daysOff);
  const leave = new Set<string>(Array.isArray(st.leave_days) ? st.leave_days : []);
  const abs: Record<string, number> = st.absences ?? {};
  const out: { d: string; s: string; h?: number; n?: string }[] = [];
  const first = addDays(mondayOf(today), -35);
  for (let d = first; d <= addDays(mondayOf(today), 6); d = addDays(d, 1)) {
    if (!cfg.classDays.includes(toDate(d).getUTCDay())) continue;
    let s: string, h: number | undefined;
    if (off.has(d) && start && d >= start && !(st.end_date && d > st.end_date)) s = "off";
    else if (d > today) s = "soon";
    else if (!start || d < start || (st.end_date && d > st.end_date)) s = "out";
    else if (d > countedTo(st, today)) s = "wait";   // not filled in yet
    else if (leave.has(d)) s = "leave";
    else {
      h = Math.max(0, Math.min(cfg.hoursPerDay, Number(abs[d]) || 0));
      s = h === 0 ? "here" : h >= cfg.hoursPerDay ? "away" : "part";
    }
    const e: { d: string; s: string; h?: number; n?: string } = { d, s };
    if (h) e.h = h;
    if (off.has(d) && cfg.holidayNames?.[d]) e.n = cfg.holidayNames[d];
    out.push(e);
  }
  return out;
}

/** Days off in the next three weeks, so students know about a holiday before it comes. */
function daysOffSoon(cfg: ClassCfg, today: string) {
  const until = addDays(today, 21);
  const off = new Set(cfg.daysOff);
  const isClass = (d: string) => cfg.classDays.includes(toDate(d).getUTCDay());
  const picked = [...off].filter((d) => d > today && d <= until && isClass(d)).sort();
  // a closure that starts inside the window (24 Dec to 3 Jan) is shown whole, even past the window
  let last = picked[picked.length - 1];
  while (last) {
    let next = addDays(last, 1);
    for (let i = 0; i < 7 && !isClass(next); i++) next = addDays(next, 1);
    if (!off.has(next) || !isClass(next)) break;
    picked.push(next); last = next;
  }
  return picked.slice(0, 20).map((d) => (cfg.holidayNames?.[d] ? { d, n: cfg.holidayNames[d] } : { d }));
}

/** Full access while studying and for one month after the end day. */
function access(st: Student, today: string) {
  if (!st.end_date) return { full: true, state: "active", until: null };
  const until = addMonths(st.end_date, GRACE_MONTHS);
  if (today <= st.end_date) return { full: true, state: "active", until };
  if (today <= until) return { full: true, state: "grace", until };
  return { full: false, state: "ended", until };
}

const MAX_IDEAS_A_DAY = 10;
async function myIdeas(username: string) {
  const { data } = await sb.from("acct_ideas").select("text,created_at").eq("username", username).order("created_at", { ascending: false }).limit(5);
  return (data ?? []).map((r) => ({ t: r.text, at: r.created_at }));
}
async function addIdea(st: Student, text: unknown) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
  if (t.length < 3) return { error: "Write a little more, then send it.", status: 400 };
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await sb.from("acct_ideas").select("id", { count: "exact", head: true }).eq("username", st.username).gte("created_at", since);
  if ((count ?? 0) >= MAX_IDEAS_A_DAY) return { error: "Too many ideas today.", status: 429 };
  const { error } = await sb.from("acct_ideas").insert({ username: st.username, name: st.name, text: t });
  if (error) throw error;
  return { ideas: await myIdeas(st.username) };
}
async function listIdeas(after: unknown) {
  const a = Number(after) || 0;
  const { data } = await sb.from("acct_ideas").select("id,username,name,text,created_at").gt("id", a).order("id").limit(200);
  return { ok: true, ideas: data ?? [] };
}

async function profile(st: Student) {
  const cfg = await classCfg();
  const today = todayIn(cfg.tz);
  return {
    username: st.username, name: st.name, preferred: st.preferred || null, email: st.email,
    start: st.start_date, end: st.end_date, today,
    access: access(st, today),
    attendance: attendance(st, cfg, today),
    days: recentDays(st, cfg, today),
    daysOffSoon: daysOffSoon(cfg, today),
    classDays: cfg.classDays,
    scores: Array.isArray(st.scores) ? st.scores : [],
    birthday: st.birthday || null,
    avatar: st.avatar || null,
    note: st.note || null,
    ideas: await myIdeas(st.username),
    updated: st.synced_at,
  };
}

/* ---------------- the student's picture ----------------
   A built-in avatar "e:<emoji>:<colour 0-15>", their initial in a colour "i:<colour>",
   or a small square photo as a data: URL. Empty clears it. */
const MAX_PHOTO = 160_000;
function cleanAvatar(a: unknown): string | null | undefined {
  if (a === null || a === "") return null;
  if (typeof a !== "string") return undefined;
  if (/^i:\d{1,2}$/.test(a)) return a;
  if (/^e:[^:\s<>"'&]{1,16}:\d{1,2}$/u.test(a)) return a;
  if (a.length <= MAX_PHOTO && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(a)) return a;
  return undefined;
}

/* ---------------- sessions ---------------- */
async function newSession(username: string) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  await sb.from("acct_sessions").delete().eq("username", username).lt("expires_at", new Date().toISOString());
  const { error } = await sb.from("acct_sessions").insert({ token_hash: await sha256(token), username, expires_at: expires });
  if (error) throw error;
  return token;
}
async function studentForToken(token: unknown) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
  const { data: s } = await sb.from("acct_sessions").select("username,expires_at").eq("token_hash", await sha256(token)).maybeSingle();
  if (!s || new Date(s.expires_at) < new Date()) return null;
  const { data: st } = await sb.from("acct_students").select("*").eq("username", s.username).maybeSingle();
  return st;
}

/* ---------------- sync from the Google Sheet ---------------- */
async function checkSecret(secret: unknown) {
  const { data } = await sb.from("acct_config").select("value").eq("id", "sync-secret").maybeSingle();
  const real = data?.value;
  return typeof real === "string" && real.length >= 24 && typeof secret === "string" && sameText(secret, real);
}
const cleanUser = (u: unknown) => String(u ?? "").trim().toLowerCase();
function cleanAbsences(a: unknown) {
  const out: Record<string, number> = {};
  if (a && typeof a === "object") for (const [k, v] of Object.entries(a as Record<string, unknown>)) {
    const n = Number(v); if (isIso(k) && n > 0 && n <= 24) out[k] = Math.round(n * 100) / 100;
  }
  return out;
}
const num = (v: unknown) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
/** Weekly results: {label, date?, writing?, exam?} (out of 100), or the older {label, score, max}. */
function cleanScores(a: unknown) {
  if (!Array.isArray(a)) return [];
  return a.slice(0, 200).map((s) => {
    const o: Record<string, unknown> = { label: String(s?.label ?? "").slice(0, 60) };
    if (isIso(s?.date)) o.date = s.date;
    for (const k of ["writing", "exam", "score", "max"]) { const n = num(s?.[k]); if (n !== null) o[k] = n; }
    if (/^\d{1,2}$/.test(String(s?.unit ?? ""))) o.unit = String(s.unit);
    for (const k of ["examAbsent", "writingAbsent", "school"]) if (s?.[k] === true) o[k] = true;
    return o;
  }).filter((o) => o.label && (o.writing !== undefined || o.exam !== undefined || o.score !== undefined ||
    o.examAbsent || o.writingAbsent || o.school));
}
const cleanBirthday = (b: unknown) => (typeof b === "string" && /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(b) ? b : null);

async function sync(body: any) {
  if (body.config) await sb.from("acct_config").upsert({ id: "class", value: cleanCfg(body.config) });
  const cfg = await classCfg();
  const today = todayIn(cfg.tz);
  const list = Array.isArray(body.students) ? body.students.slice(0, 60) : [];
  const results: unknown[] = [];
  for (const s of list) {
    const username = cleanUser(s.username);
    const email = String(s.email ?? "").trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(username) || !email.includes("@")) {
      results.push({ username, ok: false, error: "Needs a username (3-30 letters/numbers) and an email" });
      continue;
    }
    const row: Record<string, unknown> = {
      username, email,
      name: String(s.name ?? "").trim().slice(0, 80) || username,
      preferred: String(s.preferred ?? "").trim().slice(0, 40) || null,
      start_date: isIso(s.start) ? s.start : null,
      end_date: isIso(s.end) ? s.end : null,
      absences: cleanAbsences(s.absences),
      leave_days: Array.isArray(s.leave) ? [...new Set(s.leave.filter(isIso))].slice(0, 1000) : [],
      birthday: cleanBirthday(s.birthday),
      marked_to: isIso(s.marked) ? s.marked : null,
      note: s.note ? String(s.note).slice(0, 300) : null,
      synced_at: new Date().toISOString(),
    };
    // scores come from a separate sheet: only replace them when the sheet sent some
    if (Array.isArray(s.scores)) row.scores = cleanScores(s.scores);
    if (typeof s.password === "string" && s.password.length >= 6) {
      // the same password sent again ("Resend every password") keeps the student signed in
      const { data: old } = await sb.from("acct_students").select("pass_hash").eq("username", username).maybeSingle();
      if (!(await checkPassword(s.password, old?.pass_hash ?? null))) {
        row.pass_hash = await hashPassword(s.password);
        row.fail_count = 0; row.locked_until = null;
      }
    }
    // the email may have moved to a new username: free it first (never a teacher's demo login)
    await sb.from("acct_students").delete().eq("email", email).neq("username", username).not("username", "like", "demo:%");
    const { data: saved, error } = await sb.from("acct_students").upsert(row).select("*").single();
    if (error) { results.push({ username, ok: false, error: error.message }); continue; }
    if (row.pass_hash) await sb.from("acct_sessions").delete().eq("username", username); // new password signs old phones out
    const att = attendance(saved, cfg, today);
    results.push({
      username, ok: true, hasPassword: !!saved.pass_hash,
      attendance: att?.percent ?? null, expected: att?.expectedHours ?? 0, absent: att?.absentHours ?? 0,
      access: access(saved, today),
    });
  }
  return { ok: true, today, results };
}

async function prune(keep: unknown) {
  if (!Array.isArray(keep) || !keep.length) return { ok: false, error: "Refusing to remove everyone" };
  const set = new Set(keep.map(cleanUser));
  const { data } = await sb.from("acct_students").select("username");
  // "demo:..." accounts are teacher test logins made by hand, not in the register: never remove them
  // (the register can't make a username with a colon, so no real student is ever caught by this)
  const gone = (data ?? []).map((r) => r.username).filter((u) => !set.has(u) && !u.startsWith("demo:"));
  if (gone.length) await sb.from("acct_students").delete().in("username", gone);
  return { ok: true, removed: gone };
}

/* ---------------- entry ---------------- */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  try {
    switch (body?.action) {
      case "login": {
        const id = cleanUser(body.username);
        const pw = String(body.password ?? "");
        if (!id || !pw || id.length > 80 || pw.length > 100) return json({ error: "Enter your email and password." }, 400);
        const col = id.includes("@") ? "email" : "username";
        const { data: st } = await sb.from("acct_students").select("*").eq(col, id).maybeSingle();
        if (st?.locked_until && new Date(st.locked_until) > new Date())
          return json({ error: "Too many tries. Please wait 15 minutes and try again." }, 429);
        if (!st || !(await checkPassword(pw, st.pass_hash))) {
          if (st) {
            const fails = (st.fail_count ?? 0) + 1;
            await sb.from("acct_students").update({
              fail_count: fails >= MAX_FAILS ? 0 : fails,
              locked_until: fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MINUTES * 6e4).toISOString() : null,
            }).eq("username", st.username);
          }
          return json({ error: "That email and password don't match. Check with your teacher." }, 401);
        }
        await sb.from("acct_students").update({ fail_count: 0, locked_until: null, last_login: new Date().toISOString() }).eq("username", st.username);
        return json({ token: await newSession(st.username), profile: await profile(st) });
      }
      case "me": {
        const st = await studentForToken(body.token);
        if (!st) return json({ error: "signed-out" }, 401);
        return json({ profile: await profile(st) });
      }
      case "logout": {
        if (typeof body.token === "string") await sb.from("acct_sessions").delete().eq("token_hash", await sha256(body.token));
        return json({ ok: true });
      }
      case "avatar": {
        const st = await studentForToken(body.token);
        if (!st) return json({ error: "signed-out" }, 401);
        const av = cleanAvatar(body.avatar);
        if (av === undefined) return json({ error: "That picture can't be used. Try a smaller photo." }, 400);
        const { data: saved, error } = await sb.from("acct_students").update({ avatar: av }).eq("username", st.username).select("*").single();
        if (error) throw error;
        return json({ profile: await profile(saved) });
      }
      case "idea": {
        const st = await studentForToken(body.token);
        if (!st) return json({ error: "signed-out" }, 401);
        const r = await addIdea(st, body.text);
        if ("error" in r) return json({ error: r.error }, r.status);
        return json(r);
      }
      case "ideas": {
        if (!(await checkSecret(body.secret))) return json({ error: "Wrong sync key" }, 403);
        return json(await listIdeas(body.after));
      }
      case "sync": {
        if (!(await checkSecret(body.secret))) return json({ error: "Wrong sync key" }, 403);
        return json(await sync(body));
      }
      case "prune": {
        if (!(await checkSecret(body.secret))) return json({ error: "Wrong sync key" }, 403);
        return json(await prune(body.keep));
      }
      default:
        return json({ error: "Unknown action" }, 400);
    }
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
