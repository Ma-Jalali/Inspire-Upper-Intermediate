/**
 * Inspire student accounts — Google Sheets script.
 *
 * Adds an "Inspire" menu to the class spreadsheet that:
 *   - sets up the tabs (Students, Attendance, Scores, Days off, Leave, Codes, Settings)
 *   - creates a username and password for every student whose email you have added
 *   - sends students, attendance and weekly scores to the app
 *   - writes each student's attendance % and access back into the Students tab
 *
 * Install: Extensions → Apps Script → paste this file → Save → reload the sheet.
 * Then Inspire → Connect to the app, and paste the sync key. Full steps: ACCOUNTS-SETUP.md.
 */

var FN_URL = 'https://pykflxozwpoifbbcmusc.supabase.co/functions/v1/account';
var BATCH = 8;            // students per request (password hashing is slow on purpose)

var TAB = {
  students: 'Students', attendance: 'Attendance', scores: 'Scores',
  daysOff: 'Days off', leave: 'Leave', codes: 'Codes', settings: 'Settings'
};
var STUDENT_COLS = ['Name', 'Email', 'Username', 'Password', 'Start date', 'End date', 'Note',
                    'Attendance %', 'Hours absent / expected', 'Access', 'Last sync'];

/* ============================== menu ============================== */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Inspire')
    .addItem('Create logins for new students', 'createLogins')
    .addItem('Sync to the app now', 'syncNow')
    .addSeparator()
    .addItem('New password for selected student(s)', 'resetSelectedPasswords')
    .addItem('Resend every password to the app', 'resendAllPasswords')
    .addSeparator()
    .addItem('Turn on automatic sync (every hour)', 'autoSyncOn')
    .addItem('Turn off automatic sync', 'autoSyncOff')
    .addSeparator()
    .addItem('Set up tabs', 'setUpTabs')
    .addItem('Connect to the app (sync key)', 'connect')
    .addToUi();
}

function connect() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Connect to the app', 'Paste the sync key you were given:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var key = r.getResponseText().trim();
  if (key.length < 24) { ui.alert('That key looks too short.'); return; }
  PropertiesService.getScriptProperties().setProperty('SYNC_KEY', key);
  ui.alert('Connected. Use Inspire → Create logins for new students.');
}

function autoSyncOn() {
  autoSyncOff(true);
  ScriptApp.newTrigger('syncQuietly').timeBased().everyHours(1).create();
  SpreadsheetApp.getUi().alert('The sheet will now sync to the app every hour.');
}
function autoSyncOff(silent) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncQuietly') ScriptApp.deleteTrigger(t);
  });
  if (silent !== true) SpreadsheetApp.getUi().alert('Automatic sync is off.');
}

/* ============================== tabs ============================== */
function setUpTabs() {
  var ss = SpreadsheetApp.getActive();
  makeTab(ss, TAB.students, [STUDENT_COLS], 'Add each student\'s Name, Email and Start date. Leave Username and Password empty: Inspire → Create logins fills them in. Add an End date when a student finishes, graduates or moves level.');
  makeTab(ss, TAB.attendance, [['Name'].concat(nextClassDates(10))], 'One row per student, one column per class day. Leave a cell empty when the student was there. Type a code from the Codes tab (e.g. A) or the hours, see Settings. Shade the cells of days the school excused (holiday/leave).');
  makeTab(ss, TAB.scores, [['Name', 'Week 1', 'Week 2', 'Week 3'], ['Out of', 20, 20, 20]], 'One row per student, one column per week. Row 2 ("Out of") is optional.');
  makeTab(ss, TAB.daysOff, [['Date', 'Until (optional)', 'Reason']], 'Days with no class for anyone, e.g. public holidays. They are left out of everyone\'s attendance.');
  makeTab(ss, TAB.leave, [['Name', 'From', 'To', 'Reason']], 'Leave the school granted one student (instead of, or as well as, shading cells). Left out of that student\'s attendance.');
  makeTab(ss, TAB.codes, [['Code', 'Hours absent'], ['A', 'all'], ['P', 0], ['L', 0.5], ['H', 2]], 'What each code in the Attendance tab means. "all" means the whole day. Edit these to match your LMS.');
  makeTab(ss, TAB.settings, [
    ['Setting', 'Value'],
    ['Hours per class day', 4],
    ['Class days', 'Mon, Tue, Wed, Thu, Fri'],
    ['Time zone', 'Australia/Sydney'],
    ['Numbers in the Attendance tab mean', 'hours present'],
    ['Shaded attendance cells mean leave', 'yes'],
    ['Attendance spreadsheet URL (empty = this one)', ''],
    ['Attendance tab name', TAB.attendance]
  ], '"Numbers ... mean" can be "hours present" or "hours absent".');
  SpreadsheetApp.getUi().alert('Tabs are ready. Next: Inspire → Connect to the app.');
}
function makeTab(ss, name, rows, note) {
  var sh = ss.getSheetByName(name);
  if (sh) return sh;
  sh = ss.insertSheet(name);
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows.map(function (r) {
    while (r.length < rows[0].length) r.push(''); return r;
  }));
  sh.getRange(1, 1, 1, rows[0].length).setFontWeight('bold').setNote(note);
  sh.setFrozenRows(1);
  return sh;
}
function nextClassDates(n) {
  var out = [], d = new Date();
  while (out.length < n) { if (d.getDay() >= 1 && d.getDay() <= 5) out.push(new Date(d)); d.setDate(d.getDate() + 1); }
  return out;
}

/* ============================== settings ============================== */
function settings() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(TAB.settings), m = {};
  if (sh) sh.getDataRange().getValues().forEach(function (r) { m[String(r[0]).trim().toLowerCase()] = r[1]; });
  var get = function (k, d) { var v = m[k.toLowerCase()]; return v === '' || v === undefined || v === null ? d : v; };
  var names = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  var days = String(get('Class days', 'Mon, Tue, Wed, Thu, Fri')).toLowerCase().split(/[^a-z]+/)
    .map(function (s) { return names[s.slice(0, 3)]; }).filter(function (n) { return n !== undefined; });
  return {
    hoursPerDay: Number(get('Hours per class day', 4)) || 4,
    classDays: days.length ? days : [1, 2, 3, 4, 5],
    tz: String(get('Time zone', 'Australia/Sydney')).trim(),
    numbersMean: /absent/i.test(String(get('Numbers in the Attendance tab mean', 'hours present'))) ? 'absent' : 'present',
    shadedIsLeave: !/^(no|n|false|0)$/i.test(String(get('Shaded attendance cells mean leave', 'yes')).trim()),
    attUrl: String(get('Attendance spreadsheet URL (empty = this one)', '')).trim(),
    attTab: String(get('Attendance tab name', TAB.attendance)).trim()
  };
}

/* ============================== helpers ============================== */
function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
function headerIndex(head) {
  var ix = {}; head.forEach(function (h, i) { ix[norm(h)] = i; }); return ix;
}
/** A cell as yyyy-mm-dd, or null. Takes real dates, 2026-11-03, and Australian 3/11/2026. */
function isoDate(v, tz) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  var s = String(v || '').trim(), m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
  if ((m = s.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})$/))) {
    var y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + pad(m[2]) + '-' + pad(m[1]);
  }
  return null;
}
function pad(n) { n = String(n); return n.length < 2 ? '0' + n : n; }
function daysBetween(from, to) {
  var out = [], d = new Date(from + 'T00:00:00Z'), end = new Date((to || from) + 'T00:00:00Z');
  for (var i = 0; d <= end && i < 400; i++) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}
function isShaded(bg) {
  bg = String(bg || '').toLowerCase();
  return bg && bg !== '#ffffff' && bg !== 'white' && bg !== '#fff';
}

/* ============================== logins ============================== */
var WORDS = ['apple', 'river', 'maple', 'tiger', 'cloud', 'lemon', 'ocean', 'piano', 'sunny', 'eagle',
  'mango', 'pearl', 'olive', 'cedar', 'coral', 'amber', 'bison', 'comet', 'daisy', 'ember', 'fable',
  'grape', 'honey', 'ivory', 'jolly', 'koala', 'lilac', 'melon', 'noble', 'orbit', 'panda', 'quilt',
  'robin', 'salsa', 'tulip', 'umber', 'vivid', 'waltz', 'yacht', 'zebra', 'berry', 'candy', 'delta',
  'flint', 'giant', 'hazel', 'jewel', 'lotus', 'mocha', 'nylon', 'otter', 'plaza', 'radar', 'stone',
  'toast', 'urban', 'velvet', 'willow', 'bloom', 'spark', 'frost', 'storm', 'brave', 'swift'];
function newPassword() {
  var pick = function () { return WORDS[Math.floor(Math.random() * WORDS.length)]; };
  return pick() + '-' + pick() + '-' + (100 + Math.floor(Math.random() * 900));
}
function usernameFrom(email, taken) {
  var base = String(email).split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 20);
  while (base.length < 3) base += Math.floor(Math.random() * 10);
  var u = base, n = 2;
  while (taken[u]) u = base + n++;
  taken[u] = true;
  return u;
}

function studentsSheet() {
  var sh = SpreadsheetApp.getActive().getSheetByName(TAB.students);
  if (!sh) throw new Error('There is no "' + TAB.students + '" tab. Use Inspire → Set up tabs first.');
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  STUDENT_COLS.forEach(function (c) {      // add any missing column at the end
    if (headerIndex(head)[norm(c)] === undefined) { head.push(c); sh.getRange(1, head.length).setValue(c).setFontWeight('bold'); }
  });
  return { sh: sh, ix: headerIndex(head), width: head.length };
}

function createLogins() {
  var S = studentsSheet(), sh = S.sh, ix = S.ix;
  var last = sh.getLastRow(); if (last < 2) { SpreadsheetApp.getUi().alert('Add students to the Students tab first.'); return; }
  var rows = sh.getRange(2, 1, last - 1, S.width).getValues();
  var taken = {}; rows.forEach(function (r) { var u = norm(r[ix['username']]); if (u) taken[u] = true; });
  var made = 0;
  rows.forEach(function (r) {
    if (!String(r[ix['email']]).includes('@')) return;
    if (!norm(r[ix['username']])) { r[ix['username']] = usernameFrom(norm(r[ix['email']]), taken); made++; }
    if (!String(r[ix['password']]).trim()) { r[ix['password']] = newPassword(); made++; }
  });
  sh.getRange(2, ix['username'] + 1, rows.length, 1).setValues(rows.map(function (r) { return [r[ix['username']]]; }));
  sh.getRange(2, ix['password'] + 1, rows.length, 1).setValues(rows.map(function (r) { return [r[ix['password']]]; }));
  SpreadsheetApp.flush();
  var msg = sync(false);
  SpreadsheetApp.getUi().alert((made ? 'New logins made. ' : 'Everyone already had a login. ') + msg);
}

function resetSelectedPasswords() {
  var S = studentsSheet(), sh = S.sh, ui = SpreadsheetApp.getUi();
  var range = SpreadsheetApp.getActiveRange();
  if (!range || SpreadsheetApp.getActiveSheet().getName() !== TAB.students) { ui.alert('Select the student rows in the Students tab first.'); return; }
  var first = Math.max(2, range.getRow()), lastRow = range.getLastRow();
  if (lastRow < first) { ui.alert('Select the student rows first.'); return; }
  if (ui.alert('Give ' + (lastRow - first + 1) + ' student(s) a new password? Their old one stops working.', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  for (var r = first; r <= lastRow; r++) {
    if (String(sh.getRange(r, S.ix['email'] + 1).getValue()).includes('@')) sh.getRange(r, S.ix['password'] + 1).setValue(newPassword());
  }
  SpreadsheetApp.flush();
  ui.alert(sync(false));
}

function resendAllPasswords() {
  var p = PropertiesService.getScriptProperties();
  Object.keys(p.getProperties()).forEach(function (k) { if (k.indexOf('pw:') === 0) p.deleteProperty(k); });
  SpreadsheetApp.getUi().alert(sync(false));
}

/* ============================== reading the tabs ============================== */
function readStudents(S) {
  var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  var last = S.sh.getLastRow(); if (last < 2) return [];
  return S.sh.getRange(2, 1, last - 1, S.width).getValues().map(function (r, i) {
    return {
      row: i + 2, name: String(r[S.ix['name']] || '').trim(), email: norm(r[S.ix['email']]),
      username: norm(r[S.ix['username']]), password: String(r[S.ix['password']] || '').trim(),
      start: isoDate(r[S.ix['start date']], tz), end: isoDate(r[S.ix['end date']], tz),
      note: String(r[S.ix['note']] || '').trim()
    };
  }).filter(function (s) { return s.email.indexOf('@') > 0 && s.username; });
}

function readCodes() {
  var sh = SpreadsheetApp.getActive().getSheetByName(TAB.codes), m = {};
  if (sh) sh.getDataRange().getValues().slice(1).forEach(function (r) {
    var k = norm(r[0]); if (k) m[k] = r[1];
  });
  return m;
}

/** {nameKey: {absences:{date:hours}, leave:[dates]}} and a list of anything it couldn't read. */
function readAttendance(cfg, warn) {
  var ss = cfg.attUrl ? SpreadsheetApp.openByUrl(cfg.attUrl) : SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(cfg.attTab);
  if (!sh) { warn.push('No "' + cfg.attTab + '" tab, so no attendance was sent.'); return {}; }
  var range = sh.getDataRange(), vals = range.getValues(), bgs = range.getBackgrounds(), shown = range.getDisplayValues();
  var tz = ss.getSpreadsheetTimeZone(), codes = readCodes();
  // the header row is the one (among the first 10) with the most dates in it
  var hr = 0, best = -1;
  for (var r = 0; r < Math.min(10, vals.length); r++) {
    var n = vals[r].filter(function (v) { return isoDate(v, tz); }).length;
    if (n > best) { best = n; hr = r; }
  }
  if (best < 1) { warn.push('Couldn\'t find a row of dates in "' + cfg.attTab + '".'); return {}; }
  var head = vals[hr], nameCol = 0;
  for (var c = 0; c < head.length; c++) if (/name/i.test(String(head[c]))) { nameCol = c; break; }
  var dates = head.map(function (v) { return isoDate(v, tz); });
  var out = {}, unknown = {};
  for (r = hr + 1; r < vals.length; r++) {
    var key = norm(vals[r][nameCol]); if (!key) continue;
    var rec = out[key] = { absences: {}, leave: [] };
    for (c = 0; c < head.length; c++) {
      var d = dates[c]; if (!d || c === nameCol) continue;
      if (cfg.shadedIsLeave && isShaded(bgs[r][c])) { rec.leave.push(d); continue; }
      var raw = vals[r][c], txt = norm(shown[r][c]);
      if (txt === '') continue;
      var hours;
      if (codes.hasOwnProperty(txt)) {
        var v = codes[txt]; hours = /^(all|full|whole day|day)$/i.test(String(v).trim()) ? cfg.hoursPerDay : Number(v);
      } else if (typeof raw === 'number' || /^\d+(\.\d+)?$/.test(txt)) {
        var num = Number(raw);
        hours = cfg.numbersMean === 'present' ? cfg.hoursPerDay - num : num;
      } else { unknown[txt] = true; continue; }
      if (hours > 0) rec.absences[d] = Math.min(cfg.hoursPerDay, hours);
    }
  }
  var u = Object.keys(unknown);
  if (u.length) warn.push('Unknown attendance codes (add them to the Codes tab): ' + u.slice(0, 10).join(', '));
  return out;
}

function readScores() {
  var sh = SpreadsheetApp.getActive().getSheetByName(TAB.scores), out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  var vals = sh.getDataRange().getValues(), head = vals[0], maxRow = null, start = 1;
  if (/out of|max|total/i.test(String(vals[1] && vals[1][0]))) { maxRow = vals[1]; start = 2; }
  for (var r = start; r < vals.length; r++) {
    var key = norm(vals[r][0]); if (!key) continue;
    out[key] = [];
    for (var c = 1; c < head.length; c++) {
      var label = String(head[c] || '').trim(), v = vals[r][c];
      if (!label || v === '' || v === null || isNaN(Number(v))) continue;
      out[key].push({ label: label, score: Number(v), max: maxRow && maxRow[c] !== '' ? Number(maxRow[c]) : null });
    }
  }
  return out;
}

function readDaysOff() {
  var sh = SpreadsheetApp.getActive().getSheetByName(TAB.daysOff), tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone(), out = [];
  if (sh) sh.getDataRange().getValues().slice(1).forEach(function (r) {
    var a = isoDate(r[0], tz); if (a) out = out.concat(daysBetween(a, isoDate(r[1], tz) || a));
  });
  return out;
}
function readLeave() {
  var sh = SpreadsheetApp.getActive().getSheetByName(TAB.leave), tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone(), out = {};
  if (sh) sh.getDataRange().getValues().slice(1).forEach(function (r) {
    var k = norm(r[0]), a = isoDate(r[1], tz); if (!k || !a) return;
    out[k] = (out[k] || []).concat(daysBetween(a, isoDate(r[2], tz) || a));
  });
  return out;
}

/* ============================== sync ============================== */
function syncNow() { SpreadsheetApp.getUi().alert(sync(false)); }
function syncQuietly() { sync(true); }

function call(payload) {
  var res = UrlFetchApp.fetch(FN_URL, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true
  });
  var body = {}; try { body = JSON.parse(res.getContentText()); } catch (e) {}
  if (res.getResponseCode() !== 200) throw new Error(body.error || ('The app answered ' + res.getResponseCode()));
  return body;
}
function fingerprint(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
}

/** Sends everything to the app. Returns a one-line summary. */
function sync(quiet) {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('SYNC_KEY');
  if (!key) return 'Not connected yet: use Inspire → Connect to the app.';
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return 'Another sync is running. Try again in a minute.';
  try {
    var cfg = settings(), warn = [];
    var S = studentsSheet(), list = readStudents(S);
    if (!list.length) return 'No students with an email and username yet.';
    var att = readAttendance(cfg, warn), scores = readScores(), leave = readLeave();
    var config = { hoursPerDay: cfg.hoursPerDay, classDays: cfg.classDays, tz: cfg.tz, daysOff: readDaysOff() };
    var missingAtt = [];
    var payload = list.map(function (s) {
      var k = norm(s.name), a = att[k] || { absences: {}, leave: [] };
      if (!att[k] && Object.keys(att).length) missingAtt.push(s.name);
      var p = {
        name: s.name, email: s.email, username: s.username, start: s.start, end: s.end, note: s.note,
        absences: a.absences, leave: a.leave.concat(leave[k] || []), scores: scores[k] || []
      };
      var fp = s.password ? fingerprint(s.username + '\n' + s.password) : '';
      if (fp && props.getProperty('pw:' + s.username) !== fp) { p.password = s.password; p._fp = fp; }
      return p;
    });
    if (missingAtt.length) warn.push('Not found in the attendance tab: ' + missingAtt.slice(0, 8).join(', '));

    var results = {}, failed = [];
    for (var i = 0; i < payload.length; i += BATCH) {
      var chunk = payload.slice(i, i + BATCH);
      var send = chunk.map(function (p) { var c = {}; for (var k in p) if (k !== '_fp') c[k] = p[k]; return c; });
      var body = call({ action: 'sync', secret: key, config: i === 0 ? config : undefined, students: send });
      (body.results || []).forEach(function (r) { results[r.username] = r; });
      chunk.forEach(function (p) {
        var r = results[p.username];
        if (r && r.ok && p._fp) props.setProperty('pw:' + p.username, p._fp);
        if (!r || !r.ok) failed.push(p.name + (r && r.error ? ' (' + r.error + ')' : ''));
      });
    }
    var pr = call({ action: 'prune', secret: key, keep: list.map(function (s) { return s.username; }) });

    // write the results back
    var now = Utilities.formatDate(new Date(), cfg.tz, 'd MMM HH:mm');
    list.forEach(function (s) {
      var r = results[s.username]; if (!r || !r.ok) return;
      var acc = r.access.state === 'active' ? (r.access.until ? 'Full until ' + r.access.until : 'Full')
              : r.access.state === 'grace' ? 'Full (finished) until ' + r.access.until : 'Free (ended ' + r.access.until + ')';
      S.sh.getRange(s.row, S.ix['attendance %'] + 1).setValue(r.attendance === null ? '—' : r.attendance / 100).setNumberFormat('0.0%');
      S.sh.getRange(s.row, S.ix['hours absent / expected'] + 1).setValue(r.absent + ' / ' + r.expected);
      S.sh.getRange(s.row, S.ix['access'] + 1).setValue(r.hasPassword ? acc : 'No password yet');
      S.sh.getRange(s.row, S.ix['last sync'] + 1).setValue(now);
    });
    var msg = 'Synced ' + (list.length - failed.length) + ' student(s).';
    if (pr.removed && pr.removed.length) msg += ' Removed from the app: ' + pr.removed.join(', ') + '.';
    if (failed.length) msg += ' Not synced: ' + failed.join('; ') + '.';
    if (warn.length) msg += '\n\n' + warn.join('\n');
    return msg;
  } catch (e) {
    if (quiet) console.error(e);
    return 'Sync failed: ' + e.message;
  } finally {
    lock.releaseLock();
  }
}
