# IT & Infra Helpdesk: setup guide (10-15 min)

Is folder me 2 code files hain: **Code.gs** aur **Index.html**. Dono ko Google Sheet ke andar daalna hai.

## Step 1: Google Sheet banao
1. Us Google account se login karo jisme data rakhna hai. Ye aapka hi hona chahiye, kyunki aap manager ho.
2. https://sheets.new kholo aur Sheet ka naam rakho **IT Helpdesk**.

## Step 2: Code daalo
1. Sheet me upar menu me jao: **Extensions → Apps Script**.
2. Left side `Code.gs` file khulegi. Usme jo bhi likha hai sab delete karo, aur is folder ki **Code.gs** ka poora content paste karo.
3. **Passwords daalo (code me nahi, Script Properties me).** Left side **⚙️ Project Settings** kholo, neeche **Script Properties → Edit script properties → Add script property** se ye teen daalo (Property me naam, Value me password):
   - `ADMIN_PASSWORD`: Dipesh ka password. Isse sirf IT Support tickets dikhenge.
   - `INFRA_PASSWORD`: Infra team ka password. Isse Infra issues aur Suggestions dikhenge.
   - `MANAGER_PASSWORD`: aapka password. Isse sab kuchh aur reports dikhenge.
   **Save script properties** dabao. Passwords code me nahi hain, isliye code GitHub par daalna ya Claude ko dena safe hai.
   > Agar Dipesh hi Infra bhi dekhega, to `ADMIN_PASSWORD` aur `INFRA_PASSWORD` me same password rakh do. Tab use ek hi login me dono dikhenge.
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
| Team member | **Raise a ticket** tab me pehle type choose kare: **IT Support**, **Infra Issue** ya **Suggestion**. Phir issue choose kare aur naam, mobile, department bhare. PC number sirf IT ke liye zaroori hai, Infra ke liye location bhar sakte hain. **My tickets** tab me mobile number daal kar status dekhe aur reply kare. |
| Infra team | **Admin** tab me Infra issues aur Suggestions dikhenge. Inme koi timer nahi hota, bas ye dikhta hai ki ticket kitni der se open hai. Status badalna aur reply karna IT jaisa hi hai. |
| Dipesh | **IT Admin** tab me saare pending tickets dikhenge, jo jaldi due hai wo upar. Har ticket par countdown timer chalega. Kaam shuru kare tab ▶ dabaye, aur kaam ho jaye tab ✓ Resolved dabaye. Reply bhi wahin se kar sakta hai. |
| IT queue (line) | IT tickets **line me** chalte hain: jo pehle aaya wo pehle. Har ticket ka 30 min ka clock tab shuru hota hai jab usse pehle wala ticket resolve ho jaye. Example: 11:00, 11:02 aur 11:03 par 3 ticket aaye. Pehle wale ka clock 11:00 se chalega. Wo 11:14 par solve hua to dusre ka clock 11:14 se chalega (due 11:44). Line me baithe ticket par **⏳ In queue · #2** dikhta hai, aur raise karne wale ko bhi apna number dikhta hai. Manager tasks is line me nahi hote, unki deadline aap khud dete ho. |
| Ek jaisa issue (link) | Agar ek hi problem ke kai ticket aaye (jaise 4 logon ka internet band), to Dipesh ticket kholke **🔗 Same issue as another ticket?** se use pehle wale ticket se link kar sakta hai. Link sirf tab hota hai jab **issue same ho** (Internet ↔ Internet) aur dono **60 min ke andar** raise hue hon. Mouse pad aur keyboard jaise alag issue link nahi honge, wo line me apni baari par aayenge. Main ticket resolve karte hi linked tickets bhi apne aap resolve ho jaate hain, aur un logon ko message chala jaata hai. Galti se link ho gaya to **✂ Unlink** dabao. |
| 30 min se late | Ticket **lal (red)** ho jayega. Dipesh delay reason likhe bina ticket Resolve nahi kar payega. Ye reason team member aur aap dono ko dikhega. |
| Aap (Manager) | Type (All, IT, Infra, Suggestions) aur range (Today, 7 days, 30 days, All) choose karke ye sab dekh sakte ho: total tickets, 30 min me kitne % solve hue, **Avg work** (clock shuru hone se solve hone tak) aur **Avg wait** (line me kitna wait kiya), late tickets aur unka reason, kaunsi problem, department ya PC se sabse zyada tickets aate hain. Saare tickets ki conversation bhi dekh sakte ho aur reply bhi kar sakte ho. |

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

**Chalu karne ke liye:** naya Code.gs paste karne ke baad Apps Script me **setup** function ek baar **Run** karna zaroori hai. Google Gmail bhejne aur schedule chalane ki permission maangega, Allow kar dena.

**Daily summary abhi test karni ho to:** function dropdown me **testDailySummary** choose karke Run karo. Turant email aa jayega.

**Email kis account se jata hai:** jis Google account se Sheet bani hai, usi se. Limit roz ~100 email (personal Gmail) ya ~1500 (company account).

## Queue update lagana (Manager tasks ke saath)
Manager tasks aur queue dono ek saath lagane hain: naya **Code.gs** aur **Index.html** paste karo, ek baar **setup** run karo (Tickets sheet me `Work Start At`, `Wait (office min)` aur `Linked To` columns apne aap aa jayenge), phir **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. Link wahi rahega.

## Baad me kuchh badalna ho to
Code.gs me ye cheezein upar hi likhi hain aur badli ja sakti hain: office time (`OFFICE_START_MIN` / `OFFICE_END_MIN`), working days (`WORK_DAYS`), 30 min ki limit (`SLA_MINUTES`), link karne ka time window (`LINK_WINDOW_MIN`, abhi 60 min), IT issue list (`IT_CATEGORIES`) aur Infra issue list (`INFRA_CATEGORIES`).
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
