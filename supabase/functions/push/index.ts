// Inspire push function: daily study reminders and class news as real phone notifications.
//
//   GET  ?pk=1                    -> { pk }  the public VAPID key the app subscribes with
//   POST { action: "tick" }       -> sends due homework and study reminders (run every 15 minutes by pg_cron)
//   POST { action: "notify", kind: "homework" | "announcement" | "live" | "challenge" }
//                                 -> tells every subscribed student about new class news
//
// The message text is always built here from the saved course data, never taken from the
// request, so nobody can use this function to send students their own text.
// Setup: see PUSH-SETUP.md in the repository root.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { getsMessage, isDue } from "./due.ts";

const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "https://github.com/Ma-Jalali/Inspire-Upper-Intermediate";
const TABLE = "app_storage";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

/* The push key pair. Set VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY as secrets to choose your own;
   otherwise one is made on first use and kept in the private push_secrets table, which only
   this function (service role) can read. */
let VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
let VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
async function ensureKeys() {
  if (VAPID_PUBLIC && VAPID_PRIVATE) return;
  const read = async () => (await sb.from("push_secrets").select("value").eq("id", "vapid").maybeSingle()).data?.value;
  let k = await read();
  if (!k) {
    const fresh = webpush.generateVAPIDKeys();
    await sb.from("push_secrets").upsert({ id: "vapid", value: fresh }, { onConflict: "id", ignoreDuplicates: true });
    k = await read();
  }
  if (!k?.publicKey || !k?.privateKey) throw new Error("push keys unavailable");
  VAPID_PUBLIC = k.publicKey; VAPID_PRIVATE = k.privateKey;
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
}
if (VAPID_PUBLIC && VAPID_PRIVATE) webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Row = { key: string; value: unknown };
function parse<T = any>(v: unknown): T | null {
  try { return (typeof v === "string" ? JSON.parse(v) : v) as T; } catch { return null; }
}
async function rows(prefix: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(TABLE).select("key,value").like("key", prefix + "%").range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}
async function one<T = any>(key: string): Promise<T | null> {
  const { data } = await sb.from(TABLE).select("value").eq("key", key).maybeSingle();
  return data ? parse<T>(data.value) : null;
}
async function put(key: string, value: unknown) {
  await sb.from(TABLE).upsert({ key, value: JSON.stringify(value), updated_at: new Date().toISOString() });
}

// deno-lint-ignore no-explicit-any
type Sub = { sub: any; on?: boolean; time?: string; tz?: string; last?: string; streak?: number; name?: string };

/* every phone that gets messages. Phones of signed-in students are in the private acct_push table; the others
   are in app_storage. A phone in both (an old copy of the app wrote it again) counts once, as private. */
type Phone = { dev: string; sub: any; user?: string; forget: () => PromiseLike<unknown>; pub?: Sub; priv?: { username: string; is_on: boolean; at_time: string; sent_day: string | null } };
async function phones(): Promise<Phone[]> {
  const { data, error } = await sb.from("acct_push").select("device,username,sub,is_on,at_time,sent_day").limit(1000);
  if (error) console.error(error);
  const out: Phone[] = (data ?? []).map((r) => ({ dev: r.device, sub: r.sub, user: r.username, priv: r, forget: () => sb.from("acct_push").delete().eq("device", r.device) }));
  const known = new Set(out.map((p) => p.dev));
  for (const r of await rows("push:")) {
    const s = parse<Sub & { user?: string }>(r.value), dev = r.key.slice(5);
    if (s?.sub && !known.has(dev)) out.push({ dev, sub: s.sub, user: s.user, pub: s, forget: () => sb.from(TABLE).delete().eq("key", r.key) });
  }
  return out;
}

/* send one message; forget subscriptions the browser has thrown away */
async function send(p: Phone, msg: Record<string, unknown>) {
  try {
    await webpush.sendNotification(p.sub, JSON.stringify(msg), { TTL: 6 * 3600, urgency: "normal" });
    return true;
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await p.forget();
    return false;
  }
}

/* the local date and time in the student's own time zone */
function localNow(tz?: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { day: `${g("year")}-${g("month")}-${g("day")}`, hhmm: `${g("hour") === "24" ? "00" : g("hour")}:${g("minute")}` };
}

/* homework reminders for signed-in students: one a day at most, only when something is waiting */
async function homework(all: Phone[]) {
  const { data: conf } = await sb.from("acct_config").select("id,value").in("id", ["class", "sync-secret"]);
  const get = (id: string) => (conf ?? []).find((r) => r.id === id)?.value;
  const { day, hhmm } = localNow(get("class")?.tz || "Australia/Sydney");
  const due = all.filter((p) => p.priv?.is_on && isDue(p.priv.at_time, hhmm, p.priv.sent_day, day));
  if (!due.length) return 0;
  const res = await fetch(Deno.env.get("ACCOUNT_URL") ?? Deno.env.get("SUPABASE_URL") + "/functions/v1/account", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "waiting", secret: get("sync-secret"), users: [...new Set(due.map((p) => p.user))] }), signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error("waiting: " + res.status);
  const { waiting } = await res.json();
  let n = 0;
  for (const p of due) {
    const w = waiting?.[p.user!]; if (!w) continue;
    /* claim the day first, so two runs at the same moment can't send it twice */
    const { data: claimed } = await sb.from("acct_push").update({ sent_day: day }).eq("device", p.dev).or(`sent_day.is.null,sent_day.neq.${day}`).select("device");
    if (claimed?.length && await send(p, { title: w.title, body: w.body, tag: "homework", url: "./#today" })) n++;
  }
  return n;
}

/* the study reminder for phones that aren't signed in */
async function tick(all: Phone[]) {
  const sent = new Map((await rows("pushsent:")).map((r) => [r.key.slice(9), parse<string>(r.value)]));
  let n = 0;
  for (const p of all) {
    const s = p.pub, dev = p.dev;
    if (!s || !s.on) continue;
    const { day, hhmm } = localNow(s.tz);
    if (hhmm < (s.time || "18:00")) continue;        // not time yet for this student
    if (s.last === day || sent.get(dev) === day) continue; // already studied, or already reminded today
    const streak = s.streak || 0;
    const msg = streak > 0
      ? { title: `Your ${streak}-day streak ends tonight \u{1F525}`, body: "Five minutes of practice keeps it alive. Today's mission is waiting.", tag: "study" }
      : { title: "Time for 5 minutes of English \u{1F4DA}", body: "Your daily mission is ready. Start a streak today!", tag: "study" };
    if (await send(p, msg)) { await put("pushsent:" + dev, day); n++; }
  }
  return n;
}

async function notify(kind: string) {
  const state = await one<any>("page-tree");
  let msg: Record<string, unknown> | null = null;
  let sig = "";
  if (kind === "homework") {
    const hw = (state?.homework ?? []) as { id: string; text: string }[];
    const last = hw[hw.length - 1];
    if (last) { msg = { title: "New homework \u{1F4DD}", body: String(last.text).slice(0, 140), tag: "homework" }; sig = last.id; }
  } else if (kind === "announcement") {
    const a = state?.announcement;
    if (a?.text) { msg = { title: "New from your teacher \u{1F4E3}", body: String(a.text).slice(0, 160), tag: "announcement" }; sig = String(a.updated); }
  } else if (kind === "challenge") {
    const c = state?.challenge;
    if (c?.id) {
      const title = c.title || `${c.target} ${c.metric} this week`;
      msg = { title: "New class challenge \u{1F3C6}", body: String(title).slice(0, 140), tag: "challenge" }; sig = c.id;
    }
  } else if (kind === "live") {
    const s = await one<any>("live:session");
    if (s && s.phase === "lobby" && Date.now() - (s.t || 0) < 10 * 60000) {
      msg = { title: "Live quiz starting now \u{1F680}", body: `Join "${String(s.title).slice(0, 80)}" from the Home page.`, tag: "live", renotify: true }; sig = s.sid;
    }
  }
  if (!msg) return 0;
  // each piece of news is sent once, however many times the button is pressed
  const logKey = "pushlog:" + kind;
  if ((await one<string>(logKey)) === sig) return 0;
  await put(logKey, sig);
  let n = 0;
  for (const p of await phones()) if (await send(p, msg)) n++;
  return n;
}

/* messages from the teacher (written in the register, stored by the account function): each one is sent
   once, to the whole class or to the one student it is for. */
async function messages() {
  const since = new Date(Date.now() - 2 * 864e5).toISOString();
  const { data: list } = await sb.from("acct_msgs").select("id,text,to_user").eq("pushed", false).gte("created_at", since).order("id").limit(20);
  if (!list || !list.length) return 0;
  const all = await phones();
  let n = 0;
  for (const m of list) {
    /* mark it first, so two runs at the same moment can't send it twice */
    const { data: claimed } = await sb.from("acct_msgs").update({ pushed: true }).eq("id", m.id).eq("pushed", false).select("id");
    if (!claimed || !claimed.length) continue;
    const msg = { title: m.to_user ? "Mark sent you a message" : "A message from Mark", body: String(m.text).slice(0, 170), tag: "msg-" + m.id, url: "./" };
    for (const p of all) {
      if (!getsMessage(p, m.to_user)) continue;
      if (await send(p, msg)) n++;
    }
  }
  return n;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    await ensureKeys();
    if (req.method === "GET") return json({ pk: VAPID_PUBLIC });
    const body = await req.json().catch(() => ({}));
    if (body.action === "tick") {
      const all = await phones();
      /* each kind on its own: a problem with one doesn't stop the others */
      const hw = await homework(all).catch((e) => { console.error(e); return 0; });
      return json({ sent: await tick(all), homework: hw, messages: await messages().catch(() => 0) });
    }
    if (body.action === "messages") return json({ sent: await messages() });
    if (body.action === "notify" && typeof body.kind === "string") return json({ sent: await notify(body.kind) });
    return json({ error: "unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
