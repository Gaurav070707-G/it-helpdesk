# IT & Infra Helpdesk: setup guide (10-15 min)

Is folder me 2 code files hain: **Code.gs** aur **Index.html**. Dono ko Google Sheet ke andar daalna hai.

## Step 1: Google Sheet banao
1. Us Google account se login karo jisme data rakhna hai. Ye aapka hi hona chahiye, kyunki aap manager ho.
2. https://sheets.new kholo aur Sheet ka naam rakho **IT Helpdesk**.

## Step 2: Code daalo
1. Sheet me upar menu me jao: **Extensions → Apps Script**.
2. Left side `Code.gs` file khulegi. Usme jo bhi likha hai sab delete karo, aur is folder ki **Code.gs** ka poora content paste karo.
3. **Passwords daalo (code me nahi, Script Properties me).** Left side **⚙️ Project Settings** kholo, neeche **Script Properties → Edit script properties → Add script property** se ye passwords daalo (Property me naam, Value me password):

   | Property | Kiska | Login karke kya dikhega |
   |---|---|---|
   | `MANAGER_PASSWORD` | Aap | Saare offices, reports, tasks, aur Asset Tracker |
   | `ADMIN_PASSWORD` | Nagpur IT (Dipesh) | Sirf Nagpur ke IT tickets aur IT tasks |
   | `INFRA_PASSWORD` | Nagpur Infra team | Sirf Nagpur ke Infra issues, Suggestions aur Infra tasks |
   | `IT_PASSWORD_BANGALORE` | Bangalore IT person | Sirf Bangalore ke IT tickets |
   | `INFRA_PASSWORD_BANGALORE` | Bangalore Infra person | Sirf Bangalore ke Infra issues aur Suggestions |
   | `IT_PASSWORD_GURGAON` | Gurgaon IT person | Sirf Gurgaon ke IT tickets |
   | `INFRA_PASSWORD_GURGAON` | Gurgaon Infra person | Sirf Gurgaon ke Infra issues aur Suggestions |
   | `ASSET_PASSWORD` | Asset sambhalne wala | Sirf Asset Tracker |

   **Save script properties** dabao. Passwords code me nahi hain, isliye code GitHub par daalna ya Claude ko dena safe hai.
   > Ek insaan kai kaam sambhalta ho, to un sab properties me **same password** rakh do. Ek hi login me sab dikhega. Jaise Dipesh hi Nagpur ka Infra bhi dekhe, to `ADMIN_PASSWORD` aur `INFRA_PASSWORD` same rakho. Ya Dipesh hi assets bhi sambhale, to `ASSET_PASSWORD` bhi wahi rakho.
   > Kisi office ka password abhi nahi daala, to us office ke ticket sirf aapko (Manager) dikhenge.
4. Left side **"+" → HTML** par click karo aur file ka naam **Index** rakho (sirf `Index`, `.html` apne aap lag jayega). Is folder ki **Index.html** ka poora content wahan paste karo.
5. Save karne ke liye 💾 icon dabao ya Ctrl+S.

## Step 3: Pehli baar run karo (permission dene ke liye)
1. Upar function dropdown me **setup** choose karo aur **▶ Run** dabao.
2. Google permission maangega. **Review permissions** par click karo, apna account choose karo, phir **Advanced → Go to IT Helpdesk (unsafe) → Allow**.
   (Ye aapki apni script hai, isliye "unsafe" warning normal hai.)
3. Ab Sheet me **Tickets**, **Replies** aur **Holidays** naam ke 3 tabs ban jayenge.
4. Photo/video upload ke liye Google **Drive** ki permission bhi maangega, use bhi Allow kar dena. Upload hui files aapke Drive me **"IT Helpdesk Attachments"** folder me save hongi.

## Step 4: Web app publish karo
1. Upar right me **Deploy → New deployment** par jao.
2. ⚙️ (Select type) me **Web app** choose karo.
3. Ye settings rakho:
   - Execute as: **Me**
   - Who has access: **Anyone**. Isse jinke paas Habuild email nahi hai, wo bhi bina login ke khol payenge.
4. **Deploy** dabao aur jo **Web app URL** mile use copy kar lo. Yahi link team ke saath share karna hai.

> Agar "Anyone" ka option nahi dikh raha, to iska matlab hai aapke company Google account par ye allowed nahi hai. Aisi situation me Step 1 se dobara karo, lekin kisi **personal Gmail** account se.

## Step 4b: GitHub Pages link (optional, grey banner ke bina)
Isse page `https://<aapka-username>.github.io/it-helpdesk/` par khulega, aur upar wala grey banner nahi aayega. Data wahi Google Sheet me rahega. Gym-Checkin bhi isi tarah bana hai.
1. GitHub par **New repository** banao, naam jaise `it-helpdesk`, aur **Public** rakho. Free GitHub Pages ke liye repo public hona chahiye. Passwords code me nahi hain, isliye ye safe hai.
2. **Add file → Upload files** se `github-repo` folder ki saari files upload karo (`index.html`, `Code.gs`, `appsscript.json`, `SETUP.md`, `PROJECT_NOTES.md`, `README.md`) aur **Commit changes** dabao.
3. Repo me `index.html` kholo, ✏️ (Edit) dabao, aur ye line dhoondho:
   `const API_URL = '';`
   Quotes ke beech Step 4 wala **Web app URL** (jo `/exec` par khatam hota hai) paste karo, phir **Commit changes** dabao.
4. Repo me **Settings → Pages** kholo. **Source: Deploy from a branch**, **Branch: main**, folder **/ (root)** chuno aur **Save** dabao. 1-2 minute me upar link dikh jayega.
5. (Optional) Emails ka "Open Helpdesk" button bhi naye link par le jaane ke liye, Apps Script me Code.gs ki line `const PAGE_URL = '';` me GitHub link daalo, save karo aur New version deploy karo.
> Purana `script.google.com` link bhi chalta rahega. Dono ek hi Sheet se data lete hain.
> Aage jab bhi Index.html badle, use Apps Script me bhi paste karo aur GitHub ke `index.html` me bhi daalo. GitHub wali copy me `API_URL` wali line dobara bharni hogi.

## Step 5: Link share karo
- **Team ko** (WhatsApp group par): "IT problem ho to is link par ticket raise karo: <URL>"
- **Dipesh ko:** link aur ADMIN password do. Wo **Admin** tab me login karega. Ye link uske browser me bookmark karwa dena.
- **Infra team ko:** link aur INFRA password do. Wo bhi **Admin** tab me login karenge.
- **Aap:** link kholo aur **Manager reports** tab me apna MANAGER password daalo.

## Kaise kaam karta hai
| Kaun | Kya karega |
|---|---|
| Team member | **Raise a ticket** tab me pehle type choose kare: **IT Support**, **Infra Issue** ya **Suggestion**. Phir issue choose kare, **apna office (Nagpur / Bangalore / Gurgaon)** chune, aur naam, mobile, department bhare. **PC no. / Laptop model** optional hai. Infra ke liye location bhar sakte hain. **My tickets** tab me mobile number daal kar status dekhe aur reply kare. |
| Infra team | **Admin** tab me Infra issues aur Suggestions dikhenge. Inme koi timer nahi hota, bas ye dikhta hai ki ticket kitni der se open hai. Status badalna aur reply karna IT jaisa hi hai. |
| Dipesh | **IT Admin** tab me saare pending tickets dikhenge, jo jaldi due hai wo upar. Har ticket par countdown timer chalega. Kaam shuru kare tab ▶ dabaye, aur kaam ho jaye tab ✓ Resolved dabaye. Reply bhi wahin se kar sakta hai. |
| Offices | Har office ka **apna IT aur Infra person**, apna login aur **apni alag queue** hoti hai. Bangalore ka ticket sirf Bangalore wale ko dikhega, Nagpur ka sirf Dipesh ko. Purane ticket (jo office aane se pehle bane) Nagpur ke maane jaate hain. |
| IT queue (line) | Har office me IT tickets **line me** chalte hain: jo pehle aaya wo pehle. Har ticket ka 30 min ka clock tab shuru hota hai jab usse pehle wala ticket resolve ho jaye. Example: 11:00, 11:02 aur 11:03 par 3 ticket aaye. Pehle wale ka clock 11:00 se chalega. Wo 11:14 par solve hua to dusre ka clock 11:14 se chalega (due 11:44). Line me baithe ticket par **⏳ In queue · #2** dikhta hai, aur raise karne wale ko bhi apna number dikhta hai. Manager tasks is line me nahi hote, unki deadline aap khud dete ho. |
| Ek jaisa issue (link) | Agar ek hi problem ke kai ticket aaye (jaise 4 logon ka internet band), to Dipesh ticket kholke **🔗 Same issue as another ticket?** se use pehle wale ticket se link kar sakta hai. Link sirf tab hota hai jab **issue same ho** (Internet ↔ Internet) aur dono **60 min ke andar** raise hue hon. Mouse pad aur keyboard jaise alag issue link nahi honge, wo line me apni baari par aayenge. Main ticket resolve karte hi linked tickets bhi apne aap resolve ho jaate hain, aur un logon ko message chala jaata hai. Galti se link ho gaya to **✂ Unlink** dabao. |
| 30 min se late | Ticket **lal (red)** ho jayega. Dipesh delay reason likhe bina ticket Resolve nahi kar payega. Ye reason team member aur aap dono ko dikhega. |
| Aap (Manager) | **Office** (All, Nagpur, Bangalore, Gurgaon), type (All, IT, Infra, Suggestions) aur range (Today, 7 days, 30 days, All) choose karke ye sab dekh sakte ho: total tickets, 30 min me kitne % solve hue, **Avg work** (clock shuru hone se solve hone tak) aur **Avg wait** (line me kitna wait kiya), late tickets aur unka reason, kaunsi problem, department, PC ya office se sabse zyada tickets aate hain. Saare tickets ki conversation bhi dekh sakte ho aur reply bhi kar sakte ho. |

**Ticket number:** IT ke liye `IT-0001`, Infra ke liye `INF-0001`, Suggestion ke liye `SUG-0001`.

**Timer ka rule (sirf IT Support):** timer sirf office time me chalta hai, yaani **Mon-Sat, 10 AM - 6 PM**. Example: agar shaam 5:50 par ticket raise hua to wo agle working din 10:20 AM tak due hoga. Sunday ko timer nahi chalta.

**Holiday:** Sheet ke **Holidays** tab me date daal do (jaise `2026-12-25`). Us din timer nahi chalega.

## Habuild logo
Habuild ka logo apne aap dikhega. Ye `assets.habit.yoga` se load hota hai. Agar kabhi load na ho to wahan "habuild" text dikhega. Logo badalna ho to Code.gs me `LOGO_URL` me naye logo ka link daal do.

## Upar wala grey banner hatana (optional)
Link kholne par upar *"This application was created by a Google Apps Script user"* likha aata hai. Ye Google khud lagata hai, code se hat nahi sakta. Ise hatane ka tareeka hai app ko **Google Sites** ke andar lagana:
1. **sites.google.com/new** kholo aur **Blank site** choose karo.
2. Site ka naam aur page title rakho, jaise **Habuild Helpdesk**.
3. Right side **Insert → Embed → By URL** par jao, apna Web app URL (`.../exec`) paste karo aur **Insert** dabao.
4. Embed box ko kone se kheench kar poori width aur zyada height (lamba) kar do.
5. Upar right **Publish** dabao, web address rakho (jaise `habuild-helpdesk`) aur Publish karo.
6. **Share** (👤+ icon) → Published site → **Anyone (public)** kar do.
7. Ab team ko Google Sites wala link do: `https://sites.google.com/view/habuild-helpdesk`

## Manager tasks
**Manager reports** tab me **+ Assign a task** dabao:
1. Team chuno: **IT** (Dipesh ko jayega) ya **Infra** (Infra team ko).
2. Task likho. Details aur Location/PC optional hain.
3. **Time given** chuno: 30 min, 1 hour, 2 hours, 4 hours, 6 hours, 1 day, 2 days, 3 days ya 1 week. Neeche turant dikhega ki task kab tak due hai.

Time office hours me gina jata hai. 1 day = 8 office ghante. Jaise aaj 3 PM par "1 day" diya, to task kal 3 PM tak due hoga.

Task ka number **TSK-0001** jaisa hota hai. Ye Dipesh ya Infra team ki Admin list me countdown ke saath dikhta hai. Deadline nikal jaye to unhe delay reason likhna padega. Email alert bhi jayega:
- IT task late ho to "IT ticket / task delayed" column wale logon ko.
- Infra task late ho to naye **"Infra task delayed"** column wale logon ko.

## Email alerts
Teen tarah ke email aate hain:
- **New IT ticket:** naya IT ticket aate hi.
- **New Infra / Suggestion:** naya Infra issue ya Suggestion aate hi.
- **IT ticket delayed:** IT ticket 30 min se late hote hi. Har ticket ke liye ek hi baar aata hai.
- **Daily summary:** Mon-Sat shaam 6-7 baje ke beech. Isme din bhar ke tickets, resolved, pending aur late tickets ke reasons hote hain.

**Kisko kaunsa email jaye, ye Sheet ke "Email Alerts" tab me set karo:**
- Har row me ek insaan: Email, Name, aur 4 checkbox.
- Jo alert chahiye uska ✅ tick karo, jo nahi chahiye use untick karo.
- Naya insaan jodna ho to nayi row me email likho aur tick karo.
- Kisi ko hatana ho to uski row delete kar do ya saare untick kar do.
- Pehli row me aapka (Sheet owner ka) email apne aap aa jata hai, saare alerts on ke saath.
- **Column H "Offices":** yahan likho ki is insaan ko kis office ke email chahiye, jaise `Bangalore` ya `Nagpur, Gurgaon`. **Khali chhodo to saare offices** ke email aayenge. Bangalore IT person ki row me `Bangalore` likh do, to use sirf Bangalore ke ticket, delay aur daily summary milenge.

**Chalu karne ke liye:** naya Code.gs paste karne ke baad Apps Script me **setup** function ek baar **Run** karna zaroori hai. Google Gmail bhejne aur schedule chalane ki permission maangega, Allow kar dena.

**Daily summary abhi test karni ho to:** function dropdown me **testDailySummary** choose karke Run karo. Turant email aa jayega.

**Email kis account se jata hai:** jis Google account se Sheet bani hai, usi se. Limit roz ~100 email (personal Gmail) ya ~1500 (company account).

## Asset Tracker
**Asset tracker** tab `ASSET_PASSWORD` ya Manager password se khulta hai.
- **+ Add asset:** office chuno, phir asset type (Laptop, Mobile…). Us type ki details bharo, jaise Laptop me Model, Serial No, Windows/Mac, Warranty Yes/No. Warranty **Yes** chuno to **Warranty Expiry** date maangega, **No** chuno to nahi maangega. Laptop me **Mac** chuno to **Chip** (jaise Apple M3 Pro), **Windows** chuno to **Processor** maangega; **RAM (GB)**, OS version, Model year bhi hain (optional). Phir status chuno: **Assigned** (kisko diya, naam aur employee ka email), **Spare**, **Under repair** ya **Retired**. Neeche **Notes** box me koi bhi lambi baat likh sakte ho.
- **Ek saath bahut saare assets (⬆ Import list button):**
  1. **Download template** dabao (chaho to sirf Laptop ka). Excel ya Google Sheet me kholke har asset ki ek row bharo. Kya likhna hai wo "What to write in each column" me dikhta hai.
  2. File ko **CSV** me save karke upload karo, ya seedha sheet se rows (header ke saath) **copy karke box me paste** kar do. Bangalore wali sheet jaisi hai waisi paste ho jayegi (Employee, Email, Device, Memory, Serial number, macOS samajh leta hai; Mobile / Monitors / Others Notes me chale jayenge).
  3. Jo cheez list me nahi hai, jaise Office ya Warranty, wo "For empty cells use" me ek baar chun lo.
  4. **Check list** dabao: har row ke aage ✓ Ready ya galti dikhegi (galat office, email, serial pehle se hai…). Abhi kuchh save nahi hota.
  5. **Import** dabao: sahi rows add ho jayengi, galat wali chhoot jayengi. Unhe theek karke dobara import kar sakte ho.
- **Seedha sheet me paste (dusra tareeka):** Assets tab me seedha rows paste kar do, column ke naam ke hisaab se (Office, Asset Type, Assigned To, Assigned Email, Notes, Model, Chip, RAM (GB), Serial No, OS…). **Asset ID khali chhodo.** Tracker kholte hi har row ko ID mil jayegi, naam bhara hai to status Assigned, warna Spare. Isme koi check nahi hota, isliye Import button behtar hai.
- **Same Serial No dobara** daaloge to error aayega, taaki ek laptop do baar na chadhe.
- List me office, type aur status ke filter aur search hain. Warranty khatam ho gayi ho to **lal**, 30 din me khatam hone wali ho to **peeli** dikhegi.
- Asset par click karo to poori details aur **History** dikhegi (kab kisko diya, kab spare hua, kisne badla). **Edit** se badlo, **Move to spare** se wapas spare me daalo.
- Sheet me 3 tabs bante hain: **Assets** (saare assets), **Asset History** (har badlav), **Asset Types** (form ki settings).

**Apne hisaab se fields jodna (Asset Types tab):** har row ek field hai.
| Column | Kya likhna hai |
|---|---|
| Asset Type | Type ka naam, jaise `Laptop`, `Mobile`, `Monitor`. Naya naam = naya type. |
| Field | Field ka naam, jaise `RAM`, `Charger given`, `SIM number` |
| Input | `Text`, `Number`, `Date`, `Expiry date` (khatam hone par lal dikhega), `Dropdown` ya `Yes/No` |
| Options | Sirf Dropdown ke liye, comma se: `8 GB, 16 GB, 32 GB` |
| Required | ✅ tick = bharna zaroori |
| Show only when | Field sirf ek jawab par dikhe, jaise `Warranty = Yes` |
| No duplicates | ✅ tick = same value dobara nahi chalega (Serial No, IMEI ke liye) |

Example: Mobile me SIM number jodna ho to nayi row: `Mobile | SIM number | Text | | ☐ | | ☐`. Page refresh karte hi form me aa jayega, code badalne ki zaroorat nahi. Field ka naam badloge to Assets sheet me naya column banega (purana data purane column me rahega).

## Offices aur Asset Tracker update lagana
1. Script Properties me naye passwords daalo (upar Step 2 ki table): `IT_PASSWORD_BANGALORE`, `INFRA_PASSWORD_BANGALORE`, `IT_PASSWORD_GURGAON`, `INFRA_PASSWORD_GURGAON`, `ASSET_PASSWORD`.
2. Naya **Code.gs** aur **Index.html** paste karo, save karo, aur **setup** run karo. Tickets sheet me **Office** column (Z), Email Alerts me **Offices** column (H), aur **Assets**, **Asset Types**, **Asset History** tabs apne aap ban jayenge. Log me jis office ka password nahi mila, uski line dikhegi.
3. **Deploy → Manage deployments → ✏️ Edit → New version → Deploy**.
4. GitHub ke `index.html` ko naye Index.html se badlo aur `API_URL` wali line phir se bharo.
5. Email Alerts tab me Bangalore / Gurgaon walon ki rows jodo aur column H me unka office likho.

## Baad me kuchh badalna ho to
Code.gs me ye cheezein upar hi likhi hain aur badli ja sakti hain: offices ki list (`OFFICES`, naya office jodo to uske `IT_PASSWORD_<NAAM>` / `INFRA_PASSWORD_<NAAM>` bhi daalo), reply me dikhne wale naam (`STAFF_NAMES`), asset status list (`ASSET_STATUSES`), office time (`OFFICE_START_MIN` / `OFFICE_END_MIN`), working days (`WORK_DAYS`), 30 min ki limit (`SLA_MINUTES`), link karne ka time window (`LINK_WINDOW_MIN`, abhi 60 min), IT issue list (`IT_CATEGORIES`) aur Infra issue list (`INFRA_CATEGORIES`).
Code badalne ke baad **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy** karna zaroori hai. Isse link wahi rahega.

## Photo / video
- Ticket raise karte waqt koi bhi max **3 photo/video** laga sakta hai, har file max **20 MB**. Phone se seedha camera bhi khulega.
- Files aapke Google Drive ke "IT Helpdesk Attachments" folder me jaati hain. Ticket me photo ka thumbnail aur video ka link dikhta hai.
- Files "anyone with the link can view" par set hoti hain, taaki Dipesh aur Infra team bina login ke dekh sakein. Agar aapke Google account me link-sharing band hai, to sirf aap (Drive ke owner) hi files khol paoge.
- Lambi video upload hone me time lagta hai, isliye team ko chhoti clip (10-20 sec) bhejne ko bolna.
- Drive me jagah bachani ho to purani files kabhi bhi delete kar sakte ho.

## Dhyan rakhne wali baatein
- Saara data Google Sheet me save hota hai, to aap use kabhi bhi Excel me download kar sakte ho.
- Koi bhi kisi ka mobile number daal kar uske tickets dekh sakta hai. Office ke andar ke use ke liye ye theek hai, lekin tickets me koi password ya personal jaankari mat likhwana.
- Admin aur manager passwords kisi aur ko mat dena.
