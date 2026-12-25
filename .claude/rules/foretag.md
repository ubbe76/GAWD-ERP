---
paths:
  - "apps/api/src/companies/**"
  - "apps/api/src/server.ts"
  - "apps/api/src/app.ts"
  - "apps/api/src/scheduler.ts"
  - "apps/api/test/companies*.test.ts"
  - "apps/api/test/shared-module-state.test.ts"
  - "apps/api/test/helpers/company-databases.ts"
  - "apps/api/test/helpers/shared-state-guard.ts"
  - "apps/api/src/modules/system/service/plugin-events.ts"
  - "apps/api/src/modules/system/middleware/safe-content.ts"
  - "packages/db/src/client.ts"
  - "packages/db/src/migrations.ts"
  - "packages/db/patch-postgres.mjs"
  - "apps/api/test/company-schedulers.test.ts"
  - "apps/api/test/postgres-connection-lost.test.ts"
  - "apps/api/test/png-logo.test.ts"
  - "apps/api/src/modules/system/service/logo-file.ts"
  - "scripts/lib/prova-image.sh"
---

# Flera företag i samma installation

Planen och skälen: `private/superpowers/specs/2026-12-25-flera-foretag-plan.md`. **Byggt: etapp 1** (grunden, syns inte — inget kommando skapar ett andra företag än). En installation med ett företag beter sig exakt som förut: databasen i `DATABASE_URL`, `JWT_SECRET` som den är, kakan `session`, `/api/v1/…` utan företag i adressen.

- **En databas per företag, en app per företag, en process.** `server.ts` lyssnar (`company-front.ts`) och har en `buildApp(databas, { company })` per företag (`company-runtime.ts`). Aldrig `company_id` i tabellerna.
- **Allt på modulnivå delas av företagen.** Ingen cache, räknare, timer eller hanterare på modulnivå i `apps/api/src` som inte är nycklad per databas; `shared-module-state.test.ts` fäller nytt sådant och har en motiverad lista över de tillåtna, med en sort per post (en tabell som bara fylls när filen läses in är `table` och faller när en funktion börjar skriva i den). Samma test fäller `process.env.DATABASE_URL`/`JWT_SECRET` och import av värdet `db` utanför `server.ts`, `companies/` och `cli/` (`app.ts` får `db` som förval) — företagets egna värden kommer via `CompanyContext`. `firstCompany()` ger företag 1:s adress och nyckel till den som frågar och får bara anropas där testet räknar upp det.
- **Företagets kod** är `1` för det första, annars `^[a-z][a-z0-9]{1,9}$`, och ändras aldrig (databasnamn, kaka, adresser). Listan läses ur Postgres databaslista (`foretag_<kod>`), en gång vid starten — det finns ingen egen lista att glömma.
- **Nyckeln** för ett företag utöver det första är HMAC-SHA256(`JWT_SECRET`, databasens **namn**). Aldrig något som ligger i databasen: en kopia skulle då godta originalets inloggningar, även för skrivning. Kakans namn läses med `sessionCookieOf(req)`, aldrig `SESSION_COOKIE` direkt.
- **Adressen väljer företaget, aldrig en kaka** (kakan delas av flikarna: 12 av 16 åtgärder hamnade fel i provet). `/foretag/<kod>/api/v1/…` → företaget, allt annat → det första. Med två eller fler företag och något av **företagens egna** kaknamn men inget företag i adressen: 409 `company-not-stated` (ett annat programs `session_id` på samma värd räknas inte; namnen trimmas som appens egen kaktolk gör). Okänt företag 404, stängt 503 — aldrig 401 (webben loggar då ut) och aldrig ett annat företags svar.
- **Ett fel stänger bara det företaget** och prövas igen varje minut (samma orsak loggas en gång). En väntan räknas som ett fel: med flera företag ger migreringen upp efter 30 sekunder på ett lås någon annan håller, annars väntar alla företag efter det och `/health`. Det enda företaget väntar som förut. Går inget att öppna avslutas processen, som förut när migreringen misslyckades — `docker compose up` och `gawd uppdatera` ser felet direkt.
- **`/health`** ägs av mottagaren: 503 tills alla företag prövats, sedan 200 så länge minst ett är öppet. Servern lyssnar alltså redan medan den migrerar, och webben får 503 i stället för inget svar: `getCurrentUser` kastar på allt utom 200 och 401, annars hamnade alla på inloggningssidan vid varje uppdatering.
- **`company_info.id`** (slumpat per databas, ändras aldrig) känner igen en kopia: två databaser med samma id öppnas inte samtidigt, det första företaget vinner alltid. Den som gör ett företag av en kopia måste i samma transaktion ge den ett nytt id **och** ta bort det som annars gäller i båda: tilläggens API-nyckel och webhook-hemlighet, och API-klienternas hemlighet (provat 2026-12-25: originalets tilläggsnyckel skrev i kopian). Nyckeln skiljer bara inloggningar och redan utfärdade tokens åt.
- **Bruten databasanslutning:** postgres.js 3.4 kastade ett fel som inget kan fånga när en anslutning bröts mitt i en transaktion, och hela processen dog. `packages/db/patch-postgres.mjs` rättar biblioteket efter varje `npm install`/`npm ci` (`postinstall`, därför kopieras filen före `npm ci` i båda Dockerfilerna) och stoppar installationen om en ny version ser annorlunda ut — prova då `postgres-connection-lost.test.ts` utan rättningen.
- **Avstängning:** pågående anrop får sju sekunder av Dockers tio, sedan jobben, sedan databaserna. Ett avbrutet anrop har ofta redan sparat, och användaren gör det en gång till. Hinner allt inte stängas blir slutkoden 1.
- **Tilläggens värdnamn:** ett tillägg får inte ligga på något av företagens adresser (webbläsaren skickar kakan dit). Adressen läses före allt som kan gå fel när företaget öppnas, så den gäller även ett stängt företag, och högst två sekunder väntas på en upptagen databas.
- **Bakgrundsjobben** ligger i `company-schedulers.ts` och startas per företag av `company-runtime.ts`, aldrig av `buildApp`. Nytt jobb = en rad där; leasen är en rad i företagets egen databas.
- **`pluginEvents`** har ett tillstånd per databas (WeakMap på drizzles `dialect`, det enda databasen och dess transaktioner delar). `emit(tx, …)` hittar själv rätt; allt annat går via `pluginEvents.of(db)`.
- **Inloggningsspärren** per e-postadress är företagets egen — en lyckad inloggning nollar den, så en delad gick att nolla från ett annat företag. Spärren per IP-adress delas.
- **`/register`** är stängt för andra företag än det första, även med `SETUP_CODE`.
- **Migreringsmappen** räknas ut i `server.ts` och skickas med: i den byggda filen pekar `import.meta.url` i `packages/db` fel. Containern startar `node dist/server.js` direkt, utan ett eget migreringssteg. Från källkoden (`npm run dev:api`) migreras bara en **tom** databas — en gren, eller en migrering som håller på att skrivas, får inte ändra en databas som används.
- **Inget API-svar kör skript** när det öppnas direkt (`system/middleware/safe-content.ts`, en `onSend`-krok på appens rot): företagen har samma adress, så ett skript i det ena läser det andra. `nosniff` på allt och en CSP med `sandbox` på varje innehållstyp utanför `SCRIPTLESS_TYPES` — SVG, HTML, XML, okänd och saknad. En rutt sätter aldrig en egen `Content-Security-Policy` och går aldrig förbi kroken med `reply.raw`/`hijack()`; `safe-content.test.ts` vaktar. PDF står i listan med flit.
- **Logotypen** är bara PNG eller JPEG och avgörs av filens innehåll (`logo-file.ts`): pdfkit och e-postsignaturen läser inget annat. `isIntactPng` går igenom hela bilden, vid uppladdningen och före varje utskrift — pdfkits avkodare kastar i ett återanrop som ingen `try` når, så en skadad PNG avslutade hela processen, alltså alla företagen. `png-logo.test.ts` jämför med den riktiga avkodaren.
- **Tester:** `companies.integration.test.ts` kör mottagaren mot två riktiga databaser där allt har samma id. `helpers/company-databases.ts` skapar dem (namnet börjar med arbetarens testdatabas). `scripts/lib/prova-image.sh <ny> <förra>` provar imagen som en installation kör den, även uppgraderingen; CI kör det vid varje push.
