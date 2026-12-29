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
//   POST { action: "hw",       token, day, part? }   -> one homework part: questions (no answers) or, once sent, the results
//   POST { action: "hwSubmit", token, day, part?, answers } -> marks the first try and returns the results
//   POST { action: "homework", secret, after, v? }       -> { homework } (Google Sheet only: everyone's results since `after`)
//   POST { action: "messages", secret, messages }    -> { messages } (Google Sheet only: the whole Messages tab; returns who has seen each)
//   POST { action: "msgSeen",  token, ids }          -> { ok }       (a student has read these messages)
//   POST { action: "goal",     token, goal }         -> { goal }     (the student's own goal, or null to clear it)
//   POST { action: "away",     token, from, to, why } / { remove: id } -> { away } ("I'll be away")
//   POST { action: "aways",    secret, after }       -> { away }     (Google Sheet only: away notes newer than id `after`)
//   POST { action: "pushSave", token, device, sub, on, time } -> { ok } (this phone's homework reminder)
//   POST { action: "pushDrop", token, device }       -> { ok }       (forget this phone)
//   POST { action: "waiting",  secret, users? }      -> { waiting }  (push function only: who has homework waiting, and the words to send)
//   POST { action: "practice", token }               -> { items }    (Just for you: practice from their homework mistakes)
//
// All data lives in private tables (acct_students, acct_sessions, acct_config) that the
// app's public key cannot read. Passwords are kept as PBKDF2 hashes; the phone only ever
// holds a random session token. Setup: see ACCOUNTS-SETUP.md in the repository root.
import { addDays, before, buildPart, childPage, cleanSub, dayEntry, dayOut, grammarPart, hasParts, HW_KIND_BY_DAY, HW_MAX, HW_OPEN_MIN, HW_TARGET, HW_TITLE, hwAllAnswered, hwPublic,
  hwResults, isDemo, iso, isIso, makeItem, mistakesFrom, mondayOf, monthTotals, nextClassDay, openPart, packList, quizzesIn, quizzesInPage, registerDays, reminderFor, reminderText, rng, seedOf,
  sendPart, takeQuestions, toDate, totals, unitPage, waitingQids, type Built, type Db, type Mistake, type Now, type PartN, type PartRow, homeworkLocks } from "./homework.ts";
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
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: iter }, key, 256));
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


/* ---------------- class settings ---------------- */
type ClassCfg = { hoursPerDay: number; classDays: number[]; daysOff: string[]; holidayNames: Record<string, string>; tz: string; weekUnits?: Record<string, number>; weekNotes?: Record<string, string>; partsFrom?: string };
const DEFAULT_CFG: ClassCfg = { hoursPerDay: 4, classDays: [1, 2, 3, 4, 5], daysOff: [], holidayNames: {}, tz: "Australia/Sydney" };
async function classCfg(): Promise<ClassCfg> {
  /* the day homework in parts begins has its own row, because each register sync rewrites "class" */
  const { data } = await sb.from("acct_config").select("id,value").in("id", ["class", "hw-parts"]);
  const get = (id: string) => (data ?? []).find((r) => r.id === id)?.value;
  const from = get("hw-parts")?.from;
  return { ...DEFAULT_CFG, ...(get("class") ?? {}), partsFrom: isIso(from) ? from : undefined };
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
  /* the unit the class is on each week (from the register's "This week" tab): Monday -> unit */
  const weekUnits: Record<string, number> = {};
  if (c?.weekUnits && typeof c.weekUnits === "object") for (const [k, v] of Object.entries(c.weekUnits)) {
    const n = Number(v); if (isIso(k) && n >= 1 && n <= 10) weekUnits[mondayOf(k)] = n;
  }
  /* a note for the class for that week (also from "This week") */
  const weekNotes: Record<string, string> = {};
  if (c?.weekNotes && typeof c.weekNotes === "object") for (const [k, v] of Object.entries(c.weekNotes)) {
    const t = String(v ?? "").trim().slice(0, 400); if (isIso(k) && t) weekNotes[mondayOf(k)] = t;
  }
  return {
    hoursPerDay: hpd > 0 && hpd <= 12 ? hpd : DEFAULT_CFG.hoursPerDay,
    classDays: days.length ? [...new Set<number>(days)] : DEFAULT_CFG.classDays,
    daysOff, holidayNames, weekUnits, weekNotes,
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

/* ---------------- homework ----------------
   Homework is built from the teacher's own unit pages in the app (the "page-tree"):
   Monday = Vocabulary, Tuesday = Extra Reading, Wednesday = Grammar point 1, Thursday = Grammar point 2.
   Each student gets their own mix of questions (shuffled for them, and new ones when they
   repeat a unit). The answer key stays here; the phone only ever sees the questions. Only the
   first try counts. It opens when class starts (5 pm) and is on time until the next class starts. */
const HW_LATE_DAYS = 7;             // late homework is still accepted for a week
const HW_FROM = "2026-12-07";        // the first homework day (nothing before it is owed); demo logins can try it any time

let treeCache: { at: number; tree: any } | null = null;
async function pageTree() {
  if (treeCache && Date.now() - treeCache.at < 120_000) return treeCache.tree;
  const { data } = await sb.from("app_storage").select("value").eq("key", "page-tree").maybeSingle();
  let v: any = data?.value;
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { v = null; } }
  treeCache = { at: Date.now(), tree: v || { pages: [] } };
  return treeCache.tree;
}
/** The class's unit this week: set by the teacher in the register ("This week"), otherwise worked out
 *  from the last Friday test (one unit a week, 1 to 10 and round again; weeks with no class don't count). */
let unitCache: { at: number; date: string; unit: number } | null = null;
async function weekUnit(cfg: ClassCfg & { weekUnits?: Record<string, number> }, monday: string) {
  const set = Number(cfg.weekUnits?.[monday]);
  if (set >= 1 && set <= 10) return set;
  if (!unitCache || Date.now() - unitCache.at > 600_000) {
    const { data } = await sb.from("acct_students").select("scores").not("username", "like", "demo:%");
    let date = "", unit = 0;
    for (const r of data ?? []) for (const s of (Array.isArray(r.scores) ? r.scores : [])) {
      const u = Number(s?.unit); if (isIso(s?.date) && u >= 1 && u <= 10 && s.date > date) { date = s.date; unit = u; }
    }
    unitCache = { at: Date.now(), date, unit };
  }
  if (!unitCache.unit) return 1;
  let u = unitCache.unit;
  const off = new Set(cfg.daysOff);
  for (let w = addDays(mondayOf(unitCache.date), 7); w <= monday; w = addDays(w, 7)) {
    let classes = 0;
    for (let i = 0; i < 7; i++) { const d = addDays(w, i); if (cfg.classDays.includes(toDate(d).getUTCDay()) && !off.has(d)) classes++; }
    if (classes >= 3) u = (u % 10) + 1;
  }
  return u;
}

/** The questions for one student's homework day. */
async function buildHomework(st: Student, cfg: ClassCfg, day: string) {
  const kind = HW_KIND_BY_DAY[toDate(day).getUTCDay()];
  if (!kind) return null;
  const tree = await pageTree();
  const unit = await weekUnit(cfg as any, mondayOf(day));
  const up = unitPage(tree, unit); if (!up) return null;
  const r = rng(seedOf(st.username + "|" + day));
  /* how many times this student has already met this unit: a repeat gets the other reading and new questions */
  const round = (Array.isArray(st.scores) ? st.scores : []).filter((s: any) => Number(s?.unit) === unit && isIso(s?.date) && s.date < mondayOf(day)).length;
  const { data: past } = await sb.from("acct_hw").select("items").eq("username", st.username).lt("day", day).limit(200);
  const used = new Set<string>();
  for (const p of past ?? []) for (const it of (Array.isArray(p.items) ? p.items : (p.items?.list || []))) used.add(it.qid);
  let lesson: any = null, reading: any = null, items: any[] = [];
  if (kind === "reading") {
    const rp = childPage(up, /Reading/i); lesson = rp?.id || null;
    const rs = (rp?.blocks || []).filter((b: any) => b?.type === "reading");
    if (!rs.length) return null;
    const rb = rs[round % rs.length];
    const textTab = (rb.blocks || []).find((b: any) => /reading/i.test(b.title || "")) || (rb.blocks || [])[0];
    reading = { title: rb.title || "Reading", block: textTab?.id || null, page: rp.id };
    for (const qz of quizzesIn(rb.blocks || [])) for (const q of qz.questions) { const it = makeItem(q, qz, r); if (it) items.push(it); }
  } else {
    let quizzes: any[] = [];
    if (kind === "vocab") { const vp = childPage(up, /Vocabulary/i); lesson = vp?.id || null; quizzes = quizzesInPage(vp); }
    else { const gp = childPage(up, /Grammar/i); lesson = gp?.id || null; quizzes = grammarPart(gp, kind === "grammar1" ? 1 : 2); }
    items = takeQuestions(quizzes, used, r, HW_TARGET, HW_MAX);
  }
  if (!items.length) return null;
  return { kind, unit, lesson, reading, items };
}

/* time in the class's time zone, as minutes since midnight on a yyyy-mm-dd day */
function nowIn(tz: string, at = new Date()) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const p: Record<string, string> = {}; for (const x of f.formatToParts(at)) p[x.type] = x.value;
  return { day: `${p.year}-${p.month}-${p.day}`, min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
/** What a homework day looks like for this student right now. */
function hwDayState(st: Student, cfg: ClassCfg, d: string, row: any, now: { day: string; min: number }) {
  const kind = HW_KIND_BY_DAY[toDate(d).getUTCDay()];
  const e: any = { d, kind, title: HW_TITLE[kind] };
  if (d < (isIso((cfg as any).hwFrom) ? (cfg as any).hwFrom : HW_FROM) && !isDemo(st)) { e.s = "out"; return e; }
  const out = dayOut(st, cfg, d);
  if (out) { e.s = out; return e; }
  const due = nextClassDay(cfg, d); e.due = due;
  if (row?.submitted_at) { e.s = "done"; e.correct = row.correct; e.total = row.total; e.late = !!row.late; return e; }
  if (before(now, { day: d, min: HW_OPEN_MIN })) { e.s = "soon"; return e; }
  if (before(now, { day: due, min: HW_OPEN_MIN })) { e.s = row ? "started" : "open"; return e; }
  e.s = now.day <= addDays(due, HW_LATE_DAYS) ? "late" : "missed";
  return e;
}
/* ---------------- homework in three parts ----------------
   From the "hw-parts" day on, each homework day is three parts of about five minutes: the topic, a review
   of the student's own mistakes, and something to read. The rules are in homework.ts. */
const partsDb: Db = {
  async get(username, day, part) {
    const { data, error } = await sb.from("acct_hw_parts").select("*").eq("username", username).eq("day", day).eq("part", part).maybeSingle();
    if (error) throw error;
    return data;
  },
  async create(row) {
    const { error } = await sb.from("acct_hw_parts").upsert(row, { onConflict: "username,day,part", ignoreDuplicates: true });
    if (error) throw error;
  },
  async finish(id, fields) {
    const { data, error } = await sb.from("acct_hw_parts").update(fields).eq("id", id).is("submitted_at", null).select("id");
    if (error) throw error;
    return !!data?.length;
  },
};
/** What this student has been asked, old homework and parts together (the last 20 weeks). */
type History = { parts: PartRow[]; used: { day: string; qids: string[] }[]; mistakes: Mistake[] };
async function history(st: Student, tz: string): Promise<History> {
  const from = addDays(iso(new Date()), -140), cols = "day,unit,kind,items,answers,correct,total,late,seconds,submitted_at";
  const [a, b] = await Promise.all([
    sb.from("acct_hw").select(cols).eq("username", st.username).gte("day", from).order("day"),
    sb.from("acct_hw_parts").select(cols + ",part").eq("username", st.username).gte("day", from).order("day").order("part"),
  ]);
  if (a.error || b.error) throw a.error || b.error;
  const parts = (b.data ?? []) as unknown as PartRow[], all = [...(a.data ?? []) as any[], ...parts];
  /* a mistake's day is the day it was answered, so late homework is ordered correctly */
  const sent = all.filter((r) => r.submitted_at).sort((x, y) => x.submitted_at < y.submitted_at ? -1 : 1).map((r) => ({ ...r, day: nowIn(tz, new Date(r.submitted_at)).day }));
  return { parts, used: all.map((r) => ({ day: r.day, qids: packList(r.items).map((it) => it.qid) })), mistakes: mistakesFrom(sent) };
}
async function makePart(st: Student, cfg: ClassCfg, day: string, part: PartN, now: Now, h: History): Promise<Built | null> {
  const monday = mondayOf(day), unit = await weekUnit(cfg as any, monday);
  const round = (Array.isArray(st.scores) ? st.scores : []).filter((s: any) => Number(s?.unit) === unit && isIso(s?.date) && s.date < monday).length;
  const sameDay = h.parts.filter((r) => r.day === day).flatMap((r) => packList(r.items).map((it) => it.qid));
  return buildPart({ tree: await pageTree(), username: st.username, day, part, unit, round, noMonday: dayOut(st, cfg, mondayOf(day)) !== null, scores: st.scores, mistakes: h.mistakes,
    used: new Set(h.used.filter((u) => u.day < day).flatMap((u) => u.qids)), taken: new Set([...waitingQids(h.parts, now), ...sameDay]) });
}
async function partCtx(st: Student, cfg: ClassCfg, day: string, part: unknown) {
  const now = nowIn(cfg.tz);
  return { st, cfg, day, part, now, at: new Date().toISOString(),
    build: async () => await makePart(st, cfg, day, (part ?? 1) as PartN, now, await history(st, cfg.tz)) };
}

/** The homework part of "My account": this week's four days, and how much is done this month. */
async function homeworkSummary(st: Student, cfg: ClassCfg, h?: History, weekOnly = false) {
  const now = nowIn(cfg.tz), monday = mondayOf(now.day);
  const monthStart = now.day.slice(0, 8) + "01";
  const from = monthStart < addDays(monday, -7) ? monthStart : addDays(monday, -7);
  const { data: rows } = await sb.from("acct_hw").select("day,kind,unit,items,submitted_at,correct,total,late").eq("username", st.username).gte("day", from);
  const byDay: Record<string, any> = {}; for (const r of rows ?? []) byDay[r.day] = r;
  h ??= await history(st, cfg.tz);
  /* parts of this week that aren't opened yet: a review is always there, the others depend on the unit */
  const planned = new Map<string, Built | null>();
  for (const i of weekOnly ? [0, 1, 2, 3] : [-7, -6, -5, -4, 0, 1, 2, 3]) for (const n of [1, 3] as PartN[]) {
    const d = addDays(monday, i);
    if (!hasParts(st, cfg, d) || dayOut(st, cfg, d) || h.parts.some((r) => r.day === d && r.part === n)) continue;
    planned.set(d + n, await makePart(st, cfg, d, n, now, h));
  }
  const entry = (d: string) => dayEntry({ st, cfg, day: d, now, rows: h!.parts, built: (n) => n === 2 ? { kind: "review", title: "Fix my mistakes" } : planned.get(d + n) || null });
  const week = [0, 1, 2, 3].map((i) => { const d = addDays(monday, i); return hasParts(st, cfg, d) ? entry(d) : hwDayState(st, cfg, d, byDay[d], now); });
  /* last week in parts: closed, but it still shows what was sent and opens for practice */
  const lastParts = weekOnly ? [] : [-7, -6, -5, -4].map((i) => addDays(monday, i)).filter((d) => hasParts(st, cfg, d) && !dayOut(st, cfg, d)).map(entry).filter((e) => e.parts);
  /* last week's homework that is still open (late, but can still be done) */
  const lastWeek = [-7, -6, -5, -4].map((i) => addDays(monday, i)).filter((d) => !hasParts(st, cfg, d)).map((d) => hwDayState(st, cfg, d, byDay[d], now)).filter((e) => e.s === "late");
  const month = monthTotals({ st, cfg, now, rows: h.parts, old: (d) => hwDayState(st, cfg, d, byDay[d], now).s });
  /* quizzes in the unit pages that are part of homework not done yet: the app asks students to do the homework first */
  const lk = homeworkLocks(week, (d, n) => { const row = h!.parts.find((r) => r.day === d && r.part === n); return row ? packList(row.items) : planned.get(d + n)?.items || []; });
  const locks = new Set<string>(lk.locks);
  for (const e of week.concat(lastWeek)) {
    if (e.parts) continue;
    if (!["open", "started", "late"].includes(e.s)) continue;
    const saved = byDay[e.d]?.items;
    let items = saved ? (Array.isArray(saved) ? saved : saved.list) : null;
    if (!items) { try { items = (await buildHomework(st, cfg, e.d))?.items; } catch { items = null; } }
    for (const it of items || []) if (it.quiz) locks.add(it.quiz);
  }
  const startsOn = isIso((cfg as any).hwFrom) ? (cfg as any).hwFrom : HW_FROM;
  const [{ data: oldSent }, { data: partSent }] = await Promise.all([
    sb.from("acct_hw").select("late,correct,total").eq("username", st.username).not("submitted_at", "is", null),
    sb.from("acct_hw_parts").select("day,part,kind,late,correct,total,submitted_at").eq("username", st.username).not("submitted_at", "is", null),
  ]);
  const ever = totals(oldSent ?? [], (partSent ?? []) as unknown as PartRow[]);
  return { unit: await weekUnit(cfg as any, monday), week, lastWeek, lastParts, month, ever, locks: [...locks], opens: lk.opens,
    startsOn: isDemo(st) || now.day >= startsOn ? null : startsOn };
}

async function hwOpen(st: Student, day: unknown, part?: unknown) {
  if (!isIso(day)) return { error: "Bad day", status: 400 };
  const cfg = await classCfg(); const now = nowIn(cfg.tz);
  if (hasParts(st, cfg, day)) return await openPart(partsDb, await partCtx(st, cfg, day, part));
  const { data: row0 } = await sb.from("acct_hw").select("*").eq("username", st.username).eq("day", day).maybeSingle();
  const state = hwDayState(st, cfg, day, row0, now);
  if (!["open", "started", "late", "done"].includes(state.s)) return { error: "This homework isn't open.", status: 400 };
  let row = row0;
  if (!row) {
    const hw = await buildHomework(st, cfg, day);
    if (!hw) return { error: "There's no homework for this day.", status: 404 };
    await sb.from("acct_hw").upsert({ username: st.username, day, unit: hw.unit, kind: hw.kind, items: { list: hw.items, lesson: hw.lesson, reading: hw.reading } }, { onConflict: "username,day", ignoreDuplicates: true });
    ({ data: row } = await sb.from("acct_hw").select("*").eq("username", st.username).eq("day", day).maybeSingle());
  }
  if (!row) throw new Error("homework row missing");
  const pack = Array.isArray(row.items) ? { list: row.items } : row.items;
  const out: any = { day, kind: row.kind, title: HW_TITLE[row.kind], unit: row.unit, due: state.due, state: state.s,
    lesson: pack.lesson || null, reading: pack.reading || null, items: hwPublic(pack.list) };
  if (row.submitted_at) Object.assign(out, { answers: row.answers, result: hwResults(pack.list, row.answers || []), late: row.late, seconds: row.seconds });
  return out;
}
async function hwSubmit(st: Student, day: unknown, answers: unknown, part?: unknown) {
  if (!isIso(day)) return { error: "Bad day", status: 400 };
  const cfg = await classCfg(); const now = nowIn(cfg.tz);
  if (hasParts(st, cfg, day)) {
    const r = await sendPart(partsDb, await partCtx(st, cfg, day, part), answers);
    return r.error ? r : { ...r, hw: await homeworkSummary(st, cfg) };
  }
  const { data: row } = await sb.from("acct_hw").select("*").eq("username", st.username).eq("day", day).maybeSingle();
  if (!row) return { error: "Open the homework first.", status: 400 };
  const pack = Array.isArray(row.items) ? { list: row.items } : row.items;
  if (row.submitted_at) return { ...(await hwOpen(st, day)), already: true };   /* only the first try counts */
  if (!hwAllAnswered(pack.list, answers)) return { error: "Answer every question first.", status: 400 };
  const r = hwResults(pack.list, answers as any[]);
  const due = nextClassDay(cfg, day as string);
  const late = !before(now, { day: due, min: HW_OPEN_MIN });
  const seconds = Math.max(1, Math.round((Date.now() - new Date(row.started_at).getTime()) / 1000));
  await sb.from("acct_hw").update({ answers, correct: r.correct, total: r.total, seconds, late, submitted_at: new Date().toISOString() })
    .eq("id", row.id).is("submitted_at", null);
  const out = await hwOpen(st, day);
  return { ...out, hw: await homeworkSummary(st, cfg) };
}
async function listHomework(after: unknown, v: unknown) {
  const from = isIso(after) ? after : addDays(iso(new Date()), -70), cols = "username,day,kind,unit,correct,total,seconds,late,submitted_at,items";
  const parts: any[] = [];
  /* three rows a day for each student: read them in pages, because one answer holds 1,000 rows at most */
  for (let at = 0; ; at += 1000) {
    const { data, error } = await sb.from("acct_hw_parts").select(cols + ",part").gte("day", from).not("submitted_at", "is", null).order("id").range(at, at + 999);
    if (error) throw error;
    parts.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  const { data } = await sb.from("acct_hw").select(cols).gte("day", from).not("submitted_at", "is", null).order("day").limit(5000);
  return { ok: true, homework: registerDays(data ?? [], parts, v) };
}

/* ---------------- messages from the teacher ----------------
   Written in the register's Messages tab: To ("All" or a student) and the message. Each sync sends the
   whole tab, so the tab is the one place a message is written, changed or removed. The app shows new
   messages on Home; who has read each one goes back to the register's "Seen" column. */
const MSG_DAYS = 30;   // the longest a message can stay; each one has its own Days (1 to 30, 14 if not set)
const msgDays = (v: unknown) => { const n = Math.round(Number(v)); return n >= 1 && n <= 30 ? n : 14; };
async function syncMessages(list: unknown) {
  if (!Array.isArray(list)) return { error: "No messages", status: 400 };
  const { data: studs } = await sb.from("acct_students").select("username,start_date,end_date").not("username", "like", "demo:%");
  const names = new Set((studs ?? []).map((r) => r.username));
  const keep: string[] = [], skipped: string[] = [];
  for (const m of list.slice(0, 300)) {
    const ref = String(m?.ref ?? "").trim().slice(0, 64);
    const text = String(m?.text ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 1000);
    const to = String(m?.to ?? "").trim().toLowerCase();
    const days = msgDays(m?.days);
    if (!ref || !text) continue;
    if (to !== "all" && !names.has(to)) { skipped.push(ref); continue; }
    keep.push(ref);
    const { data: old } = await sb.from("acct_msgs").select("id,text,to_user,days").eq("ref", ref).maybeSingle();
    const to_user = to === "all" ? null : to;
    if (!old) await sb.from("acct_msgs").insert({ ref, text, to_user, days });
    else if (old.text !== text || old.to_user !== to_user || old.days !== days) await sb.from("acct_msgs").update({ text, to_user, days, updated_at: new Date().toISOString() }).eq("id", old.id);
  }
  /* a row deleted in the register is removed from the app too */
  const { data: all } = await sb.from("acct_msgs").select("id,ref,to_user,created_at,pushed,days");
  const gone = (all ?? []).filter((r) => !keep.includes(r.ref) && !skipped.includes(r.ref)).map((r) => r.id);
  if (gone.length) await sb.from("acct_msgs").delete().in("id", gone);
  /* who has read what, for the register's Seen column */
  const today = iso(new Date());
  const active = (studs ?? []).filter((r) => isIso(r.start_date) && r.start_date <= today && !(r.end_date && r.end_date < today)).length;
  const live = (all ?? []).filter((r) => keep.includes(r.ref));
  const { data: seen } = live.length ? await sb.from("acct_msg_seen").select("msg_id,username,seen_at").in("msg_id", live.map((r) => r.id)) : { data: [] };
  const stats: Record<string, unknown> = {};
  for (const r of live) {
    const mine = (seen ?? []).filter((x) => x.msg_id === r.id);
    const until = new Date(new Date(r.created_at).getTime() + msgDays(r.days) * 864e5).toISOString();
    stats[r.ref] = r.to_user
      ? { to: r.to_user, at: r.created_at, until, seen: mine[0]?.seen_at ?? null }
      : { to: "all", at: r.created_at, until, seenBy: mine.length, of: active };
  }
  /* new messages go out as phone notifications straight away (the push function's own timer is the backup) */
  if (live.some((r) => !r.pushed)) {
    try {
      await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "messages" }), signal: AbortSignal.timeout(8000) });
    } catch { /* the push timer will send them */ }
  }
  return { ok: true, messages: stats, skipped };
}
async function myMessages(username: string) {
  const since = new Date(Date.now() - MSG_DAYS * 864e5).toISOString();
  const { data: rows } = await sb.from("acct_msgs").select("id,text,to_user,created_at,updated_at,days")
    .or(`to_user.is.null,to_user.eq."${username}"`).gte("created_at", since).order("created_at", { ascending: false }).limit(40);
  /* each message stays for the number of days the teacher chose */
  const now = Date.now();
  const data = (rows ?? []).filter((r) => new Date(r.created_at).getTime() + msgDays(r.days) * 864e5 > now).slice(0, 20);
  const ids = data.map((r) => r.id);
  const { data: seen } = ids.length ? await sb.from("acct_msg_seen").select("msg_id").eq("username", username).in("msg_id", ids) : { data: [] };
  const read = new Set((seen ?? []).map((r) => r.msg_id));
  return data.map((r) => ({ id: r.id, t: r.text, at: r.created_at, days: msgDays(r.days), all: !r.to_user, seen: read.has(r.id) }));
}
async function markSeen(st: Student, ids: unknown) {
  const list = (Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 50);
  if (list.length) await sb.from("acct_msg_seen").upsert(list.map((msg_id) => ({ msg_id, username: st.username })), { onConflict: "msg_id,username", ignoreDuplicates: true });
  return { ok: true };
}

/* ---------------- this week in class ----------------
   Worked out from the unit pages, so it needs no typing: the unit, its vocabulary topics, the reading
   this student will meet, the two grammar points and the Friday test. The register's "This week" tab can
   set a different unit or add a note. Each part carries the page it comes from, so the app can open it. */
const cleanTitle = (t: unknown) => String(t ?? "").replace(/<[^>]+>/g, "").replace(/^\s*\d+\.\s*/, "").trim();
async function weekInfo(st: Student, cfg: ClassCfg) {
  const now = nowIn(cfg.tz);
  /* from Friday after class, show next week */
  let monday = mondayOf(now.day);
  const dow = toDate(now.day).getUTCDay();
  if (dow === 6 || dow === 0 || (dow === 5 && now.min >= 21 * 60)) monday = addDays(monday, 7);
  const unit = await weekUnit(cfg as any, monday);
  const tree = await pageTree(), up = unitPage(tree, unit);
  if (!up) return null;
  const parts = String(up.title || "").split(/\s+[—–-]\s+/);
  const out: any = { monday, unit, name: parts.slice(1).join(" – ") || "", unitPage: up.id, note: cfg.weekNotes?.[monday] || null, parts: [] };
  const vp = childPage(up, /Vocabulary/i);
  if (vp) {
    let topics = (vp.children || []).map((c: any) => cleanTitle(c.title)).filter(Boolean);
    if (!topics.length) topics = (vp.blocks || []).filter((b: any) => b?.type === "heading" && (!b.level || b.level <= 2))
      .map((b: any) => cleanTitle(b.text).replace(/^Group\s*\d+\s*[–-]\s*/i, "")).filter(Boolean);
    out.parts.push({ k: "vocab", day: "Mon", t: topics.slice(0, 3).join(" · ") || "New words for the unit", page: vp.id });
  }
  const rp = childPage(up, /Reading/i);
  if (rp) {
    const rs = (rp.blocks || []).filter((b: any) => b?.type === "reading");
    const round = (Array.isArray(st.scores) ? st.scores : []).filter((s: any) => Number(s?.unit) === unit && isIso(s?.date) && s.date < monday).length;
    const rb = rs.length ? rs[round % rs.length] : null;
    out.parts.push({ k: "reading", day: "Tue", t: rb ? cleanTitle(rb.title) : "Extra reading", page: rp.id });
  }
  const gp = childPage(up, /Grammar/i);
  if (gp) {
    const heads = (gp.blocks || []).filter((b: any) => b?.type === "heading" && (!b.level || b.level <= 2)).map((b: any) => cleanTitle(b.text)).filter(Boolean);
    if (heads[0]) out.parts.push({ k: "grammar", day: "Wed", t: heads[0], page: gp.id });
    if (heads.length > 1) out.parts.push({ k: "grammar", day: "Thu", t: heads.slice(1).join(" · "), page: gp.id });
  }
  out.parts.push({ k: "test", day: "Fri", t: "Unit " + unit + " test", page: null });
  return out;
}

/* ---------------- my goal ----------------
   The student picks one goal; the app shows how close they are. exam = Friday exam average,
   attend = attendance %, homework = share of homework done this month. */
const GOAL_RANGE: Record<string, [number, number]> = { exam: [50, 100], attend: [70, 100], homework: [50, 100] };
async function setGoal(st: Student, g: any) {
  let goal: any = null;
  if (g && typeof g === "object") {
    const r = GOAL_RANGE[String(g.k)]; const v = Math.round(Number(g.v));
    if (!r || !(v >= r[0] && v <= r[1])) return { error: "Choose a goal from the list.", status: 400 };
    goal = { k: String(g.k), v, set: iso(new Date()) };
  }
  await sb.from("acct_students").update({ goal }).eq("username", st.username);
  return { ok: true, goal };
}

/* ---------------- "I'll be away" ----------------
   A student tells the teacher ahead of time; it lands in the register's Away tab on the next sync. */
async function myAways(username: string, today: string) {
  const { data } = await sb.from("acct_away").select("id,day_from,day_to,reason,created_at").eq("username", username).gte("day_to", today).order("day_from").limit(10);
  return (data ?? []).map((r) => ({ id: r.id, from: r.day_from, to: r.day_to, why: r.reason || "" }));
}
async function addAway(st: Student, from: unknown, to: unknown, why: unknown) {
  const cfg = await classCfg(); const today = todayIn(cfg.tz);
  if (!isIso(from) || !isIso(to) || to < from) return { error: "Choose the days you'll be away.", status: 400 };
  if (from < today) return { error: "Choose today or a day after today.", status: 400 };
  if ((toDate(to).getTime() - toDate(from).getTime()) / 864e5 > 60) return { error: "That's more than two months. Please talk to your teacher.", status: 400 };
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await sb.from("acct_away").select("id", { count: "exact", head: true }).eq("username", st.username).gte("created_at", since);
  if ((count ?? 0) >= 5) return { error: "You've sent a few already today. Talk to your teacher.", status: 429 };
  await sb.from("acct_away").insert({ username: st.username, name: st.name, day_from: from, day_to: to, reason: String(why ?? "").replace(/\s+/g, " ").trim().slice(0, 300) || null });
  return { ok: true, away: await myAways(st.username, today) };
}
async function removeAway(st: Student, id: unknown) {
  await sb.from("acct_away").delete().eq("username", st.username).eq("id", Number(id));
  const cfg = await classCfg();
  return { ok: true, away: await myAways(st.username, todayIn(cfg.tz)) };
}
async function listAways(after: unknown) {
  const { data } = await sb.from("acct_away").select("id,username,name,day_from,day_to,reason,created_at").gt("id", Number(after) || 0).order("id").limit(200);
  return { ok: true, away: data ?? [] };
}

/* ---------------- phone reminders ----------------
   Which phone belongs to which student is private, so it is kept in acct_push and not in the app's public
   storage. The push function asks `waiting` what to say, just before it sends. */
const deviceOk = (d: unknown): d is string => typeof d === "string" && /^[\w-]{4,80}$/.test(d);
async function pushSave(st: Student, body: any) {
  const sub = cleanSub(body.sub), at_time = String(body.time ?? "12:30");
  if (!deviceOk(body.device) || !sub || !/^([01]\d|2[0-3]):[0-5]\d$/.test(at_time)) return { error: "Reminders couldn't be saved on this phone.", status: 400 };
  const { error } = await sb.from("acct_push").upsert({ device: body.device, username: st.username, sub, is_on: body.on !== false, at_time, updated_at: new Date().toISOString() });
  if (error) throw error;
  await sb.from("app_storage").delete().in("key", ["push:" + body.device, "pushsent:" + body.device]);
  return { ok: true };
}
async function pushDrop(st: Student, device: unknown) {
  if (deviceOk(device)) await sb.from("acct_push").delete().eq("device", device).eq("username", st.username);
  return { ok: true };
}
async function waitingFor(users: unknown) {
  const cfg = await classCfg(), now = nowIn(cfg.tz), out: Record<string, unknown> = {};
  let q = sb.from("acct_students").select("*").lte("start_date", now.day);
  if (Array.isArray(users)) q = q.in("username", users.map(String).slice(0, 200));
  const { data, error } = await q;
  if (error) throw error;
  const isClassDay = cfg.classDays.includes(toDate(now.day).getUTCDay());
  for (const st of data ?? []) {
    try {
      const active = !(st.end_date && st.end_date < now.day);
      const days = active ? (await homeworkSummary(st, cfg, undefined, true)).week.filter((e: any) => e.parts) : [];
      const r = reminderFor({ active, now, days, dayOff: isClassDay && cfg.daysOff.includes(now.day), leave: Array.isArray(st.leave_days) && st.leave_days.includes(now.day) });
      if (r) out[st.username] = { ...r, ...reminderText(r) };
    } catch (e) { console.error(e); }   /* one student's problem doesn't stop the others */
  }
  return { ok: true, waiting: out };
}

/* ---------------- just for you ----------------
   Practice made from the student's own homework mistakes (newest first). It is only practice: the
   answers come with it and nothing is recorded. */
async function hwMistakes(st: Student, h?: History) {
  const { tz } = await classCfg();
  h ??= await history(st, tz);
  const since = addDays(iso(new Date()), -70), waiting = waitingQids(h.parts, nowIn(tz));
  return h.mistakes.filter((m) => m.day >= since && !waiting.has(m.item.qid)).reverse().map(({ item: it, unit, kind, day }) => {
    const { right, explain } = hwResults([it], []).res[0];
    return { ...it.pub, instr: it.instr, pts: it.pts, right, explain, unit, kind, day };
  });
}
async function practiceSet(st: Student) {
  const all = await hwMistakes(st);
  return { ok: true, items: all.slice(0, 12), more: Math.max(0, all.length - 12) };
}

/* ---------------- monthly reports ----------------
   Shared by the teacher from the dashboard (Class tab > Reports). Newest month first; seen_at is set
   the first time the student opens one, so the dashboard can show "Seen". */
async function myReports(username: string) {
  const { data } = await sb.from("acct_reports").select("month,data,shared_at,updated_at,seen_at").eq("username", username).order("month", { ascending: false }).limit(24);
  return (data ?? []).map((r) => ({ month: r.month, data: r.data, shared: r.shared_at, updated: r.updated_at, seen: !!r.seen_at }));
}
async function reportSeen(st: Student, month: unknown) {
  const m = String(month ?? "");
  if (!/^\d{4}-\d{2}$/.test(m)) return { ok: false };
  await sb.from("acct_reports").update({ seen_at: new Date().toISOString() }).eq("username", st.username).eq("month", m).is("seen_at", null);
  return { ok: true };
}

async function profile(st: Student) {
  const cfg = await classCfg();
  const today = todayIn(cfg.tz);
  const h = await history(st, cfg.tz).catch((e) => { console.error(e); return undefined; });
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
    msgs: await myMessages(st.username).catch(() => []),
    week: await weekInfo(st, cfg).catch((e) => { console.error(e); return null; }),
    goal: st.goal || null,
    away: await myAways(st.username, today).catch(() => []),
    practice: await hwMistakes(st, h).then((x) => ({ count: x.length, units: [...new Set(x.map((i) => i.unit))] })).catch(() => ({ count: 0, units: [] })),
    hw: await homeworkSummary(st, cfg, h).catch((e) => { console.error(e); return null; }),
    reports: await myReports(st.username).catch(() => []),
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
      case "hw": {
        const st = await studentForToken(body.token);
        if (!st) return json({ error: "signed-out" }, 401);
        const r: any = await hwOpen(st, body.day, body.part);
        return r.error ? json({ error: r.error }, r.status) : json(r);
      }
      case "hwSubmit": {
        const st = await studentForToken(body.token);
        if (!st) return json({ error: "signed-out" }, 401);
        const r: any = await hwSubmit(st, body.day, body.answers, body.part);
        return r.error ? json({ error: r.error, ...(r.closed ? { closed: true } : {}) }, r.status) : json(r);
      }
      case "reportSeen": {
        const st = await studentForToken(body.token);
        if (!st) return json({ error: "signed-out" }, 401);
        return json(await reportSeen(st, body.month));
      }
      case "msgSeen": {
        const st = await studentForToken(body.token);
        if (!st) return json({ error: "signed-out" }, 401);
        return json(await markSeen(st, body.ids));
      }
      case "messages": {
        if (!(await checkSecret(body.secret))) return json({ error: "Wrong sync key" }, 403);
        const r: any = await syncMessages(body.messages);
        return r.error ? json({ error: r.error }, r.status) : json(r);
      }
      case "goal": {
        const st = await studentForToken(body.token);
        if (!st) return json({ error: "signed-out" }, 401);
        const r: any = await setGoal(st, body.goal);
        return r.error ? json({ error: r.error }, r.status) : json(r);
      }
      case "away": {
        const st = await studentForToken(body.token);
        if (!st) return json({ error: "signed-out" }, 401);
        const r: any = body.remove ? await removeAway(st, body.remove) : await addAway(st, body.from, body.to, body.why);
        return r.error ? json({ error: r.error }, r.status) : json(r);
      }
      case "aways": {
        if (!(await checkSecret(body.secret))) return json({ error: "Wrong sync key" }, 403);
        return json(await listAways(body.after));
      }
      case "practice": {
        const st = await studentForToken(body.token);
        if (!st) return json({ error: "signed-out" }, 401);
        return json(await practiceSet(st));
      }
      case "pushSave": {
        const st = await studentForToken(body.token);
        if (!st) return json({ error: "signed-out" }, 401);
        const r: any = await pushSave(st, body);
        return r.error ? json({ error: r.error }, r.status) : json(r);
      }
      case "pushDrop": {
        const st = await studentForToken(body.token);
        if (!st) return json({ error: "signed-out" }, 401);
        return json(await pushDrop(st, body.device));
      }
      case "waiting": {
        if (!(await checkSecret(body.secret))) return json({ error: "Wrong sync key" }, 403);
        return json(await waitingFor(body.users));
      }
      case "homework": {
        if (!(await checkSecret(body.secret))) return json({ error: "Wrong sync key" }, 403);
        return json(await listHomework(body.after, body.v));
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
