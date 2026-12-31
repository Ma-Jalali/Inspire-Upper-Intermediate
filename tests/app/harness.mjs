/* Opens the real app in a browser with a made-up student and a made-up server.
   Every network address is answered here; an address nobody expected fails the test when it closes. */
import { createRequire } from 'node:module';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { makeCourse } from './course.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
let base, browser;
async function start() {
  if (base) return;
  const srv = http.createServer((q, r) => {
    const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); srv.unref();
  base = 'http://127.0.0.1:' + srv.address().port + '/';
  browser = await chromium.launch();
}
export async function stop() { if (browser) await browser.close(); browser = base = null; }

/* Thursday-class-week student. `week` builds the four homework days from short codes. */
export const profileWith = (over = {}) => ({ username: 'janey', name: 'Janey Lee', preferred: 'Janey', email: 'janey@example.test', start: '2026-10-26', end: null, today: '2027-01-12',
  access: { full: true, state: 'active' }, attendance: { percent: 92, from: '2026-10-26', through: '2027-01-11', hoursPerDay: 4, classDays: 48, expectedHours: 192, attendedHours: 176.6, absentHours: 15.4, leaveDays: 1, holidays: 7, weeks: [] },
  days: [{ d: '2027-01-11', s: 'here' }, { d: '2027-01-12', s: 'wait' }], daysOffSoon: [{ d: '2027-01-26', n: 'Australia Day' }], classDays: [1, 2, 3, 4, 5],
  scores: [{ label: 'Unit 6', date: '2026-12-11', unit: '6', exam: 88, writing: 80 }, { label: 'Unit 7', date: '2027-01-08', unit: '7', exam: 90, writing: 82 }],
  avatar: 'e:🌻:4', msgs: [], ideas: [], away: [], reports: [], goal: null, practice: { count: 6, units: [7] }, hw: hwWith({}), week: null, ...over });
const KIND = ['vocab', 'reading', 'grammar1', 'grammar2'], TITLE = { vocab: 'Vocabulary', reading: 'Reading', grammar1: 'Grammar', grammar2: 'Grammar' };
/* parts: three states, e.g. day(1, ['done','open','open']) is Tuesday with one part sent */
export const day = (i, parts, over = {}) => {
  const d = '2027-01-' + (11 + i), kind = KIND[i];
  const list = parts.map((s, k) => ({ n: k + 1, kind: k === 1 ? 'review' : k === 2 ? 'reading' : kind, title: k === 1 ? 'Fix my mistakes' : k === 2 || kind === 'reading' ? 'Never Too Late to Start' : TITLE[kind], min: 5, s, ...(s === 'done' ? { late: false, correct: 6, total: 7 } : {}) }));
  const all = (s) => list.every((p) => p.s === s);
  const s = all('done') ? 'done' : list.some((p) => p.s === 'over') ? 'over' : all('soon') ? 'soon' : all('open') ? 'open' : 'started';
  return { d, kind, title: TITLE[kind], due: '2027-01-' + (12 + i), closes: '2027-01-17', parts: list, s, doneParts: list.filter((p) => p.s === 'done').length, late: false, ...(list.some((p) => p.s === 'done') ? { correct: 6, total: 7, soFar: s !== 'done' } : {}), ...over };
};
export const SOON = ['soon', 'soon', 'soon'], OPEN = ['open', 'open', 'open'], DONE = ['done', 'done', 'done'];
export function hwWith(over) { return { unit: 8, week: [day(0, DONE), day(1, OPEN), day(2, SOON), day(3, SOON)], lastWeek: [], month: { done: 9, set: 12 }, ever: { done: 4, onTime: 3, perfect: 1 }, locks: [], startsOn: null, ...over }; }
export const chat = (n) => ({ on: true, sig: 'x', rooms: [{ id: 'r1', kind: 'teacher', name: 'Mark', count: n, new: n, seenTo: 0 }],
  msgs: Array.from({ length: n }, (_, i) => ({ id: i + 1, room: 'r1', from: 'teacher', text: 'Chat message ' + (i + 1), at: '2027-01-12T08:0' + i + ':00Z' })) });

/* this browser is signed in as the teacher; `until` in the past makes the app renew the sign-in first */
export const teacherIn = (until = Date.parse('2030-01-01')) => ({ 'cbh-teacher': { access: 'a.b.c', refresh: 'r1', until, email: 'teacher@example.test' } });

export async function openApp({ profile = profileWith(), course = makeCourse(), width = 375, height = 667, dark = false, large = false, now = '2027-01-12T19:10:00+11:00', replies = {}, storage = {}, hash = '', fonts = false, scale = 1, userAgent, reducedMotion = 'reduce' } = {}) {
  await start();
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: true, isMobile: true, serviceWorkers: 'block', timezoneId: 'Australia/Sydney', locale: 'en-AU', reducedMotion, ...(userAgent ? { userAgent } : {}) });
  const page = await ctx.newPage(), calls = [], problems = []; page.setDefaultTimeout(4000);
  if (now) await page.clock.setFixedTime(new Date(now));   /* now: '' keeps the real clock, for tests that read every frame */
  page.on('pageerror', (e) => problems.push('Error in the app: ' + e.message));
  await page.route('**/*', async (r) => {
    const q = r.request(), u = new URL(q.url());
    if (u.hostname === '127.0.0.1') return r.continue();
    if (u.pathname.startsWith('/rest/v1/app_storage')) {
      if (q.method() !== 'GET') { calls.push({ fn: 'storage', method: q.method(), url: u.search, body: q.postData(), auth: q.headers().authorization }); const no = replies.storage && replies.storage(q); return r.fulfill({ status: no || 201, json: [] }); }
      return r.fulfill({ json: u.search.includes('page-tree') ? [{ key: 'page-tree', value: JSON.stringify(course) }] : [] });
    }
    /* the teacher's sign-in: replies.auth(address, body) answers; nobody is the teacher unless replies.isTeacher says so */
    if (u.pathname.startsWith('/auth/v1/')) { const b = q.postDataJSON() || {}; calls.push({ fn: 'auth', path: u.pathname.slice(9) + u.search, body: b, auth: q.headers().authorization }); const a = replies.auth ? replies.auth(u.search, b) : {}; if (a === 'offline') return r.abort('internetdisconnected'); return r.fulfill({ status: a.status || 200, json: a.json || a }); }
    if (u.pathname === '/rest/v1/rpc/is_teacher') return r.fulfill({ json: !!replies.isTeacher && q.headers().authorization === 'Bearer a.b.c' });
    const fn = (u.pathname.match(/^\/functions\/v1\/([\w-]+)$/) || [])[1];
    if (fn) {
      const body = q.postDataJSON() || {}; calls.push({ fn, ...body, ...(fn === 'teacher' ? { auth: q.headers().authorization } : {}) });
      let a = replies[body.action]; if (typeof a === 'function') a = await a(body, calls);
      if (a === undefined && body.action === 'me') a = { profile };
      if (a === undefined && fn === 'teacher' && body.action === 'chat') a = { on: true, me: 'teacher', sig: '', rooms: [], msgs: [] };
      if (a === undefined && body.action === 'chat') return r.fulfill({ status: 404, json: {} });
      if (fn === 'songs') a = replies.words || { words: '', timed: '' };
      if (a === undefined && fn === 'push') a = { ok: true };
      if (a === undefined && ['msgSeen', 'pushSave', 'pushDrop', 'logout'].includes(body.action)) a = { ok: true };
      if (a === undefined) { problems.push('No answer for ' + fn + ' ' + JSON.stringify(body).slice(0, 200)); return r.fulfill({ status: 500, json: {} }); }
      if (a === 'offline') return r.abort('internetdisconnected');
      return r.fulfill({ status: a.status || 200, json: a.json || a });
    }
    if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return fonts ? r.continue() : r.fulfill({ status: 200, contentType: 'text/css', body: '' });
    /* a video's own picture: any picture will do in a test */
    if (u.hostname === 'i.ytimg.com') return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#C4146B"/></svg>' });
    if (u.hostname === 'cdn.plyr.io') return r.fulfill({ status: 200, contentType: u.pathname.endsWith('.css') ? 'text/css' : 'text/javascript', body: '' });
    if (u.hostname === 'example.test' && u.pathname.endsWith('.mp3')) return r.fulfill({ status: 200, contentType: 'audio/mpeg', body: '' });
    problems.push('Unexpected address: ' + q.method() + ' ' + u.origin + u.pathname); return r.fulfill({ status: 404, json: {} });
  });
  await page.addInitScript(({ profile, dark, large, storage }) => { try {
    if (sessionStorage.getItem('t')) return; sessionStorage.setItem('t', '1');
    if (profile) localStorage.setItem('cbh-acct', JSON.stringify({ token: 't', profile, at: Date.now() }));
    localStorage.setItem('inspireui_ui-prefs', JSON.stringify({ dark, textSize: large ? 'large' : 'normal' })); localStorage.setItem('cbh-user-name', '"Janey"');
    Object.keys(storage).forEach((k) => localStorage.setItem(k, JSON.stringify(storage[k])));
  } catch (e) { /* a page without storage */ } }, { profile, dark, large, storage });
  await page.goto(base + hash);
  await page.waitForFunction(() => typeof state !== 'undefined' && state && state.pages && document.querySelector('#app .tab-item'));
  /* the real fonts arrive beside the page, not before it: a test that measures text waits for them */
  if (fonts) await page.waitForFunction(() => [...document.styleSheets].some((s) => /fonts\.googleapis/.test(s.href || '') && s.media.mediaText !== 'print'), null, { timeout: 15000 });
  await page.waitForTimeout(150);
  return { page, calls, close: async () => { await ctx.close(); if (problems.length) throw new Error(problems.join('\n')); } };
}
