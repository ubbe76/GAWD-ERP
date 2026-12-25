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
  - "scripts/lib/prova-drift.sh"
  - "scripts/lib/databaser.sh"
  - "scripts/lib/aterstall.sh"
  - "scripts/nav.sh"
  - "scripts/backup-db.sh"
  - "scripts/restore-db.sh"
  - "scripts/offsite-*.sh"
  - "apps/api/src/cli/**"
  - "apps/api/test/database-copy-command.test.ts"
  - "apps/api/test/sie-command.test.ts"
  - "apps/api/test/backup-script.test.ts"
  - "apps/api/test/nav-aterstall.test.ts"
  - "apps/api/test/offsite-backup.test.ts"
  - "apps/api/test/helpers/stand-in-*"
  - "apps/api/test/helpers/installation-scripts.ts"
---

# Flera företag i samma installation

Planen och skälen: `private/superpowers/specs/2026-12-25-flera-foretag-plan.md`. **Byggt: etapp 1** (grunden) och **etapp 2** (säkerhetskopior och drift, sist i filen). Inget kommando skapar ett andra företag än, så manualen, README och skriptens texter nämner bara ett. En installation med ett företag beter sig exakt som förut: databasen i `DATABASE_URL`, `JWT_SECRET` som den är, kakan `session`, `/api/v1/…` utan företag i adressen.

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

## Säkerhetskopior och drift (etapp 2)

Skälen med prov: granskningarna av designen 2026-12-25 — det som står här är det som inte syns i koden.

- **`scripts/lib/databaser.sh` är enda stället** som vet vilka databaser som finns, vems en fil är och hur en databas blir en fil. Grupper: `foretag` (`erp`, `foretag_<kod>`) och `avslutad_*` måste lyckas, `annan` ger bara en varning, `inlasning_*`/`gammal_*`/`kontroll_*`/`erp_kontroll` kopieras aldrig. En företagsdatabas som är stängd för anslutningar är ett fel, inte något som hoppas över.
- **`ERP_DB_NAME` betyder "bara den här databasen"** och gör den till `FIRST_DB`, alltså företag 1, i allt som läser in filen — sätt den aldrig i miljön för något som ska se alla.
- **Filnamnet är kopplingen till företaget:** `<databas>-ÅÅÅÅ-MM-DD_TTMM[-N].sql.gz`, samma tid och N för hela körningen. `copies_of` ger bara sådana; `…-fore-….sql.gz` är sparad före något och räknas aldrig som en vanlig kopia. En fil skrivs aldrig över.
- **Rensningen** (30 dagar, även `-fore-`) gäller bara en databas vars kopia lyckades i samma körning och som har användare. Ett företag som misslyckas, saknas på servern eller väntar på sin återställning behåller alltså allt. I övrigt bara filens ålder: användaren har sagt att lokala kopior gallras efter 30 dagar **utan undantag** (2026-12-23), så ingen regel om de senaste dagarna som har en kopia här — på en installation utan nattlig körning höll den kvar filer i månader. Bara filer direkt i katalogen, aldrig i en mapp i den. Den externa rensningen har däremot den regeln (`system.md`), eftersom en ersättningsserver annars tömmer målet den ska återställas från.
- **En kopia som tas medan `gammal_<kod>` finns** (`restore_is_unfinished`) heter `<databas>-<tid>-under-aterstallning.sql.gz`, ger `FEL:` och slutkod 1, och inget av företagets rensas: innehållet kan läggas tillbaka och får inte bli den nyaste vanliga kopian. Frågan ställs **efter** dumpen — bytet bryter en dump som pågår, så det finns ingen lucka. `gawd säkerhetskopia` och `gawd uppdatera` stannar alltså tills `--slutför` är gjort.
- **Kopiornas katalog** är `NAV_BACKUP_DIR` i `.env`. `ERP_BACKUP_DIR` i cronraden går före men syns inte för `gawd`, som då letar på fel ställe; loggen varnar och visar raden. På samma sätt varnar den när `ERP_DB_NAME` gör att ett företag blir utan kopia.
- **`gawd återställ` och `gawd börja-om`** (`lib/aterstall.sh`): kopian läses in i `inlasning_<kod>` och migreras där av `kopia.js forbered` medan gawd är igång, och sedan byts namnen i EN transaktion. **Namnen säger vad som hände:** bara `inlasning_<kod>` = inget ändrat; `gammal_<kod>` = bytet är gjort och det som fanns före ligger där. En kopia som läggs tillbaka heter därför aldrig `gammal_`, och `gammal_` tas bort först när den är en hel fil på disken (`sync`).
- **`--slutför`** gör klart från båda namnen, med samma steg 7 som återställningen (`open_or_put_back`): API:t startas innan något sparas, så gawd aldrig blir stående stoppat för att något inte går att spara. Det nya innehållet kan ha använts sedan bytet. Därför läggs inget tillbaka och inget tas bort utan fil om människan inte skriver det (`ÅTERSTÄLL` när gawd inte går att öppna, `RADERA` för en databas som inte går att dumpa — en skadad databas skulle annars stoppa varje ny återställning för alltid). Utan terminal är svaret nej. En kvarbliven `gammal_<kod>` stoppar bara sitt eget företag.
- **Lita aldrig på en slutkod efter att API:t stoppats:** en avbruten docker-klient svarade 0 innan namnbytet hade skett. Varje steg läser läget (`docker inspect`, `pg_database`, sessionen `gawd-byte`). `docker compose ps -a -q api` visar även containrarna efter `compose run` (`kopia.js`, `sie.js`), och en sådan blir kvar när terminalen stängs: API:ts egen är den vars etikett `com.docker.compose.oneoff` är `False`. Delen körs i en egen processgrupp och skriver till `aterstallning.log`; terminalen följer bara loggen och får dö.
- **Utrymmet prövas före inläsningen:** en full disk stoppar Postgres för alla företag, inte bara återställningen.
- **`company_info.id` avgör vems kopian är,** aldrig filnamnet ensamt. Ett företag som stannar kvar kan inte finnas två gånger ⇒ nej; ett annat id där det finns användare ⇒ namnet på det som ersätts skrivs in. Ett företag som saknas läggs bara till från en fil som heter `foretag_<kod>-…`. `börja-om` ger ett nytt id, så den som vill tillbaka från den får frågan om namnet.
- **Sessionerna avslutas av `forbered`** (`token_version` = minst sekunderna sedan 2026). Bara + 1 räcker inte: kopian har ett lägre tal än databasen den ersätter, och en gammal session hade kunnat bli giltig igen. `restore-db.sh` gör det inte och är bara till för att gå tillbaka en version (`system.md`). En integrations token har inget sådant tal och gäller tiden ut, högst en timme — bara för en klient som finns och är aktiv i kopian, och den kan ändå hämta en ny.
- **`dist/kopia.js` och `dist/sie.js`** körs i en egen container (`api_run`: `compose run --rm --no-deps`), så de fungerar när API:t startar om i en slinga. stdout är bara data, allt till människan på stderr (`runCommand`, `companies/command.ts`). `uppgifter`: slutkod 1 = Postgres svarade inte ⇒ dra ingen slutsats av raderna med `?`; två `?` är aldrig samma id. `forbered`: 5 inte gawds, 6 från en nyare version. `sie.js`: 3 inget sådant år, 4 inget sådant företag. Ett nytt kommando = en fil i `src/cli` + en rad i `build.mjs`. En image från 0.8.57 eller tidigare saknar dem: återställningen säger då att gawd ska uppdateras.
- **Låset** `<säkerhetskopiorna>/.gawd-las` tas av återställ (även `--slutför`), börja-om och uppdatera; starta, stoppa, omstart och adress vägrar medan det hålls. Säkerhetskopian tar inget lås. Vem som håller det avgörs av processnumret **och** när processen startade, läst ur `/proc` eller med `TZ=UTC`: `ps` svarar i den frågandes tidszon, och två terminaler med olika `TZ` tog låset ifrån varandra mitt i ett byte.
- **`/health` svarar 200 med ett stängt företag.** `gawd uppdatera` läser därför `companies` innan förra versionens images tas bort, och `failed` räknas först efter 70 sekunder (API:t prövar igen varje minut).
- **Med ett företag** säger ingen text från skripten "företag", och företaget behöver aldrig anges; `nav-aterstall.test.ts` vaktar.
- **Kvar till etapp 3:** `börja-om` för ett annat företag än det första (dess första administratör skapas av kommandot som gör företag), återställning av `avslutad_*`. Kommandot som gör företag bör leta efter `ERP_DB_NAME` i ägarens crontab: med den kopieras inte det nya företaget.
- **Kör aldrig skripten ur utvecklingskatalogen:** den är själv en installation. Testerna kopierar dem (`helpers/installation-scripts.ts`) och kör med en stand-in för docker; `SCRIPTS_UNDER_TEST=<kopia av scripts/>` kör dem mot en trasig kopia.
- **`scripts/lib/prova-drift.sh <tagg>`** kör de riktiga kommandona mot riktiga containrar med två företag: säkerhetskopia, återställning, en återställning som dödas efter bytet, `--slutför` (också när det nya innehållet inte går att öppna och det gamla läggs tillbaka), `börja-om` och SIE. CI gör det vid varje push, efter `prova-image.sh`. Det är det enda provet mot en riktig Postgres; testerna har en stand-in. Provet letar efter skriptens texter ordagrant (`says`, `gawd_refuses`), så en ändrad text eller ändrat beteende i `aterstall.sh`, `backup-db.sh` eller `nav.sh status` ändras där också.
