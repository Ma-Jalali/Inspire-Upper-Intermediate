/**
 * Inspire class register — Google Sheets script.
 *
 * Works with the "Inspire Upper-Intermediate 1E — Class register" spreadsheet:
 *   Attendance  students down the side, one column per weekday; each cell = hours absent (0–4, 0.5 = half an hour),
 *               L = leave the school approved (a shaded cell counts as leave too)
 *   Students    Name, Email, Password, Start date, End date, Birthday, Note for student, Status, App access, Last sync
 *   Dashboard   live attendance % per student (formulas, no script needed)
 *   Days off    days with no class for anyone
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
var TAB = { attendance: 'Attendance', students: 'Students', dashboard: 'Dashboard', daysOff: 'Days off', settings: 'Settings' };
var COLS = ['Name', 'Email', 'Password', 'Start date', 'End date', 'Birthday', 'Note for student', 'Status', 'App access', 'Last sync'];

/* ============================== menu ============================== */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Inspire')
    .addItem('Create logins for new students', 'createLogins')
    .addItem('Sync to the app now', 'syncNow')
    .addSeparator()
    .addItem('New password for selected student(s)', 'resetSelectedPasswords')
    .addItem('Hide students who have finished', 'hideFinishedNow')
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
  if ((m = s.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})$/))) {
    var y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + pad(m[2]) + '-' + pad(m[1]);
  }
  return null;
}
function isShaded(bg) {
  bg = String(bg || '').toLowerCase();
  return bg && bg !== '#ffffff' && bg !== 'white' && bg !== '#fff';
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
      username: email.indexOf('@') > 0 ? usernameFor(email) : '',
      password: String(r[S.ix['password']] || '').trim(),
      start: isoDate(r[S.ix['start date']], tz), end: isoDate(r[S.ix['end date']], tz),
      birthday: bd instanceof Date ? Utilities.formatDate(bd, tz, 'MM-dd') : null,
      note: String(r[S.ix['note for student']] || '').trim(),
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
    var rec = out[key] = { absences: {}, leave: [] };
    for (var c = 1; c < dates.length; c++) {
      var d = dates[c], v = vals[r][c]; if (!d) continue;
      if (norm(v) === 'l' || isShaded(bgs[r][c])) { rec.leave.push(d); continue; }
      if (v === '' || v === null) continue;
      var h = Number(v);
      if (isNaN(h)) { bad[String(v)] = true; continue; }
      if (h > 0) rec.absences[d] = Math.min(cfg.hoursPerDay, h);
    }
  }
  var b = Object.keys(bad);
  if (b.length) warn.push('Attendance cells the app couldn\'t read (use 0–4 or L): ' + b.slice(0, 8).join(', '));
  return out;
}

function readDaysOff() {
  var sh = SpreadsheetApp.getActive().getSheetByName(TAB.daysOff), tz = tzOf(), out = [];
  if (sh) sh.getDataRange().getValues().slice(1).forEach(function (r) { var d = isoDate(r[0], tz); if (d) out.push(d); });
  return out;
}

/* ============================== weekly scores ==============================
   Read from the scores spreadsheet linked in Settings. Each week has a Writing and an Exam score
   out of 100. It understands headers like "Week 3 Writing" / "Week 3 Exam", or a week (or date)
   on one header row with "Writing" / "Exam" under it. Returns null when there is no link, so the
   app keeps the scores it already has. */
function readScores(cfg, warn) {
  if (!cfg.scoresUrl) return null;
  var ss;
  try { ss = SpreadsheetApp.openByUrl(cfg.scoresUrl); } catch (e) { warn.push('Couldn\'t open the scores sheet: ' + e.message); return null; }
  var tz = tzOf(ss), vals = ss.getSheets()[0].getDataRange().getDisplayValues(), raw = ss.getSheets()[0].getDataRange().getValues();
  var hr = -1;
  for (var r = 0; r < Math.min(10, vals.length) && hr < 0; r++) if (vals[r].some(function (v) { return /name|student/i.test(v); })) hr = r;
  if (hr < 0) { warn.push('Couldn\'t find a "Name" column in the scores sheet.'); return null; }
  var nameCol = vals[hr].findIndex(function (v) { return /name|student/i.test(v); });
  var cols = [], carry = '';
  for (var c = 0; c < vals[hr].length; c++) {
    if (c === nameCol) continue;
    var h = vals[hr][c], above = hr > 0 ? vals[hr - 1][c] : '';
    if (above) carry = above;                       // a merged week label above spans several columns
    var kind = /writ/i.test(h) ? 'writing' : /exam|test|written|listen|read/i.test(h) ? 'exam' : null;
    if (!kind) continue;
    var label = String(h).replace(/writing|written exam|written|exam|test|score|%|\(.*?\)/ig, '').replace(/[-–:|]+$/, '').trim() || carry;
    var date = hr > 0 ? isoDate(raw[hr - 1][c], tz) : null;
    cols.push({ c: c, kind: kind, label: label || ('Column ' + (c + 1)), date: date });
  }
  var out = {};
  for (r = hr + 1; r < vals.length; r++) {
    var key = norm(vals[r][nameCol]); if (!key) continue;
    var weeks = {}, order = [];
    cols.forEach(function (col) {
      var v = raw[r][col.c]; if (v === '' || v === null || isNaN(Number(v))) return;
      var n = Number(v); if (n > 0 && n <= 1 && /%/.test(vals[r][col.c])) n = Math.round(n * 1000) / 10;
      if (!weeks[col.label]) { weeks[col.label] = { label: col.label }; order.push(col.label); }
      weeks[col.label][col.kind] = n;
      if (col.date) weeks[col.label].date = col.date;
    });
    out[key] = order.map(function (l) { return weeks[l]; });
  }
  return out;
}

/* ============================== hiding finished students ============================== */
function hideFinished(list) {
  var ss = SpreadsheetApp.getActive(), att = ss.getSheetByName(TAB.attendance), dash = ss.getSheetByName(TAB.dashboard);
  list.forEach(function (s) {
    if (!s.name) return;
    // Attendance row = Students row + 1 (two header rows); Dashboard row = Students row
    [[att, s.row + 1], [dash, s.row]].forEach(function (p) {
      if (!p[0]) return;
      if (s.finished) p[0].hideRows(p[1]); else p[0].showRows(p[1]);
    });
  });
}
function hideFinishedNow() {
  var list = readStudents(studentsSheet());
  hideFinished(list);
  var n = list.filter(function (s) { return s.finished; }).length;
  SpreadsheetApp.getUi().alert(n ? n + ' finished student(s) hidden from Attendance and Dashboard. They stay in Students.' : 'No one has finished yet.');
}

/* ============================== adding a month ============================== */
function addMonth() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(TAB.attendance), tz = tzOf(ss);
  var lastCol = sh.getLastColumn(), lastDate = sh.getRange(2, lastCol).getValue();
  if (!(lastDate instanceof Date)) { SpreadsheetApp.getUi().alert('The last column of row 2 should be a date.'); return; }
  var y = lastDate.getFullYear(), m = lastDate.getMonth() + 1, cfg = settings(), days = [];
  for (var d = new Date(y, m, 1); d.getMonth() === ((m) % 12); d.setDate(d.getDate() + 1)) {
    if (cfg.classDays.indexOf(d.getDay()) >= 0) days.push(new Date(d));
  }
  if (!days.length) return;
  sh.insertColumnsAfter(lastCol, days.length);
  var first = lastCol + 1, rows = sh.getMaxRows();
  sh.getRange(1, lastCol, rows, 1).copyFormatToRange(sh, first, first + days.length - 1, 1, rows);
  sh.getRange(2, first, 1, days.length).setValues([days]);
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
  var dv = sh.getRange(3, lastCol).getDataValidation();
  if (dv) sh.getRange(3, first, rows - 2, days.length).setDataValidation(dv);
  SpreadsheetApp.getUi().alert(Utilities.formatDate(days[0], tz, 'MMMM yyyy') + ' added (' + days.length + ' class days).');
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

/** Sends everything to the app. Returns a one-line summary. */
function sync(quiet) {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('SYNC_KEY');
  if (!key) return 'Not connected yet: use Inspire → Connect to the app.';
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return 'Another sync is running. Try again in a minute.';
  try {
    var cfg = settings(), warn = [], S = studentsSheet(), all = readStudents(S);
    hideFinished(all);
    var list = all.filter(function (s) { return s.username && s.password; });
    if (!list.length) return 'No students with an email and password yet.';
    var att = readAttendance(cfg, warn), scores = readScores(cfg, warn);
    var config = { hoursPerDay: cfg.hoursPerDay, classDays: cfg.classDays, tz: cfg.tz, daysOff: readDaysOff() };
    var payload = list.map(function (s) {
      var k = norm(s.name), a = att[k] || { absences: {}, leave: [] };
      var p = { name: s.name, email: s.email, username: s.username, start: s.start, end: s.end, birthday: s.birthday,
                note: s.note, absences: a.absences, leave: a.leave };
      if (scores) p.scores = scores[k] || [];
      var fp = sha(s.username + '\n' + s.password);
      if (props.getProperty('pw:' + s.username) !== fp) { p.password = s.password; p._fp = fp; }
      return p;
    });
    if (!list.every(function (s) { return s.start; })) warn.push('Some students have no Start date, so their attendance can\'t be worked out yet.');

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

    var now = Utilities.formatDate(new Date(), cfg.tz, 'd MMM HH:mm');
    list.forEach(function (s) {
      var r = results[s.username]; if (!r || !r.ok) return;
      var a = r.access, fmt = function (d) { return Utilities.formatDate(new Date(d + 'T12:00:00Z'), cfg.tz, 'd MMM yyyy'); };
      var txt = a.state === 'active' ? 'Full access' : a.state === 'grace' ? 'Full access until ' + fmt(a.until) : 'Free version since ' + fmt(a.until);
      S.sh.getRange(s.row, S.ix['app access'] + 1).setValue(txt);
      S.sh.getRange(s.row, S.ix['last sync'] + 1).setValue(now);
    });
    var msg = 'Synced ' + (list.length - failed.length) + ' student(s) to the app.';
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
