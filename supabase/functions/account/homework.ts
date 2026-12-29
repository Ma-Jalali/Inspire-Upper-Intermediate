// The homework rules: which questions each part has, when it is open, and how it counts.
// Only plain functions, with no database and no network, so the tests can run them (tests/unit).
// deno-lint-ignore-file no-explicit-any

export type Item = { qid: string; quiz: string; instr: string; explain: string; pts: number; pub: any; key: any; unit?: number };
export type PartN = 1 | 2 | 3;
export type PartKind = "vocab" | "reading" | "grammar1" | "grammar2" | "review" | "text";
export type PartRow = { day: string; part: PartN; unit: number; kind: PartKind; items: any; answers: any[] | null;
  correct: number | null; total: number | null; late: boolean | null; seconds: number | null; submitted_at: string | null };
export type Built = { kind: PartKind; title: string; unit: number; lesson: string | null; reading: any; items: Item[] };
export type PartState = "soon" | "open" | "started" | "done" | "over";
export type Mistake = { item: Item; unit: number; kind: string; day: string };
export type Now = { day: string; min: number };

/* ---------------- dates (plain yyyy-mm-dd strings) ---------------- */
export const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isIso = (s: unknown): s is string => typeof s === "string" && ISO.test(s) && !isNaN(Date.parse(s + "T00:00:00Z"));
export const toDate = (s: string) => new Date(s + "T00:00:00Z");
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export function addDays(s: string, n: number) { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
export const mondayOf = (s: string) => addDays(s, -((toDate(s).getUTCDay() + 6) % 7));
export const before = (a: { day: string; min: number }, b: { day: string; min: number }) => a.day < b.day || (a.day === b.day && a.min < b.min);

/* ---------------- reading the course pages ---------------- */
export const unitPage = (tree: any, n: number) => (tree.pages || []).find((p: any) => new RegExp("^Unit " + n + "\\b").test(p.title || ""));
export const childPage = (p: any, re: RegExp) => (p?.children || []).find((c: any) => re.test(c.title || ""));
export function quizzesIn(blocks: any[], out: any[] = []) {
  for (const b of blocks || []) {
    if (b?.type === "quiz" && Array.isArray(b.questions)) out.push(b);
    if (Array.isArray(b?.blocks)) quizzesIn(b.blocks, out);
  }
  return out;
}
export function quizzesInPage(p: any, out: any[] = []) {
  if (!p) return out;
  quizzesIn(p.blocks || [], out);
  for (const c of p.children || []) quizzesInPage(c, out);
  return out;
}
/** Grammar pages have one top-level heading per grammar point; the practice under each belongs to it. */
export function grammarPart(p: any, part: number) {
  const parts: any[][] = [];
  let cur: any[] | null = null;
  for (const b of p?.blocks || []) {
    if (b?.type === "heading" && (!b.level || b.level <= 2)) { cur = []; parts.push(cur); continue; }
    if (cur) quizzesIn([b], cur); else { if (!parts.length) parts.push(cur = []); quizzesIn([b], cur!); }
  }
  const full = parts.filter((x) => x.length);
  /* a unit with three grammar points (Units 1 and 3): Thursday covers the second and third */
  if (full.length >= 2) return part === 1 ? full[0] : full.slice(1).flat();
  const all = quizzesInPage(p); const half = Math.ceil(all.length / 2);
  return part === 1 ? all.slice(0, half) : all.slice(half);
}

/* a small seeded random generator, so a student's homework is the same every time they open it */
export function seedOf(s: string) { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return h >>> 0; }
export function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function shuffled<T>(a: T[], r: () => number) { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }

export const BRACKETS = /\[([^\]]*)\]/g;
/** One question from the teacher's quiz -> what the phone sees (pub) and the answer key (key). */
export function makeItem(q: any, quiz: any, r: () => number) {
  const base = { qid: q.qid, quiz: quiz.id, instr: q.instr || "", explain: q.explain || "" };
  if (q.kind === "mc") {
    const opts: string[] = Array.isArray(q.options) ? q.options : [];
    if (opts.length < 2 || !Array.isArray(q.correct) || q.correct.length !== 1) return null;
    const perm = shuffled(opts.map((_, i) => i), r);
    return { ...base, pts: 1, pub: { k: "mc", prompt: q.prompt || "", options: perm.map((i) => opts[i]) }, key: { correct: perm.indexOf(q.correct[0]) } };
  }
  if (q.kind === "gap") {
    const acc: string[][] = [], show: string[] = [];
    const prompt = String(q.prompt || "").replace(BRACKETS, (_m, inner) => {
      const raw = String(inner).split(",").map((x) => x.trim()).filter(Boolean);
      acc.push(raw.map((x) => x.toLowerCase())); show.push(raw[0] || ""); return "[[_]]";
    });
    if (!acc.length) return null;
    return { ...base, pts: acc.length, pub: { k: "gap", prompt }, key: { acc, show } };
  }
  if (q.kind === "dd") {
    const dds: string[][] = [], correct: number[] = [], show: string[] = [];
    const prompt = String(q.prompt || "").replace(BRACKETS, (_m, inner) => {
      const opts: string[] = []; let c = -1;
      String(inner).split(",").forEach((x) => { x = x.trim(); if (!x) return; if (x[0] === "*") { c = opts.length; x = x.slice(1).trim(); } if (x) opts.push(x); });
      if (c < 0) c = 0;
      const perm = shuffled(opts.map((_, i) => i), r);
      dds.push(perm.map((i) => opts[i])); correct.push(perm.indexOf(c)); show.push(opts[c] || "");
      return "[[_]]";
    });
    if (!dds.length) return null;
    return { ...base, pts: dds.length, pub: { k: "dd", prompt, dds }, key: { correct, show } };
  }
  if (q.kind === "match") {
    const items: string[] = Array.isArray(q.items) ? q.items : [], opts: string[] = Array.isArray(q.options) ? q.options : [];
    if (!items.length || opts.length < 2) return null;
    const perm = shuffled(items.map((_, i) => i), r);
    return { ...base, pts: items.length, pub: { k: "match", prompt: q.prompt || "", options: opts, style: q.labelStyle || "alpha", items: perm.map((i) => items[i]) },
      key: { answers: perm.map((i) => Number((q.answers || [])[i])) } };
  }
  return null;
}

/* ---------------- marking ---------------- */
export function hwResults(items: any[], answers: any[]) {
  let correct = 0, total = 0;
  const res = items.map((it, i) => {
    const a = answers[i], k = it.key; let ok: boolean[] = [], right: any;
    if (it.pub.k === "mc") { ok = [Number(a) === k.correct]; right = k.correct; }
    else if (it.pub.k === "gap") { ok = k.acc.map((acc: string[], j: number) => acc.includes(String((a || [])[j] ?? "").trim().toLowerCase().replace(/\s+/g, " "))); right = k.show; }
    else if (it.pub.k === "dd") { ok = k.correct.map((c: number, j: number) => Number((a || [])[j]) === c); right = k.correct; }
    else if (it.pub.k === "match") { ok = k.answers.map((c: number, j: number) => Number((a || [])[j]) === c); right = k.answers; }
    correct += ok.filter(Boolean).length; total += ok.length;
    return { ok, right, explain: it.explain || "" };
  });
  return { correct, total, res };
}
export function hwAllAnswered(items: any[], answers: any) {
  if (!Array.isArray(answers) || answers.length !== items.length) return false;
  return items.every((it, i) => {
    const a = answers[i], k = it.pub.k;
    if (k === "mc") return Number.isInteger(a) && a >= 0 && a < it.pub.options.length;
    const n = k === "gap" ? it.key.acc.length : k === "dd" ? it.key.correct.length : it.key.answers.length;
    if (!Array.isArray(a) || a.length !== n) return false;
    return a.every((x: any) => k === "gap" ? String(x ?? "").trim() !== "" : Number.isInteger(x) && x >= 0);
  });
}

/* ---------------- choosing questions ---------------- */
export const HW_KIND_BY_DAY: Record<number, PartKind> = { 1: "vocab", 2: "reading", 3: "grammar1", 4: "grammar2" };
export const HW_TITLE: Record<string, string> = { vocab: "Vocabulary", reading: "Reading", grammar1: "Grammar 1", grammar2: "Grammar 2" };
export const HW_OPEN_MIN = 17 * 60;               // 5 pm, when class starts
export const HW_TARGET = 10, HW_MAX = 16;         // points in part 1 (a gap, a dropdown or a match line is one point)
const REVIEW_TARGET = 8;
const REVIEW_WAIT = 3, REVIEW_DAYS = 70;          // days before a mistake is asked again, and how long it is kept

export const packList = (items: any): Item[] => Array.isArray(items) ? items : (items?.list || []);
const points = (items: Item[]) => items.reduce((n, i) => n + i.pts, 0);

/** Questions from these quizzes, new ones first and mixed by type, until there are `target` points. */
export function takeQuestions(quizzes: any[], used: Set<string>, r: () => number, target: number, max: number, skip: Set<string> = new Set()): Item[] {
  const pool: any[] = [];
  for (const qz of quizzes) for (const q of qz.questions || []) if (!skip.has(q.qid)) pool.push({ q, qz });
  /* a mix of question types: take the shuffled questions one type at a time, in turn */
  const mix = (list: any[]) => {
    const byKind: Record<string, any[]> = {}; for (const x of list) (byKind[x.q.kind] ??= []).push(x);
    const lanes = shuffled(Object.values(byKind), r), out: any[] = [];
    for (let i = 0; lanes.some((l) => i < l.length); i++) for (const l of lanes) if (i < l.length) out.push(l[i]);
    return out;
  };
  const fresh = mix(shuffled(pool.filter((x) => !used.has(x.q.qid)), r)), seen = mix(shuffled(pool.filter((x) => used.has(x.q.qid)), r));
  const items: Item[] = []; let pts = 0;
  for (const x of fresh.concat(seen)) {
    if (pts >= target) break;
    const it = makeItem(x.q, x.qz, r); if (!it) continue;
    if (pts + it.pts > max && pts > 0) continue;
    items.push(it); pts += it.pts;
  }
  return items;
}

/** The student's mistakes, oldest first. The newest answer to a question decides if it still is one. */
export function mistakesFrom(rows: { day: string; unit: number; kind: string; items: any; answers: any[] }[]): Mistake[] {
  const last = new Map<string, Mistake & { ok: boolean }>();
  for (const r of rows.slice().sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0)) {
    const list = packList(r.items), res = hwResults(list, r.answers || []).res;
    list.forEach((item, i) => last.set(item.qid, { item, unit: item.unit ?? r.unit, kind: r.kind, day: r.day, ok: res[i].ok.every(Boolean) }));
  }
  return [...last.values()].filter((m) => !m.ok).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0)
    .map(({ item, unit, kind, day }) => ({ item, unit, kind, day }));
}
/** Units whose latest Friday exam was under 65, the lowest first. */
export function lowUnits(scores: any[]): number[] {
  const latest = new Map<number, { date: string; exam: number }>();
  for (const s of Array.isArray(scores) ? scores : []) {
    const u = Number(s?.unit), exam = s?.exam;
    if (!(u >= 1 && u <= 10) || !isIso(s?.date) || typeof exam !== "number") continue;
    const old = latest.get(u); if (!old || s.date >= old.date) latest.set(u, { date: s.date, exam });
  }
  return [...latest].filter(([, s]) => s.exam < 65).sort((a, b) => a[1].exam - b[1].exam).map(([u]) => u);
}
/** A review set: the student's mistakes, then units with a low exam, then the units before this one. */
export function pickReview(a: { mistakes: Mistake[]; lowUnits: number[]; tree: any; unit: number; day: string;
  skip: Set<string>; used: Set<string>; seed: string; target: number }): Item[] {
  const r = rng(seedOf(a.seed)), max = a.target + 4, out: Item[] = [], skip = new Set(a.skip);
  const oldest = addDays(a.day, -REVIEW_DAYS), newest = addDays(a.day, -REVIEW_WAIT);
  for (const m of a.mistakes.slice().sort((x, y) => x.day < y.day ? -1 : x.day > y.day ? 1 : 0)) {
    const ready = m.day <= newest && m.day >= oldest && m.kind !== "reading" && m.kind !== "text";
    if (ready && !skip.has(m.item.qid) && points(out) < a.target && (!out.length || points(out) + m.item.pts <= max)) out.push({ ...m.item, unit: m.unit });
    if (m.day > newest || out.some((i) => i.qid === m.item.qid)) skip.add(m.item.qid);
  }
  const before = Array.from({ length: 9 }, (_, i) => ((a.unit - 2 - i + 20) % 10) + 1);
  for (const u of a.lowUnits.concat(before)) {
    if (points(out) >= a.target) break;
    const up = unitPage(a.tree, u); if (!up) continue;
    const quizzes = [...quizzesInPage(childPage(up, /Vocabulary/i)), ...quizzesInPage(childPage(up, /Grammar/i))];
    for (const it of takeQuestions(quizzes, a.used, r, a.target - points(out), max - points(out), skip)) { out.push({ ...it, unit: u }); skip.add(it.qid); }
  }
  return out;
}

const readingOf = (rb: any, page: string) => {
  const textTab = (rb.blocks || []).find((b: any) => /reading/i.test(b.title || "")) || (rb.blocks || [])[0];
  return { title: rb.title || "Reading", block: textTab?.id || null, page };
};
/** One part of one homework day, or null when the course has no questions for it.
 *  `taken`: questions in this student's other saved parts, which a review must not repeat. */
export function buildPart(a: { tree: any; username: string; day: string; part: PartN; unit: number; round: number;
  used: Set<string>; mistakes: Mistake[]; scores: any[]; taken?: Set<string>; noMonday?: boolean }): Built | null {
  const topic = HW_KIND_BY_DAY[toDate(a.day).getUTCDay()], up = unitPage(a.tree, a.unit);
  if (!topic || !up) return null;
  const seed = a.username + "|" + a.day + "|" + a.part, r = rng(seedOf(seed));
  const done = (kind: PartKind, title: string, items: Item[], lesson: string | null = null, reading: any = null): Built | null =>
    items.length ? { kind, title, unit: a.unit, lesson, reading, items } : null;
  const review = (title: string) => {
    const skip = new Set(a.taken);
    for (const n of (a.part === 2 ? [1] : [1, 2]) as PartN[]) for (const it of buildPart({ ...a, part: n })?.items || []) skip.add(it.qid);
    return done("review", title, pickReview({ mistakes: a.mistakes, lowUnits: lowUnits(a.scores), tree: a.tree, unit: a.unit, day: a.day,
      skip, used: a.used, seed, target: REVIEW_TARGET }));
  };
  if (a.part === 2) return review("Fix my mistakes");

  const rp = childPage(up, /Reading/i), readings = (rp?.blocks || []).filter((b: any) => b?.type === "reading");
  const questions = (rb: any) => quizzesIn(rb.blocks || []).flatMap((qz: any) => qz.questions.map((q: any) => makeItem(q, qz, r)).filter(Boolean)) as Item[];
  const half = (which: number, second: boolean) => {
    const rb = readings[(a.round + which) % readings.length]; if (!rb) return null;
    const all = questions(rb), cut = Math.ceil(all.length / 2);
    return done("reading", rb.title || "Reading", second ? all.slice(cut) : all.slice(0, cut), rp.id, readingOf(rb, rp.id));
  };
  if (topic === "reading") return half(0, a.part === 3);
  if (a.part === 3) {
    if (topic !== "grammar2") return half(1, topic === "grammar1" && !a.noMonday);   /* no homework on Monday: Wednesday starts the story */
    const page = (rp?.children || []).find((c: any) => /^Short text/i.test(c.title || "") && !c.hidden);
    const rb = (page?.blocks || []).find((b: any) => b?.type === "reading");
    return (rb && done("text", rb.title || "Short text", questions(rb), page.id, readingOf(rb, page.id))) || review("A little more review");
  }
  const lesson = childPage(up, topic === "vocab" ? /Vocabulary/i : /Grammar/i);
  const quizzes = topic === "vocab" ? quizzesInPage(lesson) : grammarPart(lesson, topic === "grammar1" ? 1 : 2);
  return done(topic, HW_TITLE[topic], takeQuestions(quizzes, a.used, r, HW_TARGET, HW_MAX), lesson?.id || null);
}

/* ---------------- when a part is open ---------------- */
/** Homework counts until the Sunday of its week. */
export const lastDay = (day: string) => addDays(mondayOf(day), 6);
export function partState(day: string, row: PartRow | undefined, now: Now): PartState {
  if (row?.submitted_at) return "done";
  if (before(now, { day, min: HW_OPEN_MIN })) return "soon";
  if (now.day > lastDay(day)) return "over";
  return row ? "started" : "open";
}
export function dayState(parts: { s: PartState }[]): PartState {
  const has = (s: PartState) => parts.some((p) => p.s === s), all = (s: PartState) => parts.every((p) => p.s === s);
  if (all("done")) return "done";
  if (has("over")) return "over";
  if (all("soon")) return "soon";
  return all("open") ? "open" : "started";
}

/* ---------------- how it counts ---------------- */
/** The day's score: part 1's first try. A reading day's questions are in parts 1 and 3, so it covers both. */
export function dayScore(kind: string, rows: PartRow[]): { correct: number; total: number; soFar: boolean } | null {
  const get = (n: PartN) => rows.find((r) => r.part === n && r.submitted_at);
  const one = get(1), three = kind === "reading" ? get(3) : undefined;
  if (!one) return null;
  return { correct: (one.correct || 0) + (three?.correct || 0), total: (one.total || 0) + (three?.total || 0), soFar: kind === "reading" && !three };
}
/** For the badges, which count days: a day is done when its three parts are sent. Old homework is a whole day. */
export function totals(oldRows: any[], partRows: PartRow[]): { done: number; onTime: number; perfect: number } {
  const out = { done: oldRows.length, onTime: oldRows.filter((r) => !r.late).length, perfect: oldRows.filter((r) => r.total && r.correct === r.total).length };
  const days = new Map<string, PartRow[]>();
  for (const r of partRows) if (r.submitted_at) days.set(r.day, [...(days.get(r.day) || []), r]);
  for (const rows of days.values()) {
    if (rows.length < 3) continue;
    out.done++;
    if (rows.every((r) => !r.late)) out.onTime++;
    const s = dayScore(rows.find((r) => r.part === 1)?.kind || "", rows);
    if (s && s.total && s.correct === s.total) out.perfect++;
  }
  return out;
}

/* ---------------- which days have homework ---------------- */
export const isDemo = (st: any) => String(st.username).startsWith("demo:");
export function nextClassDay(cfg: any, d: string) {
  const off = new Set(cfg.daysOff);
  for (let i = 1; i < 30; i++) { const x = addDays(d, i); if (cfg.classDays.includes(toDate(x).getUTCDay()) && !off.has(x)) return x; }
  return addDays(d, 1);
}
/** Why there is no homework on this day for this student, or null when there is. */
export function dayOut(st: any, cfg: any, d: string): "out" | "off" | "leave" | null {
  if (!isIso(st.start_date) || d < st.start_date || (st.end_date && d > st.end_date)) return "out";
  if (!HW_KIND_BY_DAY[toDate(d).getUTCDay()] || !cfg.classDays.includes(toDate(d).getUTCDay()) || cfg.daysOff.includes(d)) return "off";
  return Array.isArray(st.leave_days) && st.leave_days.includes(d) ? "leave" : null;
}
/** Homework in three parts begins on `partsFrom`; days before it keep the single homework. */
export const hasParts = (st: any, cfg: any, d: string) => isDemo(st) || (isIso(cfg.partsFrom) && d >= cfg.partsFrom);

/* ---------------- opening and sending a part ----------------
   `db` is the table of parts. `create` does nothing when the part is already there, and `finish` saves
   only a part that isn't sent yet, so two phones can never both count. */
export type Db = { get(username: string, day: string, part: PartN): Promise<any>; create(row: any): Promise<void>; finish(id: any, fields: any): Promise<boolean> };
export type Ctx = { st: any; cfg: any; day: string; part?: unknown; now: Now; at: string; build: () => Built | null | Promise<Built | null> };
const partNo = (p: unknown): PartN | null => p === undefined || p === null ? 1 : p === 1 || p === 2 || p === 3 ? p : null;
export const hwPublic = (items: Item[]) => items.map((it) => ({ ...it.pub, pts: it.pts, instr: it.instr }));

export async function openPart(db: Db, c: Ctx): Promise<any> {
  const part = partNo(c.part), notOpen = { error: "This homework isn't open.", status: 400 };
  if (!part || dayOut(c.st, c.cfg, c.day)) return notOpen;
  let row = await db.get(c.st.username, c.day, part);
  const s = partState(c.day, row || undefined, c.now);
  if (s === "soon") return notOpen;
  if (!row) {
    const b = await c.build();
    if (!b) return { error: "There's no homework for this day.", status: 404 };
    row = { username: c.st.username, day: c.day, part, unit: b.unit, kind: b.kind, started_at: c.at, items: { list: b.items, lesson: b.lesson, reading: b.reading, title: b.title } };
    if (s !== "over") { await db.create(row); row = await db.get(c.st.username, c.day, part); }
  }
  const list = packList(row.items);
  const out: any = { day: c.day, part, kind: row.kind, title: row.items.title, unit: row.unit, due: nextClassDay(c.cfg, c.day), closes: lastDay(c.day), state: s,
    lesson: row.items.lesson || null, reading: row.items.reading || null, items: hwPublic(list), practiceOnly: s === "over" };
  if (s === "over") out.result = hwResults(list, []);
  if (row.submitted_at) Object.assign(out, { answers: row.answers, result: hwResults(list, row.answers || []), late: row.late, seconds: row.seconds });
  return out;
}
export async function sendPart(db: Db, c: Ctx, answers: unknown): Promise<any> {
  const part = partNo(c.part), row = part && await db.get(c.st.username, c.day, part);
  if (!row) return { error: "Open the homework first.", status: 400 };
  if (row.submitted_at) return { ...(await openPart(db, c)), already: true };   /* only the first try counts */
  if (partState(c.day, row, c.now) === "over") return { error: "This homework closed on Sunday. You can still use it as practice.", closed: true, status: 409 };
  const list = packList(row.items);
  if (!hwAllAnswered(list, answers)) return { error: "Answer every question first.", status: 400 };
  const r = hwResults(list, answers as any[]);
  const late = !before(c.now, { day: nextClassDay(c.cfg, c.day), min: HW_OPEN_MIN });
  const seconds = Math.max(1, Math.round((Date.parse(c.at) - Date.parse(row.started_at)) / 1000));
  const first = await db.finish(row.id, { answers, correct: r.correct, total: r.total, seconds, late, submitted_at: c.at });
  const out = await openPart(db, c);
  return first ? out : { ...out, already: true };
}

/* ---------------- what the profile shows ---------------- */
/** One day with its parts. `built(n)` says what a part that isn't opened yet will be. */
export function dayEntry(a: { st: any; cfg: any; day: string; now: Now; rows: PartRow[]; built: (n: PartN) => { kind: string; title: string } | null }) {
  const kind = HW_KIND_BY_DAY[toDate(a.day).getUTCDay()], e: any = { d: a.day, kind, title: HW_TITLE[kind] };
  const why = dayOut(a.st, a.cfg, a.day);
  if (why) { e.s = why; if (why === "off" && a.cfg.holidayNames?.[a.day]) e.n = a.cfg.holidayNames[a.day]; return e; }
  e.due = nextClassDay(a.cfg, a.day); e.closes = lastDay(a.day); e.parts = [];
  for (const n of [1, 2, 3] as PartN[]) {
    const row = a.rows.find((r) => r.day === a.day && r.part === n), b = row ? { kind: row.kind, title: row.items?.title || HW_TITLE[row.kind] || "" } : a.built(n);
    if (!b) continue;
    const p: any = { n, kind: b.kind, title: b.title, min: 5, s: partState(a.day, row, a.now) };
    if (row?.submitted_at) Object.assign(p, { late: !!row.late, correct: row.correct, total: row.total });
    e.parts.push(p);
  }
  if (!e.parts.length) return { d: a.day, kind, title: e.title, s: "off" };
  e.s = dayState(e.parts);
  e.doneParts = e.parts.filter((p: any) => p.s === "done").length;
  e.late = e.parts.some((p: any) => p.late);
  const score = dayScore(kind, a.rows.filter((r) => r.day === a.day));
  if (score) Object.assign(e, score);
  return e;
}
/** Parts done this month, out of those whose time has come. An old homework day is three parts. */
export function monthTotals(a: { st: any; cfg: any; now: Now; rows: PartRow[]; old: (d: string) => string }) {
  let done = 0, set = 0;
  for (let d = a.now.day.slice(0, 8) + "01"; d <= a.now.day; d = addDays(d, 1)) {
    if (!HW_KIND_BY_DAY[toDate(d).getUTCDay()]) continue;
    if (!hasParts(a.st, a.cfg, d)) {
      const s = a.old(d);
      if (s === "done" || s === "late" || s === "missed") set += 3;
      if (s === "done") done += 3;
      continue;
    }
    if (dayOut(a.st, a.cfg, d)) continue;
    const sent = a.rows.filter((r) => r.day === d && r.submitted_at).length;
    done += sent; set += before(a.now, { day: nextClassDay(a.cfg, d), min: HW_OPEN_MIN }) ? sent : 3;
  }
  return { done, set };
}
/** Quizzes in the unit pages that are homework not sent yet. A story's quiz is locked before its part opens too
 *  (`opens` says on which day), so nobody meets the answers first; vocabulary and grammar stay free for class. */
export function homeworkLocks(week: { d: string; parts?: { n: PartN; kind: string; s: PartState }[] }[], itemsOf: (day: string, n: PartN) => { quiz?: string }[]) {
  const now = new Set<string>(), opens: Record<string, string> = {};
  for (const e of week) for (const p of e.parts || []) {
    const soon = p.s === "soon" && (p.kind === "reading" || p.kind === "text");
    if (p.kind === "review" || !(soon || p.s === "open" || p.s === "started")) continue;
    for (const it of itemsOf(e.d, p.n)) if (it.quiz) { if (soon) opens[it.quiz] ??= e.d; else now.add(it.quiz); }
  }
  for (const q of now) delete opens[q];
  return { locks: [...now, ...Object.keys(opens)], opens };
}
/** Questions in parts that are opened but not sent: practice must not show their answers. */
export function waitingQids(rows: PartRow[], now: Now): Set<string> {
  return new Set(rows.filter((r) => partState(r.day, r, now) === "started").flatMap((r) => packList(r.items).map((it) => it.qid)));
}

/* ---------------- for the register ---------------- */
/** One line for each student and day. `v` 2 is the script that knows about parts; the old one would show
 *  a day without a score as 0%, so it doesn't get those days. */
export function registerDays(oldRows: any[], partRows: any[], v?: unknown) {
  const pts = (rows: any[]) => rows.reduce((n, r) => n + packList(r.items).reduce((m, it) => m + (it.pts || 1), 0), 0);
  const out: any[] = oldRows.map((r) => ({ username: r.username, day: r.day, kind: r.kind, unit: r.unit, correct: r.correct, total: r.total, seconds: r.seconds, late: r.late,
    at: r.submitted_at, points: pts([r]), ...(v === 2 ? { partsDone: 3, partsSet: 3, soFar: false, old: true } : {}) }));
  const days = new Map<string, any[]>();
  for (const r of partRows) if (r.submitted_at) { const k = r.username + "|" + r.day; days.set(k, [...(days.get(k) || []), r]); }
  for (const rows of days.values()) {
    const { username, day, unit } = rows[0], kind = HW_KIND_BY_DAY[toDate(day).getUTCDay()], score = dayScore(kind, rows);
    if (!score && v !== 2) continue;
    const scored = score ? rows.filter((r) => r.part === 1 || (kind === "reading" && r.part === 3)) : [];
    out.push({ username, day, kind, unit, correct: score?.correct ?? null, total: score?.total ?? null,
      seconds: scored.reduce((n, r) => n + (r.seconds || 0), 0), late: rows.some((r) => r.late), at: rows.map((r) => r.submitted_at).sort().pop(),
      points: score?.total ?? 0, ...(v === 2 ? { partsDone: rows.length, partsSet: 3, soFar: !!score?.soFar } : {}) });
  }
  return out;
}

/* ---------------- reminders ---------------- */
export type Reminder = { day: string; parts: number; minutes: number; last: boolean; topic: boolean };
/** What to remind a student about today, or null. `topic`: the first part of that day is still open. */
export function reminderFor(a: { active: boolean; dayOff: boolean; leave: boolean; now: Now; days: { d: string; parts: { s: PartState }[] }[] }): Reminder | null {
  const dow = toDate(a.now.day).getUTCDay(), waiting = (p: { s: PartState }) => p.s === "open" || p.s === "started";
  if (!a.active || a.dayOff || a.leave || dow === 6) return null;
  const days = a.days.filter((d) => d.parts.some(waiting)).sort((x, y) => x.d < y.d ? 1 : -1);
  if (!days.length) return null;
  const parts = days.reduce((n, d) => n + d.parts.filter(waiting).length, 0);
  return { day: days[0].d, parts, minutes: parts * 5, last: dow === 0, topic: waiting(days[0].parts[0]) };
}
export function reminderText(r: Reminder) {
  if (r.last) return { title: "Last day for this week's homework", body: `${r.minutes} minutes left to do. It counts until tonight.` };
  const dow = toDate(r.day).getUTCDay(), name = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dow];
  const topic = r.topic ? ({ 1: "vocabulary", 2: "reading", 3: "grammar", 4: "grammar" } as Record<number, string>)[dow] : "homework";
  return { title: `${r.minutes} minutes of homework is waiting`, body: `${name}'s ${topic}, whenever you have a break.` };
}
/** The part of a browser's push subscription we keep, or null when it isn't one. */
export function cleanSub(s: any) {
  const { p256dh, auth } = s?.keys ?? {}, ok = (x: unknown, max: number) => typeof x === "string" && x.length > 0 && x.length <= max;
  if (!ok(s?.endpoint, 1500) || !/^https:\/\/[^\s/]+\//.test(s.endpoint) || !ok(p256dh, 300) || !ok(auth, 100)) return null;
  return { endpoint: s.endpoint as string, keys: { p256dh, auth } };
}
