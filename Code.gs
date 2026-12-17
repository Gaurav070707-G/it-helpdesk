/**
 * Habuild IT & Infra Helpdesk — Google Apps Script backend
 * Data lives in this Google Sheet: "Tickets", "Replies", "Holidays", "Email Alerts",
 * "Assets", "Asset Types" (asset form settings) and "Asset History".
 *
 * PASSWORDS ARE NOT IN THIS FILE (so the code can be shared / put on GitHub safely).
 * Set them in Apps Script → Project Settings (⚙️) → Script Properties:
 *   MANAGER_PASSWORD          Manager — reports, all offices, Asset Tracker
 *   ADMIN_PASSWORD            Nagpur IT (Dipesh)        (same as IT_PASSWORD_NAGPUR)
 *   INFRA_PASSWORD            Nagpur Infra team         (same as INFRA_PASSWORD_NAGPUR)
 *   IT_PASSWORD_BANGALORE     Bangalore IT person       INFRA_PASSWORD_BANGALORE   Bangalore Infra person
 *   IT_PASSWORD_GURGAON       Gurgaon IT person         INFRA_PASSWORD_GURGAON     Gurgaon Infra person
 *   ASSET_PASSWORD            Asset Tracker only
 * One person doing several jobs: give those properties the same password, and one login shows all of it.
 */

// Link of the page people open (e.g. your GitHub Pages link). Used for the "Open Helpdesk" button in emails.
// Leave '' to use this Apps Script web app link.
const PAGE_URL = '';

// Habuild logo shown at the top. Leave '' to use the default Habuild logo
// (https://assets.habit.yoga/habuildassets/hbin-logo.png). Put another public image link here to change it.
const LOGO_URL = '';

const SLA_MINUTES = 30;                  // IT Support only: 30 office minutes of WORK time per ticket
// IT Support tickets form a queue (first come, first served): a ticket's 30-min clock starts
// only when the ticket before it is resolved (or when it is raised, if Dipesh is free).
const LINK_WINDOW_MIN = 60;              // same-issue tickets raised within 60 min of each other can be linked
const OFFICE_START_MIN = 10 * 60;        // 10:00 AM
const OFFICE_END_MIN = 18 * 60;          // 6:00 PM
const WORK_DAYS = [1, 2, 3, 4, 5, 6];    // 0=Sun ... 6=Sat  (Mon–Sat working)

const TYPE_IT = 'IT Support', TYPE_INFRA = 'Infra Issue', TYPE_SUG = 'Suggestion';
const TYPE_TASK_IT = 'IT Task', TYPE_TASK_INFRA = 'Infra Task';   // tasks assigned by the manager

// Deadlines the manager can pick for a task, in OFFICE minutes (1 day = one office day of 8 hours)
const OFFICE_DAY_MIN = 8 * 60;
const TASK_DEADLINES = [
  ['30 min', 30], ['1 hour', 60], ['2 hours', 120], ['4 hours', 240], ['6 hours', 360],
  ['1 day', OFFICE_DAY_MIN], ['2 days', 2 * OFFICE_DAY_MIN], ['3 days', 3 * OFFICE_DAY_MIN], ['1 week', 6 * OFFICE_DAY_MIN]
];

const IT_CATEGORIES = [
  'CPU / System error',
  'Mouse not working',
  'Keyboard not working',
  'Mouse pad needed',
  'Headphone not working',
  'System is very slow',
  'Internet not working',
  'Other'
];

const INFRA_CATEGORIES = [
  'AC / Cooling',
  'Lights / Fans',
  'Electricity / Power backup',
  'Furniture (chair / desk)',
  'Washroom / Water',
  'Cleanliness',
  'Pantry / Kitchen',
  'Other infra issue'
];

// Offices. Each office has its own IT and Infra login and its own IT queue.
// To add an office: add it here, then add IT_PASSWORD_<NAME> / INFRA_PASSWORD_<NAME> in Script Properties.
const OFFICES = ['Nagpur', 'Bangalore', 'Gurgaon'];
const DEFAULT_OFFICE = 'Nagpur';          // tickets raised before offices were added count as this office
// Name shown on staff replies. Not listed → "IT Team (Bangalore)", "Infra Team (Gurgaon)" etc.
const STAFF_NAMES = { 'IT@Nagpur': 'Dipesh (IT)', 'Infra@Nagpur': 'Infra Team' };

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const TICKET_HEADERS = ['Ticket ID', 'Created At', 'Name', 'Mobile', 'PC No', 'Department', 'Category',
  'Description', 'Status', 'Due At', 'In Progress At', 'Resolved At', 'Resolution (office min)',
  'Delayed', 'Delay Reason', 'Last Reply By', 'Last Updated', 'Type', 'Location', 'Attachments', 'Delay Alert Sent', 'Time Given', 'Work Start At', 'Wait (office min)', 'Linked To', 'Office'];
const REPLY_HEADERS = ['Ticket ID', 'Time', 'Author', 'Role', 'Message'];
const C = {}; TICKET_HEADERS.forEach(function (h, i) { C[h] = i; });

/* ---------------- Web app entry ---------------- */

function doGet() {
  setup_();
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('IT & Infra Helpdesk')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    // allows embedding in Google Sites (hides Google's "created by a Google Apps Script user" banner)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ---------------- JSON API (used when the page is hosted outside Apps Script, e.g. GitHub Pages) ----------------
 * The page sends POST {fn, args} as text/plain (no CORS preflight) to this web app's /exec link.
 * Only the functions listed here can be called. */
const API_FUNCTIONS = {
  getConfig: getConfig, createTicket: createTicket, uploadAttachment: uploadAttachment,
  getMyTickets: getMyTickets, addUserReply: addUserReply, login: login, getAllTickets: getAllTickets,
  addStaffReply: addStaffReply, updateTicket: updateTicket, createTask: createTask,
  getAssetData: getAssetData, saveAsset: saveAsset, getAssetHistory: getAssetHistory, importAssets: importAssets
};
function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const fn = Object.prototype.hasOwnProperty.call(API_FUNCTIONS, req.fn) ? API_FUNCTIONS[req.fn] : null;
    if (!fn) throw new Error('Unknown request.');
    out = { ok: true, result: fn.apply(null, Array.isArray(req.args) ? req.args : []) };
  } catch (err) {
    out = { ok: false, error: (err && err.message) || String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor after pasting new code: creates sheets + email alert schedules. */
function setup() {
  setup_();
  setupAlertTriggers_();
  const sh = SpreadsheetApp.getActive().getSheetByName('Tickets');
  const hdr = sh.getRange(1, 1, 1, TICKET_HEADERS.length).getValues()[0];
  const P = passwords_();
  if (!P.manager) Logger.log('⚠️ MANAGER_PASSWORD is not set. Add it in Project Settings → Script Properties.');
  const have = {};
  P.staff.forEach(function (x) { have[x.scope] = true; });
  allScopes_().forEach(function (sc) {
    const fam = sc.split('@')[0], off = sc.split('@')[1];
    if (!have[sc]) Logger.log('ℹ️ No login yet for ' + fam + ' · ' + off + ' (Script Property ' + fam.toUpperCase() + '_PASSWORD_' + officeKey_(off) + '). Tickets for it are only visible to the manager.');
  });
  if (!P.asset) Logger.log('ℹ️ ASSET_PASSWORD is not set — only the manager password can open the Asset Tracker.');
  Logger.log('Setup done. Tickets sheet has ' + TICKET_HEADERS.length + ' columns, last 3: ' +
    hdr.slice(-3).map(function (h, i) { return colLetter_(TICKET_HEADERS.length - 2 + i) + ' = ' + h; }).join(', '));
}

let setupDone_ = false;
function setup_() {
  if (setupDone_) return;
  setupDone_ = true;
  const ss = SpreadsheetApp.getActive();
  ensureSheet_(ss, 'Tickets', TICKET_HEADERS);
  ensureSheet_(ss, 'Replies', REPLY_HEADERS);
  const h = ensureSheet_(ss, 'Holidays', ['Date (holiday — timer will not run)', 'Note']);
  h.getRange('A:A').setNumberFormat('yyyy-mm-dd');
  ensureAlertSheet_(ss);
  ensureAssetSheets_(ss);
}

function colLetter_(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    if (name === 'Tickets') sh.getRange('D:D').setNumberFormat('@');
  } else {
    // older sheet: make sure every expected header is in its place (new columns are always added at the END)
    if (sh.getMaxColumns() < headers.length) sh.insertColumnsAfter(sh.getMaxColumns(), headers.length - sh.getMaxColumns());
    const cur = sh.getRange(1, 1, 1, headers.length).getValues()[0];
    const added = [];
    headers.forEach(function (h, i) {
      const v = String(cur[i] || '').trim();
      if (v === h) return;
      if (v && name === 'Tickets') {
        throw new Error('Sheet "' + name + '" column ' + colLetter_(i + 1) + ' should be "' + h + '" but it is "' + v +
          '". Please do not insert or move columns in this sheet; delete the extra column or move it after column ' + colLetter_(headers.length) + '.');
      }
      if (!v) { sh.getRange(1, i + 1).setValue(h).setFontWeight('bold'); added.push(colLetter_(i + 1) + ' "' + h + '"'); }
    });
    if (added.length) Logger.log('Sheet "' + name + '": added columns ' + added.join(', '));
  }
  return sh;
}

/* ---------------- Office-hours clock ---------------- */

function holidaySet_() {
  const sh = SpreadsheetApp.getActive().getSheetByName('Holidays');
  const set = {};
  if (!sh || sh.getLastRow() < 2) return set;
  sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(function (r) {
    const v = r[0];
    if (v instanceof Date) set[dateKey_(v.getTime())] = true;
    else if (v) set[String(v).trim()] = true;
  });
  return set;
}

function dateKey_(ms) {
  const d = new Date(ms + IST_OFFSET_MS);
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}
function istDayStart_(ms) { return ms - ((ms + IST_OFFSET_MS) % DAY_MS + DAY_MS) % DAY_MS; }
function isWorkDay_(dayStartMs, holidays) {
  const dow = new Date(dayStartMs + IST_OFFSET_MS).getUTCDay();
  return WORK_DAYS.indexOf(dow) >= 0 && !holidays[dateKey_(dayStartMs)];
}

/** Adds `minutes` of office time to `startMs`. */
function addOfficeMinutes_(startMs, minutes, holidays) {
  let left = minutes * 60000;
  let day = istDayStart_(startMs);
  for (let i = 0; i < 400; i++, day += DAY_MS) {
    if (!isWorkDay_(day, holidays)) continue;
    const ws = Math.max(startMs, day + OFFICE_START_MIN * 60000);
    const we = day + OFFICE_END_MIN * 60000;
    if (ws >= we) continue;
    if (left <= we - ws) return ws + left;
    left -= (we - ws);
  }
  return startMs + minutes * 60000;
}

/** Office minutes between two times. */
function officeMinutesBetween_(aMs, bMs, holidays) {
  if (bMs <= aMs) return 0;
  let total = 0;
  for (let day = istDayStart_(aMs), i = 0; day < bMs && i < 2000; day += DAY_MS, i++) {
    if (!isWorkDay_(day, holidays)) continue;
    const s = Math.max(aMs, day + OFFICE_START_MIN * 60000);
    const e = Math.min(bMs, day + OFFICE_END_MIN * 60000);
    if (e > s) total += e - s;
  }
  return Math.round(total / 60000);
}

/* ---------------- Helpers ---------------- */

function cleanMobile_(m) { return String(m || '').replace(/\D/g, '').slice(-10); }
function clean_(s, max) { return String(s == null ? '' : s).trim().slice(0, max || 500); }
function toMs_(v) { return v instanceof Date ? v.getTime() : (v ? Number(v) : null); }

function officeKey_(o) { return String(o).toUpperCase().replace(/[^A-Z0-9]/g, '_'); }
function normOffice_(o) {
  const v = String(o || '').trim().toLowerCase();
  const alias = { bengaluru: 'bangalore', gurugram: 'gurgaon' };
  const k = alias[v] || v;
  return OFFICES.filter(function (x) { return x.toLowerCase() === k; })[0] || '';
}
/** Every "team@office" pair, e.g. IT@Nagpur, Infra@Nagpur, IT@Bangalore … */
function allScopes_() {
  const out = [];
  OFFICES.forEach(function (o) { out.push('IT@' + o, 'Infra@' + o); });
  return out;
}
function passwords_() {
  const p = PropertiesService.getScriptProperties();
  const get = function (k) { return String(p.getProperty(k) || '').trim(); };
  const staff = [];
  allScopes_().forEach(function (sc) {
    const fam = sc.split('@')[0], off = sc.split('@')[1];
    const names = [fam.toUpperCase() + '_PASSWORD_' + officeKey_(off)];
    if (off === DEFAULT_OFFICE) names.push(fam === 'IT' ? 'ADMIN_PASSWORD' : 'INFRA_PASSWORD');   // older names
    names.forEach(function (n) { const v = get(n); if (v) staff.push({ pw: v, scope: sc }); });
  });
  return { manager: get('MANAGER_PASSWORD'), asset: get('ASSET_PASSWORD'), staff: staff };
}

/**
 * Returns { role: 'manager' | 'admin' | 'asset', scopes: ['IT@Nagpur', …], assets: true/false }.
 * scopes = which team + office tickets this login can see and handle; assets = can open the Asset Tracker.
 */
function auth_(password) {
  const P = passwords_();
  if (!P.manager && !P.staff.length && !P.asset) throw new Error('Passwords are not set yet. Add MANAGER_PASSWORD, ADMIN_PASSWORD and INFRA_PASSWORD in Apps Script → Project Settings → Script Properties.');
  password = String(password || '');
  if (!password) throw new Error('Incorrect password.');
  if (password === P.manager) return { role: 'manager', scopes: allScopes_(), assets: true };
  const scopes = [];
  P.staff.forEach(function (x) { if (x.pw === password && scopes.indexOf(x.scope) < 0) scopes.push(x.scope); });
  const assets = !!P.asset && password === P.asset;
  if (scopes.length) return { role: 'admin', scopes: scopes, assets: assets };
  if (assets) return { role: 'asset', scopes: [], assets: true };
  throw new Error('Incorrect password.');
}
function family_(t) { return (t.type === TYPE_IT || t.type === TYPE_TASK_IT) ? 'IT' : 'Infra'; }
function scopeOf_(t) { return family_(t) + '@' + (t.office || DEFAULT_OFFICE); }
function canSee_(a, t) { return a.scopes.indexOf(scopeOf_(t)) >= 0; }
function staffName_(scope) {
  if (STAFF_NAMES[scope]) return STAFF_NAMES[scope];
  const p = scope.split('@');
  return p[0] + ' Team (' + p[1] + ')';
}
function needTicketAccess_(a) {
  if (a.role === 'asset') throw new Error('This password only opens the Asset Tracker.');
  return a;
}
function isTask_(t) { return t.type === TYPE_TASK_IT || t.type === TYPE_TASK_INFRA; }

function ticketsSheet_() { setup_(); return SpreadsheetApp.getActive().getSheetByName('Tickets'); }
function repliesSheet_() { setup_(); return SpreadsheetApp.getActive().getSheetByName('Replies'); }

function rowToTicket_(r) {
  return {
    id: String(r[C['Ticket ID']]),
    createdAt: toMs_(r[C['Created At']]),
    name: String(r[C['Name']]),
    mobile: cleanMobile_(r[C['Mobile']]),
    pcNo: String(r[C['PC No']]),
    department: String(r[C['Department']]),
    category: String(r[C['Category']]),
    description: String(r[C['Description']]),
    status: String(r[C['Status']]),
    dueAt: toMs_(r[C['Due At']]),
    inProgressAt: toMs_(r[C['In Progress At']]),
    resolvedAt: toMs_(r[C['Resolved At']]),
    resolutionMins: r[C['Resolution (office min)']] === '' ? null : Number(r[C['Resolution (office min)']]),
    delayed: r[C['Delayed']] === true || r[C['Delayed']] === 'Yes',
    delayReason: String(r[C['Delay Reason']] || ''),
    lastReplyBy: String(r[C['Last Reply By']] || ''),
    type: String(r[C['Type']] || '') || TYPE_IT,
    location: String(r[C['Location']] || ''),
    timeGiven: String(r[C['Time Given']] || ''),
    attachments: parseJson_(r[C['Attachments']]),
    delayAlertSent: !!r[C['Delay Alert Sent']],
    linkedTo: String(r[C['Linked To']] || ''),
    office: normOffice_(r[C['Office']]) || DEFAULT_OFFICE,
    workStartAt: null, waitMins: null, workMins: null, queuePos: null, linked: [],
    replies: []
  };
}

function loadTickets_(filterFn) {
  const sh = ticketsSheet_();
  const last = sh.getLastRow();
  if (last < 2) return [];
  const rows = sh.getRange(2, 1, last - 1, TICKET_HEADERS.length).getValues();
  const all = rows.filter(function (r) { return r[0]; }).map(rowToTicket_);
  computeQueue_(all, holidaySet_());
  const tickets = all.filter(filterFn || function () { return true; });
  const byId = {};
  tickets.forEach(function (t) { byId[t.id] = t; });
  const rs = repliesSheet_();
  if (rs.getLastRow() >= 2) {
    rs.getRange(2, 1, rs.getLastRow() - 1, REPLY_HEADERS.length).getValues().forEach(function (r) {
      const t = byId[String(r[0])];
      if (t) t.replies.push({ at: toMs_(r[1]), author: String(r[2]), role: String(r[3]), message: String(r[4]) });
    });
  }
  tickets.forEach(function (t) { t.replies.sort(function (a, b) { return a.at - b.at; }); });
  return tickets.sort(function (a, b) { return b.createdAt - a.createdAt; });
}

/**
 * Works out the IT Support queue (first come, first served) and fills in, for each IT ticket:
 * workStartAt (when its 30-min clock started), dueAt, waitMins, workMins, queuePos (1 = being worked on,
 * 2+ = waiting), and delayed. Linked tickets ride on their main ticket and are left out of the queue.
 */
function computeQueue_(all, holidays) {
  const byId = {};
  all.forEach(function (t) { byId[t.id] = t; });
  all.forEach(function (t) { if (t.linkedTo && byId[t.linkedTo]) byId[t.linkedTo].linked.push(t.id); });
  // each office has its own IT person, so each office has its own queue
  const queues = {};
  all.filter(function (t) { return t.type === TYPE_IT && !(t.linkedTo && byId[t.linkedTo]); })
    .sort(function (a, b) { return a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1); })
    .forEach(function (t) { (queues[t.office] = queues[t.office] || []).push(t); });
  Object.keys(queues).forEach(function (o) { runQueue_(queues[o], holidays); });
  // linked tickets: no clock of their own
  all.forEach(function (t) {
    if (t.linkedTo && byId[t.linkedTo]) { t.dueAt = null; t.queuePos = null; t.delayed = byId[t.linkedTo].delayed && t.status === 'Resolved'; }
  });
  return all;
}

function runQueue_(q, holidays) {
  let free = -Infinity, blocked = false, freeAtBlock = -Infinity, pos = 0;
  q.forEach(function (t) {
    const done = t.status === 'Resolved' && t.resolvedAt;
    let start = null;
    if (!blocked) start = Math.max(t.createdAt, free);
    else if (done) start = Math.max(t.createdAt, Math.min(freeAtBlock, t.resolvedAt));   // solved out of order
    if (start !== null) {
      t.workStartAt = start;
      t.dueAt = addOfficeMinutes_(start, SLA_MINUTES, holidays);
      t.waitMins = officeMinutesBetween_(t.createdAt, start, holidays);
      if (done) {
        t.workMins = officeMinutesBetween_(start, t.resolvedAt, holidays);
        t.resolutionMins = t.workMins;
        t.delayed = t.resolvedAt > t.dueAt;
      }
    } else {
      t.dueAt = null;   // waiting in the queue: clock not started yet
    }
    if (!done) t.queuePos = ++pos;
    if (!blocked) {
      if (done) free = Math.max(free, t.resolvedAt);
      else { blocked = true; freeAtBlock = free; }
    }
  });
}

function findRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return -1;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function setCells_(sh, row, values) {
  // one read + one write instead of one call per cell (faster)
  const range = sh.getRange(row, 1, 1, TICKET_HEADERS.length);
  const r = range.getValues()[0];
  Object.keys(values).forEach(function (h) { r[C[h]] = values[h]; });
  range.setValues([r]);
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function addReplyRow_(id, author, role, message) {
  repliesSheet_().appendRow([id, new Date(), author, role, message]);
}

/* ---------------- Public API (called from the page) ---------------- */

function getConfig() {
  return {
    logoUrl: LOGO_URL,
    taskDeadlines: TASK_DEADLINES,
    officeDayMin: OFFICE_DAY_MIN,
    itCategories: IT_CATEGORIES,
    infraCategories: INFRA_CATEGORIES,
    holidays: Object.keys(holidaySet_()),
    officeStartMin: OFFICE_START_MIN,
    officeEndMin: OFFICE_END_MIN,
    workDays: WORK_DAYS,
    slaMinutes: SLA_MINUTES,
    offices: OFFICES,
    teamNames: allScopes_().reduce(function (m, sc) { m[sc] = staffName_(sc); return m; }, {}),
    serverNow: Date.now()
  };
}

function createTicket(form) {
  const type = clean_(form.type, 30);
  const t = {
    name: clean_(form.name, 80), mobile: cleanMobile_(form.mobile), pcNo: clean_(form.pcNo, 40),
    department: clean_(form.department, 60), category: clean_(form.category, 60),
    description: clean_(form.description, 1000), location: clean_(form.location, 80),
    office: normOffice_(form.office)
  };
  if (type === TYPE_SUG) t.category = 'Suggestion';
  if (!t.office) throw new Error('Please choose your office (' + OFFICES.join(' / ') + ').');
  if (!t.name || t.mobile.length !== 10 || !t.department) throw new Error('Name, 10-digit mobile and Department are required.');
  if (type === TYPE_IT) {
    if (IT_CATEGORIES.indexOf(t.category) < 0) throw new Error('Please choose an IT issue type.');
  } else if (type === TYPE_INFRA) {
    if (INFRA_CATEGORIES.indexOf(t.category) < 0) throw new Error('Please choose an infra issue type.');
  } else if (type === TYPE_SUG) {
    if (!t.description) throw new Error('Please write your suggestion.');
  } else {
    throw new Error('Unknown ticket type.');
  }
  const saved = withLock_(function () {
    const prefix = type === TYPE_IT ? 'IT' : type === TYPE_INFRA ? 'INF' : 'SUG';
    const props = PropertiesService.getScriptProperties();
    const key = prefix === 'IT' ? 'TICKET_SEQ' : 'TICKET_SEQ_' + prefix;
    const next = Number(props.getProperty(key) || 0) + 1;
    props.setProperty(key, String(next));
    const id = prefix + '-' + ('000' + next).slice(-4);
    const now = Date.now();
    const due = null;   // IT Support: worked out from the queue (computeQueue_)
    const row = TICKET_HEADERS.map(function () { return ''; });
    row[C['Ticket ID']] = id; row[C['Created At']] = new Date(now); row[C['Name']] = t.name;
    row[C['Mobile']] = t.mobile; row[C['PC No']] = t.pcNo; row[C['Department']] = t.department;
    row[C['Category']] = t.category; row[C['Description']] = t.description; row[C['Status']] = 'Open';
    row[C['Due At']] = due ? new Date(due) : ''; row[C['Delayed']] = 'No'; row[C['Last Updated']] = new Date(now);
    row[C['Type']] = type; row[C['Location']] = t.location; row[C['Office']] = t.office;
    ticketsSheet_().appendRow(row);
    return { id: id, type: type, dueAt: due, createdAt: now, office: t.office, team: staffName_(scopeOf_({ type: type, office: t.office })) };
  });
  if (type === TYPE_IT) {
    const me = loadTickets_().filter(function (x) { return x.id === saved.id; })[0];
    if (me) { saved.dueAt = me.dueAt; saved.queuePos = me.queuePos; }
  }
  alertNewTicket_(Object.assign({}, t, saved, { type: type, status: 'Open', attachments: [] }));
  return saved;
}

/** Manager assigns a task to the IT or Infra team with a deadline. */
function createTask(password, form) {
  if (auth_(password).role !== 'manager') throw new Error('Only the manager can assign tasks.');
  const team = form.team === 'Infra' ? 'Infra' : form.team === 'IT' ? 'IT' : '';
  const title = clean_(form.title, 120), description = clean_(form.description, 1000), location = clean_(form.location, 80);
  const dl = TASK_DEADLINES.filter(function (d) { return d[0] === form.deadline; })[0];
  const office = normOffice_(form.office);
  if (!office) throw new Error('Please choose the office.');
  if (!team) throw new Error('Please choose the team (IT or Infra).');
  if (!title) throw new Error('Please write the task.');
  if (!dl) throw new Error('Please choose a deadline.');
  const type = team === 'IT' ? TYPE_TASK_IT : TYPE_TASK_INFRA;
  const saved = withLock_(function () {
    const props = PropertiesService.getScriptProperties();
    const next = Number(props.getProperty('TICKET_SEQ_TSK') || 0) + 1;
    props.setProperty('TICKET_SEQ_TSK', String(next));
    const id = 'TSK-' + ('000' + next).slice(-4);
    const now = Date.now();
    const due = addOfficeMinutes_(now, dl[1], holidaySet_());
    const row = TICKET_HEADERS.map(function () { return ''; });
    row[C['Ticket ID']] = id; row[C['Created At']] = new Date(now); row[C['Name']] = 'Manager';
    row[C['Department']] = 'Manager'; row[C['Category']] = title; row[C['Description']] = description;
    row[C['Status']] = 'Open'; row[C['Due At']] = new Date(due); row[C['Delayed']] = 'No'; row[C['Last Updated']] = new Date(now);
    row[C['Type']] = type; row[C['Location']] = location; row[C['Time Given']] = dl[0]; row[C['Office']] = office;
    ticketsSheet_().appendRow(row);
    return { id: id, type: type, dueAt: due, createdAt: now, timeGiven: dl[0], office: office, team: staffName_(team + '@' + office) };
  });
  alertNewTicket_({ id: saved.id, type: type, category: title, description: description, location: location, name: 'Manager',
    mobile: '', department: '', pcNo: '', createdAt: saved.createdAt, dueAt: saved.dueAt, timeGiven: dl[0], office: office });
  return saved;
}

/* ---------------- Attachments (photos / videos in Google Drive) ---------------- */

const MAX_FILES = 3;
const MAX_FILE_MB = 20;

function parseJson_(v) { try { return v ? JSON.parse(v) : []; } catch (e) { return []; } }

function attachmentFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('ATTACH_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const folder = DriveApp.createFolder('IT Helpdesk Attachments');
  props.setProperty('ATTACH_FOLDER_ID', folder.getId());
  return folder;
}

/** Called by the page once per file, right after the ticket is created. */
function uploadAttachment(id, mobile, fileName, mimeType, base64) {
  const mime = clean_(mimeType, 100);
  if (!/^(image|video)\//.test(mime)) throw new Error('Only photos and videos can be attached.');
  if (!base64 || base64.length > MAX_FILE_MB * 1024 * 1024 * 4 / 3 + 1024) throw new Error('File is too large (max ' + MAX_FILE_MB + ' MB).');
  const sh = ticketsSheet_();
  const x = loadOne_(sh, id, null);
  if (x.t.mobile !== cleanMobile_(mobile)) throw new Error('This ticket was not raised from your mobile number.');
  if (Date.now() - x.t.createdAt > 60 * 60 * 1000) throw new Error('Attachments can only be added within 1 hour of raising the ticket.');
  if (x.t.attachments.length >= MAX_FILES) throw new Error('Maximum ' + MAX_FILES + ' files per ticket.');
  const name = id + ' - ' + clean_(fileName, 100).replace(/[\\/]/g, '_');
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, name);
  const file = attachmentFolder_().createFile(blob);
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* org policy may block link sharing */ }
  return withLock_(function () {
    const y = loadOne_(sh, id, null);
    const list = y.t.attachments.concat([{ id: file.getId(), name: clean_(fileName, 100), mime: mime }]);
    setCells_(sh, y.row, { 'Attachments': JSON.stringify(list), 'Last Updated': new Date() });
    return list;
  });
}

function getMyTickets(mobile) {
  const m = cleanMobile_(mobile);
  if (m.length !== 10) throw new Error('Please enter a 10-digit mobile number.');
  return loadTickets_(function (t) { return t.mobile === m; });
}

function addUserReply(id, mobile, message) {
  const msg = clean_(message, 1000);
  if (!msg) throw new Error('Message is empty.');
  return withLock_(function () {
    const sh = ticketsSheet_();
    const row = findRow_(sh, id);
    if (row < 0) throw new Error('Ticket not found.');
    const t = rowToTicket_(sh.getRange(row, 1, 1, TICKET_HEADERS.length).getValues()[0]);
    if (t.mobile !== cleanMobile_(mobile)) throw new Error('This ticket was not raised from your mobile number.');
    addReplyRow_(id, t.name, 'user', msg);
    setCells_(sh, row, { 'Last Reply By': 'user', 'Last Updated': new Date() });
    return true;
  });
}

function login(password) { return auth_(password); }

function getAllTickets(password) {
  const a = needTicketAccess_(auth_(password));
  return loadTickets_(function (t) { return canSee_(a, t); });
}

function loadOne_(sh, id, a) {
  const row = findRow_(sh, id);
  if (row < 0) throw new Error('Ticket not found.');
  const t = rowToTicket_(sh.getRange(row, 1, 1, TICKET_HEADERS.length).getValues()[0]);
  if (a && !canSee_(a, t)) throw new Error('You do not have access to this ticket.');
  return { row: row, t: t };
}

function addStaffReply(password, id, message) {
  const a = needTicketAccess_(auth_(password));
  const msg = clean_(message, 1000);
  if (!msg) throw new Error('Message is empty.');
  return withLock_(function () {
    const sh = ticketsSheet_();
    const x = loadOne_(sh, id, a);
    const author = a.role === 'manager' ? 'Manager' : staffName_(scopeOf_(x.t));
    addReplyRow_(id, author, a.role, msg);
    setCells_(sh, x.row, { 'Last Reply By': a.role, 'Last Updated': new Date() });
    return true;
  });
}

function updateTicket(password, id, action, delayReason) {
  const a = auth_(password);
  if (a.role !== 'admin') throw new Error('Only the IT / Infra admin can change the status.');
  const reason = clean_(delayReason, 1000);
  return withLock_(function () {
    const sh = ticketsSheet_();
    const all = loadTickets_();
    const t = all.filter(function (x) { return x.id === String(id); })[0];
    if (!t) throw new Error('Ticket not found.');
    if (!canSee_(a, t)) throw new Error('You do not have access to this ticket.');
    const row = findRow_(sh, t.id);
    const holidays = holidaySet_();
    const now = Date.now();
    const upd = { 'Last Updated': new Date(now) };
    if (action === 'start') {
      if (t.status !== 'Open') throw new Error('Ticket is already ' + t.status + '.');
      upd['Status'] = 'In Progress'; upd['In Progress At'] = new Date(now);
    } else if (action === 'resolve') {
      if (t.status === 'Resolved') throw new Error('Ticket is already Resolved.');
      if (t.linkedTo) throw new Error('This ticket is linked to ' + t.linkedTo + ' — it closes automatically with it. Unlink it first to close it on its own.');
      const late = !!t.dueAt && now > t.dueAt;
      const finalReason = reason || t.delayReason;
      if (late && !finalReason) throw new Error('The deadline has passed — a delay reason is required.');
      const start = t.workStartAt || t.createdAt;
      upd['Status'] = 'Resolved'; upd['Resolved At'] = new Date(now);
      upd['Resolution (office min)'] = officeMinutesBetween_(start, now, holidays);
      upd['Delayed'] = late ? 'Yes' : 'No';
      if (reason && late) upd['Delay Reason'] = reason;
      if (!t.inProgressAt) upd['In Progress At'] = new Date(now);
      if (t.type === TYPE_IT) {
        upd['Work Start At'] = new Date(start); upd['Due At'] = t.dueAt ? new Date(t.dueAt) : '';
        upd['Wait (office min)'] = t.waitMins == null ? '' : t.waitMins;
      }
      // close linked (same-issue) tickets together
      t.linked.forEach(function (cid) {
        const crow = findRow_(sh, cid);
        if (crow < 0) return;
        setCells_(sh, crow, { 'Status': 'Resolved', 'Resolved At': new Date(now), 'Delayed': late ? 'Yes' : 'No',
          'Delay Reason': late ? (reason || t.delayReason) : '', 'Last Updated': new Date(now), 'Last Reply By': 'admin' });
        addReplyRow_(cid, staffName_(scopeOf_(t)), 'admin',
          'This was the same issue as ' + t.id + ' and has been fixed.');
      });
    } else if (action === 'reason') {
      if (!reason) throw new Error('Reason is empty.');
      upd['Delay Reason'] = reason;
    } else if (action === 'reopen') {
      if (t.status !== 'Resolved') throw new Error('Only a Resolved ticket can be reopened.');
      upd['Status'] = 'In Progress'; upd['Resolved At'] = ''; upd['Resolution (office min)'] = '';
      upd['Work Start At'] = ''; upd['Wait (office min)'] = '';
    } else if (action === 'link') {
      const parentId = String(delayReason || '').trim();
      const p = all.filter(function (x) { return x.id === parentId; })[0];
      if (!p) throw new Error('Ticket ' + parentId + ' not found.');
      if (p.id === t.id) throw new Error('A ticket cannot be linked to itself.');
      if (t.type !== TYPE_IT || p.type !== TYPE_IT) throw new Error('Only IT Support tickets can be linked.');
      if (t.status === 'Resolved' || p.status === 'Resolved') throw new Error('Both tickets must still be open.');
      if (p.linkedTo) throw new Error(p.id + ' is itself linked to ' + p.linkedTo + ' — link to ' + p.linkedTo + ' instead.');
      if (t.linked.length) throw new Error(t.id + ' already has tickets linked to it.');
      if (p.office !== t.office) throw new Error('Only tickets from the same office can be linked.');
      if (p.category !== t.category) throw new Error('Only tickets with the same issue can be linked (' + t.category + ' vs ' + p.category + ').');
      if (Math.abs(p.createdAt - t.createdAt) > LINK_WINDOW_MIN * 60000) throw new Error('Only tickets raised within ' + LINK_WINDOW_MIN + ' minutes of each other can be linked.');
      upd['Linked To'] = p.id;
    } else if (action === 'unlink') {
      if (!t.linkedTo) throw new Error('This ticket is not linked.');
      upd['Linked To'] = '';
    } else {
      throw new Error('Unknown action');
    }
    setCells_(sh, row, upd);
    return true;
  });
}


/* ======================================================================
 *  ASSET TRACKER
 *  "Asset Types" sheet = the form settings: one row per field of each asset type.
 *     Asset Type | Field | Input | Options | Required | Show only when | No duplicates
 *     Add rows to add a new type (e.g. Monitor) or a new field (e.g. RAM). No code change needed.
 *  "Assets" sheet = the assets. Fixed columns first, then one column per field name (added automatically).
 *  "Asset History" sheet = every add / change, with who did it.
 * ====================================================================== */

const ASSET_SHEET = 'Assets', ASSET_TYPES_SHEET = 'Asset Types', ASSET_HISTORY_SHEET = 'Asset History';
const ASSET_STATUSES = ['Assigned', 'Spare', 'Under repair', 'Retired'];
const ASSET_BASE = ['Asset ID', 'Office', 'Asset Type', 'Status', 'Assigned To', 'Assigned Email', 'Notes', 'Created At', 'Updated At', 'Updated By'];
const ASSET_TYPE_HEADERS = ['Asset Type', 'Field', 'Input', 'Options (Dropdown only, comma separated)', 'Required', 'Show only when (e.g. Warranty = Yes)', 'No duplicates'];
const ASSET_INPUTS = ['Text', 'Number', 'Date', 'Expiry date', 'Dropdown', 'Yes/No'];
const ASSET_HISTORY_HEADERS = ['Time', 'Asset ID', 'Action', 'Changes', 'By'];
const ASSET_DEFAULT_TYPES = [
  ['Laptop', 'Model', 'Text', '', true, '', false],
  ['Laptop', 'Serial No', 'Text', '', true, '', true],
  ['Laptop', 'OS', 'Dropdown', 'Windows, Mac', true, '', false],
  ['Laptop', 'Chip', 'Text', '', false, 'OS = Mac', false],
  ['Laptop', 'Processor', 'Text', '', false, 'OS = Windows', false],
  ['Laptop', 'RAM (GB)', 'Number', '', false, '', false],
  ['Laptop', 'OS version', 'Text', '', false, '', false],
  ['Laptop', 'Model year', 'Number', '', false, '', false],
  ['Laptop', 'Warranty', 'Yes/No', '', true, '', false],
  ['Laptop', 'Warranty Expiry', 'Expiry date', '', true, 'Warranty = Yes', false],
  ['Mobile', 'Model', 'Text', '', true, '', false],
  ['Mobile', 'IMEI / Serial No', 'Text', '', true, '', true],
  ['Mobile', 'Warranty', 'Yes/No', '', true, '', false],
  ['Mobile', 'Warranty Expiry', 'Expiry date', '', true, 'Warranty = Yes', false],
  ['Monitor', 'Model', 'Text', '', true, '', false],
  ['Monitor', 'Size', 'Dropdown', '22 inch, 24 inch, 27 inch, 32 inch', false, '', false],
  ['Monitor', 'Serial No', 'Text', '', false, '', true]
];
const ASSET_EXPIRY_SOON_DAYS = 30;

/** Creates the three asset sheets if they are missing (cheap: runs with every request). */
function ensureAssetSheets_(ss) {
  if (!ss.getSheetByName(ASSET_TYPES_SHEET)) {
    const sh = ss.insertSheet(ASSET_TYPES_SHEET);
    sh.getRange(1, 1, 1, ASSET_TYPE_HEADERS.length).setValues([ASSET_TYPE_HEADERS]).setFontWeight('bold').setBackground('#e6f7f2');
    sh.setFrozenRows(1);
    sh.getRange(2, 1, ASSET_DEFAULT_TYPES.length, ASSET_TYPE_HEADERS.length).setValues(ASSET_DEFAULT_TYPES);
    try {
      sh.getRange(2, 5, 200, 1).insertCheckboxes();
      sh.getRange(2, 7, 200, 1).insertCheckboxes();
      sh.getRange(2, 1, ASSET_DEFAULT_TYPES.length, ASSET_TYPE_HEADERS.length).setValues(ASSET_DEFAULT_TYPES);  // checkboxes reset the values
      const rule = SpreadsheetApp.newDataValidation().requireValueInList(ASSET_INPUTS, true).setAllowInvalid(false).build();
      sh.getRange(2, 3, 200, 1).setDataValidation(rule);
      [130, 160, 110, 260, 90, 260, 120].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
    } catch (e) { /* formatting only */ }
    sh.getRange(1, 9).setValue('How to use: one row per field. Same "Asset Type" name = same form. Input: ' + ASSET_INPUTS.join(', ')
      + '. "Expiry date" turns red when the date has passed. "Show only when" shows the field only for that answer (e.g. Warranty = Yes). '
      + '"No duplicates" stops the same value being used twice (e.g. Serial No). Renaming a field starts a new column in Assets.');
  }
  if (!ss.getSheetByName(ASSET_SHEET)) {
    const sh = ss.insertSheet(ASSET_SHEET);
    sh.getRange(1, 1, 1, ASSET_BASE.length).setValues([ASSET_BASE]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  if (!ss.getSheetByName(ASSET_HISTORY_SHEET)) {
    const sh = ss.insertSheet(ASSET_HISTORY_SHEET);
    sh.getRange(1, 1, 1, ASSET_HISTORY_HEADERS.length).setValues([ASSET_HISTORY_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
}

function yes_(v) { return v === true || /^(true|yes|y|1)$/i.test(String(v == null ? '' : v).trim()); }
function cellText_(v) {
  if (v instanceof Date) return dateKey_(v.getTime());
  return String(v == null ? '' : v).trim();
}

/** Reads "Asset Types" → [{ name, fields: [{ name, input, options, required, showWhen, unique }] }] */
function assetTypes_() {
  setup_();
  const sh = SpreadsheetApp.getActive().getSheetByName(ASSET_TYPES_SHEET);
  const out = [], byName = {};
  if (sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, ASSET_TYPE_HEADERS.length).getValues().forEach(function (r) {
    const type = cellText_(r[0]), field = cellText_(r[1]);
    if (!type || !field) return;
    if (ASSET_BASE.some(function (b) { return b.toLowerCase() === field.toLowerCase(); })) return;   // built-in column
    if (!byName[type]) { byName[type] = { name: type, fields: [] }; out.push(byName[type]); }
    const t = byName[type];
    if (t.fields.some(function (f) { return f.name.toLowerCase() === field.toLowerCase(); })) return;
    const input = ASSET_INPUTS.filter(function (x) { return x.toLowerCase() === cellText_(r[2]).toLowerCase(); })[0] || 'Text';
    const m = cellText_(r[5]).match(/^(.+?)\s*=\s*(.+)$/);
    t.fields.push({
      name: field, input: input,
      options: input === 'Dropdown' ? cellText_(r[3]).split(',').map(function (x) { return x.trim(); }).filter(String) : input === 'Yes/No' ? ['Yes', 'No'] : [],
      required: yes_(r[4]),
      showWhen: m ? { field: m[1].trim(), value: m[2].trim() } : null,
      unique: yes_(r[6])
    });
  });
  return out;
}

/** Makes sure "Assets" has a column for every field name. Returns { sh, headers, col: {name: index} }. */
function assetSheet_(types) {
  const sh = SpreadsheetApp.getActive().getSheetByName(ASSET_SHEET);
  const lastCol = Math.max(sh.getLastColumn(), ASSET_BASE.length);
  const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(cellText_);
  const lower = headers.map(function (h) { return h.toLowerCase(); });
  ASSET_BASE.forEach(function (h, i) {   // built-in columns: found by name; a missing one goes in its slot if empty, else at the end
    if (lower.indexOf(h.toLowerCase()) >= 0) return;
    let at = !headers[i] ? i : headers.length;
    if (at >= sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), 1);
    headers[at] = h; lower[at] = h.toLowerCase();
    sh.getRange(1, at + 1).setValue(h).setFontWeight('bold');
  });
  types.forEach(function (t) {
    t.fields.forEach(function (f) {
      if (lower.indexOf(f.name.toLowerCase()) >= 0) return;
      if (sh.getMaxColumns() <= headers.length) sh.insertColumnsAfter(sh.getMaxColumns(), 1);
      headers.push(f.name); lower.push(f.name.toLowerCase());
      sh.getRange(1, headers.length).setValue(f.name).setFontWeight('bold');
      sh.getRange(2, headers.length, Math.max(1, sh.getMaxRows() - 1), 1).setNumberFormat('@');   // keep serials / dates as typed
    });
  });
  const col = {};
  headers.forEach(function (h, i) { if (h && col[h.toLowerCase()] == null) col[h.toLowerCase()] = i; });
  return { sh: sh, headers: headers, col: col };
}

function rowToAsset_(r, S) {
  const get = function (h) { const i = S.col[h.toLowerCase()]; return i == null ? '' : r[i]; };
  const fields = {};
  S.headers.forEach(function (h, i) {
    if (!h || ASSET_BASE.indexOf(h) >= 0) return;
    const v = cellText_(r[i]);
    if (v) fields[h] = v;
  });
  return {
    id: cellText_(get('Asset ID')), office: normOffice_(get('Office')) || cellText_(get('Office')), type: cellText_(get('Asset Type')),
    status: cellText_(get('Status')) || 'Spare', assignedTo: cellText_(get('Assigned To')), assignedEmail: cellText_(get('Assigned Email')), notes: cellText_(get('Notes')),
    createdAt: toMs_(get('Created At')), updatedAt: toMs_(get('Updated At')), updatedBy: cellText_(get('Updated By')), fields: fields
  };
}

function loadAssets_(S) {
  const last = S.sh.getLastRow();
  if (last < 2) return [];
  return S.sh.getRange(2, 1, last - 1, S.headers.length).getValues()
    .map(function (r, i) { const a = rowToAsset_(r, S); a.row = i + 2; return a; })
    .filter(function (a) { return a.id; });
}

function needAssets_(password) {
  const a = auth_(password);
  if (!a.assets) throw new Error('This password cannot open the Asset Tracker.');
  return a;
}
function assetActor_(a) {
  if (a.role === 'manager') return 'Manager';
  if (a.role === 'admin') return a.scopes.map(staffName_).join(', ');
  return 'Asset team';
}

/** Everything the Asset Tracker page needs in one call. */
function getAssetData(password) {
  needAssets_(password);
  const types = assetTypes_();
  const S = assetSheet_(types);
  claimPastedRows_(S);
  return {
    types: types, statuses: ASSET_STATUSES, offices: OFFICES, expirySoonDays: ASSET_EXPIRY_SOON_DAYS,
    assets: loadAssets_(S).map(function (x) { delete x.row; return x; }).sort(function (x, y) { return (y.updatedAt || 0) - (x.updatedAt || 0); })
  };
}

/**
 * Rows pasted straight into the "Assets" sheet (e.g. an old asset list) have no Asset ID yet.
 * Give each one an ID and fill Status / dates, so they show up in the tracker.
 */
function claimPastedRows_(S) {
  const last = S.sh.getLastRow();
  if (last < 2) return 0;
  const ci = function (h) { return S.col[h.toLowerCase()]; };
  const looksPasted = function (r) {
    return !cellText_(r[ci('Asset ID')]) && cellText_(r[ci('Asset Type')]) &&
      (cellText_(r[ci('Assigned To')]) || S.headers.some(function (h, i) { return ASSET_BASE.indexOf(h) < 0 && cellText_(r[i]); }));
  };
  if (!S.sh.getRange(2, 1, last - 1, S.headers.length).getValues().some(looksPasted)) return 0;
  return withLock_(function () {
    const rows = S.sh.getRange(2, 1, S.sh.getLastRow() - 1, S.headers.length).getValues();
    const props = PropertiesService.getScriptProperties();
    let next = Number(props.getProperty('ASSET_SEQ') || 0), n = 0;
    const now = new Date(), hist = SpreadsheetApp.getActive().getSheetByName(ASSET_HISTORY_SHEET);
    rows.forEach(function (r, i) {
      if (!looksPasted(r)) return;
      next++; n++;
      const id = 'AST-' + ('000' + next).slice(-4);
      r[ci('Asset ID')] = id;
      if (normOffice_(r[ci('Office')])) r[ci('Office')] = normOffice_(r[ci('Office')]);
      const st = ASSET_STATUSES.filter(function (x) { return x.toLowerCase() === cellText_(r[ci('Status')]).toLowerCase(); })[0];
      r[ci('Status')] = st || (cellText_(r[ci('Assigned To')]) ? 'Assigned' : 'Spare');
      if (!r[ci('Created At')]) r[ci('Created At')] = now;
      r[ci('Updated At')] = now; r[ci('Updated By')] = 'Pasted in sheet';
      S.sh.getRange(i + 2, 1, 1, S.headers.length).setValues([r]);
      hist.appendRow([now, id, 'Added (pasted in sheet)', cellText_(r[ci('Asset Type')]) + ' · ' + cellText_(r[ci('Office')]) + ' · ' + r[ci('Status')]
        + (cellText_(r[ci('Assigned To')]) ? ' → ' + cellText_(r[ci('Assigned To')]) : ''), 'Pasted in sheet']);
    });
    props.setProperty('ASSET_SEQ', String(next));
    return n;
  });
}

function fieldVisible_(f, values) {
  if (!f.showWhen) return true;
  return String(values[f.showWhen.field] || '').trim().toLowerCase() === f.showWhen.value.toLowerCase();
}

/**
 * Clean + check one asset (from the form or from an imported row). Throws a readable error.
 * Matching is forgiving: office / type / status / dropdown values ignore case, dates accept
 * yyyy-mm-dd, dd-mm-yyyy and dd/mm/yyyy, numbers accept "16 GB".
 */
function checkAsset_(data, types) {
  data = data || {};
  const lc = function (v) { return String(v == null ? '' : v).trim().toLowerCase(); };
  const type = types.filter(function (t) { return t.name.toLowerCase() === lc(data.type); })[0];
  const office = normOffice_(data.office);
  let status = ASSET_STATUSES.filter(function (s) { return s.toLowerCase() === lc(data.status); })[0];
  if (!office) throw new Error(data.office ? 'Unknown office "' + clean_(data.office, 40) + '" (use ' + OFFICES.join(', ') + ').' : 'Please choose the office.');
  if (!type) throw new Error(data.type ? 'Unknown asset type "' + clean_(data.type, 40) + '" (add it in the Asset Types sheet first).' : 'Please choose the asset type.');
  if (!status && data.autoStatus && !lc(data.status)) status = clean_(data.assignedTo, 80) ? 'Assigned' : 'Spare';
  if (!status) throw new Error(data.status ? 'Unknown status "' + clean_(data.status, 40) + '" (use ' + ASSET_STATUSES.join(', ') + ').' : 'Please choose the status.');
  const assignedTo = status === 'Assigned' || status === 'Under repair' ? clean_(data.assignedTo, 80) : '';
  if (status === 'Assigned' && !assignedTo) throw new Error('Please write who this ' + type.name.toLowerCase() + ' is assigned to.');
  const assignedEmail = assignedTo ? clean_(data.assignedEmail, 120).toLowerCase() : '';
  if (assignedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(assignedEmail)) throw new Error('Please check the email address "' + assignedEmail + '".');
  const notes = clean_(data.notes, 1000);

  // clean + check the type's own fields
  const raw = data.fields || {}, values = {}, missing = [];
  const rawKeys = {};
  Object.keys(raw).forEach(function (k) { rawKeys[k.toLowerCase()] = k; });
  type.fields.forEach(function (f) { const k = rawKeys[f.name.toLowerCase()]; values[f.name] = clean_(k == null ? '' : raw[k], 200); });
  type.fields.forEach(function (f) {   // normalise first, so "show only when" sees the final value
    const v = values[f.name];
    if (!v) return;
    if ((f.input === 'Dropdown' || f.input === 'Yes/No') && f.options.length) {
      let hit = f.options.filter(function (o) { return o.toLowerCase() === v.toLowerCase(); })[0];
      if (!hit && f.input === 'Yes/No') hit = /^(y|yes|true|1)$/i.test(v) ? 'Yes' : /^(n|no|false|0)$/i.test(v) ? 'No' : '';
      if (hit) values[f.name] = hit;
    }
    if (f.input === 'Number') { const m = v.match(/^\s*(-?\d+(?:\.\d+)?)\s*[a-zA-Z]*\s*$/); if (m) values[f.name] = m[1]; }
    if (f.input === 'Date' || f.input === 'Expiry date') values[f.name] = normDate_(v) || v;
  });
  type.fields.forEach(function (f) {
    if (!fieldVisible_(f, values)) { values[f.name] = ''; return; }
    const v = values[f.name];
    if (!v) { if (f.required) missing.push(f.name); return; }
    if ((f.input === 'Dropdown' || f.input === 'Yes/No') && f.options.length && f.options.indexOf(v) < 0) throw new Error(f.name + ' must be one of: ' + f.options.join(', ') + ' (got "' + v + '").');
    if (f.input === 'Number' && isNaN(Number(v))) throw new Error(f.name + ' must be a number (got "' + v + '").');
    if ((f.input === 'Date' || f.input === 'Expiry date') && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(f.name + ' must be a date like 2027-03-31 (got "' + v + '").');
  });
  if (missing.length) throw new Error('Please fill: ' + missing.join(', ') + '.');
  return { type: type, office: office, status: status, assignedTo: assignedTo, assignedEmail: assignedEmail, notes: notes, values: values };
}

/** "2027-03-31", "31-03-2027", "31/3/2027", "31.03.2027" or a Date → "yyyy-mm-dd" ('' if not a date). */
function normDate_(v) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, 'Asia/Kolkata', 'yyyy-MM-dd');
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/), y, mo, d;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/))) { d = +m[1]; mo = +m[2]; y = +m[3]; }   // Indian order: day first
  else return '';
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
  return y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2);
}

/** Add (no id) or update (with id) an asset. */
function saveAsset(password, data) {
  const a = needAssets_(password);
  data = data || {};
  const types = assetTypes_();
  const c = checkAsset_(data, types);
  const type = c.type, office = c.office, status = c.status, assignedTo = c.assignedTo, assignedEmail = c.assignedEmail, notes = c.notes, values = c.values;

  return withLock_(function () {
    const S = assetSheet_(types);
    const all = loadAssets_(S);
    const id = String(data.id || '');
    const old = id ? all.filter(function (x) { return x.id === id; })[0] : null;
    if (id && !old) throw new Error('Asset ' + id + ' not found.');
    type.fields.forEach(function (f) {
      if (!f.unique || !values[f.name]) return;
      const dup = all.filter(function (x) { return x.id !== id && String(x.fields[f.name] || '').toLowerCase() === values[f.name].toLowerCase(); })[0];
      if (dup) throw new Error(f.name + ' "' + values[f.name] + '" is already saved as ' + dup.id + ' (' + dup.type + ', ' + dup.office + ').');
    });
    const now = new Date(), by = assetActor_(a);
    let assetId = id, row = old ? old.row : 0;
    if (!old) {
      const props = PropertiesService.getScriptProperties();
      const next = Number(props.getProperty('ASSET_SEQ') || 0) + 1;
      props.setProperty('ASSET_SEQ', String(next));
      assetId = 'AST-' + ('000' + next).slice(-4);
      row = Math.max(S.sh.getLastRow(), 1) + 1;
    }
    const line = S.headers.map(function () { return ''; });
    const put = function (h, v) { const i = S.col[h.toLowerCase()]; if (i != null) line[i] = v; };
    put('Asset ID', assetId); put('Office', office); put('Asset Type', type.name); put('Status', status);
    put('Assigned To', assignedTo); put('Assigned Email', assignedEmail); put('Notes', notes);
    put('Created At', old && old.createdAt ? new Date(old.createdAt) : now); put('Updated At', now); put('Updated By', by);
    type.fields.forEach(function (f) { put(f.name, values[f.name]); });   // other types' columns stay blank

    // history
    let action = 'Added', changes = [];
    const show = function (v) { return v ? v : '–'; };
    if (old) {
      action = 'Updated';
      [['Office', old.office, office], ['Asset Type', old.type, type.name], ['Status', old.status, status],
       ['Assigned To', old.assignedTo, assignedTo], ['Assigned Email', old.assignedEmail, assignedEmail], ['Notes', old.notes, notes]].forEach(function (c) {
        if (String(c[1]) !== String(c[2])) changes.push(c[0] + ': ' + show(c[1]) + ' → ' + show(c[2]));
      });
      const names = {};
      Object.keys(old.fields).concat(Object.keys(values)).forEach(function (n) { names[n] = true; });
      Object.keys(names).forEach(function (n) {
        const o = old.fields[n] || '', v = values[n] || '';
        if (o !== v) changes.push(n + ': ' + show(o) + ' → ' + show(v));
      });
      if (old.assignedTo !== assignedTo || old.status !== status) {
        action = status === 'Assigned' ? 'Assigned to ' + assignedTo : status === 'Spare' ? 'Moved to spare' : 'Status: ' + status;
      }
      if (!changes.length) return { asset: rowToAsset_(line, S), changed: false };
    } else {
      changes.push(type.name + ' · ' + office + ' · ' + status + (assignedTo ? ' → ' + assignedTo : ''));
    }
    S.sh.getRange(row, 1, 1, line.length).setValues([line]);
    SpreadsheetApp.getActive().getSheetByName(ASSET_HISTORY_SHEET).appendRow([now, assetId, action, changes.join('; '), by]);
    return { asset: rowToAsset_(line, S), changed: true };
  });
}

function getAssetHistory(password, id) {
  needAssets_(password);
  setup_();
  const sh = SpreadsheetApp.getActive().getSheetByName(ASSET_HISTORY_SHEET);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, ASSET_HISTORY_HEADERS.length).getValues()
    .filter(function (r) { return String(r[1]) === String(id); })
    .map(function (r) { return { at: toMs_(r[0]), action: String(r[2]), changes: String(r[3]), by: String(r[4]) }; })
    .sort(function (x, y) { return y.at - x.at; });
}

const ASSET_IMPORT_MAX = 1000;
/**
 * Add many assets at once (from the template / a pasted list).
 * rows: [{office, type, status, assignedTo, assignedEmail, notes, fields:{}}]. Blank status = Assigned if a name is given, else Spare.
 * dryRun: only check, write nothing. Otherwise the good rows are added and the bad ones are skipped.
 * Returns {results:[{i, ok, error, id}], added}.
 */
function importAssets(password, rows, dryRun) {
  const a = needAssets_(password);
  if (!Array.isArray(rows) || !rows.length) throw new Error('No rows to import.');
  if (rows.length > ASSET_IMPORT_MAX) throw new Error('Too many rows: at most ' + ASSET_IMPORT_MAX + ' at a time.');
  const types = assetTypes_();
  const run = function () {
    const S = assetSheet_(types);
    const all = loadAssets_(S);
    const seen = {};   // unique field values already used: "field|value" -> who
    all.forEach(function (x) {
      const t = types.filter(function (tt) { return tt.name === x.type; })[0];
      (t ? t.fields : []).forEach(function (f) { if (f.unique && x.fields[f.name]) seen[f.name.toLowerCase() + '|' + String(x.fields[f.name]).toLowerCase()] = x.id; });
    });
    const results = [], good = [];
    rows.forEach(function (r, i) {
      try {
        const c = checkAsset_(Object.assign({}, r, { autoStatus: true }), types);
        c.type.fields.forEach(function (f) {
          if (!f.unique || !c.values[f.name]) return;
          const k = f.name.toLowerCase() + '|' + c.values[f.name].toLowerCase();
          if (seen[k]) throw new Error(f.name + ' "' + c.values[f.name] + '" is already ' + (String(seen[k]).indexOf('row ') === 0 ? 'in ' : 'saved as ') + seen[k] + '.');
          seen[k] = 'row ' + (i + 1) + ' of this list';
        });
        good.push(c); results.push({ i: i, ok: true });
      } catch (e) { results.push({ i: i, ok: false, error: e.message }); }
    });
    if (dryRun || !good.length) return { results: results, added: 0 };

    const props = PropertiesService.getScriptProperties();
    let next = Number(props.getProperty('ASSET_SEQ') || 0);
    const now = new Date(), by = assetActor_(a) + ' (import)';
    const lines = [], hist = [];
    good.forEach(function (c) {
      next++;
      const id = 'AST-' + ('000' + next).slice(-4);
      const line = S.headers.map(function () { return ''; });
      const put = function (h, v) { const k = S.col[h.toLowerCase()]; if (k != null) line[k] = v; };
      put('Asset ID', id); put('Office', c.office); put('Asset Type', c.type.name); put('Status', c.status);
      put('Assigned To', c.assignedTo); put('Assigned Email', c.assignedEmail); put('Notes', c.notes);
      put('Created At', now); put('Updated At', now); put('Updated By', by);
      c.type.fields.forEach(function (f) { put(f.name, c.values[f.name]); });
      lines.push(line);
      hist.push([now, id, 'Added (import)', c.type.name + ' · ' + c.office + ' · ' + c.status + (c.assignedTo ? ' → ' + c.assignedTo : ''), by]);
      c.id = id;
    });
    props.setProperty('ASSET_SEQ', String(next));
    const start = Math.max(S.sh.getLastRow(), 1) + 1;
    if (S.sh.getMaxRows() < start + lines.length - 1) S.sh.insertRowsAfter(S.sh.getMaxRows(), start + lines.length - 1 - S.sh.getMaxRows());
    S.sh.getRange(start, 1, lines.length, S.headers.length).setValues(lines);
    const hs = SpreadsheetApp.getActive().getSheetByName(ASSET_HISTORY_SHEET);
    hs.getRange(hs.getLastRow() + 1, 1, hist.length, hist[0].length).setValues(hist);
    let g = 0;
    results.forEach(function (r) { if (r.ok) r.id = good[g++].id; });
    return { results: results, added: good.length };
  };
  return dryRun ? run() : withLock_(run);
}


/* ======================================================================
 *  EMAIL ALERTS
 *  Who gets which email is managed in the "Email Alerts" sheet:
 *  one row per person, tick the checkbox for each alert they should get.
 * ====================================================================== */

const ALERT_SHEET = 'Email Alerts';
const ALERT_HEADERS = ['Email', 'Name', 'New IT ticket / task', 'New Infra / Suggestion / task', 'IT ticket / task delayed', 'Daily summary (6 PM)', 'Infra task delayed', 'Offices (blank = all)'];
const ALERT_COL = { newIT: 2, newInfra: 3, delay: 4, daily: 5, delayInfra: 6 };
const ALERT_OFFICE_COL = 7;
const ALERT_NOTE = 'How to use: add one email per row and tick the alerts this person should get. Untick or delete the row to stop. '
  + 'Column H: write the offices this person should get emails for (e.g. "Bangalore" or "Nagpur, Gurgaon"). Leave it blank for all offices.';
const DAILY_SUMMARY_HOUR = 18; // 6 PM IST (Google sends it between 6:00 and 7:00)

function ensureAlertSheet_(ss) {
  let sh = ss.getSheetByName(ALERT_SHEET);
  if (sh) {
    // older sheet without the "Infra task delayed" column: add it
    if (String(sh.getRange(1, 7).getValue()) !== ALERT_HEADERS[6]) {
      sh.getRange(1, 7).setValue(ALERT_HEADERS[6]).setFontWeight('bold').setBackground('#e6f7f2');
      sh.getRange(2, 7, 100, 1).insertCheckboxes();
      sh.setColumnWidth(7, 170);
    }
    // older sheet without the "Offices" column: add it
    if (String(sh.getRange(1, 8).getValue()) !== ALERT_HEADERS[7]) {
      sh.getRange(1, 8).setValue(ALERT_HEADERS[7]).setFontWeight('bold').setBackground('#e6f7f2');
      sh.setColumnWidth(8, 180);
      sh.getRange(1, 9).setValue(ALERT_NOTE);
    }
    return sh;
  }
  sh = ss.insertSheet(ALERT_SHEET);
  sh.getRange(1, 1, 1, ALERT_HEADERS.length).setValues([ALERT_HEADERS]).setFontWeight('bold').setBackground('#e6f7f2');
  sh.setFrozenRows(1);
  sh.getRange(2, 3, 100, 5).insertCheckboxes();
  sh.setColumnWidth(1, 240); sh.setColumnWidth(2, 140);
  for (let col = 3; col <= 7; col++) sh.setColumnWidth(col, 170);
  sh.setColumnWidth(8, 180);
  let me = '';
  try { me = Session.getEffectiveUser().getEmail(); } catch (e) {}
  if (me) sh.getRange(2, 1, 1, 8).setValues([[me, 'Manager', true, true, true, true, true, '']]);
  sh.getRange(1, 9).setValue(ALERT_NOTE);
  return sh;
}

/** Rows ticked for `key`: [{ email, offices: [] }] — offices [] means all offices. */
function recipientRows_(key) {
  const sh = ensureAlertSheet_(SpreadsheetApp.getActive());
  const last = sh.getLastRow();
  if (last < 2) return [];
  const out = [];
  sh.getRange(2, 1, last - 1, ALERT_HEADERS.length).getValues().forEach(function (r) {
    const email = String(r[0] || '').trim();
    const on = r[ALERT_COL[key]] === true || String(r[ALERT_COL[key]]).toUpperCase() === 'TRUE';
    if (!on || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    const raw = String(r[ALERT_OFFICE_COL] || '').split(/[,;\/]/).map(function (x) { return x.trim(); }).filter(String);
    // an office name we don't recognise is kept as-is, so it matches nothing (instead of silently meaning "all")
    const offices = raw.map(function (x) { return normOffice_(x) || x; });
    out.push({ email: email, offices: offices });
  });
  return out;
}

/** Emails of everyone ticked for `key` who wants emails for `office` (or for all offices). */
function recipients_(key, office) {
  const out = [];
  recipientRows_(key).forEach(function (r) {
    if (office && r.offices.length && r.offices.indexOf(office) < 0) return;
    if (out.indexOf(r.email) < 0) out.push(r.email);
  });
  return out;
}

function appUrl_() { if (PAGE_URL) return PAGE_URL; try { return ScriptApp.getService().getUrl() || ''; } catch (e) { return ''; } }

function fmtIst_(ms) {
  return ms ? Utilities.formatDate(new Date(ms), 'Asia/Kolkata', 'd MMM, h:mm a') : '';
}
function escHtml_(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
  });
}

function sendMail_(to, subject, title, bodyHtml) {
  if (!to.length) return;
  const url = appUrl_();
  const html = '<div style="font-family:Inter,Arial,sans-serif;max-width:640px;color:#1e2124;font-size:14px;line-height:20px">'
    + '<div style="padding:14px 18px;border-radius:12px 12px 0 0;background:linear-gradient(90deg,#007ac8,#009378);color:#fff">'
    + '<div style="font-size:12px;opacity:.9">Habuild · IT &amp; Infra Helpdesk</div>'
    + '<div style="font-size:18px;font-weight:700;margin-top:2px">' + title + '</div></div>'
    + '<div style="border:1px solid #d5dde1;border-top:0;border-radius:0 0 12px 12px;padding:18px">' + bodyHtml
    + (url ? '<p style="margin:18px 0 0"><a href="' + url + '" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#009378;color:#fff;text-decoration:none;font-weight:700">Open Helpdesk</a></p>' : '')
    + '</div></div>';
  try {
    MailApp.sendEmail({ to: to.join(','), subject: subject, htmlBody: html, name: 'Habuild Helpdesk' });
  } catch (e) {
    console.error('Email failed: ' + e.message);
  }
}

function ticketTable_(t) {
  const rows = [['Ticket', t.id], ['Office', t.office], ['Type', t.type], ['Issue', t.category], ['Raised by', t.mobile ? t.name + ' (' + t.mobile + ')' : t.name],
    ['Department', t.department], ['PC / Laptop', t.pcNo], ['Location', t.location], ['Raised at', fmtIst_(t.createdAt)],
    ['Time given', t.timeGiven], ['Due by', t.dueAt ? fmtIst_(t.dueAt) : ''], ['Details', t.description]];
  return '<table style="border-collapse:collapse;width:100%">' + rows.filter(function (r) { return r[1]; }).map(function (r) {
    return '<tr><td style="padding:6px 10px 6px 0;color:#64727a;white-space:nowrap;vertical-align:top">' + r[0]
      + '</td><td style="padding:6px 0;font-weight:600;white-space:pre-wrap">' + escHtml_(r[1]) + '</td></tr>';
  }).join('') + '</table>';
}

/* ---- 1. New ticket ---- */
function alertNewTicket_(t) {
  try {
    const it = family_(t) === 'IT', task = isTask_(t);
    const to = recipients_(it ? 'newIT' : 'newInfra', t.office);
    const label = task ? 'New task from Manager' : t.type === TYPE_SUG ? 'New suggestion' : it ? 'New IT ticket' : 'New Infra issue';
    const what = t.type === TYPE_SUG ? (t.description.length > 50 ? t.description.slice(0, 50) + '…' : t.description) : t.category;
    sendMail_(to, label + ' ' + t.id + ' (' + t.office + '): ' + what + (task ? ' · due ' + fmtIst_(t.dueAt) : ' · ' + t.name),
      label + ' · ' + escHtml_(t.id),
      (task ? '<p style="margin:0 0 12px;color:#00776a;font-weight:600">⏱ Time given: ' + escHtml_(t.timeGiven) + ' — please finish by ' + fmtIst_(t.dueAt) + '.</p>'
        : it ? '<p style="margin:0 0 12px;color:#00776a;font-weight:600">⏱ ' + (t.queuePos > 1
            ? 'Queue position #' + t.queuePos + ' — the ' + SLA_MINUTES + '-min clock starts when the tickets before it are resolved.'
            : 'Please resolve within ' + SLA_MINUTES + ' minutes.') + '</p>' : '')
      + ticketTable_(t));
  } catch (e) { console.error('alertNewTicket_: ' + e.message); }
}

/* ---- 2. Delay (runs every 5 minutes) ---- */
function checkDelayedTickets() {
  const sh = ticketsSheet_();
  const last = sh.getLastRow();
  if (last < 2) return;
  const now = Date.now();
  // only during office hours (+10 min) — tickets can't become late outside them
  const day = istDayStart_(now), minOfDay = (now - day) / 60000;
  if (!isWorkDay_(day, holidaySet_()) || minOfDay < OFFICE_START_MIN || minOfDay > OFFICE_END_MIN + 10) return;
  const late = [];
  loadTickets_().forEach(function (t) {
    if (t.status !== 'Resolved' && t.dueAt && now > t.dueAt && now - t.dueAt < DAY_MS && !t.delayAlertSent) {
      late.push({ t: t, row: findRow_(sh, t.id) });
    }
  });
  if (!late.length) return;
  late.forEach(function (x) {
    const t = x.t, task = isTask_(t);
    const to = recipients_(family_(t) === 'IT' ? 'delay' : 'delayInfra', t.office);
    const what = task ? 'Task' : 'IT ticket';
    sendMail_(to, '⚠ ' + what + ' delayed: ' + t.id + ' (' + t.office + ') · ' + t.category + (task ? '' : ' · ' + t.name),
      '⚠ ' + escHtml_(t.id) + ' missed its deadline',
      '<p style="margin:0 0 12px;color:#b01209;font-weight:600">This ' + what.toLowerCase() + ' is still <b>' + escHtml_(t.status)
        + '</b> after ' + escHtml_(task ? t.timeGiven : SLA_MINUTES + ' min') + ' (office time). Please finish it and add the delay reason.</p>' + ticketTable_(t));
    sh.getRange(x.row, C['Delay Alert Sent'] + 1).setValue(new Date());
  });
}

/* ---- 3. Daily summary (runs once a day around 6 PM IST) ---- */
function sendDailySummary() {
  const holidays = holidaySet_();
  const now = Date.now();
  const dayStart = istDayStart_(now);
  if (!isWorkDay_(dayStart, holidays)) return;
  // people who want the same offices get the same email
  const groups = {};
  recipientRows_('daily').forEach(function (r) {
    const k = r.offices.slice().sort().join(',');
    if (!groups[k]) groups[k] = { offices: r.offices, to: [] };
    if (groups[k].to.indexOf(r.email) < 0) groups[k].to.push(r.email);
  });
  const keys = Object.keys(groups);
  if (!keys.length) return;
  const everything = loadTickets_();
  keys.forEach(function (k) {
    const g = groups[k];
    const all = g.offices.length ? everything.filter(function (t) { return g.offices.indexOf(t.office) >= 0; }) : everything;
    dailySummaryMail_(g.to, all, g.offices, now, dayStart);
  });
}

function dailySummaryMail_(to, all, offices, now, dayStart) {
  const where = offices.length ? ' · ' + offices.join(', ') : '';
  const today = all.filter(function (t) { return t.createdAt >= dayStart; });
  const resolvedToday = all.filter(function (t) { return t.resolvedAt && t.resolvedAt >= dayStart; });
  const pending = all.filter(function (t) { return t.status !== 'Resolved'; });
  const itRes = resolvedToday.filter(function (t) { return t.type === TYPE_IT; });
  const onTime = itRes.filter(function (t) { return !t.delayed; }).length;
  const lateToday = all.filter(function (t) { return t.dueAt && (t.delayed ? t.resolvedAt >= dayStart || t.createdAt >= dayStart : (t.status !== 'Resolved' && now > t.dueAt)); });
  const count = function (list, type) { return list.filter(function (t) { return t.type === type; }).length; };

  const tile = function (label, value, color) {
    return '<td style="padding:10px 12px;border:1px solid #d5dde1;border-radius:10px;text-align:center">'
      + '<div style="font-size:22px;font-weight:800;color:' + (color || '#141d22') + '">' + value + '</div>'
      + '<div style="font-size:12px;color:#64727a">' + label + '</div></td>';
  };
  const list = function (title, items, render) {
    if (!items.length) return '';
    return '<h3 style="font-size:15px;margin:20px 0 8px">' + title + ' (' + items.length + ')</h3>'
      + '<table style="border-collapse:collapse;width:100%;font-size:13px">' + items.map(render).join('') + '</table>';
  };
  const td = function (s, bold) { return '<td style="padding:6px 8px;border-bottom:1px solid #e9eef1;vertical-align:top' + (bold ? ';font-weight:600' : '') + '">' + s + '</td>'; };

  const body =
    '<table style="border-collapse:separate;border-spacing:6px;width:100%"><tr>'
    + tile('Raised today', today.length)
    + tile('Resolved today', resolvedToday.length, '#16a34a')
    + tile('Pending now', pending.length, pending.length ? '#c04a20' : '#16a34a')
    + tile('IT on time', itRes.length ? Math.round(onTime / itRes.length * 100) + '%' : '–')
    + '</tr></table>'
    + '<p style="margin:8px 6px;color:#4c545c">Today: ' + count(today, TYPE_IT) + ' IT · ' + count(today, TYPE_INFRA) + ' Infra · ' + count(today, TYPE_SUG) + ' Suggestions · ' + (count(today, TYPE_TASK_IT) + count(today, TYPE_TASK_INFRA)) + ' Manager tasks</p>'
    + list('⚠ Late tickets & tasks', lateToday, function (t) {
        return '<tr>' + td(escHtml_(t.id), true) + td(escHtml_(t.category)) + td(escHtml_([t.name, t.pcNo, t.office].filter(String).join(' · ')))
          + td(t.delayReason ? escHtml_(t.delayReason) : '<span style="color:#b01209;font-weight:600">No reason given</span>') + '</tr>';
      })
    + list('Still pending', pending, function (t) {
        return '<tr>' + td(escHtml_(t.id), true) + td(escHtml_(t.type)) + td(escHtml_(t.category === 'Suggestion' ? t.description.slice(0, 60) : t.category))
          + td(escHtml_(t.name) + ' · ' + escHtml_(t.office)) + td('since ' + fmtIst_(t.createdAt)) + '</tr>';
      })
    + list('Resolved today', resolvedToday, function (t) {
        return '<tr>' + td(escHtml_(t.id), true) + td(escHtml_(t.category === 'Suggestion' ? t.description.slice(0, 60) : t.category))
          + td(escHtml_(t.name)) + td(t.dueAt ? (t.delayed ? '<span style="color:#b01209">Late</span>' : 'On time') : '') + '</tr>';
      });

  sendMail_(to, 'Helpdesk daily summary' + where + ' · ' + Utilities.formatDate(new Date(now), 'Asia/Kolkata', 'd MMM yyyy')
    + ' · ' + today.length + ' raised, ' + pending.length + ' pending',
    'Daily summary' + escHtml_(where) + ' · ' + Utilities.formatDate(new Date(now), 'Asia/Kolkata', 'EEE, d MMM'), body);
}

/** Creates the two schedules (safe to run again — removes old copies first). */
function setupAlertTriggers_() {
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    const fn = tr.getHandlerFunction();
    if (fn === 'checkDelayedTickets' || fn === 'sendDailySummary') ScriptApp.deleteTrigger(tr);
  });
  ScriptApp.newTrigger('checkDelayedTickets').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('sendDailySummary').timeBased().everyDays(1).atHour(DAILY_SUMMARY_HOUR).inTimezone('Asia/Kolkata').create();
}

/** Optional: run from the editor to receive a test daily summary right now. */
function testDailySummary() { sendDailySummary(); }
