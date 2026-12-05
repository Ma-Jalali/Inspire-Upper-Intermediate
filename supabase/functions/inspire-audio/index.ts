// Inspire · audio relay: streams a Google Drive recording to the app's player with proper byte ranges, so it starts
// quickly, seeks and skips smoothly, and plays on iPhones (Safari will not play audio without range support, and
// Google Drive's own download links do not give it). The same method as the IELTS-Prep 'ielts-audio' relay.
//
//   GET ?id=<Drive file id>          the recording (Range requests answered with 206)
//
// Not an open Drive proxy: a file is served only if its id appears somewhere in the course's saved content
// (public.app_storage: the page tree, Extra Collocations, readings…). So pasting a Drive link into an audio block is
// all a teacher has to do — no list to keep. An <audio> element cannot send a login header, so this function is
// public (verify_jwt off) and does that check instead.
// - Recordings up to 40 MB are fetched once and kept in memory for a while, to answer range requests instantly.
// - Bigger files are passed through: each range request goes straight on to Drive and is streamed back.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'range, content-type', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Expose-Headers': 'content-length, content-range, accept-ranges' };
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const allowed = new Map<string, number>();            // id -> time checked
const files = new Map<string, { buf: Uint8Array; type: string; at: number }>();
const big = new Set<string>();                         // ids too large to hold: passed through
let held = 0; const LIMIT = 80 * 1024 * 1024, ONE = 40 * 1024 * 1024;
const urlsFor = (id: string) => [`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, `https://drive.google.com/uc?export=download&id=${id}&confirm=t`];
const audioType = (t: string) => /^audio\//.test(t) || /mpeg|mp4|ogg|wav|aac|m4a/.test(t) ? t : 'audio/mpeg';

async function ok(id: string) {
  const t = allowed.get(id); if (t && Date.now() - t < 10 * 60 * 1000) return true;
  const { data, error } = await admin.rpc('audio_file_allowed', { fid: id });
  if (error) console.error('allow check', error.message);
  if (data === true) allowed.set(id, Date.now()); return data === true;   // a "no" is not kept: the teacher may be adding it now
}
async function load(id: string) {
  const hit = files.get(id); if (hit) { hit.at = Date.now(); return hit; }
  for (const u of urlsFor(id)) {
    const r = await fetch(u, { redirect: 'follow' });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || type.includes('text/html')) { try { await r.body?.cancel(); } catch { /* ignore */ } continue; }   // an HTML page means "not shared" or a warning page
    if (+(r.headers.get('content-length') || 0) > ONE) { try { await r.body?.cancel(); } catch { /* ignore */ } big.add(id); return 'big' as const; }
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.byteLength > ONE) { big.add(id); return 'big' as const; }
    const f = { buf, type: audioType(type), at: Date.now() };
    held += buf.byteLength; files.set(id, f);
    while (held > LIMIT && files.size > 1) { let old = ''; let oldAt = Infinity; for (const [k, v] of files) if (v.at < oldAt) { old = k; oldAt = v.at; } held -= files.get(old)!.buf.byteLength; files.delete(old); }
    return f;
  }
  return null;
}
/* a large file: pass the player's range request on to Drive and stream the answer back */
async function pass(id: string, req: Request) {
  const range = req.headers.get('range') || 'bytes=0-';
  for (const u of urlsFor(id)) {
    const r = await fetch(u, { redirect: 'follow', headers: { Range: range } });
    const type = r.headers.get('content-type') || '';
    if (!(r.status === 200 || r.status === 206) || type.includes('text/html')) { try { await r.body?.cancel(); } catch { /* ignore */ } continue; }
    const h: Record<string, string> = { ...cors, 'Content-Type': audioType(type), 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400' };
    for (const k of ['content-length', 'content-range']) { const v = r.headers.get(k); if (v) h[k] = v; }
    if (req.method === 'HEAD') { try { await r.body?.cancel(); } catch { /* ignore */ } return new Response(null, { status: r.status, headers: h }); }
    return new Response(r.body, { status: r.status, headers: h });
  }
  return null;
}
const unreadable = () => new Response('This recording could not be read from Google Drive. Check that it is shared with "Anyone with the link".', { status: 502, headers: cors });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!/^[\w-]{10,100}$/.test(id) || !(await ok(id))) return new Response('Not found', { status: 404, headers: cors });
  if (big.has(id)) return (await pass(id, req)) || unreadable();
  const f = await load(id);
  if (f === 'big') return (await pass(id, req)) || unreadable();
  if (!f) return unreadable();
  const size = f.buf.byteLength, base = { ...cors, 'Content-Type': f.type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=604800' };
  const m = (req.headers.get('range') || '').match(/bytes=(\d*)-(\d*)/);
  if (m && (m[1] || m[2])) {
    let start = m[1] ? +m[1] : size - +m[2], end = m[1] && m[2] ? +m[2] : size - 1;
    start = Math.max(0, start); end = Math.min(size - 1, end);
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { ...base, 'Content-Range': `bytes */${size}` } });
    const part = f.buf.subarray(start, end + 1);
    return new Response(req.method === 'HEAD' ? null : part, { status: 206, headers: { ...base, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(part.byteLength) } });
  }
  return new Response(req.method === 'HEAD' ? null : f.buf, { status: 200, headers: { ...base, 'Content-Length': String(size) } });
});
