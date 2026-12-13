/**
 * Habuild IT & Infra Helpdesk — Google Apps Script backend
 * Data lives in this Google Sheet: "Tickets", "Replies", "Holidays".
 *
 * PASSWORDS ARE NOT IN THIS FILE (so the code can be shared / put on GitHub safely).
 * Set them in Apps Script → Project Settings (⚙️) → Script Properties:
 *   ADMIN_PASSWORD    Dipesh (IT) — IT Support tickets
 *   INFRA_PASSWORD    Infra team — Infra issues & suggestions
 *   MANAGER_PASSWORD  Manager — reports and all tickets
 * If the same person handles IT and Infra, give ADMIN_PASSWORD and INFRA_PASSWORD the same value.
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

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const TICKET_HEADERS = ['Ticket ID', 'Created At', 'Name', 'Mobile', 'PC No', 'Department', 'Category',
  'Description', 'Status', 'Due At', 'In Progress At', 'Resolved At', 'Resolution (office min)',
  'Delayed', 'Delay Reason', 'Last Reply By', 'Last Updated', 'Type', 'Location', 'Attachments', 'Delay Alert Sent', 'Time Given', 'Work Start At', 'Wait (office min)', 'Linked To'];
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
  addStaffReply: addStaffReply, updateTicket: updateTicket, createTask: createTask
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
  ['admin', 'infra', 'manager'].forEach(function (k) {
    if (!P[k]) Logger.log('⚠️ ' + k.toUpperCase() + '_PASSWORD is not set. Add it in Project Settings → Script Properties.');
  });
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

function passwords_() {
  const p = PropertiesService.getScriptProperties();
  const get = function (k) { return String(p.getProperty(k) || '').trim(); };
  return { admin: get('ADMIN_PASSWORD'), infra: get('INFRA_PASSWORD'), manager: get('MANAGER_PASSWORD') };
}

/** Returns { role: 'admin' | 'manager', scopes: ['IT', 'Infra'] } */
function auth_(password) {
  const P = passwords_();
  if (!P.admin && !P.infra && !P.manager) throw new Error('Passwords are not set yet. Add ADMIN_PASSWORD, INFRA_PASSWORD and MANAGER_PASSWORD in Apps Script → Project Settings → Script Properties.');
  password = String(password || '');
  if (password && password === P.manager) return { role: 'manager', scopes: ['IT', 'Infra'] };
  const scopes = [];
  if (password && password === P.admin) scopes.push('IT');
  if (password && password === P.infra) scopes.push('Infra');
  if (scopes.length) return { role: 'admin', scopes: scopes };
  throw new Error('Incorrect password.');
}
function family_(t) { return (t.type === TYPE_IT || t.type === TYPE_TASK_IT) ? 'IT' : 'Infra'; }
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
  const q = all.filter(function (t) { return t.type === TYPE_IT && !(t.linkedTo && byId[t.linkedTo]); })
    .sort(function (a, b) { return a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1); });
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
  // linked tickets: no clock of their own
  all.forEach(function (t) {
    if (t.linkedTo && byId[t.linkedTo]) { t.dueAt = null; t.queuePos = null; t.delayed = byId[t.linkedTo].delayed && t.status === 'Resolved'; }
  });
  return all;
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
    serverNow: Date.now()
  };
}

function createTicket(form) {
  const type = clean_(form.type, 30);
  const t = {
    name: clean_(form.name, 80), mobile: cleanMobile_(form.mobile), pcNo: clean_(form.pcNo, 40),
    department: clean_(form.department, 60), category: clean_(form.category, 60),
    description: clean_(form.description, 1000), location: clean_(form.location, 80)
  };
  if (type === TYPE_SUG) t.category = 'Suggestion';
  if (!t.name || t.mobile.length !== 10 || !t.department) throw new Error('Name, 10-digit mobile and Department are required.');
  if (type === TYPE_IT) {
    if (IT_CATEGORIES.indexOf(t.category) < 0) throw new Error('Please choose an IT issue type.');
    if (!t.pcNo) throw new Error('PC number is required for IT Support tickets.');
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
    row[C['Type']] = type; row[C['Location']] = t.location;
    ticketsSheet_().appendRow(row);
    return { id: id, type: type, dueAt: due, createdAt: now };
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
    row[C['Type']] = type; row[C['Location']] = location; row[C['Time Given']] = dl[0];
    ticketsSheet_().appendRow(row);
    return { id: id, type: type, dueAt: due, createdAt: now, timeGiven: dl[0] };
  });
  alertNewTicket_({ id: saved.id, type: type, category: title, description: description, location: location, name: 'Manager',
    mobile: '', department: '', pcNo: '', createdAt: saved.createdAt, dueAt: saved.dueAt, timeGiven: dl[0] });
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
  const a = auth_(password);
  return loadTickets_(function (t) { return a.scopes.indexOf(family_(t)) >= 0; });
}

function loadOne_(sh, id, a) {
  const row = findRow_(sh, id);
  if (row < 0) throw new Error('Ticket not found.');
  const t = rowToTicket_(sh.getRange(row, 1, 1, TICKET_HEADERS.length).getValues()[0]);
  if (a && a.scopes.indexOf(family_(t)) < 0) throw new Error('You do not have access to this ticket.');
  return { row: row, t: t };
}

function addStaffReply(password, id, message) {
  const a = auth_(password);
  const msg = clean_(message, 1000);
  if (!msg) throw new Error('Message is empty.');
  return withLock_(function () {
    const sh = ticketsSheet_();
    const x = loadOne_(sh, id, a);
    const author = a.role === 'manager' ? 'Manager' : (family_(x.t) === 'IT' ? 'Dipesh (IT)' : 'Infra Team');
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
    if (a.scopes.indexOf(family_(t)) < 0) throw new Error('You do not have access to this ticket.');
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
        addReplyRow_(cid, family_(t) === 'IT' ? 'Dipesh (IT)' : 'Infra Team', 'admin',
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
 *  EMAIL ALERTS
 *  Who gets which email is managed in the "Email Alerts" sheet:
 *  one row per person, tick the checkbox for each alert they should get.
 * ====================================================================== */

const ALERT_SHEET = 'Email Alerts';
const ALERT_HEADERS = ['Email', 'Name', 'New IT ticket / task', 'New Infra / Suggestion / task', 'IT ticket / task delayed', 'Daily summary (6 PM)', 'Infra task delayed'];
const ALERT_COL = { newIT: 2, newInfra: 3, delay: 4, daily: 5, delayInfra: 6 };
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
    return sh;
  }
  sh = ss.insertSheet(ALERT_SHEET);
  sh.getRange(1, 1, 1, ALERT_HEADERS.length).setValues([ALERT_HEADERS]).setFontWeight('bold').setBackground('#e6f7f2');
  sh.setFrozenRows(1);
  sh.getRange(2, 3, 100, 5).insertCheckboxes();
  sh.setColumnWidth(1, 240); sh.setColumnWidth(2, 140);
  for (let col = 3; col <= 7; col++) sh.setColumnWidth(col, 170);
  let me = '';
  try { me = Session.getEffectiveUser().getEmail(); } catch (e) {}
  if (me) sh.getRange(2, 1, 1, 7).setValues([[me, 'Manager', true, true, true, true, true]]);
  sh.getRange(1, 9).setValue('How to use: add one email per row and tick the alerts this person should get. Untick or delete the row to stop.');
  return sh;
}

/** Emails of everyone whose checkbox is ticked for `key` (newIT | newInfra | delay | daily). */
function recipients_(key) {
  const sh = ensureAlertSheet_(SpreadsheetApp.getActive());
  const last = sh.getLastRow();
  if (last < 2) return [];
  const out = [];
  sh.getRange(2, 1, last - 1, ALERT_HEADERS.length).getValues().forEach(function (r) {
    const email = String(r[0] || '').trim();
    const on = r[ALERT_COL[key]] === true || String(r[ALERT_COL[key]]).toUpperCase() === 'TRUE';
    if (on && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && out.indexOf(email) < 0) out.push(email);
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
  const rows = [['Ticket', t.id], ['Type', t.type], ['Issue', t.category], ['Raised by', t.mobile ? t.name + ' (' + t.mobile + ')' : t.name],
    ['Department', t.department], ['PC No', t.pcNo], ['Location', t.location], ['Raised at', fmtIst_(t.createdAt)],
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
    const to = recipients_(it ? 'newIT' : 'newInfra');
    const label = task ? 'New task from Manager' : t.type === TYPE_SUG ? 'New suggestion' : it ? 'New IT ticket' : 'New Infra issue';
    const what = t.type === TYPE_SUG ? (t.description.length > 50 ? t.description.slice(0, 50) + '…' : t.description) : t.category;
    sendMail_(to, label + ' ' + t.id + ': ' + what + (task ? ' · due ' + fmtIst_(t.dueAt) : ' · ' + t.name),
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
    const to = recipients_(family_(t) === 'IT' ? 'delay' : 'delayInfra');
    const what = task ? 'Task' : 'IT ticket';
    sendMail_(to, '⚠ ' + what + ' delayed: ' + t.id + ' · ' + t.category + (task ? '' : ' · ' + t.name),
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
  const to = recipients_('daily');
  if (!to.length) return;
  const all = loadTickets_();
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
        return '<tr>' + td(escHtml_(t.id), true) + td(escHtml_(t.category)) + td(escHtml_(t.name) + ' · ' + escHtml_(t.pcNo))
          + td(t.delayReason ? escHtml_(t.delayReason) : '<span style="color:#b01209;font-weight:600">No reason given</span>') + '</tr>';
      })
    + list('Still pending', pending, function (t) {
        return '<tr>' + td(escHtml_(t.id), true) + td(escHtml_(t.type)) + td(escHtml_(t.category === 'Suggestion' ? t.description.slice(0, 60) : t.category))
          + td(escHtml_(t.name)) + td('since ' + fmtIst_(t.createdAt)) + '</tr>';
      })
    + list('Resolved today', resolvedToday, function (t) {
        return '<tr>' + td(escHtml_(t.id), true) + td(escHtml_(t.category === 'Suggestion' ? t.description.slice(0, 60) : t.category))
          + td(escHtml_(t.name)) + td(t.dueAt ? (t.delayed ? '<span style="color:#b01209">Late</span>' : 'On time') : '') + '</tr>';
      });

  sendMail_(to, 'Helpdesk daily summary · ' + Utilities.formatDate(new Date(now), 'Asia/Kolkata', 'd MMM yyyy')
    + ' · ' + today.length + ' raised, ' + pending.length + ' pending',
    'Daily summary · ' + Utilities.formatDate(new Date(now), 'Asia/Kolkata', 'EEE, d MMM'), body);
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
