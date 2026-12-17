# Habuild IT & Infra Helpdesk: project notes (handover for Claude)

> **How to use this (for the manager):** start a new chat with Claude and attach 3 things:
> 1. this file (PROJECT_NOTES.md),
> 2. the **current** `Code.gs`,
> 3. the **current** `Index.html`.
>
> Copy both code files from Apps Script (Extensions → Apps Script) so Claude works on the live version.
> Then write: *"Ye hamara IT & Infra Helpdesk hai, notes padh lo. Mujhe isme ___ add karna hai."*
>
> Passwords are NOT in the code (they live in Script Properties since 13 Dec 2026), so the code is safe to share. If the code is on GitHub (repo with `index.html` = Index.html), Claude can read it from there.

---

## 1. What it is
An internal ticketing dashboard for the Habuild office. The **manager** (owner of this project) uses it to track:
- **IT Support** tickets: CPU error, mouse, keyboard, mouse pad, headphone, slow system, internet, other. They go to **Dipesh** (IT), who must solve each within **30 office-minutes**. If he is late, he **must write a delay reason** before he can resolve the ticket.
- **Infra Issues**: AC, lights/fans, electricity, furniture, washroom/water, cleanliness, pantry, other. **No time limit**; the message shown is "We will fix this as soon as possible."
- **Suggestions**: free-text ideas, no time limit.

Each ticket has a chat thread. The person who raised it and the staff can both reply, and both sides see the replies.

### Offices (added 14 Dec 2026)
- Offices: **Nagpur, Bangalore, Gurgaon** (`OFFICES`). The raise form asks "Your office" (required, remembered in localStorage). The "PC no. / Laptop model" field is now **optional** (laptop users use it too).
- **Each office has its own IT person and its own Infra person** (user's choice), so each office has its **own login and its own IT queue**. Scopes are `"IT@Nagpur"`, `"Infra@Bangalore"`, etc.
- Tickets raised before offices existed (blank Office column) count as **Nagpur** (`DEFAULT_OFFICE`, user's choice).
- Linking same-issue tickets also requires the same office. Manager tasks pick an office + team.
- Reply author names: `STAFF_NAMES` (`IT@Nagpur` = "Dipesh (IT)", `Infra@Nagpur` = "Infra Team"); others default to "IT Team (Bangalore)" etc. `getConfig().teamNames` gives these to the page.

### Asset Tracker (added 14 Dec 2026)
- A fifth tab, **Asset tracker**, opened by `ASSET_PASSWORD` or the manager password (`auth_().assets`).
- The form flow is office → asset type → that type's fields → status (`Assigned` / `Spare` / `Under repair` / `Retired`) + "Assigned to" (required when Assigned) + notes.
- **Fields are configured in the "Asset Types" sheet, not in code.** Each row is `Asset Type | Field | Input | Options | Required | Show only when | No duplicates`.
  - Inputs: Text, Number, Date, Expiry date, Dropdown, Yes/No.
  - "Show only when" is `Field = Value` (e.g. Warranty Expiry shows only when `Warranty = Yes`).
  - "No duplicates" makes the server reject a value another asset already has (case-insensitive).
- Defaults:
  - Laptop: Model, Serial No (unique), OS (Windows/Mac), Chip (shown when OS = Mac), Processor (shown when OS = Windows), RAM (GB) (Number), OS version, Model year (Number), Warranty (Yes/No), Warranty Expiry (Expiry date, shown when Warranty = Yes). Chip..Model year are optional (added 17 Dec, from the Bangalore team's laptop sheet).
  - Mobile: Model, IMEI / Serial No (unique), Warranty, Warranty Expiry.
  - Monitor: Model, Size (Dropdown), Serial No (unique, optional).
  - Built-in "Assigned Email" (optional, validated, kept only while someone is assigned) and Notes (textarea, 1000 chars).
  - Import (17 Dec): `importAssets(pw, rows, dryRun)` in the API whitelist. Every row goes through `checkAsset_` (shared with `saveAsset`; forgiving: case-insensitive office/type/status/options, y/n, dates dd-mm-yyyy|dd/mm/yyyy|yyyy-mm-dd via `normDate_`, "16 GB" → 16), plus unique checks against the sheet AND earlier rows of the same list. dryRun returns per-row `{i, ok, error}` and writes nothing; the real run (under the lock) writes the good rows in one `setValues`, history "Added (import)", by "<actor> (import)". Max 1000 rows. Empty status → Assigned if a name, else Spare (`autoStatus`).
  - Client (Index.html "asset import" block): template CSV built in the browser (BOM, all fields or one type's), CSV/TSV parser (`parseTable`, auto-detects tab / ; / ,), header mapping `mapRows` with `IMP_BASE` / `IMP_ALIAS` (Employee, Email, Device, Memory (GB), Serial number, macOS → OS version + OS = Mac…), unknown columns → Notes (checkbox), defaults for empty cells (office, type, the type's dropdown fields). .xlsx is refused with a hint. Auto-refresh is paused while the import panel is open.
  - `claimPastedRows_` (run in `getAssetData`): rows pasted into the Assets sheet with no Asset ID but with an Asset Type get an ID, a normalised office, a status (Assigned if Assigned To filled, else Spare), dates and a history line "Added (pasted in sheet)". Pasted values are not validated.
- Expiry-date fields show a red chip when past and an amber chip within 30 days (`ASSET_EXPIRY_SOON_DAYS`). The list has KPIs, office/type/status filters, search, a detail view, Edit, "Move to spare" and a per-asset history.

**Language:** the UI is all **English** (user asked). The manager chats in Hinglish, so reply to them in Hinglish.

### Manager tasks (added 9 Dec 2026)
- **Assigning a task:** the manager opens **Manager reports → "+ Assign a task"** and fills in:
  - Team: IT (→ Dipesh) or Infra (→ infra team);
  - Task title (required);
  - Details and Location/PC (both optional);
  - **Time given:** 30 min / 1 hour / 2 hours / 4 hours / 6 hours / 1 day / 2 days / 3 days / 1 week.
- **How time is counted:** in **office time**. 1 day = 8 office hours; 1 week = 6 office days (`TASK_DEADLINES` in Code.gs).
- **How it is stored:** `type` = `IT Task` or `Infra Task`, ID `TSK-0001` (counter `TICKET_SEQ_TSK`), Name `Manager`, column `Time Given`.
- **How it behaves:** it shows in the right team's Admin list with a countdown (shown as "8h left" when more than an hour remains). A delay reason is required after the deadline. It triggers the new-task and delay emails. The reports have a "Manager tasks" KPI group and a "Tasks" filter.
- Only the manager can create tasks (`createTask(pw, form)`, server-checked). Tasks don't appear in "My tickets", because they have no mobile number.
- **General rule now:** any ticket with a `dueAt` has a deadline, a timer and the delay logic. IT Support gets 30 min automatically; tasks get the chosen time; Infra issues and Suggestions have no due date.

## 2. Tech stack and where it lives
- **Google Apps Script web app** bound to a **Google Sheet** (free; no other hosting).
  - `Code.gs`: server: all logic, plus the Sheet and Drive read/write.
  - `Index.html`: the whole UI (HTML + CSS + JS in one file), served by `doGet()`. All server calls go through `api(name, ...args)`: inside Apps Script it uses `google.script.run`; anywhere else it POSTs `{fn, args}` as `text/plain` (no CORS preflight) to `API_URL` (the `/exec` link), and `doPost()` answers `{ok, result}` / `{ok:false, error}` via ContentService. Only the functions in `API_FUNCTIONS` (Code.gs) can be called this way.
  - **GitHub Pages copy (added 13 Dec 2026):** the same file is uploaded as `index.html` to a public GitHub repo with `API_URL` filled in. Same pattern as the user's earlier Gym-Checkin app. Benefit: no grey "created by a Google Apps Script user" banner, and a github.io link. Both links work at once. `PAGE_URL` in Code.gs sets the link used in emails.
- Deployed as a web app: **Execute as: Me**, **Who has access: Anyone**. Anyone with the link can open it without a Google login, because **not all team members have Habuild email** (key requirement).
- Data is stored in the Sheet, in tabs: `Tickets`, `Replies`, `Holidays`, `Email Alerts`, `Assets`, `Asset Types`, `Asset History`.
- Photo/video attachments go to the owner's Google Drive, in the folder **"IT Helpdesk Attachments"** (folder id is kept in ScriptProperties `ATTACH_FOLDER_ID`). Files are shared "anyone with link: view" so admins can open them without logging in.
- **To update the app:** paste the new code, then **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. This keeps the same URL. Never use "New deployment", which creates a new URL.

## 3. Roles and login (no Google login, just passwords)
| Who | How | Sees |
|---|---|---|
| Team member | no login; identified by **10-digit mobile number** | "Raise a ticket", plus "My tickets" (looked up by mobile) where they can reply |
| Nagpur IT (Dipesh) | `ADMIN_PASSWORD` (or `IT_PASSWORD_NAGPUR`) → Admin tab | scope `IT@Nagpur` |
| Nagpur Infra team | `INFRA_PASSWORD` (or `INFRA_PASSWORD_NAGPUR`) → Admin tab | scope `Infra@Nagpur` |
| Other offices | `IT_PASSWORD_BANGALORE`, `INFRA_PASSWORD_BANGALORE`, `IT_PASSWORD_GURGAON`, `INFRA_PASSWORD_GURGAON` → Admin tab | that team + office only |
| One person, several jobs | give those properties the same value | all matching scopes (an office filter appears in Admin) |
| Asset person | `ASSET_PASSWORD` → Asset tracker tab | assets only (no tickets) |
| Manager | `MANAGER_PASSWORD` → Manager reports + Asset tracker | everything; can reply as "Manager"; **cannot** change ticket status |

- Passwords live in **Script Properties** (read by `passwords_()`), never in code. Property names are generated from `OFFICES`: `<IT|INFRA>_PASSWORD_<OFFICE>`; the Nagpur ones also accept the older `ADMIN_PASSWORD` / `INFRA_PASSWORD`. `setup()` logs which logins are missing.
- `auth_(password)` returns `{role: 'manager'|'admin'|'asset', scopes: ['IT@Nagpur', …], assets: bool}`. Every staff API call re-checks the password server-side (`canSee_`, `needTicketAccess_`, `needAssets_`).
- The "Manager reports" tab accepts **only** the manager password; the "Admin" tab accepts only team passwords; the "Asset tracker" tab accepts any password with `assets: true`. One login session is shared across tabs (sessionStorage).
- The page keeps the password in `sessionStorage`.
- Known, accepted limitation: anyone who knows a person's mobile number can see that person's tickets. This is fine for internal use.

## 4. Business rules
- **Office hours:** Mon–Sat, 10:00 AM – 6:00 PM IST. Sunday is off, and so are dates listed in the `Holidays` sheet (column A, yyyy-mm-dd).
- **IT SLA (queue rule, added 12 Dec 2026, Dipesh's request):** IT Support tickets form a **FIFO queue per office** (`computeQueue_` groups by office, `runQueue_` runs each) (by Created At, then ID). Each ticket gets 30 office-minutes counted from its **work start** = max(created, time the previous ticket in the queue was resolved). Only the head of the queue has a due time; tickets behind it show "⏳ In queue · #k" with no timer and cannot go late while waiting.
  - Nothing is stored for open tickets: `computeQueue_(all, holidays)` in Code.gs recomputes `workStartAt`, `dueAt`, `waitMins`, `workMins`, `queuePos` on every `loadTickets_()`. When a ticket is resolved, `updateTicket` writes Work Start At / Due At / Wait into the row (history).
  - If Dipesh resolves a ticket out of order, its start = max(created, min(time the queue blocked, resolvedAt)).
  - `Resolution (office min)` now means **work time** (from work start), and `waitMins` is the time spent in the queue. The manager report shows "Avg work" and "Avg wait".
  - Manager tasks (IT Task / Infra Task) are **not** in the queue; they keep the deadline the manager chose.
- **Linking the same issue:** Dipesh can link an open IT Support ticket to another open one with the **same Category**, raised within `LINK_WINDOW_MIN` (60) minutes. One level only (a parent cannot itself be linked, and a child cannot have children). The linked child leaves the queue (no timer, no due time), and Resolve is hidden on it. Resolving the parent auto-resolves its children with the same Delayed / delay reason plus the reply "This was the same issue as X and has been fixed." Unlink puts the child back in the queue. Children are excluded from the manager's IT KPIs. The user confirmed that different issues (e.g. mouse pad vs keyboard) must NOT be linked.
  - The timer pauses outside office hours. Example: a ticket at Sat 5:50 PM is due Mon 10:20 AM.
  - The logic lives in `addOfficeMinutes_` / `officeMinutesBetween_` on the server, with the same logic in JS on the client (`officeMs`). It uses a manual IST offset, so it does not depend on the script time zone.
- **IT overdue** (now > dueAt):
  - the card turns red with "⚠ Overdue · X min";
  - resolving needs a delay reason (enforced on the server too);
  - the ticket is saved as `Delayed = Yes`, and the reason shows to the user and the manager.
- **Infra / Suggestion:** no due date (`Due At` is empty) and never "delayed". The card shows "🕒 Open for 3h" or "✓ Done in 3h" (calendar time).
- **Statuses:** `Open` → `In Progress` (Start button) → `Resolved`. Admins can Reopen (→ In Progress).
- **Ticket IDs:** `IT-0001`, `INF-0001`, `SUG-0001`. These are separate counters in ScriptProperties: `TICKET_SEQ`, `TICKET_SEQ_INF`, `TICKET_SEQ_SUG`.
- **Required fields:** marked with a red `*`. Missing ones get a red border and the page scrolls to them.

| Field | IT | Infra | Suggestion |
|---|---|---|---|
| Category | required | required | (none) |
| Name, Mobile (10 digits), Department | required | required | required |
| PC No | required | optional | hidden |
| Location | hidden | optional | hidden |
| Description | optional | optional | required |
| Photo / video | optional | optional | optional |

- **Attachments:** max 3 files, image or video only, ≤ 20 MB each.
  - They are uploaded **after** the ticket is created, one call per file (`uploadAttachment`).
  - The server checks that the mobile number matches, and only accepts files within 1 hour of creation.
  - Admins see a photo thumbnail (`drive.google.com/thumbnail?id=`) and a video link.

## 5. Sheet schema
**Tickets** (the column order matters; `C[header]` gives the index; new columns are always appended at the END, and `ensureSheet_` adds missing headers to old sheets):

`Ticket ID | Created At | Name | Mobile | PC No | Department | Category | Description | Status | Due At | In Progress At | Resolved At | Resolution (office min) | Delayed (Yes/No) | Delay Reason | Last Reply By (user/admin/manager) | Last Updated | Type (IT Support/Infra Issue/Suggestion) | Location | Attachments (JSON [{id,name,mime}]) | Delay Alert Sent | Time Given | Work Start At | Wait (office min) | Linked To | Office`

**Replies:** `Ticket ID | Time | Author | Role | Message`. Staff author names come from `staffName_(scope)` (see Offices) plus "Manager".

**Holidays:** `Date | Note`

**Email Alerts:** `Email | Name | New IT ticket / task | New Infra / Suggestion / task | IT ticket / task delayed | Daily summary (6 PM) | Infra task delayed`. Column G, "Infra task delayed", was added later; `ensureAlertSheet_` adds it to older sheets automatically. Older sheets keep their original header text in columns C–F (only the column position matters). The last 4 columns are checkboxes; the manager adds and removes people right here. The Tickets sheet also has the column `Delay Alert Sent` (a timestamp, so each delay is emailed only once). Column H **"Offices (blank = all)"** (added 14 Dec) limits a person to some offices: comma-separated names, aliases Bengaluru/Gurugram accepted; an unknown name matches nothing. New-ticket and delay emails filter by the ticket's office; the daily summary is sent once per distinct office set, with only those offices' tickets.

**Asset Types:** `Asset Type | Field | Input | Options (Dropdown only, comma separated) | Required | Show only when (e.g. Warranty = Yes) | No duplicates` (E and G are checkboxes, C has a dropdown). Created with defaults by `ensureAssetSheets_`. Field names equal to a built-in column are ignored.

**Assets:** `Asset ID (AST-0001, counter ASSET_SEQ) | Office | Asset Type | Status | Assigned To | Assigned Email | Notes | Created At | Updated At | Updated By`, then **one column per field name**, added automatically at the end by `assetSheet_()` (formatted as text). Rows are read **by header name**, so column order doesn't matter here; a missing built-in column is added by name (at its own slot if empty, otherwise at the end). The same field name across types shares a column (e.g. Model). A saved row only fills its own type's fields. Dates are stored as `yyyy-mm-dd` text.

**Asset History:** `Time | Asset ID | Action | Changes | By` (Action is e.g. "Added", "Assigned to Ravi", "Moved to spare", "Updated").

## 6. Server API (functions in Code.gs called from the page)
`getConfig()`, `createTicket(form)`, `uploadAttachment(id, mobile, name, mime, base64)`, `getMyTickets(mobile)`, `addUserReply(id, mobile, msg)`, `login(pw)`, `getAllTickets(pw)` (filtered by scope), `addStaffReply(pw, id, msg)`, `updateTicket(pw, id, action, reason)` where action is one of `start | resolve | reason | reopen | link | unlink` (for `link`, the 4th param is the parent ticket ID), `createTask(pw, form)` (manager only; form has `office`). `createTicket` (form has `office`) returns `queuePos`, `office` and `team` (display name).
Assets: `getAssetData(pw)` → `{types, statuses, offices, expirySoonDays, assets}`, `saveAsset(pw, {id?, office, type, status, assignedTo, notes, fields})` → `{asset, changed}` (validates required / show-when / dropdown / dates / no-duplicates, writes history), `getAssetHistory(pw, id)`.

All writes go through `withLock_` (LockService). `setCells_` does one read and one write per row, for speed.

## 6b. Email alerts (MailApp, built 8 Dec 2026)
- **New ticket:** `createTicket` → `alertNewTicket_`. It sends synchronously after the lock is released and is wrapped in try/catch, so a mail failure never breaks ticket creation. IT tickets go to the "New IT ticket" column; Infra and Suggestion tickets go to "New Infra / Suggestion".
- **Delay:** `checkDelayedTickets` runs every 5 min (time trigger).
  - It only does anything on working days, during office hours (+10 min).
  - It alerts on IT tickets that are not resolved and past `dueAt`, but less than 24h past it (so old tickets don't flood inboxes).
  - It stamps `Delay Alert Sent` so each ticket is alerted once.
- **Daily summary:** `sendDailySummary`, a daily trigger at 6 PM IST (Google fires it between 6:00 and 7:00). It is skipped on Sundays and holidays. It contains tiles (raised / resolved / pending / IT on-time %), late IT tickets with their reasons, still-pending tickets, and tickets resolved today.
- **Setup:** `setup()` (run manually from the editor) calls `setupAlertTriggers_()`, which deletes and then recreates the triggers, so it is safe to re-run. `testDailySummary()` sends the summary now.
- The emails are HTML in Habuild colours, with an "Open Helpdesk" button that uses `ScriptApp.getService().getUrl()`. They are sent from the Sheet owner's account under the name "Habuild Helpdesk".

## 7. UI (Index.html)
- **Branding:** Habuild style (from the habuild-brand skill): Inter font, teal `#00af89` / text `#00776a`, blue→teal gradient buttons, 16px card corners, coral for the "late" bars.
  - **Forced light theme** (`data-theme="light"`) because the user saw dark mode on their system and wanted the light look.
  - **Logo:** `https://assets.habit.yoga/habuildassets/hbin-logo.png`. If it fails to load, a "habuild" text wordmark shows instead. It can be overridden with `LOGO_URL` in Code.gs.
- **Tabs:**
  - Raise a ticket: 4 steps: type → issue → your details → more details + photo/video.
  - My tickets.
  - Admin: KPIs, status filter, type filter (shown when both IT and Infra scopes), office filter (shown when 2+ offices), search, ticket cards.
  - Asset tracker: KPIs (Total, Assigned, Spare, Under repair, Warranty expired, Expiring in 30 days), office/type/status filters, search, add/edit form built from the Asset Types config, detail + history.
  - Manager reports, with these filters and sections:
    - range filter (Today / 7 / 30 days / All), type filter and office filter;
    - KPI groups: Overall / IT Support / Infra & Suggestions;
    - bars by issue, department, PC (IT only), office, and daily;
    - a "Late IT tickets & delay reasons" table;
    - all tickets.
- **Chat:** optimistic. The message appears instantly with "Sending…" and saves in the background; if saving fails, it is rolled back. Auto-refresh runs every 15 s (skipped while typing or sending). Timers tick every second on the client.
- Remembers the user's name, mobile, PC and department in `localStorage`.
- Mobile responsive: tabs become 2 + 3 rows (short labels "Manager", "Assets") and the issue grid has 2 columns.
- Gotcha fixed 14 Dec: clearing a form's error message on `change` (blur) made the Save button jump and the click miss. Clear it on `input` instead.

## 8. Decisions and history (so we don't redo them)
1. Started as IT-only. Then added Infra + Suggestions, then photo/video, then a UI cleanup + logo, then the red `*` on required fields + faster chat, then forced light mode, then email alerts managed from the sheet, then manager tasks with a chosen deadline, then the FIFO queue for IT tickets + same-issue linking (12 Dec 2026), then passwords moved to Script Properties + a JSON API (`doPost`) so the page can be hosted on GitHub Pages (13 Dec 2026), then offices (Nagpur / Bangalore / Gurgaon, separate login + queue per office) and the configurable Asset Tracker (14 Dec 2026), then asset email / notes / Chip / RAM / Import list with template + check (17 Dec 2026; still not deployed, released together with offices). As of 12 Dec the user had NOT yet deployed manager tasks; they planned to deploy tasks + queue together.
2. A Claude artifact was rejected because viewers would need claude.ai logins. Google Apps Script + Sheet was chosen instead.
3. At first alerts were not needed. Email alerts were added later on request, with the recipients managed from the sheet (section 6b).
4. Things bought for IT (mouse pad, headphones) are kept in stock, so there is **no separate SLA** for them.
5. Google shows a grey banner, *"This application was created by a Google Apps Script user"*, on public Apps Script links.
   - It cannot be removed by code.
   - We tried embedding the app in Google Sites, but the habuild.in Workspace blocked public publishing, so the site was unpublished. **The banner is accepted for now**; the team is told to ignore it.
   - Code.gs already sets `XFrameOptionsMode.ALLOWALL`, so a future `helpdesk.habuild.in` page could iframe the app. Whether that hides the banner is untested.
6. A redirect-only short link would NOT remove the banner.
7. **Solution chosen (13 Dec 2026):** host the page on GitHub Pages and call Apps Script as a JSON API (`doPost`). The banner only appears on script.google.com pages, so the github.io page has none.

## 9. Testing approach (for Claude)
There is no access to real Google here. Code.gs was tested by running it in Node/Chromium with a **mock SpreadsheetApp / PropertiesService / LockService / DriveApp / Utilities**, and with a `google.script.run` shim (an optional delay simulates slow server calls). Index.html was loaded with the Code.gs functions injected into it, and the flows were driven with Playwright. Rebuild this harness when making changes, and keep client-side global names different from server-side ones (e.g. the client uses `UP_MAX_FILES` because the server has `MAX_FILES`).

## 10. Config knobs (top of Code.gs)
`PAGE_URL`, `LOGO_URL`, `OFFICES`, `DEFAULT_OFFICE`, `STAFF_NAMES`, `ASSET_STATUSES`, `ASSET_DEFAULT_TYPES` (only used when the Asset Types sheet is first created), `ASSET_EXPIRY_SOON_DAYS`, `SLA_MINUTES`, `LINK_WINDOW_MIN`, `OFFICE_START_MIN`, `OFFICE_END_MIN`, `WORK_DAYS`, `IT_CATEGORIES`, `INFRA_CATEGORIES`, `MAX_FILES`, `MAX_FILE_MB`. Passwords: Script Properties (see section 3). In Index.html, `API_URL` (only for the GitHub copy) and `CAT_ICON` maps each category to an emoji; add an entry when you add a category.

## 11. Ideas not built yet (possible add-ons)
- ~~Email alerts~~ ✅ done (see 6b). Still open: WhatsApp alerts (needs the company's WhatsApp Business API provider, e.g. Interakt, Wati or Gupshup), and Google Chat or Slack webhooks.
- Dropdown lists for departments and PC numbers (right now they are free text, with suggestions remembered per browser).
- Staff can attach a photo in their replies.
- Assets: link a ticket to an asset (e.g. pick the laptop from the asset list when raising a ticket), warranty-expiry email alerts, CSV/print of assets per person.
- Rating or feedback from the user after a ticket is resolved.
- Status changes shown instantly, like chat (they currently wait 2–3 s for the server).
- Export / monthly report email to the manager.
- Assigning a ticket to a specific person when the infra team has several people.
- Asset register: a history of issues per PC.
