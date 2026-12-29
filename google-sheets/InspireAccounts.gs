/**
 * Inspire class register — Google Sheets script.
 *
 * Works with the "Inspire Upper-Intermediate 1E — Class register" spreadsheet:
 *   Attendance  students down the side, one column per weekday; each cell = hours absent (0–4, 0.5 = half an hour),
 *               L = leave the school approved (a shaded cell counts as leave too)
 *   Scores      the same students, two columns per Friday: Exam and Writing (out of 100), A = absent;
 *               "School test" in the unit row = a whole-school test Friday (no Friday test, no score)
 *   Students    Name, Email, Password, Start date, End date, Birthday, Note for student, Status, App access, Last sync, Student number
 *   Dashboard   live attendance % per student (formulas, no script needed)
 *   Days off    days with no class for anyone: the date, and the reason (shown to students in the app)
 *   Settings    hours per class day, time zone, link to the scores sheet
 *
 * The Inspire menu:
 *   - makes a password for every student whose email you've added (they sign in to the app with their email)
 *   - sends students, attendance, birthdays and weekly scores to the app (by hand, or every hour by itself)
 *   - hides students who have finished from Attendance and Dashboard
 *   - adds another month of columns to Attendance
 *
 * Install: Extensions → Apps Script → paste this file → Save → reload the sheet → Inspire → Connect to the app.
 * Full steps: ACCOUNTS-SETUP.md in the app's repository.
 */

var FN_URL = 'https://pykflxozwpoifbbcmusc.supabase.co/functions/v1/account';
var BATCH = 8;            // students per request (password hashing is slow on purpose)
var TAB = { attendance: 'Attendance', scores: 'Scores', students: 'Students', dashboard: 'Dashboard', daysOff: 'Days off', settings: 'Settings' };
var COLS = ['Name', 'Email', 'Password', 'Start date', 'End date', 'Birthday', 'Note for student', 'Status', 'App access', 'Last sync', 'Student number'];

/* ============================== menu ============================== */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Inspire')
    .addItem('Create logins for new students', 'createLogins')
    .addItem('Sync to the app now', 'syncNow')
    .addSeparator()
    .addItem('New password for selected student(s)', 'resetSelectedPasswords')
    .addItem('Move finished students to the bottom', 'tidyNow')
    .addItem('Hide finished students', 'hideFinishedNow')
    .addItem('Add another month to Attendance', 'addMonth')
    .addSeparator()
    .addItem('Turn on automatic sync (every hour)', 'autoSyncOn')
    .addItem('Turn off automatic sync', 'autoSyncOff')
    .addItem('Connect to the app (sync key)', 'connect')
    .addItem('Resend every password to the app', 'resendAllPasswords')
    .addToUi();
}

function connect() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Connect to the app', 'Paste the sync key you were given:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var key = r.getResponseText().trim();
  if (key.length < 24) { ui.alert('That key looks too short.'); return; }
  PropertiesService.getScriptProperties().setProperty('SYNC_KEY', key);
  ui.alert('Connected. Next: Inspire → Create logins for new students, then Inspire → Turn on automatic sync.');
}

function autoSyncOn() {
  autoSyncOff(true);
  ScriptApp.newTrigger('syncQuietly').timeBased().everyHours(1).create();
  SpreadsheetApp.getUi().alert('Done. Every hour the sheet sends new attendance, scores and students to the app by itself.');
}
function autoSyncOff(silent) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncQuietly') ScriptApp.deleteTrigger(t);
  });
  if (silent !== true) SpreadsheetApp.getUi().alert('Automatic sync is off.');
}

/* ============================== helpers ============================== */
function norm(s) { return String(s === null || s === undefined ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim(); }
function pad(n) { n = String(n); return n.length < 2 ? '0' + n : n; }
function tzOf(ss) { return (ss || SpreadsheetApp.getActive()).getSpreadsheetTimeZone(); }
/** A cell as yyyy-mm-dd, or null. Takes real dates, 2026-11-03, and Australian 3/11/2026. */
function isoDate(v, tz) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  var s = String(v || '').trim(), m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/))) {
    var y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + pad(m[2]) + '-' + pad(m[1]);
  }
  return null;
}
/** The register's own automatic colours (yellow = to fill in, orange/red = hours missed, blue = L,
 *  teal/grey = day off, purple = today, grey = outside course dates). Google sometimes stores these
 *  in the cells themselves when rows are moved, so they must never be read as the teacher's shading. */
var AUTO_COLOURS = ['#fff1c2', '#fce7c7', '#f8c4cf', '#d7e8ff', '#ddf3ed', '#e2e7ef', '#eceef4', '#eeeaff', '#f0f1f6',
  '#fadde3', '#fceed5', '#ddf4e6', '#e8e6fa', '#e8e5fa'];   // the last five: Scores tab colours
function isAutoColour(bg) { return AUTO_COLOURS.indexOf(String(bg || '').toLowerCase()) >= 0; }
function isShaded(bg) {
  bg = String(bg || '').toLowerCase();
  return !!bg && bg !== '#ffffff' && bg !== 'white' && bg !== '#fff' && !isAutoColour(bg);
}
/** Removes automatic colours that were stored in Attendance and Scores cells, keeping the teacher's own shading. */
function clearStoredAutoColours() {
  var ss = SpreadsheetApp.getActive(), fixed = 0;
  [[TAB.attendance, HEAD_ROWS], [TAB.scores, SCORE_HEAD_ROWS]].forEach(function (p) {
    var sh = ss.getSheetByName(p[0]); if (!sh || sh.getLastRow() <= p[1] || sh.getLastColumn() < 2) return;
    var rg = sh.getRange(p[1] + 1, 2, sh.getLastRow() - p[1], sh.getLastColumn() - 1), bgs = rg.getBackgrounds(), dirty = false;
    var out = bgs.map(function (row) { return row.map(function (b) { if (isAutoColour(b)) { dirty = true; fixed++; return null; } return isShaded(b) ? b : null; }); });
    if (dirty) rg.setBackgrounds(out);
  });
  return fixed;
}
function sha(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ((b + 256) % 256).toString(16); }).map(pad).join('');
}
/** Students sign in with their email; the app still needs a short internal name for each one. */
function usernameFor(email) {
  var base = String(email).split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 20) || 'student';
  return base + '-' + sha(email).slice(0, 4);
}

function settings() {
  var sh = SpreadsheetApp.getActive().getSheetByName(TAB.settings), m = {};
  if (sh) sh.getDataRange().getValues().forEach(function (r) { m[norm(r[0])] = r[1]; });
  var get = function (k, d) { var v = m[norm(k)]; return v === '' || v === undefined || v === null ? d : v; };
  var names = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  var days = String(get('Class days', 'Mon, Tue, Wed, Thu, Fri')).toLowerCase().split(/[^a-z]+/)
    .map(function (s) { return names[s.slice(0, 3)]; }).filter(function (n) { return n !== undefined; });
  return {
    hoursPerDay: Number(get('Hours per class day', 4)) || 4,
    classDays: days.length ? days : [1, 2, 3, 4, 5],
    tz: String(get('Time zone', 'Australia/Sydney')).trim(),
    scoresUrl: String(get('Scores spreadsheet link', '')).trim()
  };
}

function studentsSheet() {
  var sh = SpreadsheetApp.getActive().getSheetByName(TAB.students);
  if (!sh) throw new Error('There is no "' + TAB.students + '" tab.');
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], ix = {};
  head.forEach(function (h, i) { ix[norm(h)] = i; });
  COLS.forEach(function (c) { if (ix[norm(c)] === undefined) throw new Error('The Students tab needs a "' + c + '" column.'); });
  return { sh: sh, ix: ix, width: head.length };
}
function readStudents(S) {
  var tz = tzOf(), last = S.sh.getLastRow(); if (last < 2) return [];
  return S.sh.getRange(2, 1, last - 1, S.width).getValues().map(function (r, i) {
    var email = norm(r[S.ix['email']]), bd = r[S.ix['birthday']];
    return {
      row: i + 2, name: String(r[S.ix['name']] || '').trim(), email: email,
      preferred: S.ix['preferred name'] === undefined ? '' : String(r[S.ix['preferred name']] || '').trim(),
      username: email.indexOf('@') > 0 ? usernameFor(email) : '',
      password: String(r[S.ix['password']] || '').trim(),
      start: isoDate(r[S.ix['start date']], tz), end: isoDate(r[S.ix['end date']], tz),
      birthday: bd instanceof Date ? Utilities.formatDate(bd, tz, 'MM-dd') : null,
      note: String(r[S.ix['note for student']] || '').trim(),
      number: String(r[S.ix['student number']] || '').trim(),
      finished: norm(r[S.ix['status']]) === 'finished'
    };
  });
}

/* ============================== logins ============================== */
var WORDS = ['apple', 'river', 'maple', 'tiger', 'cloud', 'lemon', 'ocean', 'piano', 'sunny', 'eagle',
  'mango', 'pearl', 'olive', 'cedar', 'coral', 'amber', 'bison', 'comet', 'daisy', 'ember', 'fable',
  'grape', 'honey', 'ivory', 'jolly', 'koala', 'lilac', 'melon', 'noble', 'orbit', 'panda', 'quilt',
  'robin', 'salsa', 'tulip', 'vivid', 'waltz', 'zebra', 'berry', 'candy', 'delta', 'flint', 'giant',
  'hazel', 'jewel', 'lotus', 'mocha', 'otter', 'plaza', 'radar', 'stone', 'toast', 'urban', 'velvet',
  'willow', 'bloom', 'spark', 'frost', 'storm', 'brave', 'swift', 'sugar', 'peach', 'cocoa'];
function newPassword() {
  var pick = function () { return WORDS[Math.floor(Math.random() * WORDS.length)]; };
  return pick() + '-' + pick() + '-' + (100 + Math.floor(Math.random() * 900));
}

function createLogins() {
  var S = studentsSheet(), list = readStudents(S), made = 0, col = S.ix['password'] + 1;
  list.forEach(function (s) {
    if (s.email.indexOf('@') > 0 && !s.password) { S.sh.getRange(s.row, col).setValue(newPassword()); made++; }
  });
  SpreadsheetApp.flush();
  var ui = SpreadsheetApp.getUi();
  if (!list.some(function (s) { return s.email.indexOf('@') > 0; })) { ui.alert('Add the students\' emails in the Students tab first.'); return; }
  ui.alert((made ? made + ' new password(s) made. ' : 'Everyone with an email already has a password. ') + sync(false));
}

function resetSelectedPasswords() {
  var S = studentsSheet(), ui = SpreadsheetApp.getUi(), range = SpreadsheetApp.getActiveRange();
  if (!range || SpreadsheetApp.getActiveSheet().getName() !== TAB.students) { ui.alert('Select the student rows in the Students tab first.'); return; }
  var first = Math.max(2, range.getRow()), lastRow = range.getLastRow();
  if (lastRow < first) { ui.alert('Select the student rows first.'); return; }
  if (ui.alert('Give ' + (lastRow - first + 1) + ' student(s) a new password? Their old one stops working.', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  for (var r = first; r <= lastRow; r++) {
    if (String(S.sh.getRange(r, S.ix['email'] + 1).getValue()).indexOf('@') > 0) S.sh.getRange(r, S.ix['password'] + 1).setValue(newPassword());
  }
  SpreadsheetApp.flush();
  ui.alert(sync(false));
}

function resendAllPasswords() {
  var p = PropertiesService.getScriptProperties();
  Object.keys(p.getProperties()).forEach(function (k) { if (k.indexOf('pw:') === 0) p.deleteProperty(k); });
  SpreadsheetApp.getUi().alert(sync(false));
}

/* ============================== attendance ============================== */
/** {nameKey: {absences:{date:hours}, leave:[dates]}} */
function readAttendance(cfg, warn) {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(TAB.attendance);
  if (!sh) { warn.push('No "' + TAB.attendance + '" tab, so no attendance was sent.'); return {}; }
  var range = sh.getDataRange(), vals = range.getValues(), bgs = range.getBackgrounds(), tz = tzOf(ss);
  var hr = 0, best = -1;   // the header row is the one (of the first 5) with the most dates
  for (var r = 0; r < Math.min(5, vals.length); r++) {
    var n = vals[r].filter(function (v) { return isoDate(v, tz); }).length;
    if (n > best) { best = n; hr = r; }
  }
  if (best < 1) { warn.push('Couldn\'t find the row of dates in Attendance.'); return {}; }
  var dates = vals[hr].map(function (v) { return isoDate(v, tz); }), out = {}, bad = {};
  for (r = hr + 1; r < vals.length; r++) {
    var key = norm(vals[r][0]); if (!key) continue;
    var rec = out[key] = { absences: {}, leave: [], marked: '' };
    for (var c = 1; c < dates.length; c++) {
      var d = dates[c], v = vals[r][c]; if (!d) continue;
      if (v !== '' && v !== null && d > rec.marked) rec.marked = d;   // the register is filled in up to here
      // what's typed always wins: L = leave, a number = hours absent (0 = there all day).
      // Only an empty cell the teacher shaded by hand counts as leave.
      if (norm(v) === 'l') { rec.leave.push(d); continue; }
      if (v === '' || v === null) { if (isShaded(bgs[r][c])) rec.leave.push(d); continue; }
      var h = Number(v);
      if (isNaN(h)) { bad[String(v)] = true; continue; }
      if (h > 0) rec.absences[d] = Math.min(cfg.hoursPerDay, h);
    }
  }
  var b = Object.keys(bad);
  if (b.length) warn.push('Attendance cells the app couldn\'t read (use 0–4 or L): ' + b.slice(0, 8).join(', '));
  return out;
}

/** {dates: [yyyy-mm-dd], names: {date: "Good Friday"}} from the Days off tab (date, reason). */
function readDaysOff() {
  var sh = SpreadsheetApp.getActive().getSheetByName(TAB.daysOff), tz = tzOf(), out = { dates: [], names: {} };
  if (sh) sh.getDataRange().getValues().slice(1).forEach(function (r) {
    var d = isoDate(r[0], tz); if (!d) return;
    out.dates.push(d);
    var why = String(r[1] || '').trim(); if (why) out.names[d] = why.slice(0, 60);
  });
  return out;
}

/* ============================== weekly scores ==============================
   Read from the college's test score workbook (the Excel file kept in Drive and linked in Settings).
   Each month has a "Test Scores <Month> <Year>" tab: Student Number, Last name, First Name, then for
   each week W (writing, out of 20) and T (test, usually out of 50) with their percentages; "A" means
   absent. A new upload of the file with the same name is picked up by itself.
   Returns null when nothing needs sending, so the app keeps the scores it already has. */
function driveId(url) { var m = String(url).match(/[-\w]{25,}/); return m ? m[0] : null; }
function driveApi(method, path, body) {
  var o = { method: method, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  return UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/' + path, o);
}
/** The newest file with the linked file's name, so a fresh weekly upload is found without a new link. */
function scoresFile(url) {
  var id = driveId(url); if (!id) throw new Error('The scores link in Settings doesn\'t look like a Google Drive link.');
  var best = DriveApp.getFileById(id), it = DriveApp.getFilesByName(best.getName());
  while (it.hasNext()) { var f = it.next(); if (!f.isTrashed() && f.getLastUpdated() > best.getLastUpdated()) best = f; }
  return best;
}

/** The Scores tab: row 2 = Friday (one date over each Exam/Writing pair), row 3 = unit,
 *  row 4 = Exam / Writing, then one row per student in the same order as Students.
 *  "A" = absent that Friday. Typing "School test" in the unit row marks a whole-school test
 *  Friday: no Friday test that week and no score (the college keeps those results). */
function readScoresTab(sh, warn) {
  var v = sh.getDataRange().getValues(), tz = tzOf(), out = { byNumber: {}, byName: {}, byFirst: {}, stamp: null };
  if (v.length < SCORE_HEAD_ROWS) { warn.push('The Scores tab needs its 4 heading rows, so no scores were sent.'); return null; }
  var cols = [], date = null, unit = '', school = {};
  for (var c = 1; c < v[0].length; c++) {
    var d = isoDate(v[1][c], tz);
    if (d) { date = d; unit = String(v[2][c]).trim(); if (/school/i.test(unit)) school[d] = true; }
    var kind = /exam/i.test(v[3][c]) ? 'exam' : /writ/i.test(v[3][c]) ? 'writing' : null;
    if (date && kind && !school[date]) cols.push({ c: c, kind: kind, date: date, unit: unit });
  }
  if (!cols.length) { warn.push('Couldn\'t find any Friday dates in row 2 of Scores, so no scores were sent (the app keeps the old ones).'); return null; }
  out.school = Object.keys(school).sort();
  for (var r = SCORE_HEAD_ROWS; r < v.length; r++) {
    var name = String(v[r][0]).trim(); if (!name) continue;
    var weeks = {}, order = [];
    var week = function (col) {
      if (!weeks[col.date]) {
        var n = (String(col.unit).match(/\d+/) || [])[0];
        weeks[col.date] = { label: n ? 'Unit ' + n : 'Weekly test', date: col.date };
        if (n) weeks[col.date].unit = n;
        order.push(col.date);
      }
      return weeks[col.date];
    };
    cols.forEach(function (col) {
      var x = v[r][col.c];
      if (norm(x) === 'a') { week(col)[col.kind + 'Absent'] = true; return; }   // away that Friday
      if (x === '' || x === null || isNaN(Number(x))) return;                   // not marked yet
      week(col)[col.kind] = Math.round(Number(x) * 10) / 10;
    });
    out.school.forEach(function (d) { week({ date: d, unit: '' }).school = true; weeks[d].label = 'Whole-school test'; });
    var key = 'row:' + norm(name);
    out.byNumber[key] = order.sort().map(function (d) { return weeks[d]; });
    out.byName[norm(name)] = key;
  }
  return out;
}

function readScores(cfg, warn, force) {
  var tab = SpreadsheetApp.getActive().getSheetByName(TAB.scores);
  if (tab) return readScoresTab(tab, warn);              // the Scores tab in this register comes first
  if (!cfg.scoresUrl) return null;
  var file, tmp = null;
  try { file = scoresFile(cfg.scoresUrl); } catch (e) { warn.push('Couldn\'t open the scores file: ' + e.message); return null; }
  var props = PropertiesService.getScriptProperties(), stamp = file.getId() + '@' + file.getLastUpdated().getTime();
  if (!force && props.getProperty('SCORES_STAMP') === stamp) return null;   // unchanged since the last sync
  try {
    var ss;
    if (file.getMimeType() === MimeType.GOOGLE_SHEETS) ss = SpreadsheetApp.openById(file.getId());
    else {   // an Excel file: read a temporary Google copy, then delete it
      var res = driveApi('post', 'files/' + file.getId() + '/copy', { name: 'Inspire scores (temporary copy)', mimeType: 'application/vnd.google-apps.spreadsheet' });
      if (res.getResponseCode() !== 200) { warn.push('Couldn\'t read the scores file (' + res.getResponseCode() + ').'); return null; }
      tmp = JSON.parse(res.getContentText()).id;
      ss = SpreadsheetApp.openById(tmp);
    }
    var out = parseScoreBook(ss, tzOf(ss));
    if (!Object.keys(out.byNumber).length) { warn.push('Found no scores in the scores file.'); return null; }
    out.stamp = stamp;
    return out;
  } finally {
    if (tmp) driveApi('delete', 'files/' + tmp);
  }
}

/** {byNumber: {id: [weeks]}, byName: {"first last": id}, byFirst: {first: id or null when shared}} */
function parseScoreBook(ss, tz) {
  var out = { byNumber: {}, byName: {}, byFirst: {} };
  ss.getSheets().forEach(function (sh) {
    var v = sh.getDataRange().getValues(), hr = -1;
    for (var r = 0; r < Math.min(15, v.length) && hr < 0; r++) {
      if (v[r].some(function (x) { return /student number/i.test(String(x)); }) && v[r].some(function (x) { return String(x).trim() === 'W1'; })) hr = r;
    }
    if (hr < 0) return;
    var head = v[hr].map(function (x) { return String(x).trim(); });
    var month = (String(sh.getName()).match(/(january|february|march|april|may|june|july|august|september|october|november|december)/i) || [])[1] || '';
    var maxRow = v[hr + 1] || [], lastT = 50;
    var weeks = [];
    for (var k = 1; k <= 6; k++) {
      var c = head.indexOf('W' + k); if (c < 0 || head[c + 1] !== 'T' + k) continue;
      var date = null, unit = '';
      for (var rr = 0; rr < hr; rr++) {
        var lab = String(v[rr][c]).trim().toLowerCase();
        if (lab === 'date:') date = isoDate(v[rr][c + 1], tz);
        if (lab === 'unit:') unit = String(v[rr][c + 1]).trim();
      }
      var maxW = Number(maxRow[c]) || 20, maxT = Number(maxRow[c + 1]) || lastT; lastT = maxT;
      weeks.push({ k: k, c: c, date: date, unit: unit, maxW: maxW, maxT: maxT });
    }
    var num = function (x) { return x === '' || x === null || isNaN(Number(x)) ? null : Number(x); };
    for (r = hr + 2; r < v.length; r++) {
      var id = String(v[r][0]).trim(); if (!/^\d+$/.test(id)) continue;
      var last = String(v[r][1]).trim(), first = String(v[r][2]).trim();
      out.byName[norm(first + ' ' + last)] = id;
      var f1 = norm(first);
      out.byFirst[f1] = out.byFirst.hasOwnProperty(f1) && out.byFirst[f1] !== id ? null : id;
      var list = out.byNumber[id] = out.byNumber[id] || [];
      weeks.forEach(function (w) {
        var W = v[r][w.c], T = v[r][w.c + 1], wp = num(v[r][w.c + 2]), tp = num(v[r][w.c + 3]);
        var writing = wp !== null ? wp : num(W) !== null ? Math.round(num(W) / w.maxW * 1000) / 10 : null;
        var exam = tp !== null ? tp : num(T) !== null ? Math.round(num(T) / w.maxT * 1000) / 10 : null;
        if (writing === null && exam === null) return;      // absent ("A") or not marked yet
        var e = { label: w.unit ? 'Unit ' + w.unit : (month ? month.slice(0, 3) + ' week ' + w.k : 'Week ' + w.k) };
        if (w.date) e.date = w.date;
        if (exam !== null) e.exam = exam;
        if (writing !== null) e.writing = writing;
        list.push(e);
      });
    }
  });
  Object.keys(out.byNumber).forEach(function (id) {
    out.byNumber[id].sort(function (a, b) { return (a.date || '') < (b.date || '') ? -1 : 1; });
  });
  return out;
}
/** Which scores belong to a student in the register: their student number, else their full or first name. */
function scoresFor(scores, s) {
  if (s.number && scores.byNumber[s.number]) return scores.byNumber[s.number];
  var id = scores.byName[norm(s.name)] || scores.byFirst[norm(s.name)];
  return id ? scores.byNumber[id] : null;
}

/* ============================== finished students to the bottom ==============================
   Students who are still studying stay at the top; finished students move below them (crossed out),
   most recent first. A student's Students row and Attendance row always move together, with their
   notes and shaded (leave) cells, so the hours never end up next to someone else's name. */
var HEAD_ROWS = 3;            // Attendance: month, weekday, date. Attendance row = Students row + 2
var SCORE_HEAD_ROWS = 4;      // Scores: month, Friday, unit, Exam/Writing. Scores row = Students row + 3
function cellsOf(range) {
  var f = range.getFormulas(), v = range.getValues();
  return v.map(function (row, r) { return row.map(function (x, c) { return f[r][c] || x; }); });
}
/** Keep only colours the teacher chose: white and the register's automatic colours become "no colour",
 *  so moving rows never stamps the automatic colours into the cells. */
function whiteToNull(bgs) { return bgs.map(function (r) { return r.map(function (b) { return /^#?f{6}$|^white$/i.test(b) || isAutoColour(b) ? null : b; }); }); }

function tidyRows() {
  var ss = SpreadsheetApp.getActive(), S = studentsSheet(), att = ss.getSheetByName(TAB.attendance);
  var n = S.sh.getLastRow() - 1;
  if (n < 2) return false;
  // every tab that follows the Students rows must have a row for every student before anything moves,
  // or the marks would stay put while the names move (and land next to the wrong student)
  var tabs = [[att, HEAD_ROWS], [ss.getSheetByName(TAB.scores), SCORE_HEAD_ROWS]].filter(function (p) { return p[0]; });
  tabs.forEach(function (p) { var need = p[1] + n - p[0].getMaxRows(); if (need > 0) p[0].insertRowsAfter(p[0].getMaxRows(), need); });
  var tz = tzOf(ss), today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var info = S.sh.getRange(2, 1, n, S.width).getValues().map(function (r, i) {
    var end = isoDate(r[S.ix['end date']], tz), name = String(r[S.ix['name']] || '').trim();
    return { i: i, group: !name ? 2 : (end && end < today ? 1 : 0), end: end || '' };
  });
  var order = info.slice().sort(function (a, b) {
    if (a.group !== b.group) return a.group - b.group;
    if (a.group === 1 && a.end !== b.end) return a.end < b.end ? 1 : -1;   // most recently finished first
    return a.i - b.i;
  }).map(function (x) { return x.i; });
  if (order.every(function (x, k) { return x === k; })) return false;
  var perm = function (rows) { return order.map(function (k) { return rows[k]; }); };
  // Students: every column except Status (one formula fills that whole column)
  var status = S.ix['status'];
  [[0, status], [status + 1, S.width]].forEach(function (span) {
    if (span[1] <= span[0]) return;
    var rg = S.sh.getRange(2, span[0] + 1, n, span[1] - span[0]);
    var cells = perm(cellsOf(rg)), notes = perm(rg.getNotes()), bgs = perm(whiteToNull(rg.getBackgrounds()));
    rg.setValues(cells); rg.setNotes(notes); rg.setBackgrounds(bgs);
  });
  // Attendance and Scores: the hours and marks (the names in column A follow the Students tab by themselves)
  tabs.forEach(function (p) {
    if (p[0].getLastColumn() < 2) return;
    var ar = p[0].getRange(p[1] + 1, 2, n, p[0].getLastColumn() - 1);
    var av = perm(cellsOf(ar)), an = perm(ar.getNotes()), ab = perm(whiteToNull(ar.getBackgrounds()));
    ar.setValues(av); ar.setNotes(an); ar.setBackgrounds(ab);
  });
  SpreadsheetApp.flush();
  // rows hidden with "Hide finished students" stay with the students, not with the row numbers
  var dash = ss.getSheetByName(TAB.dashboard);
  var anyHidden = function (sh, top) { if (!sh) return false; for (var r = top; r < top + n; r++) if (sh.isRowHiddenByUser(r)) return true; return false; };
  if (anyHidden(att, HEAD_ROWS + 1) || anyHidden(dash, 2)) applyHidden();
  return true;
}
function tidyNow() {
  SpreadsheetApp.getUi().alert(tidyRows() ? 'Done. Finished students are now at the bottom.' : 'Everything is already in order.');
}

/* hide finished students instead of keeping them at the bottom (menu only) */
function applyHidden() {
  var ss = SpreadsheetApp.getActive(), list = readStudents(studentsSheet()), att = ss.getSheetByName(TAB.attendance), dash = ss.getSheetByName(TAB.dashboard), n = 0;
  list.forEach(function (s) {
    if (!s.name) return;
    if (s.finished) n++;
    [[att, s.row + HEAD_ROWS - 1], [dash, s.row]].forEach(function (p) { if (p[0]) { if (s.finished) p[0].hideRows(p[1]); else p[0].showRows(p[1]); } });
  });
  return n;
}
function hideFinishedNow() {
  var n = applyHidden();
  SpreadsheetApp.getUi().alert(n ? n + ' finished student(s) hidden. Use View → Unhide rows (or this menu again after changing an end date) to bring them back.' : 'No one has finished yet.');
}

/* ============================== adding a month ============================== */
function addMonth() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(TAB.attendance), tz = tzOf(ss);
  var lastCol = sh.getLastColumn(), lastDate = sh.getRange(HEAD_ROWS, lastCol).getValue();
  if (!(lastDate instanceof Date)) { SpreadsheetApp.getUi().alert('The last column of row ' + HEAD_ROWS + ' should be a date.'); return; }
  var y = lastDate.getFullYear(), m = lastDate.getMonth() + 1, cfg = settings(), days = [];
  for (var d = new Date(y, m, 1); d.getMonth() === ((m) % 12); d.setDate(d.getDate() + 1)) {
    if (cfg.classDays.indexOf(d.getDay()) >= 0) days.push(new Date(d));
  }
  if (!days.length) return;
  sh.insertColumnsAfter(lastCol, days.length);
  var first = lastCol + 1, rows = sh.getMaxRows();
  sh.getRange(1, lastCol, rows, 1).copyFormatToRange(sh, first, first + days.length - 1, 1, rows);
  if (rows > HEAD_ROWS) sh.getRange(HEAD_ROWS + 1, first, rows - HEAD_ROWS, days.length).setBackground(null);   // not a student's leave shading
  sh.getRange(HEAD_ROWS, first, 1, days.length).setValues([days]);
  sh.getRange(2, first, 1, days.length).setFormulas([days.map(function (d, k) { return '=TEXT(' + sh.getRange(HEAD_ROWS, first + k).getA1Notation() + ',"ddd")'; })]);
  sh.getRange(1, first, 1, days.length).merge().setValue(Utilities.formatDate(days[0], tz, 'MMMM yyyy'));
  sh.getRange(1, first, rows, 1).setBorder(null, true, null, null, null, null, '#8A72E8', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sh.setColumnWidths(first, days.length, 48);
  // stretch the colours and the 0–4 check over the new columns
  var full = function (r) { return r.getSheet().getName() === TAB.attendance && r.getLastColumn() === lastCol; };
  sh.setConditionalFormatRules(sh.getConditionalFormatRules().map(function (rule) {
    return rule.copy().setRanges(rule.getRanges().map(function (r) {
      return full(r) ? sh.getRange(r.getRow(), r.getColumn(), r.getNumRows(), first + days.length - r.getColumn()) : r;
    })).build();
  }));
  var dv = sh.getRange(HEAD_ROWS + 1, lastCol).getDataValidation();
  if (dv) sh.getRange(HEAD_ROWS + 1, first, rows - HEAD_ROWS, days.length).setDataValidation(dv);
  addScoreWeeks(days.filter(function (d) { return d.getDay() === 5; }), tz);
  SpreadsheetApp.getUi().alert(Utilities.formatDate(days[0], tz, 'MMMM yyyy') + ' added (' + days.length + ' class days) to Attendance and Scores.');
}

function addScoreWeeks(fridays, tz) {
  var sh = SpreadsheetApp.getActive().getSheetByName(TAB.scores); if (!sh || !fridays.length) return;
  var lastCol = sh.getLastColumn(), rows = sh.getMaxRows(), first = lastCol + 1, n = fridays.length * 2;
  sh.insertColumnsAfter(lastCol, n);
  sh.getRange(1, lastCol - 1, rows, 2).copyFormatToRange(sh, first, first + n - 1, 1, rows);
  fridays.forEach(function (f, i) {
    var c = first + 2 * i;
    sh.getRange(2, c, 1, 2).merge().setValue(f);
    sh.getRange(3, c, 1, 2).merge();
    sh.getRange(4, c, 1, 2).setValues([['Exam', 'Writing']]);
  });
  sh.getRange(1, first, 1, n).merge().setValue(Utilities.formatDate(fridays[0], tz, 'MMMM yyyy'));
  sh.setColumnWidths(first, n, 56);
  var full = function (r) { return r.getLastColumn() === lastCol; };
  sh.setConditionalFormatRules(sh.getConditionalFormatRules().map(function (rule) {
    return rule.copy().setRanges(rule.getRanges().map(function (r) {
      return full(r) ? sh.getRange(r.getRow(), r.getColumn(), r.getNumRows(), first + n - r.getColumn()) : r;
    })).build();
  }));
  var dv = sh.getRange(SCORE_HEAD_ROWS + 1, lastCol).getDataValidation();
  if (dv) sh.getRange(SCORE_HEAD_ROWS + 1, first, rows - SCORE_HEAD_ROWS, n).setDataValidation(dv);
}

/* ============================== sync ============================== */
function syncNow() { SpreadsheetApp.getUi().alert(sync(false, true)); }
function syncQuietly() { sync(true); }

function call(payload) {
  var res = UrlFetchApp.fetch(FN_URL, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true
  });
  var body = {}; try { body = JSON.parse(res.getContentText()); } catch (e) {}
  if (res.getResponseCode() !== 200) throw new Error(body.error || ('The app answered ' + res.getResponseCode()));
  return body;
}

/** Copies ideas students sent from the app into the Ideas tab (newest at the bottom).
 *  Only new ones are added, so the teacher can write in the Reply/notes column freely. */
function copyIdeas(key, tz) {
  var props = PropertiesService.getScriptProperties(), after = Number(props.getProperty('IDEAS_LAST') || 0);
  var body = call({ action: 'ideas', secret: key, after: after });
  var list = body.ideas || [];
  if (!list.length) return 0;
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('Ideas');
  if (!sh) {
    sh = ss.insertSheet('Ideas');
    sh.getRange(1, 1, 1, 4).setValues([['Sent', 'Student', 'Idea', 'Your notes']]).setFontWeight('bold').setBackground('#EEEAFF');
    sh.setFrozenRows(1);
    sh.setColumnWidth(1, 130); sh.setColumnWidth(2, 200); sh.setColumnWidth(3, 460); sh.setColumnWidth(4, 260);
    sh.getRange('C:C').setWrap(true);
  }
  var rows = list.map(function (x) {
    var plain = function (v) { v = String(v || ''); return /^[=+\-@]/.test(v) ? "'" + v : v; };   // never run a student's text as a formula
    return [Utilities.formatDate(new Date(x.created_at), tz, 'd MMM yyyy HH:mm'), plain(x.name || x.username), plain(x.text), ''];
  });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 4).setValues(rows);
  props.setProperty('IDEAS_LAST', String(list[list.length - 1].id));
  return rows.length;
}


/** The Homework tab: students down the side, the last six weeks of homework days across the top
 *  (newest first). Filled in by the app; nothing to type here. Rebuilt on every sync. */
/* one square of the Homework tab: its text, the note you see when you point at it, and its colour */
function homeworkCell(h, tz) {
  var KIND = { vocab: 'Vocabulary', reading: 'Reading', grammar1: 'Grammar 1', grammar2: 'Grammar 2' };
  var pc = h.total ? Math.round(h.correct / h.total * 100) : null, parts = h.partsSet && !h.old;
  var fast = h.seconds && h.points && h.seconds < h.points * 5;
  var text = (fast ? '⚡ ' : '') + (pc === null ? '–' : pc + '%') + (h.soFar ? ' so far' : '') + (h.late ? ' late' : '') + (parts ? ' · ' + h.partsDone + '/' + h.partsSet : '');
  var note = [(pc === null ? 'No score yet: the first part is not sent' : h.correct + ' of ' + h.total + ' right on the first try' + (h.soFar ? ' (first half of the reading)' : ''))];
  if (parts) note.push(h.partsDone + ' of ' + h.partsSet + ' parts sent');
  note.push('Unit ' + h.unit + ' ' + (KIND[h.kind] || ''));
  note.push((parts ? 'Last sent ' : 'Sent ') + Utilities.formatDate(new Date(h.at), tz, 'EEE d MMM, h:mm a') + (h.late ? ' (late)' : ''));
  if (h.seconds) note.push('Took ' + Math.max(1, Math.round(h.seconds / 60)) + ' min');
  if (fast) note.push('⚡ Very fast for ' + h.points + ' questions');
  return { text: text, note: note.join('\n'), colour: pc === null ? '#FFFFFF' : pc >= 80 ? '#E3F6EC' : pc >= 65 ? '#E8EDFF' : '#FFF4D6' };
}
function copyHomework(key, tz, students) {
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var d0 = new Date(today + 'T12:00:00Z'), dow = d0.getUTCDay();
  var monday = new Date(d0.getTime() - ((dow + 6) % 7) * 864e5);
  var days = [], KIND = ['', 'Vocabulary', 'Reading', 'Grammar 1', 'Grammar 2'];
  for (var w = 0; w < 6; w++) for (var k = 3; k >= 0; k--) {
    var dt = new Date(monday.getTime() + (k - 7 * w) * 864e5), iso = Utilities.formatDate(dt, 'UTC', 'yyyy-MM-dd');
    if (iso <= today) days.push({ iso: iso, label: Utilities.formatDate(dt, 'UTC', 'EEE d MMM') + '\n' + KIND[k + 1] });
  }
  if (!days.length) return 0;
  var body = call({ action: 'homework', v: 2, secret: key, after: days[days.length - 1].iso });
  var by = {};
  (body.homework || []).forEach(function (h) { by[h.username + '|' + h.day] = h; });
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('Homework');
  if (!sh) sh = ss.insertSheet('Homework');
  sh.clear(); sh.clearNotes();
  var month = today.slice(0, 7);
  var head = ['Student', 'Done this month'].concat(days.map(function (d) { return d.label; }));
  var vals = [head], notes = [head.map(function () { return ''; })], bgs = [head.map(function () { return '#EEEAFF'; })], fonts = [head.map(function () { return '#1B2438'; })];
  notes[0][0] = 'Filled in by the app each time you sync. 90% = their first try at the main part. 2/3 = two of the three parts are sent. ' +
    '"so far" = half of the reading is still to do. "late" = something was sent after the next class started; it still counts. ' +
    '⚡ = finished very fast (check they really did it). Empty = not done yet. Hover over a score for details.';
  students.forEach(function (s) {
    var row = [s.name, 0], nrow = ['', ''], brow = ['#FFFFFF', '#FFFFFF'], frow = ['#1B2438', '#1B2438'];
    days.forEach(function (d) {
      var h = by[s.username + '|' + d.iso];
      if (!h) { row.push(''); nrow.push(''); brow.push('#FFFFFF'); frow.push('#1B2438'); return; }
      var c = homeworkCell(h, tz);
      row.push(c.text); nrow.push(c.note); brow.push(c.colour); frow.push(h.late ? '#7A7F8E' : '#1B2438');
      if (d.iso.slice(0, 7) === month && !(h.partsDone < h.partsSet)) row[1]++;   /* a day counts when every part is sent */
    });
    vals.push(row); notes.push(nrow); bgs.push(brow); fonts.push(frow);
  });
  var r = sh.getRange(1, 1, vals.length, head.length);
  r.setValues(vals).setNotes(notes).setBackgrounds(bgs).setFontColors(fonts).setVerticalAlignment('middle');
  sh.getRange(2, 3, Math.max(1, vals.length - 1), head.length - 2).setHorizontalAlignment('center');
  sh.getRange(1, 1, 1, head.length).setFontWeight('bold').setWrap(true).setHorizontalAlignment('center');
  sh.setFrozenRows(1); sh.setFrozenColumns(2);
  sh.setColumnWidth(1, 190); sh.setColumnWidth(2, 110);
  for (var c = 3; c <= head.length; c++) sh.setColumnWidth(c, 124);
  sh.setRowHeight(1, 46);
  return (body.homework || []).filter(function (h) { return h.day === today; }).length;
}


/** The Messages tab: To ("All" or a student's name), Message and Days (how long it stays in the app).
 *  Each sync sends the whole tab, so what is in the tab is what students see: change a message by editing it,
 *  remove it by deleting its row. Sent and Seen are filled in by the app. Returns a short note for the sync summary. */
var MSG_HEAD = ['To', 'Message', 'Days', 'Sent', 'Seen', 'id (leave this)'];
var MSG_DAY_CHOICES = ['1', '2', '3', '5', '7', '14', '30'];
function messagesSheet(students) {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('Messages');
  if (!sh) {
    sh = ss.insertSheet('Messages');
    sh.getRange(1, 1, 1, 6).setValues([MSG_HEAD]).setFontWeight('bold').setBackground('#E7F2FC');
    sh.setFrozenRows(1);
    sh.setColumnWidth(1, 190); sh.setColumnWidth(2, 460); sh.setColumnWidth(3, 70); sh.setColumnWidth(4, 260); sh.setColumnWidth(5, 170); sh.setColumnWidth(6, 90);
    sh.getRange('B:B').setWrap(true);
    sh.hideColumns(6);
  } else if (String(sh.getRange(1, 3).getValue()).trim() !== 'Days') {
    /* a tab made before the Days column: add it, and keep the old messages at 14 days */
    sh.insertColumnBefore(3);
    sh.getRange(1, 3).setValue('Days').setFontWeight('bold').setBackground('#E7F2FC');
    sh.setColumnWidth(3, 70); sh.setColumnWidth(4, 260);
    var n = sh.getLastRow() - 1;
    if (n > 0) {
      var old = sh.getRange(2, 2, n, 1).getValues();
      sh.getRange(2, 3, n, 1).setValues(old.map(function (r) { return [String(r[0] || '').trim() ? 14 : '']; }));
    }
  }
  sh.getRange('A1').setNote('Choose All for the whole class, or one student\'s name. Write the message in column B, ' +
    'choose in column C how many days it stays in the app (empty = 14), then use Inspire → Sync to the app now. ' +
    'Students see it at the top of the app\'s Home page and in My account → Me (and as a phone notification if they turned notifications on). ' +
    'To change a message, edit it and sync. To remove it from the app early, delete the row and sync.');
  sh.getRange('C1').setNote('How many days the message stays in the app, counted from when it was first sent. Empty = 14 days. Students don\'t see this number.');
  var names = ['All'].concat(students.map(function (s) { return s.name; }).filter(String));
  var rows = Math.max(sh.getMaxRows() - 1, 1);
  sh.getRange(2, 1, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(names, true).setAllowInvalid(true).build());
  sh.getRange(2, 3, rows, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(MSG_DAY_CHOICES, true).setAllowInvalid(true).build())
    .setHorizontalAlignment('center');
  return sh;
}
function syncMessagesTab(key, tz, students, warn) {
  var sh = messagesSheet(students), last = sh.getLastRow();
  var rows = last >= 2 ? sh.getRange(2, 1, last - 1, 6).getValues() : [];
  var byName = {}; students.forEach(function (s) { if (s.username) byName[norm(s.name)] = s.username; });
  var list = [], unknown = [], idsChanged = false;
  rows.forEach(function (r, i) {
    var to = String(r[0] || '').trim(), text = String(r[1] || '').trim();
    if (!text) return;
    if (!r[5]) { r[5] = Utilities.getUuid().slice(0, 18); idsChanged = true; }
    var days = Math.round(Number(r[2])); if (!(days >= 1 && days <= 30)) days = 14;
    var user = norm(to) === 'all' || !to ? 'all' : byName[norm(to)];
    if (!user) { unknown.push(to); r[3] = 'Not sent: no student called "' + to + '"'; return; }
    list.push({ ref: String(r[5]), to: user, text: text, days: days, row: i });
  });
  if (idsChanged) sh.getRange(2, 6, rows.length, 1).setValues(rows.map(function (r) { return [r[5]]; }));
  var body = call({ action: 'messages', secret: key, messages: list.map(function (m) { return { ref: m.ref, to: m.to, text: m.text, days: m.days }; }) });
  var st = body.messages || {}, out = rows.map(function (r) { return [r[3], r[4]]; }), fmt = function (d) { return Utilities.formatDate(new Date(d), tz, 'EEE d MMM, h:mm a'); };
  var now = Date.now();
  list.forEach(function (m) {
    var x = st[m.ref]; if (!x) return;
    var until = x.until ? new Date(x.until) : null;
    out[m.row][0] = 'Sent ' + fmt(x.at) + (until ? (until.getTime() > now ? ' · in the app until ' + Utilities.formatDate(until, tz, 'EEE d MMM') : ' · no longer in the app') : '');
    out[m.row][1] = x.to === 'all' ? ('Seen by ' + x.seenBy + ' of ' + x.of) : (x.seen ? 'Seen ' + fmt(x.seen) : 'Not seen yet');
  });
  if (rows.length) sh.getRange(2, 4, rows.length, 2).setValues(out);
  if (unknown.length) warn.push('Messages tab: no student called ' + unknown.join(', ') + '. Choose a name from the list in column A.');
  return list.length ? list.length + ' message(s) in the app.' : '';
}


/** The optional This week tab. Leave Unit empty and the app works it out (one unit a week from the last
 *  Friday test); type a unit only when the class is on a different one. A note shows on the app's Home page. */
function readWeekTab(tz) {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('This week'), out = { units: {}, notes: {} };
  if (!sh) {
    sh = ss.insertSheet('This week');
    sh.getRange(1, 1, 1, 3).setValues([['Week starting (Monday)', 'Unit (leave empty = automatic)', 'Note for students (optional)']])
      .setFontWeight('bold').setBackground('#E7F2FC').setWrap(true);
    sh.setFrozenRows(1); sh.setColumnWidth(1, 170); sh.setColumnWidth(2, 150); sh.setColumnWidth(3, 460); sh.setRowHeight(1, 40);
    var d = new Date(), dow = d.getDay(), mon = new Date(d.getTime() - ((dow + 6) % 7) * 864e5), rows = [];
    for (var i = 0; i < 8; i++) rows.push([new Date(mon.getTime() + i * 7 * 864e5), '', '']);
    sh.getRange(2, 1, rows.length, 3).setValues(rows);
    sh.getRange(2, 1, 60, 1).setNumberFormat('ddd d mmm yyyy');
    sh.getRange('C:C').setWrap(true);
    sh.getRange('A1').setNote('You don\'t have to fill this in. The app shows each week\'s unit, vocabulary, reading, grammar and Friday test by itself. ' +
      'Type a unit (1 to 10) only if the class is on a different unit that week, and add a note if you want to tell the class something about the week.');
  }
  sh.getDataRange().getValues().slice(1).forEach(function (r) {
    var day = isoDate(r[0], tz); if (!day) return;
    var u = Number(r[1]); if (u >= 1 && u <= 10) out.units[day] = u;
    var note = String(r[2] || '').trim(); if (note) out.notes[day] = /^[=+\-@]/.test(note) ? note.slice(1) : note;
  });
  return out;
}


/** Students' "I'll be away" notes, added to the Away tab (made the first time one arrives). */
function copyAways(key, tz) {
  var props = PropertiesService.getScriptProperties(), after = Number(props.getProperty('AWAY_LAST') || 0);
  var body = call({ action: 'aways', secret: key, after: after });
  var list = body.away || [];
  if (!list.length) return 0;
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('Away');
  if (!sh) {
    sh = ss.insertSheet('Away');
    sh.getRange(1, 1, 1, 6).setValues([['Sent', 'Student', 'From', 'To', 'Why', 'Your notes']]).setFontWeight('bold').setBackground('#E7F2FC');
    sh.setFrozenRows(1);
    sh.setColumnWidth(1, 130); sh.setColumnWidth(2, 190); sh.setColumnWidth(3, 120); sh.setColumnWidth(4, 120); sh.setColumnWidth(5, 320); sh.setColumnWidth(6, 240);
    sh.getRange('E:E').setWrap(true);
    sh.getRange('A1').setNote('Students tell you here, from the app, when they will miss class. This doesn\'t change their attendance: mark approved leave in the Attendance tab as usual.');
  }
  var plain = function (v) { v = String(v || ''); return /^[=+\-@]/.test(v) ? "'" + v : v; };
  var day = function (d) { return Utilities.formatDate(new Date(d + 'T12:00:00Z'), 'UTC', 'EEE d MMM yyyy'); };
  var rows = list.map(function (x) {
    return [Utilities.formatDate(new Date(x.created_at), tz, 'd MMM yyyy HH:mm'), plain(x.name || x.username), day(x.day_from), day(x.day_to), plain(x.reason), ''];
  });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 6).setValues(rows);
  props.setProperty('AWAY_LAST', String(list[list.length - 1].id));
  return rows.length;
}

/** Sends everything to the app. Returns a one-line summary. */
function sync(quiet, forceScores) {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('SYNC_KEY');
  if (!key) return 'Not connected yet: use Inspire → Connect to the app.';
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return 'Another sync is running. Try again in a minute.';
  try {
    tidyRows();
    clearStoredAutoColours();
    var cfg = settings(), warn = [], S = studentsSheet(), all = readStudents(S);
    var list = all.filter(function (s) { return s.username && s.password; });
    if (!list.length) return 'No students with an email and password yet.';
    var att = readAttendance(cfg, warn), scores = readScores(cfg, warn, forceScores || !quiet);
    var noScores = [];
    var off = readDaysOff();
    var wk = { units: {}, notes: {} };
    try { wk = readWeekTab(cfg.tz); } catch (e) { warn.push('Couldn\'t read the This week tab: ' + e.message); }
    var config = { hoursPerDay: cfg.hoursPerDay, classDays: cfg.classDays, tz: cfg.tz, daysOff: off.dates, holidayNames: off.names, weekUnits: wk.units, weekNotes: wk.notes };
    var payload = list.map(function (s) {
      var k = norm(s.name), a = att[k] || { absences: {}, leave: [] };
      var p = { name: s.name, preferred: s.preferred, email: s.email, username: s.username, start: s.start, end: s.end, birthday: s.birthday,
                note: s.note, absences: a.absences, leave: a.leave, marked: a.marked || null };
      if (scores) {
        var mine = scoresFor(scores, s);
        // a whole-school test only belongs to students who were studying that Friday
        if (mine) p.scores = mine.filter(function (w) { return !w.school || ((!s.start || w.date >= s.start) && (!s.end || w.date <= s.end)); });
        else noScores.push(s.name);
      }
      if (String(s.password).length < 6) warn.push(s.name + '\'s password is too short (6 letters or more), so they can\'t sign in.');
      var fp = sha(s.username + '\n' + s.password);
      if (props.getProperty('pw:' + s.username) !== fp) { p.password = s.password; p._fp = fp; }
      return p;
    });
    var seenName = {}, twice = [];
    all.forEach(function (s) { var k = norm(s.name); if (!k) return; if (seenName[k]) twice.push(s.name); seenName[k] = true; });
    if (twice.length) warn.push('Two students have the same name (' + twice.join(', ') + '). Add a middle name or initial so their attendance and scores don\'t get mixed up.');
    if (!list.every(function (s) { return s.start; })) warn.push('Some students have no Start date, so their attendance can\'t be worked out yet.');

    var results = {}, failed = [], noPw = [];
    for (var i = 0; i < payload.length; i += BATCH) {
      var chunk = payload.slice(i, i + BATCH);
      var send = chunk.map(function (p) { var c = {}; for (var k in p) if (k !== '_fp') c[k] = p[k]; return c; });
      var body = call({ action: 'sync', secret: key, config: i === 0 ? config : undefined, students: send });
      (body.results || []).forEach(function (r) { results[r.username] = r; });
      chunk.forEach(function (p) {
        var r = results[p.username];
        if (r && r.ok && p._fp && r.hasPassword) props.setProperty('pw:' + p.username, p._fp);
        // the app has no password for them (e.g. they were removed and added back): send it again next time
        if (r && r.ok && r.hasPassword === false) { props.deleteProperty('pw:' + p.username); noPw.push(p.name); }
        if (!r || !r.ok) failed.push(p.name + (r && r.error ? ' (' + r.error + ')' : ''));
      });
    }
    var ideas = 0;
    try { ideas = copyIdeas(key, cfg.tz); } catch (e) { warn.push('Couldn\'t fetch students\' ideas: ' + e.message); }
    try { copyHomework(key, cfg.tz, list.filter(function (s) { return !s.finished; })); } catch (e) { warn.push('Couldn\'t fetch homework: ' + e.message); }
    var aways = 0;
    try { aways = copyAways(key, cfg.tz); } catch (e) { warn.push('Couldn\'t fetch away notes: ' + e.message); }
    var msgNote = '';
    try { msgNote = syncMessagesTab(key, cfg.tz, list.filter(function (s) { return !s.finished; }), warn); } catch (e) { warn.push('Couldn\'t send messages: ' + e.message); }
    if (noPw.length) warn.push('No password in the app yet for: ' + noPw.join(', ') + '. Sync again; if it stays, check their password.');
    var pr = call({ action: 'prune', secret: key, keep: list.map(function (s) { return s.username; }) });
    if (scores && scores.stamp && !failed.length) props.setProperty('SCORES_STAMP', scores.stamp);
    if (noScores.length) warn.push('No scores found for: ' + noScores.join(', ') + '. Add their Student number in the Students tab.');

    var now = Utilities.formatDate(new Date(), cfg.tz, 'd MMM HH:mm');
    list.forEach(function (s) {
      var r = results[s.username]; if (!r || !r.ok) return;
      var a = r.access, fmt = function (d) { return Utilities.formatDate(new Date(d + 'T12:00:00Z'), cfg.tz, 'd MMM yyyy'); };
      var txt = a.state === 'active' ? 'Full access' : a.state === 'grace' ? 'Full access until ' + fmt(a.until) : 'Free version since ' + fmt(a.until);
      S.sh.getRange(s.row, S.ix['app access'] + 1).setValue(txt);
      S.sh.getRange(s.row, S.ix['last sync'] + 1).setValue(now);
    });
    var msg = 'Synced ' + (list.length - failed.length) + ' student(s) to the app.';
    if (ideas) msg += ' ' + ideas + ' new idea(s) from students: see the Ideas tab.';
    if (msgNote) msg += ' ' + msgNote;
    if (aways) msg += ' ' + aways + ' new away note(s) from students: see the Away tab.';
    if (pr.removed && pr.removed.length) msg += ' Removed from the app: ' + pr.removed.length + '.';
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
