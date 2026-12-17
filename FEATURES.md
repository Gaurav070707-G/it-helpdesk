# Habuild IT & Infra Helpdesk: feature notes

**Link:** https://gaurav070707-g.github.io/it-helpdesk/
**Offices:** Nagpur, Bangalore, Gurgaon.
**Data:** one Google Sheet (tabs: Tickets, Replies, Holidays, Email Alerts, Assets, Asset Types, Asset History). **Files:** Google Drive folder "IT Helpdesk Attachments".
**Office hours:** Mon–Sat, 10:00 AM – 6:00 PM. Sundays and dates in the Holidays tab are off; all timers pause outside office hours.

---

## 1. Who uses it

| Who | Where | What they can do |
|---|---|---|
| Any team member | **Raise a ticket**, **My tickets** | Raise a ticket, track it and chat on it. No login and no Habuild email needed. |
| IT person of each office (Nagpur: Dipesh) | **Admin** tab, their office's IT password | See and handle IT Support tickets and IT tasks **of their office only**. |
| Infra person of each office | **Admin** tab, their office's Infra password | See and handle Infra issues, Suggestions and Infra tasks **of their office only**. |
| Asset person | **Asset tracker** tab, Asset password | Add and manage laptops, mobiles and other assets. |
| Manager | **Manager reports** and **Asset tracker** tabs, Manager password | See all offices, reports, delay reasons, reply on any ticket, assign tasks, manage assets. |

If one person does several jobs (e.g. IT and Infra, or two offices, or assets too), giving them the same password for all of them shows everything in one login.

---

## 2. Ticket types

| Type | ID | Time limit |
|---|---|---|
| **IT Support** | IT-0001 | 30 office minutes per ticket, in queue order (see section 4) |
| **Infra Issue** | INF-0001 | No limit. The text shown is "We will fix this as soon as possible." |
| **Suggestion** | SUG-0001 | No limit. The team reviews it and replies. |
| **IT Task / Infra Task** (from the manager) | TSK-0001 | The deadline the manager chose |

**IT issues:** CPU / System error, Mouse not working, Keyboard not working, Mouse pad needed, Headphone not working, System is very slow, Internet not working, Other.

**Infra issues:** AC / Cooling, Lights / Fans, Electricity / Power backup, Furniture (chair / desk), Washroom / Water, Cleanliness, Pantry / Kitchen, Other infra issue.

---

## 3. Raising a ticket (team member)

- A 4-step form: **choose a type → choose the issue → your details → more details**.
- Details asked: **office (Nagpur / Bangalore / Gurgaon)**, name, mobile, department, **PC no. / laptop model (optional)**, location (for Infra) and a description.
- Required fields have a **red \***. A missing field gets a red border, and the page scrolls to it.
- **Photo / video (optional):** up to 3 files, 20 MB each.
- After submitting, the person sees the ticket ID and either:
  - "Expected resolution by …" (IT, when nobody is ahead in the queue), or
  - "You are **#k in the queue**" (IT, when tickets are ahead), or
  - "We will fix this as soon as possible" (Infra / Suggestion).
- **My tickets:** enter your mobile number to see all your tickets, their status, the timer, the delay reason if any, and the chat.

---

## 4. IT queue: 30 minutes per ticket, in order

- IT Support tickets are handled **first come, first served**, with a **separate queue for each office** (each office has its own IT person).
- Each ticket's 30-minute clock starts **when the ticket before it is resolved**, not when it was raised.
  - Example: tickets come at 11:00, 11:02 and 11:03. The first one's clock runs from 11:00. If it is solved at 11:14, the second one's clock starts at 11:14 (due 11:44).
- A ticket waiting behind others shows **⏳ In queue · #2** and has no running timer, so it cannot go late while waiting.
- Two times are tracked for every IT ticket:
  - **Wait:** time spent in the queue.
  - **Work:** time from when its clock started until it was resolved. The 30-minute rule applies to this.
- Manager tasks are **not** in the queue; they keep their own deadline.

### Linking the same issue
- If several people report **the same problem** (e.g. internet down for 4 people), Dipesh can link those tickets to one main ticket with **🔗 Same issue as another ticket?**.
- A link is allowed only when **the issue is the same** (Internet ↔ Internet), the tickets are from **the same office**, and they were raised **within 60 minutes** of each other. Different issues, such as a mouse pad and a keyboard, cannot be linked.
- Linked tickets leave the queue. Resolving the main ticket **resolves all linked tickets automatically**, and each person gets the message "This was the same issue as IT-xxxx and has been fixed."
- A wrong link can be undone with **✂ Unlink**.

---

## 5. Admin tab (IT / Infra teams of each office)

- Summary tiles: **Open, In progress, Overdue, Resolved today**.
- Filters: Pending / Open / In progress / Resolved / All, ticket type, office (when one login covers several offices), and search.
- Order: the current IT ticket and nearest deadlines come first, then queued tickets in queue order.
- On each ticket:
  - **▶ Start work** (In progress) and **✓ Mark as resolved**.
  - A live **countdown timer**: green, then amber near the deadline, then red when late.
  - **Delay reason:** once the deadline has passed, the ticket **cannot be resolved without a reason**. Everyone can see the reason: the team member, the manager and the daily email.
  - **Chat:** replies appear for the team member immediately ("Sending…" while saving).
  - Photos and videos attached by the team member.
  - **Reopen** for resolved tickets.
- The page refreshes every 15 seconds; it waits while someone is typing.

---

## 6. Manager reports

- **Filters:** range (Today / 7 days / 30 days / All), type (All / IT / Infra / Suggestions / Tasks) and **office** (All / Nagpur / Bangalore / Gurgaon).
- **Numbers:**
  - Overall: total tickets, pending now.
  - IT Support · 30 min: % on time, on time, late, **Avg work**, **Avg wait**.
  - Manager tasks: on time, pending, late.
  - Infra & Suggestions: open, average fix time.
- **Charts:** which issues, departments, PCs and offices raise the most tickets.
- **Late tickets & tasks:** a list of every late ticket and task with its **delay reason**.
- Full list of all tickets with chat; the manager can reply as "Manager".

### Assign a task
- **+ Assign a task** → choose the **office** and team (IT or Infra), a title, details, a location and the **time given**: 30 min, 1 hour, 2 hours, 4 hours, 6 hours, 1 day, 2 days, 3 days or 1 week (office time; 1 day = 8 office hours).
- The page shows the due time before you submit.
- The task appears in Dipesh's or the Infra team's Admin tab with its own timer. If it goes late, a delay reason is required, just like tickets.

---

## 7. Email alerts

The **Email Alerts** tab in the Sheet controls who gets which email. Add a row with an email and tick the boxes you want; untick or delete a row to stop. In column **Offices**, write the offices a person wants emails for (e.g. "Bangalore"); leave it blank for all offices.

| Alert | When |
|---|---|
| New IT ticket / task | As soon as it is raised (includes the queue position) |
| New Infra / Suggestion / task | As soon as it is raised |
| IT ticket / task delayed | When the deadline passes (once per ticket, checked every 5 minutes) |
| Infra task delayed | When an Infra task's deadline passes |
| Daily summary (6 PM) | Mon–Sat, not on holidays: today's numbers, late items with reasons, still pending, resolved today |

Every email has an **Open Helpdesk** button.

---

## 8. Asset tracker

- Opened from the **Asset tracker** tab with the Asset password (or the Manager password).
- **Add an asset:** choose the **office**, then the **asset type** (Laptop, Mobile, …), then fill that type's details, then **who has it**:
  - **Assigned** (with the employee's name and, optionally, their email), **Spare**, **Under repair** or **Retired**.
- **Notes** box for any long remark (charger missing, extra monitor, Apple coverage…).
- **Laptop** (default fields): Model, Serial No, OS (Windows / Mac), **Chip** (only for Mac, e.g. Apple M3 Pro), **Processor** (only for Windows), **RAM (GB)**, OS version, Model year, Warranty (Yes / No), and Warranty Expiry date (asked only when Warranty = Yes).
- **Mobile** (default fields): Model, IMEI / Serial No, Warranty, and Warranty Expiry.
- **Monitor** (default fields): Model, Size, Serial No.
- **Import a list (⬆ Import list button):**
  1. Download the **template** (.csv; for all types or just one, e.g. Laptop). A "What to write in each column" note lists the allowed values.
  2. Fill it in Excel or Google Sheets, then **upload** it as CSV, or simply **copy the rows (with the header) and paste** them in the box.
  3. Optionally set values for **empty cells** (e.g. Office = Bangalore, Type = Laptop, Warranty = No).
  4. **Check list** shows every row as ✓ Ready or with its exact problem (unknown office, missing field, bad email, serial already saved or repeated in the list…). Nothing is saved yet.
  5. **Import N assets** adds the good rows (IDs AST-…, history "Added (import)") and skips the bad ones.
  - Forgiving: column names like Employee, Email, Device, Memory (GB), Serial number, macOS (sets OS = Mac), Model year are understood, so the Bangalore sheet can be pasted as it is. Other columns (Mobile, Monitors, Others) go into Notes. Dates can be 31-03-2027 or 2027-03-31; "16 GB" becomes 16; yes/no in any case. Empty status = Assigned if a name is filled, else Spare. At most 1000 rows at a time.
  - Excel files (.xlsx) must be saved as CSV first, or copy-pasted.
- **Rows pasted straight into the Assets sheet** (Asset ID left empty) also get an ID the next time the tracker opens, but they are not checked, so the Import button is the better way.
- **Your own fields and types, without code:** in the **Asset Types** sheet, add a row per field: type name, field name, input (Text / Number / Date / Expiry date / Dropdown / Yes/No), dropdown options, required, "show only when" (e.g. Warranty = Yes), and "no duplicates". A new type name (e.g. Monitor) creates a new asset type.
- The same Serial No / IMEI cannot be saved twice.
- **Summary tiles:** Total, Assigned, Spare, Under repair, Warranty expired, Expiring in 30 days.
- **List:** filters by office, type and status, plus search (name, serial, model…). Expired warranty shows red; expiring within 30 days shows amber.
- **Each asset:** full details, **Edit**, **Move to spare**, and a **history** of every change (who had it, when it moved, who changed it).

---

## 9. Look and access

- Clean Habuild look: logo, Inter font, teal colours. Always in light mode, even when a phone is in dark mode.
- Works on mobile and desktop.
- Runs on **GitHub Pages**, so there is no Google grey banner. The old `script.google.com` link also still works.
- No sign-in for team members; staff use passwords.

---

## 10. Security and settings

- Passwords are **not in the code**. They live in Apps Script → Project Settings → **Script Properties** (`MANAGER_PASSWORD`, `ADMIN_PASSWORD` and `INFRA_PASSWORD` for Nagpur, `IT_PASSWORD_BANGALORE`, `INFRA_PASSWORD_BANGALORE`, `IT_PASSWORD_GURGAON`, `INFRA_PASSWORD_GURGAON`, `ASSET_PASSWORD`). To change a password, edit it there; no redeploy is needed.
- Every staff action is checked on the server with the password. Each team sees only its own office and its own type of tickets; the Asset password cannot see tickets.
- Anyone who knows a mobile number can see that person's tickets, so tickets should not contain passwords or personal details.
- **Holidays:** add a date (yyyy-mm-dd) in the Holidays tab and timers will not run that day.
- Other settings at the top of Code.gs: offices list, office hours, working days, 30-minute limit, link window (60 min), issue lists, staff reply names, asset statuses, email link (`PAGE_URL`).

---

## 11. Feature history

| Date | Added |
|---|---|
| Dec 2026 | IT tickets with a 30-minute limit, delay reason, chat, manager reports |
| | Infra issues and Suggestions, photo / video upload |
| | Clean UI with the Habuild logo, red \* for required fields, faster chat, always light mode |
| | Email alerts managed from the Sheet |
| 9 Dec | Manager tasks with a chosen deadline |
| 12 Dec | IT queue (30 min per ticket, in order), linking same-issue tickets |
| 13 Dec | Passwords moved out of the code, page moved to GitHub Pages |
| 14 Dec | Offices (Nagpur / Bangalore / Gurgaon) with their own logins and queues, PC / laptop field optional, Asset tracker |
| 17 Dec | Asset tracker: employee email, long notes, Chip (Mac) / Processor (Windows), RAM, OS version, Model year, Monitor type, Import list (template / upload / paste, with a check before saving) |

**Ideas for later:** WhatsApp alerts (needs a WhatsApp Business API provider such as Interakt, Wati or Gupshup), Google Chat / Slack alerts.
