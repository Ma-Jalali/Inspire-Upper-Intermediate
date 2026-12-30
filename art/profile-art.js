/* Inspire: pictures for the student profile. The harbour for homework and the beach for a public holiday are drawn
   here; the Library's pictures are files in art/lib, and this is the list of them.
   Loaded by index.html; everything is on window.ProfileArt. Nothing here knows about students. */
window.ProfileArt = (function(){
let uid = 0;
const lg = (id, st, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${st.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
const rg = (id, st, cx = .5, cy = .5, r = .5) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${st.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</radialGradient>`;

/* the Manly ferry. lit = finished parts (0-3): each part lights a third of the windows */
function ferry(lit, night = true) {
  const on = '#FFDf8A', off = night ? '#35557F' : '#8FB4CC';
  const win = (x, y, w, h, k) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.1" fill="${k < lit ? on : off}"/>`;
  let w = '';
  for (let i = 0; i < 12; i++) w += win(19 + i * 7.5 + (i > 3 ? 2 : 0) + (i > 7 ? 2 : 0), 31.6, 5, 6, Math.floor(i / 4));
  for (let i = 0; i < 9; i++) w += win(28.5 + i * 7.5 + (i > 2 ? 2 : 0) + (i > 5 ? 2 : 0), 20.8, 5, 5.2, Math.floor(i / 3));
  return `<g>
  <path d="M58 13V3M76 13V5" stroke="#E9DDBF" stroke-width="1.1" stroke-linecap="round"/><path d="M58 3.6l7 1.8-7 1.8z" fill="#E5484D"/>
  <path d="M61 5.6h10.6l1 9.6H60z" fill="#F2B632"/><path d="M61 5.6h10.6l.3 2.9H60.7z" fill="#1B2A44"/>
  <path d="M35 11.6h13.6l1.6 6.6H33.4zM85 11.6h13.6l1.6 6.6H83.4z" fill="#FFF6E2"/><path d="M36.4 13h10.8l.6 2.7H35.8zM86.4 13h10.8l.6 2.7H85.8z" fill="${lit ? on : off}"/>
  <path d="M22 18.2h88.6a2 2 0 0 1 1.9 1.4l2.3 8.2H18l2.2-8.2a2 2 0 0 1 1.8-1.4z" fill="#FFF6E2"/>
  <path d="M10 28.6h113l3 11H7z" fill="#FFEFD0"/><path d="M8 38.6h117.4" stroke="#D9B878" stroke-width="1"/>
  <path d="M1 39.4h131l-7.6 12.4a4 4 0 0 1-3.4 1.9H12a4 4 0 0 1-3.4-1.9z" fill="#12664F"/><path d="M1 39.4h131l-1.5 2.6H2.6z" fill="#F2B632"/><path d="M8 50.8h117l-.8 1.2a4 4 0 0 1-3.2 1.7H12a4 4 0 0 1-3.2-1.7z" fill="#0A4537"/>
  ${w}</g>`;
}
const bridge = (c, o = 1) => `<g fill="none" stroke="${c}" opacity="${o}"><path d="M0 40C30 -2 86 -2 116 40" stroke-width="2.6"/><path d="M8 40C36 9 80 9 108 40" stroke-width="1.5"/><path d="M-22 40h160" stroke-width="2.6"/>${[14, 24, 34, 44, 54, 64, 74, 84, 94, 104].map((x) => { const t = (x - 0) / 116, y = 40 * ((1 - t) ** 3 + t ** 3) - 2 * 3 * t * (1 - t) * ((1 - t) + t); return `<path d="M${x} ${(y + 1).toFixed(1)}V40" stroke-width=".9"/>`; }).join('')}<path d="M-5 24v22M-1 24v22M117 24v22M121 24v22" stroke-width="3.4"/></g>`;
const opera = (c) => `<g fill="${c}"><path d="M0 24h62l-3 6H3z"/><path d="M6 24C7 13 13 6 22 3c1 9-2 17-7 21zM18 24C20 13 26 7 35 5c0 8-3 15-8 19zM32 24c1-8 6-13 13-15 0 6-2 11-6 15zM46 24c1-5 4-8 9-9 0 4-2 7-4 9z"/></g>`;

/* tonight's homework: the harbour at dusk. The ferry moves on, and more windows light, with each part */
const boatX = [36, 104, 146, 196];
function dusk(lit, h = 164, day, still) {
  /* the same harbour by day, for "opens at 5 pm" and days off: sun, blue water, no lights */
  const C = day ? { s: [[0, '#1C69BC'], [.5, '#63B2EC'], [.85, '#D5EEFA'], [1, '#F3F6E4']], w: [[0, '#8FD3F2'], [.2, '#3F9FDD'], [1, '#15619F']], far: '#8DB9DC', b: '#4A78AE', o: '#FFFFFF' }
    : { s: [[0, '#132C5E'], [.42, '#2F5FA6'], [.78, '#C98BA0'], [1, '#FFC58C']], w: [[0, '#7E7FA8'], [.18, '#345F9C'], [1, '#0F2C58']], far: '#3D5488', b: '#22386B', o: '#F4DCC8' };
  const p = 'd' + (++uid), x = boatX[lit];
  const city = [[196, 62, 11], [208, 50, 9], [218, 66, 13], [232, 40, 8], [241, 57, 12], [254, 46, 10], [265, 61, 12], [278, 53, 9], [288, 68, 15]];
  let lights = ''; city.forEach(([cx, cy, w], i) => { for (let y = cy + 4; y < 84; y += 5) for (let k = 0; k < 2; k++) if ((i * 7 + y + k * 3) % 4 < 2) lights += `<rect x="${cx + 2 + k * 4}" y="${y}" width="1.7" height="2" fill="#FFD98A" opacity=".8"/>`; });
  let glints = ''; for (let i = 0; i < 40; i++) glints += `<path d="M${i < 26 ? (i * 47) % 350 : -(i * 83) % 420} ${98 + (i * 13) % 62}h${8 + (i * 5) % 16}" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity="${(.08 + (i % 4) * .045).toFixed(2)}"/>`;
  return `<svg class="dusk" viewBox="0 -26 358 ${h + 26}" preserveAspectRatio="xMaxYMax meet" overflow="visible" aria-hidden="true"><defs>${lg(p + 's', C.s)}${lg(p + 'w', C.w)}${rg(p + 'm', [[0, '#FFE9B8', .5], [1, '#FFE9B8', 0]])}${rg(p + 'g', [[0, '#FFDF8A', .75], [1, '#FFDF8A', 0]])}</defs>
  <rect x="-1200" y="-400" width="1600" height="375" fill="${C.s[0][1]}"/><rect x="-1200" y="-26" width="1600" height="118" fill="url(#${p}s)"/>
  ${day ? `<circle cx="316" cy="8" r="34" fill="#FFF3C4" opacity=".35"/><circle cx="316" cy="8" r="15" fill="#FFD75E"/><g fill="#fff" opacity=".92" transform="translate(-184 36)"><path d="M214 22c2-8 13-9 16-2 7-2 11 6 6 9h-28c-5-2-1-8 6-7z"/></g><path transform="translate(-34 10)" d="M150 34q4-4 7 0 3-4 7 0M170 26q3-3 5.500 0 2.500-3 5.500 0" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>` : `${[[256, 20], [280, 34], [262, -8], [30, 48], [70, 36], [345, 40], [292, -14], [150, 30], [-40, 10], [-96, 38], [-150, -6], [-230, 24], [-310, 2]].map(([a, b], i) => `<circle cx="${a}" cy="${b}" r="${i % 2 ? .8 : 1.2}" fill="#fff" opacity=".8"/>`).join('')}
  <circle cx="319" cy="6" r="30" fill="url(#${p}m)"/><path d="M324 -5a12 12 0 1 0 5 17 10 10 0 0 1-5-17z" fill="#FFF1CC"/>`}
  <path d="M-1200 80h780c40-8 90-10 140-6s90-14 150-8 90 14 130 10c22-7 40-4 60-8s36 2 58-2 44 6 74 3v24H-1200z" fill="${C.far}" opacity=".7"/>
  <g transform="translate(92 46)">${bridge(C.b)}</g>
  <path d="M228 42l4-9 4 9z" fill="${C.b}"/>${city.map(([a, b, w]) => `<rect x="${a}" y="${b}" width="${w}" height="${90 - b}" fill="${C.b}"/>`).join('')}${day ? '' : lights}
  <path d="M252 46V28" stroke="${C.b}" stroke-width="2"/><rect x="247" y="30" width="10" height="5" rx="2" fill="${C.b}"/>
  <g transform="translate(286 62)">${opera(C.o)}</g>
  <rect x="-1200" y="90" width="1600" height="${h - 90}" fill="url(#${p}w)"/><path d="M-1200 90.5h1600" stroke="#FFD9AE" stroke-width="1" opacity=".5"/>
  <path d="M296 94h44l-6 5h-30zM290 102h54" fill="${C.o}" stroke="${C.o}" opacity=".22"/>${glints}
  ${still ? '' : duskBoat(lit, p, x)}</svg>`;
}
const duskBoat = (lit, p, x) => `${lit ? `<ellipse cx="${x + 20 + lit * 22}" cy="126" rx="${40 + lit * 20}" ry="34" fill="url(#${p}g)" opacity=".5"/>` : ''}
  <g class="fer"><g transform="translate(${x} 86)">${ferry(lit)}</g>
  ${[0, 1, 2].slice(0, lit).map((k) => `<path d="M${x + 20 + k * 33} 144h24M${x + 24 + k * 33} 149h15M${x + 22 + k * 33} 154h19" stroke="#FFDF8A" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>`).join('')}
  <path d="M${x - 34} 141q8-4 16 0t16 0 16 0M${x - 48} 146q8-3 16 0t16 0" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".5"/><path d="M${x + 6} 140q8-3.4 16 0t16 0 16 0 16 0 16 0 16 0 16 0 10 0" fill="none" stroke="#CFE2FA" stroke-width="1.8" stroke-linecap="round" opacity=".75"/></g>`;
/* the same ferry in the same place, on a layer of its own */
const boat = (lit, h = 164, day) => { const p = 'b' + (++uid); return `<svg class="dusk" viewBox="0 -26 358 ${h + 26}" preserveAspectRatio="xMaxYMax meet" overflow="visible" aria-hidden="true"><defs>${rg(p + 'g', [[0, '#FFDF8A', .75], [1, '#FFDF8A', 0]])}</defs>${duskBoat(lit, p, boatX[lit])}</svg>`; };

/* a quiet day off in the week row */
const beach = `<svg viewBox="0 0 44 44" aria-hidden="true"><defs><clipPath id="bcl"><circle cx="22" cy="22" r="20"/></clipPath></defs><g clip-path="url(#bcl)"><path d="M0 0h44v44H0z" fill="#9EDCF5"/><circle cx="33" cy="11" r="5" fill="#FFD24D"/><path d="M0 24q5.5-3 11 0t11 0 11 0 11 0v8H0z" fill="#2E9FCB"/><path d="M0 31c12-4 30-4 44 0v13H0z" fill="#FBE0A8"/><path d="M19 14l5 23" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><path d="M6 20C8 9 25 5 32 14c-9-1-18 1-26 6z" fill="#F0503F"/><path d="M14.5 16.200C15 11 18 8.5 19 8.800c2 1 5 3.5 6 5.2-4 0-7 .800-10.5 2.200z" fill="#fff"/></g></svg>`;

/* ---------- the Library ----------
   Every story, podcast and song has a picture of its own in art/lib: a small 3D scene, made with Blender from the
   files in art/src. A title we don't know yet gets one of the spare pictures, always the same one.
   Stories: title, colour behind the picture while it loads, colour of the title, the line under "This week's story" */
const STORY = {
  late: ['Never Too Late to Start', '#FAB971', '#382209', 'Grace is sixty-eight, and she has never run a single step in her life.'],
  rope: ['The Rope Between Us', '#304876', '#FFFFFF', 'Amira loved running. Then she lost her sight.'],
  ferry: ['The Ferry at Sunrise', '#B74FB2', '#FFFFFF', 'Every morning at six, Mei Lin takes the ferry and never looks up.'],
  fridge: ['A Picture on the Fridge', '#83CDA5', '#182A20', 'Daniel answers emails before breakfast, on the train and late at night.'],
  hands: ['A Wedding Built by Many Hands', '#EBA7B8', '#360C16', 'Lina and Daniel have saved for two years. Three months before the day, everything changes.'],
  jar: ['The Jar on Grandma’s Shelf', '#5C973E', '#FFFFFF', 'Jonah has a good job, a kind girlfriend and a secret: he’s deep in debt.'],
  sails: ['Adjust Your Sails', '#71AFD8', '#0E2434', 'In Colombia, Mateo built bridges. In Sydney, he drives a taxi at night.'],
  quiet: ['The Quietest Voice in the Room', '#B9DFB1', '#1B2918', 'Linh always has ideas. She’s just afraid to say them.'],
  twice: ['The Bread That Rose Twice', '#CA4C29', '#FFFFFF', 'After eighteen years in the same job, Daniel gets a letter.'],
  night: ['Letters on the Night Shift', '#1C2544', '#FFFFFF', 'At ten at night, Mariam kisses her sleeping son and goes to work.'],
  wrong: ['Wrong Number, Right Person', '#A48DD7', '#1B1131', 'Three weeks in Sydney, and Mariana makes the most embarrassing mistake of her life.'],
  wall: ['The Bread on the Wall', '#EFC891', '#382509', 'Nikos leaves a famous restaurant to open a tiny bakery.'],
  soup: ['Soup at Closing Time', '#572424', '#FFFFFF', 'Daniel was a head chef at twenty-nine. Then his hands started to shake.'],
  pocket: ['The Note in the Pocket', '#ACCBDF', '#12242F', 'Lucy bought new clothes almost every week. Then she found the note.'],
  twelve: ['Good Morning, Number Twelve', '#2D6E67', '#FFFFFF', 'Every morning at 7:40, the lift stops. Mai hopes nobody will talk to her.'],
  accent: ['Your Accent Is a Map', '#F7A18D', '#381209', 'Camila has a secret plan: to sound less like herself.'],
  waste: ['Nothing Goes to Waste', '#419F5D', '#FFFFFF', 'Every night, Layla watches good food go into the bin.'],
  taste: ['A Taste of Home', '#802C27', '#FFFFFF', 'Kenji is nineteen, and he can’t cook anything except instant noodles.'],
  barber: ['The Barber Who Listens', '#AEDED6', '#142D29', 'On Sunday mornings, a haircut in the park costs nothing.'],
  cafe: ['The Café With a Wall of Hope', '#834936', '#FFFFFF', 'Everyone tells Lina to close her café. Then an elderly man walks in.']
};
const POD = [
  ['smell', /smell/i, '#D0A775'],
  ['happy', /happi/i, '#90D1A6'],
  ['quake', /quake/i, '#853783'],
  ['immune', /immune/i, '#81CBA7'],
  ['rice', /\brice\b/i, '#CE5544'],
  ['budget', /budget/i, '#F1AF47'],
  ['vaccine', /vaccine|cancer/i, '#92ABE9'],
  ['women', /young women|social media/i, '#D98196'],
  ['musician', /musician|guitar|\bmusic\b/i, '#656529'],
  ['fast', /fast food/i, '#E59634'],
  ['schools', /school/i, '#CCC881'],
  ['drink', /enough water|drinking/i, '#71C1EB'],
  ['doctor', /doctor/i, '#99D5B3'],
  ['call', /call cent|talking to a/i, '#5C4EB6'],
  ['mum', /mum friends|\bmum\b/i, '#AACA7D'],
  ['babies', /bab(y|ies)/i, '#EDB385'],
  ['age', /old age/i, '#B6A24C'],
  ['sisters', /sister/i, '#CB809C'],
  ['acne', /acne/i, '#83CDC7'],
  ['sleep', /sleep/i, '#2D2E6E'],
  ['divorce', /divorce/i, '#6B7AC2'],
  ['tech', /\btech\b/i, '#72409D'],
  ['tastes', /decides our taste/i, '#E86C77'],
  ['foodculture', /food culture/i, '#42A068'],
  ['desert', /driest|saving water/i, '#CAAF7C'],
  ['kids', /smartphone/i, '#A0CF8A'],
  ['salt', /\bsalt\b/i, '#7195C5'],
  ['intro', /introduc/i, '#CC9757'],
  ['getup', /getting up/i, '#DFB081'],
  ['cleanup', /cleaning/i, '#7CC3C9'],
  ['breakfast', /breakfast/i, '#B2ACAE'],
  ['dressed', /dressed/i, '#A76FC4']
];
const SONG = [
  ['hand', /hand in hand/i, '#A86D44'],
  ['stay', /ones who stay/i, '#5B2A68'],
  ['rest', /rest assured/i, '#4DB683']
];
const SPARE = { story: [['sa', '#A061BE', '#FFFFFF'], ['sb', '#22544E', '#FFFFFF'], ['sc', '#76B7D2', '#102831']], pod: [['poda', '#6382C7'], ['podb', '#D2735A'], ['podc', '#49B486']], song: [['songany', '#8342A0']] };
const TILE = { grammar: '#7BC46E', words: '#E8907A', speaking: '#8D6FD1', sounds: '#7298CA', pairs: '#7AC993', mistakes: '#F9BB78' };
const norm = (t) => String(t || '').toLowerCase().replace(/[’']/g, '').replace(/é/g, 'e').replace(/[^a-z0-9]+/g, ' ').trim();
const byTitle = {}; Object.keys(STORY).forEach((k) => { byTitle[norm(STORY[k][0])] = k; });
const pick = (list, t) => { let h = 0; for (const c of norm(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return list[h % list.length]; };
function lib(kind, t) {
  if (kind === 'tile') return { k: t, bg: TILE[t] };
  if (kind === 'story') { const k = byTitle[norm(t)], s = STORY[k]; if (s) return { k, bg: s[1], ink: s[2], hook: s[3] }; const a = pick(SPARE.story, t); return { k: a[0], bg: a[1], ink: a[2], hook: '' }; }
  const s = (kind === 'song' ? SONG : POD).find((x) => x[1].test(t)); if (s) return { k: s[0], bg: s[2] };
  const a = pick(SPARE[kind], t); return { k: a[0], bg: a[1] };
}
const names = Object.keys(STORY).concat(POD.map((x) => x[0]), SONG.map((x) => x[0]), SPARE.story.concat(SPARE.pod, SPARE.song).map((x) => x[0]), Object.keys(TILE));
/* phones that still hold the page from before ask for a drawing; they get the new picture inside one */
const old = (k, w, h) => `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><image href="art/lib/${k}.webp" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/></svg>`;
return {
  dusk, boat, boatX, beach, lib, names,
  coverSVG(t) { const c = lib('story', t); return { svg: old(c.k, 120, 164), ink: c.ink, bg: c.bg, hook: c.hook }; },
  podSVG(t) { return old(lib('pod', t).k, 120, 120); },
  songSVG(t) { return old(lib('song', t).k, 150, 100); }
};
})();
