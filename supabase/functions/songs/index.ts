// Inspire · songs: gives the words of one song to a signed-in student.
// POST {token, id} -> {words, timed}. The table is private, so this check is the only way in (verify_jwt off: the student's own token is checked here).
import { createClient } from "jsr:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

// the same hash as the account function keeps for a session
async function sha256(s: string) {
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))));
}
// full access lasts until one month after the course ends, as in the account function
function isFull(end: string | null) {
  if (!end) return true;
  const [y, m, d] = end.split("-").map(Number), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.now() < Date.UTC(y, m, Math.min(d, last) + 1);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const { token, id } = await req.json().catch(() => ({}));
    if (typeof token !== "string" || token.length < 20 || token.length > 100) return json({ error: "signin" }, 401);
    if (typeof id !== "string" || !/^[a-z0-9]{1,80}$/.test(id)) return json({ error: "song" }, 400);
    const { data: s } = await sb.from("acct_sessions").select("username,expires_at").eq("token_hash", await sha256(token)).maybeSingle();
    if (!s || new Date(s.expires_at) < new Date()) return json({ error: "signin" }, 401);
    const { data: st } = await sb.from("acct_students").select("end_date").eq("username", s.username).maybeSingle();
    if (!st) return json({ error: "signin" }, 401);
    const { data: w, error } = await sb.from("song_words").select("unit,words,timed").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!w) return json({ words: "", timed: "" });
    if (w.unit !== 1 && !isFull(st.end_date)) return json({ error: "ended" }, 403);
    return json({ words: w.words, timed: w.timed });
  } catch (e) {
    console.error(e);
    return json({ error: "server" }, 500);
  }
});
