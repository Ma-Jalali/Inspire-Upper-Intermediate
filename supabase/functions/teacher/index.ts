// Inspire teacher function: choosing the teacher's password with a private link, and the teacher's side of Messages.
//   POST { action: "setup", token, password }                  -> { email }   the link works once
// Signed in (Authorization: Bearer <the teacher's Supabase sign-in>):
//   POST { action: "chat", since?, wait?, sig? }               -> { on, me, sig, rooms, msgs }
//   POST { action: "chatSend", room, text?, ref?, file? }      -> { msg }
//   POST { action: "chatSeen", room, id } -> { ok }     POST { action: "chatFile", id } -> { name, mime, data }
// Same answers as the student `chat` function, so the app draws both with the same screens.
// Editing the course doesn't pass through here: the database itself lets only the teacher write (is_teacher()).
import { createClient } from "jsr:@supabase/supabase-js@2";
import { cleanFile, id, linkHash, passwordProblem } from "./check.ts";
const URL_ = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
async function db(fn: string, args: Record<string, unknown> = {}): Promise<any> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw error;
  return data;
}

async function setup(token: unknown, password: unknown) {
  const bad = passwordProblem(password);
  if (bad) return json({ error: bad }, 400);
  if (typeof token !== "string" || token.length < 30 || token.length > 100) return json({ error: "This link isn't right. Ask for a new one." }, 403);
  const { data: conf, error } = await sb.from("acct_config").select("value").eq("id", "teacher").maybeSingle();
  if (error) throw error;
  const email = conf?.value?.email;
  if (!email) return json({ error: "This link isn't right. Ask for a new one." }, 403);
  const link = await db("teacher_link_take", { hash_: await linkHash(token) });
  if (!link) return json({ error: "This link was already used or is too old. Ask for a new one." }, 403);
  try {
    // someone else may have signed up with this address before: their password is replaced here
    let user: string | null = await db("teacher_find", { email_: email });
    const r = user
      ? await sb.auth.admin.updateUserById(user, { password: password as string, email_confirm: true })
      : await sb.auth.admin.createUser({ email, password: password as string, email_confirm: true });
    if (r.error) throw r.error;
    user = r.data.user!.id;
    await db("teacher_set", { user_: user });
    return json({ email });
  } catch (e) {
    // the link stays good, so a problem here can be tried again
    await sb.from("acct_config").upsert({ id: "teacher-setup", value: link });
    if ((e as { code?: string }).code === "weak_password") return json({ error: "Please choose a stronger password." }, 400);
    throw e;
  }
}

async function isTeacher(req: Request): Promise<boolean> {
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
  if (jwt.split(".").length !== 3) return false;
  const { data, error } = await sb.auth.getUser(jwt);
  if (error || !data.user) return false;
  const { data: t, error: e2 } = await sb.from("teachers").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (e2) throw e2;
  return !!t;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  try {
    if (body?.action === "setup") return await setup(body.token, body.password);
    if (!["chat", "chatSend", "chatSeen", "chatFile"].includes(body?.action)) return json({ error: "Unknown action" }, 400);
    if (!await isTeacher(req)) return json({ error: "signed-out" }, 401);
    if (body.action === "chat") {
      // wait: hold the answer until something changes (or the time is up)
      const till = Date.now() + Math.min(25, Math.max(0, Number(body.wait) || 0)) * 1000, sig = String(body.sig ?? "").slice(0, 4000);
      while (sig && Date.now() < till && !req.signal.aborted && (await db("acct_chat_sig_all")) === sig) await new Promise((ok) => setTimeout(ok, 900));
      return json(await db("acct_tchat_list", { after_id: id(body.since) }));
    }
    const room = String(body.room ?? "").slice(0, 120);
    if (body.action === "chatSeen") return json(await db("acct_tchat_read", { room_: room, id_: id(body.id) }));
    if (body.action === "chatFile") {
      const f = await db("acct_tchat_file", { id_: id(body.id) });
      return f ? json(f) : json({ error: "That file isn't here." }, 404);
    }
    const f: any = body.file ? cleanFile(body.file) : null;
    if (f?.error) return json({ error: f.error }, 400);
    const text = String(body.text ?? "").replace(/\r\n?/g, "\n").replace(/\u0000/g, "");
    const r = await db("acct_tchat_send", { room_: room, text_: text, ref_: body.ref ? String(body.ref).slice(0, 40) : null, f });
    if (r.error) return json({ error: r.error }, r.status);
    const l = await db("acct_tchat_list", { after_id: r.id - 1 });
    return json({ msg: (l.msgs ?? []).find((m: any) => m.id === r.id) ?? null });
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
