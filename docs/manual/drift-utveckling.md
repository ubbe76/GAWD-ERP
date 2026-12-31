# Drift & utveckling

Det här kapitlet riktar sig till den som driftar eller utvecklar gawd|ERP — inte till den dagliga användaren. Fullständig teknisk dokumentation finns i projektets `README.md` och `docs/architecture.md`.

Är du ny på Linux och Docker är det här bra att veta innan du börjar:

- Kommandona i kapitlet skrivs, eller klistras in, i ett terminalfönster på servern (ett *skal*). På en Mac heter programmet **Terminal**.
- gawd körs i **Docker**, som håller databasen, API:t och webben i var sin *container*. Du behöver inte kunna Docker: installationsskripten och kommandot `gawd` sköter det.
- `sudo` framför ett kommando kör det som administratör och frågar efter ditt lösenord. När `sudo` frågar slänger det raderna som klistrats in efter den första. Därför står en sådan rad ensam i ett eget kodblock här, och resten i nästa block.

## Projektstruktur

Systemet är ett monorepo med tre delar:

- `apps/api` — REST-API:t (Fastify), en modul per område med `routes/`, `service/` och `repository/`.
- `apps/web` — webbgränssnittet (Next.js).
- `packages/db` och `packages/shared` — databasschema med migrationer (Drizzle) respektive delade typer och valideringsscheman.

Källan till sanning för databasschemat är migrationerna i `packages/db/drizzle/` — schemat ändras aldrig manuellt i databasen.

## Den här manualen

Manualen ligger som markdown i `docs/manual/` (svenska, ett kapitel per fil) och versionshanteras med koden.

- Den renderas i appen under **Hjälp** (`/hjalp`).
- Hjälpknapparna (**?**) på rutinsidorna länkar till respektive avsnitt.
- När en rutin eller inställning ändras uppdateras motsvarande kapitel i samma commit som funktionen.

## Ska disken krypteras?

Bestäm det innan du installerar. En servers disk krypteras när Ubuntu eller Debian installeras, alltså före gawd, och det är svårt att göra i efterhand.

| Det här | Krypterat? |
|---|---|
| Databasen på servern | Nej |
| Säkerhetskopiorna på servern | Nej, men bara kontot som kör gawd och serverns administratör kommer åt mappen |
| En kopia som laddas ner i webbläsaren | Nej. Förvara den där bara rätt personer kommer åt den |
| Säkerhetskopian [utanför servern](#krypterad-extern-backup-bokforingslagen) | Ja, med er lösenfras |
| API-nycklar och e-postlösenord som sparas i gawd | Ja, också i säkerhetskopiorna (se [Krypteringsnyckeln](#krypteringsnyckeln)) |
| Användarnas lösenord | Går inte att läsa ut |

Den som **stjäl servern eller disken** kan alltså läsa både databasen och säkerhetskopiorna, om inte hela disken är krypterad.

**Kryptera disken** om servern står där obehöriga kan ta den, eller om ni inte vill att en stulen disk ska gå att läsa. Det kostar det här:

- **Servern startar inte själv.** Efter varje omstart, också efter ett strömavbrott, väntar den normalt på ett lösenord vid servern. Tills någon har skrivit det är gawd nere.
- **Lösenordet får inte försvinna.** Utan det går disken inte att läsa. Spara det på samma sätt som krypteringsnyckeln, och ha en kopia [utanför servern](#krypterad-extern-backup-bokforingslagen).

Krypteringen skyddar inte mot den som tar sig in på servern över nätverket. När servern är igång är disken upplåst.

Så gör du:

- **Ubuntu och Debian:** välj kryptering i installationsprogrammet, där du väljer disk.
- **Mac:** slå på **FileVault**. Det går att göra också efter installationen, men då fungerar inte automatisk inloggning. Någon måste logga in efter varje omstart innan gawd startar.
- **Proxmox VE:** det är Proxmox-serverns disk som ska krypteras, inte LXC:n. Bestäm det innan Proxmox installeras.
- **Synology:** på en del modeller går en volym att kryptera i DSM 7.2, men bara när den skapas. NAS:en låser upp volymen själv när den startar. Det skyddar därför om någon tar diskarna, men inte om hela NAS:en stjäls och nyckeln är sparad i den.

> **Exempel:** Servern ska stå i ett rum som inte går att låsa. Anna väljer kryptering när hon installerar Ubuntu och sparar lösenordet i företagets lösenordshanterare. Efter ett strömavbrott på natten väntar servern på lösenordet, så gawd är nere tills Anna kommer på morgonen och skriver det. Hade servern stått i ett låst rum hade hon kunnat låta bli, och gawd hade startat av sig självt.

**Installationer från före version 0.8.58** på en server, i Proxmox LXC eller på en Mac har inte mappen med säkerhetskopiorna låst. Oftast är den skyddad ändå, eftersom kontots hemkatalog är stängd för andra. Vill du låsa den också kör du raden en gång på servern (i Proxmox LXC utan `sudo`):

```bash
sudo chmod 700 /home/gawd/backups/nav-erp
```

Heter kontot `naverp` på din server skriver du det i stället för `gawd` (se [Kommandot gawd](#kommandot-gawd)). På en Mac är raden `chmod 700 ~/backups/nav-erp`.

## Installera på en server

På en server med **Ubuntu** eller **Debian** (x86 eller 64-bitars ARM) installeras gawd med ett enda kommando:

```bash
curl -fsSL https://raw.githubusercontent.com/ubbe76/GAWD-ERP/main/scripts/installera.sh | sudo bash
```

Vill du läsa skriptet först laddar du ner det, läser det och kör det sedan med `sudo bash installera.sh`.

Har du inte installerat Ubuntu eller Debian än? Läs [Ska disken krypteras?](#ska-disken-krypteras) först, för det väljs där.

Skriptet frågar bara efter adressen som användarna ska öppna gawd på. Förvalet är serverns adress i nätverket. Sedan gör skriptet resten:

1. Kontrollerar servern: operativsystem, minne (minst 1 GB fritt, gärna 2 GB), disk och att porten är ledig (3000, annars föreslås en annan).
2. Installerar Docker från Dockers eget paketförråd om det saknas.
3. Skapar servicekontot `gawd`, som äger programmet, inställningarna och säkerhetskopiorna.
4. Hämtar den senaste versionen av gawd till `/home/gawd/Nav-ERP`.
5. Skriver inställningsfilen `.env` med nya slumpade lösenord och nycklar — inget behöver redigeras.
6. Hämtar det färdigbyggda programmet (omkring 1 GB) och startar gawd. Den första starten skapar databasen och tar några minuter.
7. Lägger upp en säkerhetskopia av databasen varje natt kl. 02.30, i en mapp som bara kontot `gawd` kan läsa, och installerar kommandot `gawd`.

När skriptet är klart visar det:

- adressen
- **engångskoden** för den första användaren
- **krypteringsnyckeln** (`SECRETS_KEY`).

Spara nyckeln i en lösenordshanterare utanför servern. Den låser upp API-nycklar och lösenord som sparas i gawd, och en återställning på en ny server behöver den. Öppna sedan adressen, skapa den första användaren med engångskoden och följ **Kom igång** på Översikten.

> **Exempel:** Ni har en dator med Ubuntu på adressen 192.168.1.50 i kontorets nätverk. Anna kör kommandot och trycker bara Enter när skriptet föreslår 192.168.1.50 som adress. Efter några minuter visar skriptet `http://192.168.1.50:3000/register`, engångskoden och krypteringsnyckeln. Anna sparar nyckeln i företagets lösenordshanterare, öppnar adressen och skapar sitt konto.

gawd installeras för det lokala nätverket, över vanlig HTTP.

- Skriptet öppnar ingenting mot internet.
- Har servern en publik adress varnar skriptet och frågar innan det fortsätter.
- Fjärråtkomst ordnas hellre med ett privat nät, se guiderna på [gawd.se/guider](https://gawd.se/guider/).
- Säkerhetskopian på servern försvinner om servern brinner eller blir stulen. Lägg därför en kopia på en annan plats också, med `sudo gawd extern sätt-upp`. Se [Krypterad extern backup](#krypterad-extern-backup-bokforingslagen).

Skriptet går att köra igen: finns gawd redan installerat ändras ingenting, och skriptet hänvisar till `sudo gawd uppdatera`. Allt som händer skrivs i `/var/log/nav-installera.log`. Andra system och en installation för hand beskrivs i README:n under *Driftsätta på en annan server*.

Databasen och API:t lyssnar bara på serverns egen adress, normalt på port 5432 och 4000. Är någon av dem upptagen, till exempel av en annan PostgreSQL, väljer skriptet nästa lediga och skriver den i `.env` (`POSTGRES_PORT`, `API_PORT`).

## Installera på en Mac

På en Mac med Apple-processor eller Intel installeras gawd med ett kommando i **Terminal**. Kör det som det konto gawd ska höra till, utan `sudo`:

```bash
curl -fsSL https://raw.githubusercontent.com/ubbe76/GAWD-ERP/main/scripts/installera-mac.sh | bash
```

gawd körs i **Docker Desktop**. Saknas det erbjuder skriptet att hämta och installera det från docker.com.

- Docker Desktop är gratis för privatpersoner, utbildning och företag med färre än 250 anställda och under 10 miljoner USD i årsomsättning.
- Svarar du ja godkänner du Dockers villkor, och installationen frågar efter lösenordet till ditt konto på Macen.
- Startar Docker Desktop med ett välkomstfönster kan du hoppa över inloggningen — gawd behöver inget Docker-konto.

Skriptet gör sedan samma sak som på en server: kontrollerar Macen och portarna, hämtar den senaste versionen till `~/Nav-ERP` (en annan mapp med `--katalog`), skriver `.env`, hämtar det färdigbyggda programmet och startar gawd. Därefter:

- **Start vid inloggning:** Docker Desktop, och med det gawd, startar när du loggar in på Macen.
- **Säkerhetskopia:** databasen säkerhetskopieras varje natt kl. 02.30 till `~/backups/nav-erp`, som bara ditt konto kan läsa. Sov Macen då görs kopian när den vaknar.
- **Vaken på ström:** skriptet frågar om Macen ska hållas vaken när den är ansluten till ström (skärmen släcks ändå) och starta igen efter ett strömavbrott. En Mac som sover svarar inte.
- **Kommandot `gawd`** körs utan `sudo` på en Mac: `gawd status`, `gawd uppdatera` och de andra i tabellen nedan.

Till sist visar skriptet adressen, engångskoden och krypteringsnyckeln, som på en server. På Macar, iPhone och iPad fungerar också Macens namn, till exempel `http://macmini.local:3000`.

> **Exempel:** Kontorets Mac mini ska köra gawd. Anna loggar in på kontot som gawd ska höra till och kör kommandot i Terminal. Docker Desktop saknas, så hon svarar ja, och installationen frågar efter Macens lösenord. Hon svarar också ja till att hålla Macen vaken på ström. Efteråt når kollegorna gawd på `http://macmini.local:3000` från sina Macar och iPhones.

Bra att veta om en Mac som server:

- gawd körs så länge någon är inloggad på Macen och Docker Desktop är igång. Ska Macen starta gawd själv efter en omstart behövs **automatisk inloggning** (Systeminställningar → Användare och grupper), som inte går att kombinera med FileVault. Se [Ska disken krypteras?](#ska-disken-krypteras).
- Frågar Macen om Docker får ta emot inkommande anslutningar, svara **Tillåt** — annars når de andra datorerna inte gawd.
- **Kopia på en annan plats:** på en Mac sköter gawd inte kopian utanför datorn. Använd Time Machine på mappen `~/backups/nav-erp`, till en disk som förvaras någon annanstans. Ange det sedan i gawd under **System → Säkerhetskopiering** med **Den sköts på annat sätt…**, annars varnar gawd. Se [Utanför servern](/hjalp/system#utanfor-servern).
- Allt som händer under installationen skrivs i `~/Library/Logs/nav-installera.log`.

## Installera på Proxmox VE

Har ni en server med **Proxmox VE** (version 8 eller senare) installeras gawd i en egen LXC (en container i Proxmox) med ett kommando. Öppna serverns skal i Proxmox webbgränssnitt (servern under **Datacenter**, sedan **Shell**) och kör:

```bash
curl -fsSL https://raw.githubusercontent.com/ubbe76/GAWD-ERP/main/scripts/installera-proxmox.sh | bash
```

Skriptet frågar om LXC:n ska ha en fast adress, till exempel `192.168.1.50/24`. Förvalet är en adress från routern (DHCP). Sedan visar skriptet inställningarna och skapar LXC:n först efter ett ja:

- en Debian-LXC utan privilegier, med **nesting** och **keyctl** påslagna — det Docker behöver i en LXC,
- 2 kärnor, 2 GB minne och 20 GB disk på lagringen för containrar i Proxmox (`local-lvm`, `local-zfs` eller den med mest ledigt utrymme),
- nätverkskort på bryggan `vmbr0`,
- startar när Proxmox-servern startar och har serverns tidszon.

Sedan uppdaterar skriptet Debian i LXC:n och kör installationsskriptet för servrar där, precis som under [Installera på en server](#installera-pa-en-server): Docker, servicekontot, `.env`, programmet, säkerhetskopian och kommandot `gawd`. Till sist visar det adressen, engångskoden och krypteringsnyckeln.

Förvalen ändras med `--id`, `--namn`, `--lagring`, `--disk` (GB), `--minne` (MB), `--karnor`, `--brygga`, `--vlan`, `--ip`, `--gateway`, `--version` och `--port`, och `--ja` kör utan frågor. Valen skrivs efter `bash -s --`, till exempel `… | bash -s -- --ip 192.168.1.50/24`.

> **Exempel:** LXC:n ska ha den fasta adressen 192.168.1.50 och 4 GB minne. Skriv kommandot ovan med `| bash -s -- --ip 192.168.1.50/24 --minne 4096` på slutet i stället för `| bash`. Gatewayen blir Proxmox-serverns, eftersom `--gateway` inte är angiven. Skriptet visar inställningarna och frågar innan det skapar LXC:n.

Bra att veta:

- **Kommandot `gawd`** körs i LXC:n, utan `sudo`. Öppna LXC:ns **Console** i Proxmox (den öppnar ett skal som root i LXC:n), eller skriv `pct enter <id>` i serverns skal och sedan `gawd status`. Direkt från serverns skal går också `pct exec <id> -- gawd status`, till exempel `pct exec 120 -- gawd status` när LXC:n har id 120.
- **Adressen:** får LXC:n sin adress från routern, reservera den i routern så att den inte byts — gawd behöver samma adress hela tiden. Byts den ändå ändrar du den med `gawd adress <ny adress>` i LXC:n.
- **Säkerhetskopior:** säkerhetskopian varje natt hamnar inne i LXC:n. Säkerhetskopiera också hela LXC:n med Proxmox (**Datacenter → Backup**, läget *Snapshot* går medan gawd körs) till en annan disk eller en Proxmox Backup Server. Programmet följer med, så en sådan kopia blir 2–3 GB även med en liten databas. Ligger kopian på en annan plats kan den ersätta gawds [egen kopia utanför servern](#krypterad-extern-backup-bokforingslagen). Ange det då under **System → Säkerhetskopiering** med **Den sköts på annat sätt…**.
- **Lagringen:** på en tunt allokerad lagring (`local-lvm`, ZFS) tar LXC:ns disk bara det som skrivs. Har lagringen mindre ledigt än diskens storlek varnar skriptet och frågar; under 6 GB avbryter det.
- LXC:ns anteckningar (**Notes**) i Proxmox har adressen och de vanligaste kommandona.
- Allt som händer skrivs i `/var/log/nav-proxmox.log` på Proxmox-servern och i `/var/log/nav-installera.log` i LXC:n.

## Installera på Synology NAS

På en Synology NAS med **DSM 7.2** eller senare och **Container Manager** installeras gawd med ett kommando över SSH.

- Det fungerar på modeller med x86-processor (Plus-serien med flera) och på de ARM-modeller som har Container Manager.
- NAS:en behöver minst 2 GB minne; DSM och gawd delar på det.
- Menyerna i DSM står här med sina engelska namn.

Förbered NAS:en en gång:

1. Installera **Container Manager** i **Package Center** och öppna det en gång. Då skapas den delade mappen `docker`, där gawd installeras.
2. Slå på SSH under **Control Panel → Terminal & SNMP** (**Enable SSH service**).

Logga sedan in med SSH som en administratör, till exempel `ssh admin@192.168.1.20`, och kör:

```bash
curl -fsSL https://raw.githubusercontent.com/ubbe76/GAWD-ERP/main/scripts/installera-synology.sh | sudo bash
```

`sudo` frågar efter lösenordet till ditt konto i DSM. Skriptet frågar bara efter adressen användarna ska öppna gawd på (förvalet är NAS:ens adress) och gör sedan resten:

1. Kontrollerar DSM-versionen, processorn, minnet, Container Manager och portarna (3000, annars föreslås en annan). Är Container Manager stoppat startar skriptet det.
2. Hämtar den senaste versionen till `docker/nav-erp` på volymen (`/volume1/docker/nav-erp`; en annan mapp med `--katalog`).
3. Skriver `.env` med nya slumpade lösenord och nycklar, hämtar det färdigbyggda programmet och startar gawd.
4. Tar en första säkerhetskopia till `docker/nav-erp-backups` och installerar kommandot `gawd`.

Till sist visar skriptet adressen, engångskoden och krypteringsnyckeln, som på en server.

> **Exempel:** NAS:en har adressen 192.168.1.20. Anna loggar in med `ssh admin@192.168.1.20`, klistrar in kommandot och skriver sitt DSM-lösenord när `sudo` frågar. Skriptet installerar gawd i `/volume1/docker/nav-erp` och visar adressen `http://192.168.1.20:3000/register`. Sedan lägger hon in den nattliga säkerhetskopian i Task Scheduler enligt stegen nedan.

**Säkerhetskopian varje natt** läggs in i DSM en gång, eftersom DSM inte har något dokumenterat sätt att skapa en schemalagd uppgift från ett skript:

1. **Control Panel → Task Scheduler → Create → Scheduled Task → User-defined script**.
2. Under **General**: ett namn, till exempel *gawd säkerhetskopia*, och **User** `root`.
3. Under **Schedule**: varje dag, kl. 02.30.
4. Under **Task Settings**, i **User-defined script**: `bash /volume1/docker/nav-erp/scripts/nav.sh backup` (skriptet visar sökvägen för din NAS). Kryssa gärna i att e-post skickas när skriptet avslutas onormalt, så märker du om en säkerhetskopia misslyckas.

Bra att veta:

- **Kommandot `gawd`** körs med `sudo` över SSH: `sudo gawd status`, `sudo gawd uppdatera` och de andra i tabellen nedan. Behöver du inte SSH mellan gångerna kan du stänga av det igen.
- **Omstart:** gawd startar av sig självt när NAS:en startar. gawds containrar syns i Container Manager (`nav-erp-api-1` och de andra). Sköt dem med `gawd`, inte där.
- **Kopia på en annan plats:** på en Synology sköter gawd inte kopian utanför NAS:en. Lägg till mappen `docker/nav-erp-backups` i en **Hyper Backup**-uppgift till en molntjänst eller en NAS någon annanstans. Ange det sedan i gawd under **System → Säkerhetskopiering** med **Den sköts på annat sätt…**, annars varnar gawd. Se [Utanför servern](/hjalp/system#utanfor-servern).
- **Adressen:** ge NAS:en en fast adress (**Control Panel → Network**) eller en reservation i routern. Byts den ändå ändrar du den med `sudo gawd adress <ny adress>`.
- **Brandväggen:** är DSM:s brandvägg påslagen, tillåt porten gawd fick (3000), annars når de andra datorerna inte gawd.
- **Portar:** databasen och API:t lyssnar bara på NAS:ens egen adress. Använder DSM eller ett paket redan port 5432 får databasen nästa lediga.
- Allt som händer under installationen skrivs i `/var/log/nav-installera.log`.

## Kommandot gawd

En installation som gjorts med skriptet sköts med kommandot `gawd`. Du behöver inte kunna Docker för de vanliga uppgifterna.

- På en server och en Synology körs det med `sudo`, som i tabellen.
- På en Mac och i Proxmox LXC körs det utan `sudo`: `gawd status`, `gawd uppdatera` och så vidare.

| Kommando | Gör |
|---|---|
| `sudo gawd status` | Version, adress, tjänsternas läge och hur gammal den senaste säkerhetskopian är. Varnar när den är äldre än två dygn, när något är fel med kopian utanför servern och när en återställning blev avbruten |
| `sudo gawd uppdatera` | Uppdaterar till senaste versionen — säkerhetskopierar databasen först |
| `sudo gawd uppdatera 0.8.42` | Uppdaterar till en viss version, eller går tillbaka till den om databasen passar. Har en nyare version ändrat databasen stannar kommandot utan att ändra något, och visar hur du går tillbaka ändå (se [Gå tillbaka till en äldre version](#ga-tillbaka-till-en-aldre-version)) |
| `sudo gawd version` | Visar vilken version som körs |
| `sudo gawd säkerhetskopia` | Tar en säkerhetskopia av databasen nu |
| `sudo gawd återställ` | Visar säkerhetskopiorna och hur en läses in. Ändrar ingenting |
| `sudo gawd återställ <fil>` | Läser in en säkerhetskopia i stället för det som finns nu — frågar först, och sparar det som fanns före i en fil (se [Återställa en säkerhetskopia](#aterstalla-en-sakerhetskopia)) |
| `sudo gawd återställ --slutför` | Gör klart en återställning som blev avbruten |
| `sudo gawd titta <fil>` | Öppnar en gammal säkerhetskopia bredvid gawd, bara för att titta i den (se [Titta i en kopia utan att röra gawd](#titta-i-en-kopia-utan-att-rora-gawd)). Utan fil visar det kopiorna som finns |
| `sudo gawd extern` | Visar hur det går med säkerhetskopian utanför servern, och kommandona för den: `sätt-upp`, `kopia`, `prov`, `lista`, `hämta`, `arkiv` och `lås` (se [Kommandona för kopian utanför servern](#kommandona-for-kopian-utanfor-servern)) |
| `sudo gawd nödblad` | Visar ett blad att skriva ut, med allt som behövs när servern är borta (se [Nödbladet](#nodbladet)) |
| `sudo gawd loggar` | Visar loggarna (`sudo gawd loggar api` bara API:ts); Ctrl+C avslutar |
| `sudo gawd starta`, `stoppa`, `omstart` | Startar, stoppar eller startar om gawd — datan finns kvar |
| `sudo gawd kod` | Engångskoden för den första användaren |
| `sudo gawd adress` | Adressen gawd öppnas på — `sudo gawd adress 192.168.1.60` (eller ett namn) byter den och startar om gawd |
| `sudo gawd exempeldata` | Skapar ett påhittat företag att prova med — bara på en tom installation, se [Exempeldata](/hjalp/system#exempeldata) |
| `sudo gawd börja-om` | Tömmer databasen och startar gawd som en ny installation — säkerhetskopierar först och kräver att du skriver RADERA |
| `sudo gawd hjälp` | Alla kommandon |

**Vad loggarna visar:** vilka sidor och uppgifter som har hämtats och när, och fel som har uppstått. Det någon har sökt på skrivs inte ut, eftersom det kan vara ett namn eller ett personnummer. En proxy som du själv har ställt framför gawd (till exempel nginx eller Caddy) har en egen logg, och den kan visa hela adressen med söktexten. Hur länge den sparas ställer du in i proxyn.

**Kommandot hette `nav` före version 0.8.53.** Det gamla namnet fungerar fortfarande och gör samma sak. Är gawd installerat med en äldre version får du det nya namnet så här:

1. Uppdatera med `sudo nav uppdatera` (på en Mac och i Proxmox LXC `nav uppdatera`).
2. Kör `sudo nav status` en gång. Då läggs `gawd` till.

Får kommandot inte lägga till namnet på en Mac visar `nav status` raden du ska köra, med `sudo` framför.

**Servicekontot på en server heter `gawd`, men `naverp` i äldre installationer.** Kontot fungerar likadant och ska inte döpas om. De sista raderna i `sudo gawd hjälp` visar vilket konto och vilken mapp din installation har. Står det `naverp` där skriver du `naverp` i stället för `gawd` när manualen nämner kontot eller mappen `/home/gawd`. Kommandot heter `gawd` i båda fallen.

Vid en uppdatering körs databasens ändringar automatiskt när gawd startar. Gick något fel finns det här kvar:

- Säkerhetskopian från före uppdateringen, i `/home/gawd/backups/nav-erp` (på en Mac `~/backups/nav-erp`, på en Synology `docker/nav-erp-backups`).
- På en Mac och en Synology dessutom den förra versionens filer, i en mapp med `.forra` efter namnet (`~/Nav-ERP.forra`, `docker/nav-erp.forra`). De ligger kvar till nästa uppdatering.

> **Exempel:** En ny version av gawd har släppts. Anna loggar in på servern och kör `sudo gawd uppdatera`. Kommandot tar först en säkerhetskopia, hämtar den nya versionen och väntar tills gawd svarar igen. Efteråt visar `sudo gawd status` den nya versionen och att tjänsterna är igång.

> **Exempel:** Routern har gett servern en ny adress, 192.168.1.60, och ingen når gawd på den gamla. Anna kör `sudo gawd adress 192.168.1.60` på servern. gawd startar om och öppnas nu på `http://192.168.1.60:3000`. Reservera sedan adressen i routern, så att den inte byts igen.

> **Exempel:** Ni har provat gawd med `sudo gawd exempeldata` och vill nu börja använda det på riktigt. Kör `sudo gawd börja-om` och skriv RADERA när kommandot frågar. Databasen töms efter en säkerhetskopia, och den första användaren skapas på nytt på `/register` med engångskoden från `sudo gawd kod`.

## Avinstallera gawd

Så tar du bort en installation som gjorts med installationsskripten.

**Databasen raderas** och går bara att få tillbaka från en säkerhetskopia, så gör först det som står under [Spara först](#spara-forst).

Vill du bara börja om med en tom databas behöver du inte avinstallera: `sudo gawd börja-om` (se [Kommandot gawd](#kommandot-gawd)).

### Spara först

Bokföringslagen kräver att räkenskapsinformationen bevaras i sju år efter utgången av det kalenderår då räkenskapsåret avslutades, även när ni slutar använda gawd. Har gawd använts på riktigt:

1. Ladda ner en sista säkerhetskopia under **System → Säkerhetskopiering** (**Ladda ner säkerhetskopia**). Den innehåller hela databasen, även ritningar, underlag och arkiverade fakturor, och kan läsas in i en ny installation av gawd senare (se [Återställa en säkerhetskopia](#aterstalla-en-sakerhetskopia)).
2. Spara krypteringsnyckeln `SECRETS_KEY` med den, om den inte redan finns i en lösenordshanterare. Utan nyckeln går API-nycklarna och lösenorden i kopian inte att läsa; resten av datan påverkas inte. Nyckeln står i `.env`:
   - på en server: `sudo grep SECRETS_KEY /home/gawd/Nav-ERP/.env` (i en äldre installation `/home/naverp/Nav-ERP/.env`)
   - på en Mac: `grep SECRETS_KEY ~/Nav-ERP/.env`
   - på en Synology: `sudo grep SECRETS_KEY /volume1/docker/nav-erp/.env`
3. Ladda också ner en SIE-fil för varje räkenskapsår under **Ekonomi & lön → SIE-filer**. Den kan läsas av andra bokföringsprogram, utan gawd.

Förvara kopiorna utanför servern. En [krypterad extern backup](#krypterad-extern-backup-bokforingslagen) påverkas inte av avinstallationen: kopiorna ligger kvar hos lagringstjänsten och läses med lösenfrasen.

> **Exempel:** Företaget slutar använda gawd efter räkenskapsåret 2026, som slutar den 31 december 2026. Räkenskapsinformationen ska då sparas till och med den 31 december 2033. Anna laddar ner säkerhetskopian och SIE-filerna och förvarar dem utanför servern, och krypteringsnyckeln ligger kvar i lösenordshanteraren.

### På en server

Kör kommandona på servern som en administratör, i två omgångar. I en Debian utan `sudo`, där du redan är root, skriver du dem utan `sudo`.

Se först efter vad servicekontot heter: de sista raderna i `sudo gawd hjälp` visar mappen och kontot. Kommandona nedan gäller kontot `gawd`. Heter det `naverp` (en äldre installation) byter du `/home/gawd` mot `/home/naverp` i den första raden, och `gawd` mot `naverp` i raderna med `crontab` och `userdel`.

Kör först den här raden. `sudo` frågar efter ditt lösenord:

```bash
sudo docker compose --project-directory /home/gawd/Nav-ERP down --volumes --rmi all
```

Den stoppar gawd och tar bort containrarna, databasen och programmen.

Kör sedan resten. (Klistras allt in på en gång slänger `sudo` raderna efter den första när det frågar efter lösenordet.)

```bash
sudo crontab -u gawd -r
sudo rm -f /usr/local/bin/gawd /usr/local/bin/nav /var/log/nav-installera.log
sudo userdel --remove gawd
```

1. `crontab -u gawd -r` tar bort den nattliga säkerhetskopian (och den externa, om den är uppsatt). `userdel` gör det inte.
2. `rm` tar bort kommandot `gawd`, dess gamla namn `nav` och installationens logg.
3. `userdel --remove` tar bort kontot `gawd` med hemkatalogen: programmets filer, `.env` och säkerhetskopiorna i `backups/nav-erp`. Fanns kontot redan före installationen, till exempel för att du själv loggar in med det, kör du inte raden. Ta i stället bort mapparna `Nav-ERP` och `backups/nav-erp` i hemkatalogen. Att kontot saknar *mail spool* gör inget.

Docker finns kvar. Installerade skriptet Docker och ingenting annat på servern använder det, tar du bort det med de två kommandona, ett i taget. (`apt` frågar om du vill fortsätta.)

```bash
sudo apt purge docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

```bash
sudo rm -rf /var/lib/docker /var/lib/containerd /etc/apt/sources.list.d/docker.list /etc/apt/keyrings/docker.asc
```

Skapade skriptet en swapfil (bara när programmet byggdes på servern) tar du bort den med `sudo swapoff /swapfile && sudo rm /swapfile` och raden `/swapfile` i `/etc/fstab`.

### På en Mac

Docker Desktop ska vara igång. Kör i Terminal som det konto gawd installerades för:

```bash
cd ~/Nav-ERP && docker compose down --volumes --rmi all && cd
launchctl bootout gui/$(id -u)/se.naverp.backup
launchctl bootout gui/$(id -u)/se.naverp.start
rm -f ~/Library/LaunchAgents/se.naverp.backup.plist ~/Library/LaunchAgents/se.naverp.start.plist
rm -rf ~/Nav-ERP ~/Nav-ERP.forra ~/Library/Logs/nav-installera.log
rm -f /usr/local/bin/gawd /usr/local/bin/nav
```

- De två `launchctl`-raderna stoppar den nattliga säkerhetskopian och starten av Docker Desktop vid inloggningen.
- `rm` tar bort dem, programmets filer och kommandot `gawd`.
- Säger den sista raden att behörighet saknas: `sudo rm -f /usr/local/bin/gawd /usr/local/bin/nav`.
- Installerades gawd i en annan mapp (`--katalog`) byter du `~/Nav-ERP` mot den.

Efteråt:

- **Säkerhetskopiorna** i `~/backups/nav-erp` tar du bort när du har sparat det du behöver: `rm -rf ~/backups/nav-erp`.
- **Energi:** svarade du ja till att hålla Macen vaken på ström, ändrar du tillbaka det under **Systeminställningar → Energi**, även att Macen startar efter ett strömavbrott.
- **Docker Desktop** finns kvar. Behövs det inte längre: `/Applications/Docker.app/Contents/MacOS/uninstall`, och flytta sedan Docker från Program till papperskorgen.

### På Proxmox VE

Allt finns i LXC:n, så det räcker att ta bort den. Säkerhetskopiorna inne i LXC:n försvinner med den — spara först (se [Spara först](#spara-forst)).

I Proxmox webbgränssnitt:

1. Välj LXC:n (`nav-erp`), **Shutdown** och sedan **More → Remove**.
2. Kryssa i **Purge from job configurations** (LXC:n tas bort ur backupjobben) och **Destroy unreferenced disks owned by guest**.
3. Skriv LXC:ns id och klicka **Remove**.

Eller i serverns skal:

```bash
pct stop <id>
pct destroy <id> --purge
```

Proxmox egna säkerhetskopior av LXC:n ligger kvar och innehåller databasen. Ta bort dem under lagringen för backup (**Backups**) när de inte behövs. Debianmallen under **CT Templates** och loggen `/var/log/nav-proxmox.log` på servern kan också tas bort.

### På Synology NAS

Ta först bort den schemalagda säkerhetskopian: **Control Panel → Task Scheduler**, markera uppgiften (till exempel *gawd säkerhetskopia*) och **Delete**.

Logga sedan in med SSH som en administratör och kör kommandona i två omgångar. Först den här raden. `sudo` frågar efter lösenordet till ditt konto i DSM:

```bash
cd /volume1/docker/nav-erp && sudo docker compose down --volumes --rmi all && cd
```

Den stoppar gawd och tar bort containrarna, databasen och programmen.

Kör sedan resten. (Klistras allt in på en gång slänger `sudo` raderna efter den första när det frågar efter lösenordet.)

```bash
sudo rm -rf /volume1/docker/nav-erp /volume1/docker/nav-erp.forra
sudo rm -f /usr/local/bin/gawd /usr/local/bin/nav /var/log/nav-installera.log
```

De tar bort programmets filer, `.env`, kommandot `gawd` och installationens logg. Ligger gawd på en annan volym eller i en annan mapp (`--katalog`) byter du `/volume1/docker/nav-erp` mot den. Skriptet visade sökvägen.

- **Säkerhetskopiorna** i `docker/nav-erp-backups` (bara root kommer åt dem) tar du bort när du har sparat det du behöver: `sudo rm -rf /volume1/docker/nav-erp-backups`. Ta också bort mappen ur Hyper Backup-uppgiften.
- Container Manager och den delade mappen `docker` finns kvar.

### Installerat steg för steg

Kör i katalogen med `docker-compose.yml`:

```bash
docker compose down --volumes --rmi all
```

Ta sedan bort raderna för `backup-db.sh` (och `offsite-backup.sh` och `offsite-restore.sh`, om den externa säkerhetskopian är uppsatt) ur servicekontots crontab med `crontab -e`, och katalogen med programmets filer.

## Tester

```bash
npm run test
```

Testerna i `apps/api` kör mot en riktig Postgres-instans i stället för att mocka databasen. Lagerlogiken (append-only) och statusflödena är projektets känsligaste delar och testas på riktigt.

**Varning:** testerna **tömmer tabellerna** (TRUNCATE) i databasen som `DATABASE_URL` pekar på. `npm run test` kör därför som standard mot en separat testcontainer, `postgres-test` (databasen `erp_test` på port 5433, data i minnet), aldrig mot den databas som innehåller riktiga data. Starta den först:

```bash
docker compose --profile test up -d postgres-test
```

- Containern töms när den startas om, och testkörningen sköter schemat själv, så nya migrationer behöver aldrig köras för hand.
- Kör bara en testkörning åt gången.
- GitHub kör samma tester automatiskt vid varje ändring som skickas till projektet, tillsammans med en typkontroll och ett bygge av API:t och webben.

För att skydda mot misstag avbryts hela körningen om databasnamnet inte innehåller "test", med felmeddelandet *"Testerna TRUNCATE:ar databasen de körs mot…"*. Får du det: sätt `DATABASE_URL` till testdatabasen — ändra aldrig spärren för att komma förbi den. `npm run test` använder testdatabasen automatiskt.

Skulle data ändå gå förlorad och användartabellen bli tom, öppnas registreringssidan `/register` igen. Första kontot du skapar där blir administratör, med engångskoden ur API:ts logg (se [Komma igång](/hjalp/komma-igang)).

## Backup

Databasen säkerhetskopieras på tre sätt:

- **varje natt**, till en fil på servern
- **på begäran**, när en administratör laddar ner en kopia i webbläsaren
- **utanför servern**, krypterat varje natt, när [den externa backupen](#krypterad-extern-backup-bokforingslagen) är uppsatt. Den behövs om servern går sönder, brinner eller blir stulen.

Observera att backupen täcker **databasen**, som innehåller allt inklusive uppladdade ritningar, underlag och arkiverade fakturor samt företagslogotyp. Själva volymen `erp_postgres_data` säkerhetskopieras inte separat.

### Säkerhetskopian varje natt

Databasen dumpas varje natt av `scripts/backup-db.sh`, som körs via cron.

Installationsskriptet för en server lägger in det själv, kl. 02.30. På en Mac sköter installationsskriptet det också (med macOS egen schemaläggare), och på en Synology lägger du in uppgiften i DSM (se [Installera på Synology NAS](#installera-pa-synology-nas)).

Har du installerat för hand skapar du först mappen, som servicekontot som kör gawd|ERP (i README:ns installation heter det `gawd`). Raden låser den också, så att inga andra konton på servern kan läsa kopiorna. Utan mappen tas ingen kopia alls:

```bash
mkdir -p ~/backups/nav-erp && chmod 700 ~/backups/nav-erp
```

Lägg sedan raden i crontab för samma konto (`crontab -e`):

```
30 2 * * * /home/gawd/Nav-ERP/scripts/backup-db.sh >> "$HOME/backups/nav-erp/backup.log" 2>&1
```

Kör aldrig gawd|ERP:s skript som root, och lägg bara servicekontot i gruppen `docker` — medlemskap i den gruppen är i praktiken root-behörighet på servern. Undantaget är en Synology, där gawd hör till root och både `gawd` och den schemalagda säkerhetskopian körs som root (se [Installera på Synology NAS](#installera-pa-synology-nas)).

- Dumparna hamnar i `~/backups/nav-erp/` (i hemkatalogen för användaren som kör skriptet) som `erp-ÅÅÅÅ-MM-DD_TTMM.sql.gz` (svensk tid, även om servern har en annan) och sparas i **30 dagar** (äldre rensas automatiskt). Filerna som `gawd återställ` sparar rensas på samma sätt. Vill du behålla en kopia längre flyttar du den till en annan katalog.
- Varje körning loggas i `backup.log` med tid, filnamn och storlek. En misslyckad dump skriver `FEL:` och lämnar ingen halvfärdig fil efter sig.
- `sudo gawd status` visar hur gammal den senaste kopian är, och **varnar när den är äldre än två dygn**. Då har säkerhetskopieringen slutat fungera. Varningen säger hur du tar en kopia nu och var loggen ligger. Åldern räknas från tiden i filens namn.
- Mappen, hur många dagar kopiorna sparas och databasens namn går att ändra med miljövariablerna `ERP_BACKUP_DIR`, `ERP_BACKUP_RETENTION_DAYS` och `ERP_DB_NAME`.

> **Exempel:** På måndagsmorgonen kontrollerar Anna att säkerhetskopiorna går. `sudo gawd status` visar *Senaste säkerhetskopia: erp-2026-12-28_0230.sql.gz (48M), 5 timmar gammal*. Hade den varit äldre än två dygn hade kommandot varnat. Då hade hon tagit en kopia med `sudo gawd säkerhetskopia`, letat efter `FEL:` i `/home/gawd/backups/nav-erp/backup.log` och tagit reda på varför samma dag.

### Ladda ner en kopia på begäran

En administratör kan när som helst hämta en färsk, komplett dump via **System → Säkerhetskopiering** i webbgränssnittet (samma `.sql.gz`-format). Det är praktiskt inför en riskabel ändring eller för att [flytta systemet](#flytta-gawd-till-en-ny-server). På servern gör `sudo gawd säkerhetskopia` samma sak, och kopian ligger då redan bland de andra.

> **Exempel:** Innan Anna läser in 2 000 nya artiklar från en fil kör hon `sudo gawd säkerhetskopia` på servern. Blir importen fel läser hon in kopian med `sudo gawd återställ` (se nedan), och databasen är då som före importen.

### Återställa en säkerhetskopia

`sudo gawd återställ` läser in en säkerhetskopia i stället för det som finns i gawd nu. **Allt som skrivits in i gawd efter kopian försvinner** ur gawd. Det som fanns före sparas i en egen fil, så du kan ångra dig.

1. Kör `sudo gawd återställ` utan något mer. Kommandot visar kopiorna med tid och storlek, de nyaste först, och ändrar ingenting.
2. Kör det igen med namnet på den kopia du vill ha:

   ```bash
   sudo gawd återställ erp-2026-07-20_0230.sql.gz
   ```

   Ett namn utan katalog letar kommandot efter där du står och bland säkerhetskopiorna. Ligger filen någon annanstans anger du hela sökvägen. En fil från **System → Säkerhetskopiering** går lika bra.
3. Vänta medan kopian kontrolleras och läses in bredvid databasen. gawd fungerar som vanligt under tiden. En stor databas kan ta en stund.
4. Läs det kommandot visar: vad kopian innehåller och vad den ersätter, med företagets namn, senaste ändringen och antalet användare. Stämmer det skriver du `ÅTERSTÄLL` (`ATERSTALL` går också, med stora eller små bokstäver). Svarar du något annat avbryts allt, och ingenting har ändrats.
5. gawd är nu borta i ungefär en minut. När kommandot säger **Klart** har gawd kopians innehåll. Alla måste logga in igen.

På en Mac och i Proxmox LXC skriver du `gawd återställ …` utan `sudo`. Är gawd installerat för hand och kommandot `gawd` saknas kör du i stället `scripts/nav.sh återställ <fil>` som servicekontot, i katalogen med `docker-compose.yml`.

> **Exempel:** En felaktig import på eftermiddagen den 20 juli har ställt till det i artikelregistret, och ni bestämmer er för att gå tillbaka till nattens kopia. Anna kör kommandot ovan. Under *Säkerhetskopian* ser hon *Företag: Verkstad AB* och *Tagen: 2026-07-20 kl. 02.30*, och skriver `ÅTERSTÄLL`. Allt som registrerades i gawd efter 02.30 den natten är då borta och måste göras om.

**Ångra en återställning.** Sista raden säger var det som fanns före är sparat, i en fil som slutar på `-fore-aterstallning.sql.gz`. Den ligger bland säkerhetskopiorna och läses in med samma kommando. Filen rensas efter 30 dagar, som de andra.

**Ligger filen på din egen dator** kopierar du den först till servern, till exempel med `scp erp-2026-12-25_1412.sql.gz anna@192.168.1.50:`. Logga sedan in på servern och kör `sudo gawd återställ erp-2026-12-25_1412.sql.gz`. Får kontot som kör gawd inte läsa filen i din hemkatalog visar kommandot två rader: en som lägger filen bland säkerhetskopiorna, och en som läser in den. Kör dem som de står.

**Kommandot säger nej, utan att ha ändrat något,** när:

- filen är skadad, avbruten eller inte kommer från gawd
- filen är en kopia av en hel databasserver, eller tagen för hand med `pg_dump --create` — använd en kopia från `sudo gawd säkerhetskopia` eller **System → Säkerhetskopiering**
- filen är uppackad och slutar på `.sql`, till exempel för att webbläsaren packade upp den när du laddade ner den — kommandot visar raden som packar den igen och raden som sedan läser in den
- kopian är tagen med en nyare version av gawd än den som är installerad — uppdatera gawd först (en kopia från en äldre version går bra och görs om till den installerade versionen)
- disken har för lite ledigt utrymme — kommandot visar hur mycket som behövs och hur mycket som finns.

Går gawd inte att öppna med kopians innehåll lägger kommandot själv tillbaka det som fanns före, och säger det.

**Kopian kommer inte härifrån** visas när kopian hör till en annan installation än den du står i, eller är tagen före `gawd börja-om`. Då räcker det inte att skriva `ÅTERSTÄLL`. Kommandot vill ha namnet på företaget som ersätts, och visar det i frågan. På en ny installation där ingen användare är skapad behövs det inte.

**Blir du avbruten** efter att du har svarat, till exempel för att terminalen stängs, går återställningen klart ändå. `sudo gawd status` visar hur det gick. Under tiden går det inte att starta, stoppa eller uppdatera gawd: kommandot säger att en återställning körs redan, och sedan när.

Stannar hela servern mitt i, till exempel vid ett strömavbrott, säger `sudo gawd status` hur långt det hann. Kör då:

```bash
sudo gawd återställ --slutför
```

Kommandot gör klart det som blev avbrutet och startar gawd om det är stoppat.

- **Hann bytet inte göras** har gawd kvar allt som det var.
- **Hann bytet göras** har gawd kopians innehåll. Det som fanns före sparas i en fil, som vid en vanlig återställning.
- **Går gawd inte att öppna med kopians innehåll** frågar kommandot om det som fanns före ska läggas tillbaka. Skriv `ÅTERSTÄLL` för att göra det. Det nya innehållet sparas i en fil först. Svarar du något annat ligger båda kvar, och du kan köra kommandot igen.
- **Går något inte att spara i en fil** visar kommandot orsaken. Är disken full trycker du Enter, gör plats och kör kommandot igen. Är databasen skadad går den kanske aldrig att spara. Skriv då `RADERA`, så tas den bort utan att sparas. **Det går inte att ångra.**

Kör samma kommando också när en vanlig återställning slutar med att det som fanns före ligger kvar, till exempel för att disken blev full. Så länge det ligger kvar går det inte att läsa in en ny kopia, och `sudo gawd säkerhetskopia`, `sudo gawd uppdatera` och nattens säkerhetskopia slutar med `FEL:`. Det som finns i gawd sparas ändå varje natt, men i en fil som slutar på `-under-aterstallning.sql.gz` och inte räknas som en vanlig säkerhetskopia.

> **Exempel:** Strömmen går strax efter att Anna har skrivit `ÅTERSTÄLL`. När servern är igång igen visar `sudo gawd status` att *En återställning blev avbruten efter bytet*. Hon kör `sudo gawd återställ --slutför`. gawd har redan kopians innehåll, och kommandot sparar det som fanns före i en fil och visar raden som läser in den, om hon vill tillbaka.

### Flytta gawd till en ny server

All data ligger i databasen, så det räcker att flytta en säkerhetskopia och krypteringsnyckeln.

1. Installera gawd på den nya servern med installationsskriptet, men skapa ingen användare där: användarna följer med kopian.
2. Byt `SECRETS_KEY` i den nya serverns `.env` mot den gamla serverns nyckel, innan du läser in kopian (se [Krypteringsnyckeln](#krypteringsnyckeln)). Filen ligger i mappen med gawd, på en server `/home/gawd/Nav-ERP/.env`.
3. Be alla att sluta arbeta i gawd. Kör `sudo gawd säkerhetskopia` på den gamla servern och sedan `sudo gawd stoppa`, så att ingen skriver in något där som inte följer med.
4. Kopiera filen till den nya servern och läs in den med `sudo gawd återställ <fil>` (se [Återställa en säkerhetskopia](#aterstalla-en-sakerhetskopia)).
5. Logga in på den nya serverns adress med samma användare och lösenord som förut. Sätt också upp [kopian utanför servern](#krypterad-extern-backup-bokforingslagen) på den nya servern med `sudo gawd extern sätt-upp`, med samma lagring och samma lösenfras som på den gamla. Svara nej på frågan *Ska gawd på den här servern ersättas med en kopia därifrån?* — ni har redan läst in den. Vänta inte med det: tills kopian är uppsatt visar **System → Säkerhetskopiering** den gamla serverns kopior, som inte fylls på längre.

Avinstallera inte gawd på den gamla servern förrän ni har sett att allt finns på den nya.

> **Exempel:** Anna flyttar gawd från en gammal dator till en ny server på fredagseftermiddagen. Kopian heter `erp-2026-12-18_1630.sql.gz`. På den nya servern visar `sudo gawd återställ` att den kommer från Verkstad AB, och hon skriver `ÅTERSTÄLL`. På måndagen öppnar kollegorna gawd på den nya adressen och loggar in som vanligt.

### Gå tillbaka till en äldre version

`sudo gawd uppdatera <version>` går också bakåt, så länge databasen passar den äldre versionen. Kommandot jämför innan det ändrar något.

Databasens ändringar går inte att backa. Har en nyare version ändrat databasen stannar kommandot med *Version … är för gammal för databasen*, och gawd fortsätter att köras som förut. Vill du gå tillbaka ändå läser du in säkerhetskopian från före uppdateringen. **Allt som skrivits in i gawd efter den kopian försvinner.**

Kommandot visar raderna färdiga att köra, med rätt mapp och rätt säkerhetskopia. Kör dem en i taget, precis som de står, i den här ordningen:

1. **Stoppa gawd men låt databasen vara igång** (`docker compose … stop api web`). Använd inte `gawd stoppa` här: det stoppar databasen också, och då går kopian inte att läsa in.
2. **Spara databasen som den är nu** med `sudo gawd säkerhetskopia`. Då finns det senaste kvar i en fil. Är kopian i steg 3 nästan 30 dagar gammal står `env ERP_BACKUP_RETENTION_DAYS=9999` före `gawd`, så att den inte rensas bort här.
3. **Läs in säkerhetskopian från före uppdateringen, och skriv ÅTERSTÄLL när skriptet frågar** (`restore-db.sh`). Använd inte `gawd återställ` här: det startar den nyare versionen, som ändrar databasen igen.
4. **Kör samma kommando igen, utan att starta gawd emellan** (`sudo gawd uppdatera <version>`). Nu passar databasen, och gawd startar med den äldre versionen.

Starta inte gawd mellan steg 3 och 4. Den nyare versionen ändrar databasen så fort den startar, och då får du börja om från steg 1. `restore-db.sh` sparar inte det som fanns före, så hoppa aldrig över steg 2. Ångrar du dig före steg 3 startar du gawd som vanligt med `sudo gawd starta`.

På en server och en Synology börjar raderna med `sudo`, på en Mac och i Proxmox LXC inte. Det går bra att köra `restore-db.sh` med `sudo` här, trots regeln att inte köra gawds skript som root: det skriver inga filer på servern.

Säkerhetskopiorna på servern sparas i 30 dagar. Är kopian från före uppdateringen borttagen, och har du den inte någon annanstans, går det inte att gå tillbaka.

Svarar databasen inte alls stannar kommandot åt båda hållen, utan att ha ändrat något. Framåt går säkerhetskopian före uppdateringen inte att ta, och bakåt går det inte att se om databasen passar.

> **Exempel:** Anna uppdaterar från 0.8.57 till en ny version på morgonen den 28 december och vill gå tillbaka en timme senare. `sudo gawd uppdatera 0.8.57` svarar att 0.8.57 är för gammal för databasen, och visar de fyra raderna. Hon kör dem i tur och ordning och läser in `erp-2026-12-28_0815.sql.gz`, kopian som togs när hon uppdaterade. Den enda order som hann läggas in under timmen lägger hon in på nytt.

### Titta i en kopia utan att röra gawd

`sudo gawd titta <fil>` öppnar en gammal säkerhetskopia bredvid gawd. Du letar i den som i gawd, men **ingenting går att ändra**. Alla andra arbetar vidare i gawd under tiden.

1. Kör `sudo gawd titta` på servern. Då visas säkerhetskopiorna som finns, och raden som öppnar den senaste. Är kopian du vill ha äldre än 30 dagar hämtar du den först [från lagringen utanför servern](#kommandona-for-kopian-utanfor-servern).
2. Kör `sudo gawd titta <fil>`. Det tar ungefär en halv minut, längre för en stor eller gammal kopia.
3. Öppna adressen som visas, och logga in med e-posten och lösenordet som står under den. De gäller bara den här gången. Dina vanliga uppgifter fungerar inte i kopian. E-posten är redan ifylld på inloggningssidan, så du behöver bara skriva lösenordet. Börjar gawds adress med `https`, se [nedan](#titta-nar-gawd-har-https).
4. Tryck **Enter** i terminalen när du är klar. Då tas kopian bort. Filen ligger kvar.

Kopian har en ram runt hela fönstret, och längst ned på varje sida står till exempel *Gammal kopia · 2026-10-01 kl. 02.30 · bara att titta i*. Fliken i webbläsaren börjar med *KOPIA*. Du kan ha gawd och kopian öppna samtidigt i samma webbläsare.

Bra att veta:

- **Knapparna finns kvar men sparar inget.** Trycker du på en svarar kopian *Det här är en gammal kopia. Här går det bara att titta.*
- **Inget skickas från kopian**: ingen e-post, inga e-fakturor och inga fraktbokningar.
- **Dagens datum gäller.** En faktura som var obetald när kopian togs kan därför stå som förfallen, fast den är betald i gawd.
- **PDF-filerna ser ut som riktiga.** Skriv inte ut eller skicka en order eller faktura från kopian.
- **Kopian visas i den version av gawd som är installerad nu**, inte som den såg ut då. Är kopian från en nyare version än den installerade stannar kommandot. Uppdatera gawd först.
- **En kopia i taget kan vara öppen.** Glömmer du den stängs den av sig själv efter 8 timmar. `sudo gawd status` visar om någon är öppen. Når du inte längre terminalen där du öppnade den stänger du den med `sudo gawd titta --stäng`. `sudo gawd uppdatera` och `sudo gawd stoppa` stänger den också.
- **Servern behöver ungefär 700 MB ledigt minne** och plats på disken. Räcker det inte säger kommandot det, och ingenting har ändrats.
- **Öppnas inte sidan kan en brandvägg stå i vägen.** Kopian får en av de tjugo portarna efter gawds egen: 3001–3020 när gawd har 3000. De kan behöva släppas fram.

> **Exempel:** En kund undrar vad som stod i ordern innan den ändrades i förrgår. Anna kör `sudo gawd titta erp-2026-12-26_0230.sql.gz` och öppnar adressen i en ny flik. Hon söker upp ordern i kopian och jämför med ordern i gawd. När hon har svarat kunden trycker hon Enter, och kopian är borta.

#### Titta när gawd har https

Då går kopian bara att öppna från själva servern. Vid en annan dator gör du så här:

1. Låt fönstret med `gawd titta` vara. Trycker du Enter där stängs kopian.
2. Öppna ett nytt fönster på din dator: **PowerShell** i Windows, **Terminal** på en Mac.
3. Kör raden som börjar med `ssh -L` där, och logga in som du brukar på servern. Låt fönstret vara öppet. Leder namnet efter `@` någon annanstans än till servern skriver du serverns egen adress i stället.
4. Öppna adressen som börjar med `http://localhost` i webbläsaren på din dator.

**På en Synology** kan raden vara avstängd från början. Då öppnas inte sidan, och i fönstret med `ssh` står det *administratively prohibited*. Ändra `AllowTcpForwarding` från `no` till `yes` i filen `/etc/ssh/sshd_config`, och stäng av och slå på SSH under **Control Panel → Terminal & SNMP**. Det här har vi inte provat själva.

### Krypteringsnyckeln

**`SECRETS_KEY` ingår inte i backupen.** De API-nycklar och lösenord som sparas under System ligger krypterade i databasen med nyckeln `SECRETS_KEY` i `.env` (se README:ns installation).

- Spara en kopia av nyckeln i en lösenordshanterare eller ett kassaskåp, skilt från kopiorna. Då avslöjar en kopia som hamnar fel inga nycklar. Den står också på [nödbladet](#nodbladet).
- Läses en kopia in på en server med en annan nyckel läses de sparade nycklarna och lösenorden som tomma och skrivs in igen under System. Resten av datan påverkas inte.
- När `api` startar krypteras nycklar och lösenord som fortfarande ligger okrypterade (från en version före 0.8.33, eller en äldre dump).

> **Exempel:** Servern går sönder, och ni läser in den senaste kopian i gawd på en ny server. Har den nya serverns `.env` samma `SECRETS_KEY` som den gamla fungerar de sparade API-nycklarna och lösenorden direkt. Med en ny nyckel är de tomma, och ni skriver in dem igen under System.

### Krypterad extern backup (bokföringslagen)

Den nattliga säkerhetskopian ligger på **samma disk** som databasen. Den hjälper mot misstag, men inte mot en trasig disk, brand eller stöld. Därför kan gawd varje natt lägga en krypterad kopia **utanför servern**: hos en lagringstjänst, eller på en NAS någon annanstans.

| Mapp hos lagringen | Innehåll | Sparas |
|---|---|---|
| `daglig/ÅÅÅÅ-MM-DD/` | hela databasen, varje natt klockan 03.15 | de 30 senaste dagarna |
| `manad/ÅÅÅÅ-MM/` | månadens första kopia | de 12 senaste månaderna |
| `arkiv/<räkenskapsår>/` | [årsarkivet](#arsarkivet): räkenskapsårets SIE-fil och hela databasen | alltid, gawd raderar dem aldrig |

**Vad bokföringslagen kräver.** Det är **bokföringen** som ska bevaras, till och med det sjunde året efter det kalenderår då räkenskapsåret avslutades (7 kap. 2 §). Kravet gäller informationen, inte säkerhetskopiorna.

- Varje kopia innehåller hela databasen, också de gamla åren. Därför räcker det med de senaste dagarna och månaderna.
- Bokföringsnämndens råd (BFNAR 2013:2) säger att säkerhetskopian ska förvaras skild från originalet. De säger inte hur många kopior som ska finnas eller hur länge de ska sparas.
- Så tolkar vi reglerna. Stäm av med revisorn.

gawd sköter kopian på en server med Linux och i Proxmox LXC. På en Mac och en Synology använder du i stället Time Machine eller Hyper Backup, se [Installera på en Mac](#installera-pa-en-mac) och [Installera på Synology NAS](#installera-pa-synology-nas).

#### Sätt upp kopian utanför servern

Välj först en lagring, och ha inloggningen till den framme. Det kan vara en lagringstjänst (S3 eller WebDAV) eller en NAS på en annan plats (SFTP). S3 är ett vanligt sätt att nå en lagringstjänst. En *bucket* är lagringens översta mapp, som du skapar och ger ett namn hos tjänsten.

**Kan den som tar sig in på servern radera kopiorna?** Ja, med de flesta lagringar. Hos en del S3-tjänster går det att hindra. Läs [Raderingslås](#raderingslas) innan du väljer, eftersom en del ställs in när lagringen skapas.

**Välj helst en lagring i Sverige.** Det är oklart om en kopia i ett annat land måste anmälas när bokföringen själv finns i Sverige. Fråga revisorn innan ni väljer en lagring utomlands.

1. Kör `sudo gawd extern sätt-upp` på servern. Saknas `gpg` eller `rclone` visar kommandot raden som installerar dem: `sudo apt install gnupg rclone`. Kör den och börja om.
2. Skriv namnet på lagringen. Är den inte upplagd än gör du det först: en S3-lagring med [raden nedan](#lagg-upp-en-s3-lagring), en annan genom att skriva `ny`. Då öppnas `rclone config`, som är på engelska. Avsluta det med `q`, och skriv sedan namnet du gav lagringen.
3. Ange vilken mapp kopiorna ska ligga i. Hos en S3-lagring börjar mappen med namnet på er bucket, till exempel `min-bucket/Nav-ERP`. Du kan lägga till flera lagringar, och då får alla en kopia varje natt. Tryck Enter när du är klar. Kommandot provar då om servern kan radera kopiorna där (se [Raderingslås](#raderingslas)).
4. Spara **lösenfrasen** som visas, i en lösenordshanterare eller på papper. Den är 10 grupper om 4 tecken med bindestreck emellan. Kommandot frågar sedan efter de fyra sista tecknen, *från platsen där du sparade den*.
5. Svara hur många dagar och månader som ska sparas. Förvalen är 30 dagar och 12 månader.
6. Svara ja på att lägga in körningarna: en kopia klockan 03.15 varje natt och [ett prov](#provet-varje-manad) den 1:a varje månad.
7. Svara ja på *Ta en kopia och prova den nu?*
8. Skriv ut [nödbladet](#nodbladet) med `sudo gawd nödblad`.

Kör samma kommando igen när du vill byta lagring eller ändra hur många kopior som sparas. Det som gäller i dag är förval i varje fråga, så Enter på allt ändrar ingenting. Lösenfrasen byts aldrig.

**Färre kopior kräver ett ja.** Finns det fler hos lagringen än du vill spara frågar kommandot först: *På lager:min-bucket/Nav-ERP finns 97 månadskopior. Ska de 85 äldsta raderas i natt? De går inte att få tillbaka.* Trycker du bara Enter raderas ingenting.

**Satte du upp kopian med en äldre version** sparas månadskopiorna i 8 år, som förut. Vill du ha färre kör du `sudo gawd extern sätt-upp` och svarar ja på *Ändra till 12?* Gör ni bokslutet i ett annat program gör du [årsarkiven](#arsarkivet) först.

> **Exempel:** Anna har öppnat ett konto hos en svensk lagringstjänst med S3 och skapat bucketen `min-bucket`. Hon lägger upp lagringen med raden nedan, under namnet `lager`. Sedan kör hon `sudo gawd extern sätt-upp`, skriver `lager` och anger mappen `min-bucket/Nav-ERP`. Lösenfrasen sparar hon i företagets lösenordshanterare, och på resten trycker hon Enter. När kopian är gjord visar **System → Säkerhetskopiering** den under **Utanför servern**. Till sist skriver hon ut nödbladet och låser in det på en annan plats.

#### Lägg upp en S3-lagring

Skriv raden på servern, med nyckelns två delar och adressen från lagringstjänsten i stället för orden med stora bokstäver:

```bash
sudo -u gawd -H rclone config create lager s3 provider Other access_key_id NYCKELNS-ID secret_access_key HEMLIGA-NYCKELN endpoint https://ADRESSEN
```

- `lager` är namnet du ger lagringen på servern.
- Vill tjänsten ha en region lägger du till den sist: `region NAMNET`.
- Heter kontot som kör gawd `naverp` (se `sudo gawd hjälp`) skriver du det i stället för `gawd`.
- I Proxmox LXC kör du först `apt install sudo`.

#### Kommandona för kopian utanför servern

| Kommando | Gör |
|---|---|
| `sudo gawd extern` | Visar hur det går, och de andra kommandona |
| `sudo gawd extern sätt-upp` | Sätter upp kopian, eller ändrar den |
| `sudo gawd extern kopia` | Tar en kopia nu |
| `sudo gawd extern prov` | Gör [provet](#provet-varje-manad) nu |
| `sudo gawd extern lista` | Visar kopiorna som finns hos lagringen |
| `sudo gawd extern lista 2026-12-20` | Visar kopiorna som de låg den dagen, även de som har raderats sedan dess. Går bara hos en S3-lagring som sparar gamla versioner (se [Efter ett intrång](#efter-ett-intrang)) |
| `sudo gawd extern hämta <fil>` | Hämtar en kopia och låser upp den, så att den går att läsa in |
| `sudo gawd extern hämta <fil> 2026-12-20` | Hämtar kopian som den var den dagen, hos samma sorts lagring |
| `sudo gawd extern arkiv <år>` | Gör ett [årsarkiv](#arsarkivet) för hand |
| `sudo gawd extern lås` | Provar om servern kan radera kopiorna för gott (se [Raderingslås](#raderingslas)) |

I Proxmox LXC skriver du dem utan `sudo`. `satt-upp`, `hamta` och `las` utan prickar går också bra. Är gawd installerat för hand och kommandot `gawd` saknas skriver du `scripts/nav.sh extern …` som servicekontot, i katalogen med `docker-compose.yml`.

**Hämta en enskild kopia.** Kör `sudo gawd extern lista` och kopiera hela raden med filen du vill ha. Kör sedan `sudo gawd extern hämta <fil>`. Kommandot hämtar filen, kontrollerar att den är hel, låser upp den och lägger den bland säkerhetskopiorna på servern (`/home/gawd/backups/nav-erp`). Till sist visar det två rader: en som öppnar kopian bredvid gawd, för att titta i den (`gawd titta`), och en som läser in den i stället för det som finns i gawd nu (`gawd återställ`).

> **Exempel:** I januari upptäcker ni att någon tog bort priserna på 40 artiklar i oktober. Säkerhetskopiorna på servern går bara 30 dagar tillbaka, men `sudo gawd extern lista` visar `lager:min-bucket/Nav-ERP/manad/2026-10/nav-erp-2026-10-01_0315.sql.gz.gpg`. Anna hämtar filen med `sudo gawd extern hämta` och öppnar den med `sudo gawd titta nav-erp-2026-10-01_0315.sql.gz`, bredvid gawd (se [Titta i en kopia utan att röra gawd](#titta-i-en-kopia-utan-att-rora-gawd)). Där ser hon de gamla priserna och skriver in dem igen i gawd. Alla andra arbetar som vanligt under tiden.

#### Årsarkivet

När ett räkenskapsår har [stängts under Årsbokslut](/hjalp/ekonomi#stang-aret) lägger gawd natten efter ett årsarkiv hos varje lagring. Du behöver inte göra något. Arkivet har:

- årets **SIE-fil**, som andra bokföringsprogram kan läsa, även om gawd inte finns kvar
- en kopia av hela databasen, som den var den natten.

gawd raderar aldrig något i mappen `arkiv/`. Öppnas året igen och stängs på nytt görs ett nytt årsarkiv, och det gamla ligger kvar.

**Gör ni bokslutet i ett annat program** stängs året kanske aldrig i gawd. Kör då `sudo gawd extern arkiv 2026` när bokslutet är klart.

- `2026` är räkenskapsårets namn i **Ekonomi & lön → Räkenskapsår**. Heter året *2026/2027* skriver du `arkiv 2026/2027`, och filerna hamnar i `arkiv/2026-2027/`. Ett namn med mellanslag skriver du inom citattecken.
- Finns året inte sparas ingenting, och kommandot visar vilka som finns: `FEL: inget årsarkiv gjort. Räkenskapsåret 2027 finns inte. De som finns: 2025, 2026.`

> **Exempel:** Anna stänger 2026 under **Årsbokslut** den 14 april 2027. Klockan 03.15 natten efter läggs SIE-filen och en kopia av databasen i `arkiv/2026/`, och morgonen därpå står *2026: gjort 2027-04-15* under **System → Säkerhetskopiering**. Bokföringen för 2026 ska bevaras till och med 2033.

#### Provet varje månad

En kopia som ingen har provat att läsa in vet ingen om den duger. Därför gör gawd ett prov den 1:a varje månad klockan 05:

1. Den senaste kopian hämtas från varje lagring, kontrolleras och låses upp.
2. Den läses in i en tillfällig databas, som tas bort efteråt. gawds egen databas rörs inte.
3. gawd ser efter att kopian har minst lika många bokförda verifikat som gawd hade när den togs.
4. Den senaste månadskopian och alla årsarkiv läses igenom, för att se att ingen fil är skadad.
5. Har lagringen [raderingslås](#raderingslas) provas det också, så att servern fortfarande inte kan radera kopiorna.

Resultatet står under **System → Säkerhetskopiering**, till exempel *Kopian har 1 234 artiklar, 412 kundordrar och 2 087 bokförda verifikat, senast A-2026-212.* Gör provet när som helst med `sudo gawd extern prov`.

Klarar kopian inte provet varnar gawd och säger vad du ska göra, oftast att ta en ny kopia. Gör sedan provet igen, så försvinner varningen. Går provet inte att göra, till exempel för att lagringen inte svarar, sparas inget resultat, och efter 40 dagar utan prov varnar gawd om det.

#### Varningarna

gawd säger till när något är fel med kopian, med samma text på tre ställen:

- under **System → Säkerhetskopiering**
- under [Aviseringar](/hjalp/aviseringar#system), och i den dagliga sammanställningen till administratörer som har slagit på den
- i `sudo gawd status` på servern.

Varningen säger vad du ska göra, och den försvinner när det är gjort. Ingen behöver alltså läsa loggen varje dag.

Kommer varningen om en gammal kopia tillbaka efter ett par dagar är den nattliga körningen kanske inte inlagd. Det säger `sudo gawd extern`: *Den nattliga kopian är inte inlagd*. Kör då `sudo gawd extern sätt-upp` och svara ja på att lägga in körningarna.

> **Exempel:** En morgon står det *Ingen ny säkerhetskopia till lager:min-bucket/Nav-ERP sedan den 23 december* i Annas sammanställning. Hon loggar in hos lagringstjänsten och ser att kontot är fullt. Hon köper mer utrymme och kör `sudo gawd extern kopia`. Varningen försvinner när kopian har kommit fram.

#### Raderingslås

Den som tar sig in på servern når också lagringen, eftersom servern har nyckeln dit. Utan skydd kan hen radera kopiorna först och förstöra gawd sedan. Hos en S3-tjänst går det att hindra, med två saker som du ställer in **hos lagringstjänsten**:

- **En egen nyckel åt servern**, som får lägga till, läsa och gömma filer men inte radera dem för gott. Det är nyckeln som är skyddet.
- **Ett lås på filerna i 35 dagar.** Det hjälper om nyckeln av misstag får radera, men inte om den också får häva lås. Därför måste nyckeln vara rätt.

Lagringen sparar då gamla versioner av varje fil. När servern "raderar" en fil göms den bara, och kan hämtas fram igen. gawd kan varken slå på eller stänga av skyddet. Kunde gawd det, så kunde den som har tagit servern det också.

**Det skyddar inte mot allt:**

- De gömda kopiorna finns kvar i 35 dagar. Så länge har ni på er att märka ett intrång. Årsarkiven finns kvar längre.
- Varningarna i gawd kommer från servern, och den som har tagit den kan stänga av dem. Logga därför in hos lagringstjänsten från en annan dator någon gång i månaden, och se efter att nattens kopia finns.
- Den som kan logga in på ert konto hos lagringstjänsten kan häva låset eller avsluta kontot. Ha tvåstegsinloggning på kontot, och spara aldrig den inloggningen på servern.
- Den som har tagit servern kan läsa kopiorna. Låset hindrar bara att de försvinner.

**Fråga tjänsten innan du väljer den:** *Kan jag få en nyckel som får skriva, läsa och gömma filer, men inte radera versioner eller häva lås?* Är svaret nej går det inte att få skyddet där. Inställningarna här är provade mot en testlagring, inte mot någon viss tjänst. Därför provar gawd hur det är hos er.

**Så ställer du in det**, inloggad hos lagringstjänsten med din egen inloggning:

1. Skapa en ny bucket med **versioner** (versioning) och **lås** (object lock) påslagna. Hos många tjänster går låset bara att slå på när bucketen skapas.
2. Sätt förvalet för låset till **GOVERNANCE** och **35 dagar**. Välj inte COMPLIANCE: då kan ingen radera kopiorna i förtid, inte heller du.
3. Lägg in [reglerna](#regler-och-rattigheter-for-raderingslaset) (lifecycle) som städar bort det som är gömt. Annars växer lagringen för alltid.
4. Skapa en egen nyckel åt servern, med [rättigheterna i listan](#regler-och-rattigheter-for-raderingslaset).
5. Lägg upp lagringen på servern med den nya nyckeln (se [Lägg upp en S3-lagring](#lagg-upp-en-s3-lagring)).
6. Kör `sudo gawd extern sätt-upp`. Skriv lagringens namn, och mappen precis som i reglerna, med bucketens namn först: `min-bucket/Nav-ERP`.
7. Skriv ut [nödbladet](#nodbladet).

**Hade ni redan kopior hos lagringstjänsten?** Då finns det två sätt:

- **Ny bucket och ny nyckel.** Följ stegen ovan, men ge lagringen ett nytt namn i steg 5, till exempel `lager2`. Skriv bara det namnet i steg 6, så går kopiorna dit i fortsättningen. De gamla följer inte med. Behåll den gamla bucketen så länge ni behöver dem. Årsarkiven för år som är stängda i gawd görs om i den nya. De som du har gjort för hand gör du om med `sudo gawd extern arkiv <år>`.
- **Samma bucket och ny nyckel**, om versioner går att slå på i den. Gör steg 2–4 och byt sedan nyckeln på servern: `sudo -u gawd -H rclone config update lager access_key_id NYCKELNS-ID secret_access_key HEMLIGA-NYCKELN`. Kör därefter `sudo gawd extern lås`.

Ta bort den gamla nyckeln hos lagringstjänsten när ingenting använder den längre. Skriv ut ett nytt nödblad och förstör det gamla, som har den gamla nyckeln.

**Prova det** med `sudo gawd extern lås`. Provet lägger upp en liten egen fil och försöker radera den för gott. Kopiorna rörs inte. `sätt-upp` gör samma prov, och det görs om i [provet varje månad](#provet-varje-manad).

| Svaret | Det betyder |
|---|---|
| *Provat nu: servern kan inte radera kopiorna på …* | Skyddet fungerar. Raden under säger om filerna också är låsta, och i hur många dagar. |
| *Lagringen visar inget lås på filerna …* | Nyckeln skyddar, men låset i steg 2 är inte på. |
| *Provat nu: servern kan radera kopiorna på … för gott.* | Inget skydd. Nyckeln har för stora rättigheter, eller så sparar bucketen inte gamla versioner. *Lagringens lås höll kvar provets fil* betyder att låset är på, men att nyckeln måste bytas. |
| *Inget är provat: gawd når inte … med S3 …* | Lagringen är av en annan sort, till exempel en NAS, och kan inte få skyddet. |
| *Det gick inte att prova …* | Raden säger varför. Det säger inget om skyddet. |

- Provet görs bara under `daglig/`, och ser inte om nyckeln får ändra bucketens inställningar. Jämför därför rättigheterna med [listan](#regler-och-rattigheter-for-raderingslaset).
- gawd minns vilka lagringar som är skyddade. Där göms gamla kopior i stället för att raderas, så lagringen har ungefär 35 dagars fler kopior än du ser i listan.
- Provet behöver `rclone` 1.60 eller senare. Är serverns äldre, som i Ubuntu 22.04, visar kommandot raderna som lägger in ett nyare.
- **Vill du bli av med låset** loggar du in hos lagringstjänsten och stänger av förvalet från steg 2. Kör sedan `sudo gawd extern lås`. När det svarar *Lagringen visar inget lås på filerna* är det gjort. Kopior som redan är låsta är det tills deras 35 dagar har gått.
- Servern kan fortfarande inte radera kopiorna, eftersom det är nyckeln som hindrar den. Ska den få det ger du den en nyckel som får radera versioner, och kör `sudo gawd extern lås` en gång till. Då svarar det att servern kan radera kopiorna. Att det ber dig rätta det kan du bortse från.

#### Efter ett intrång

Har lagringen [raderingslås](#raderingslas) finns kopiorna från före intrånget kvar i 35 dagar, även om någon har raderat eller skrivit över dem. Följ listan från början till slut:

1. Logga in hos lagringstjänsten **från en annan dator**. Ta bort serverns nyckel och skapa en ny med samma rättigheter.
2. Gör steg 1–5 under [Ny server när den gamla är borta](#ny-server-nar-den-gamla-ar-borta). I raden från nödbladet skriver du den nya nyckeln i stället för den gamla.
3. Välj en dag före intrånget, och visa kopiorna som de låg då: `sudo gawd extern lista 2026-12-20`. Det gäller slutet av dagen, klockan 24.00 svensk tid.
4. Hämta den nyaste under `daglig` med samma datum sist: `sudo gawd extern hämta <raden> 2026-12-20`. Läs in den med raden som börjar med *Läs in den med*.
5. Kör `sudo gawd extern sätt-upp` en gång till, med Enter på varje fråga. Nu tas en kopia varje natt igen, och skyddet provas från den nya servern. Säger provet att en dagskopia inte går att öppna är det troligen en fil som någon annan har lagt dit. Den tar du bort i steg 7.
6. Byt allas lösenord under **System → Användare**, och de lösenord och nycklar till andra tjänster som finns under System. Den som tog servern kan ha läst dem.
7. Ta fram månadskopiorna som ni vill ha kvar, och ta bort filerna som någon annan har lagt dit, så som det står nedan. Kör sedan `sudo gawd extern kopia` och `sudo gawd extern prov`.
8. Skriv ut ett nytt [nödblad](#nodbladet) och förstör det gamla.

Kör aldrig `rclone purge` eller `rclone backend cleanup-hidden` med inloggningen som kan häva låset. De raderar just de gömda, hela kopiorna.

**Ta fram månadskopiorna inom 35 dagar från intrånget.** Sedan städas de gömda bort för gott. Logga in hos lagringstjänsten med din egen inloggning, och visa versionerna av filerna under `manad/`. Varje kopia har två filer, och den ena slutar på `.sha256`.

- **Filen fanns i listan i steg 3:** ta bort raderingsmarkeringen (delete marker) som ligger överst, så syns filen igen. Ta aldrig bort en version. Låset på en gammal månadskopia har gått ut, så den vore borta för gott.
- **Filen fanns i listan, men har mer än en version:** någon har skrivit över den. Hämta den som i steg 4. Ta sedan bort den som filerna i nästa punkt.
- **Filen fanns inte i listan:** någon annan har lagt dit den. Sluta visa versionerna och ta bort filen, en i taget. Då göms den bara, så blev det fel går den att ta fram igen.

Gör likadant under `daglig/` och `arkiv/`. Årsarkiven städas aldrig bort, så de har ingen brådska.

> **Exempel:** På tisdagsmorgonen den 22 december går gawd inte att öppna, och `sudo gawd extern lista` visar inga kopior alls. Någon har tagit sig in på servern under natten. Anna byter nyckeln hos lagringstjänsten från sin egen dator och installerar gawd på en ny server. Där visar `sudo gawd extern lista 2026-12-21` alla kopior som fanns kvar på måndagskvällen. Hon hämtar den nyaste med samma datum, och gawd är som klockan 03.15 i måndags. Det som skrevs in under måndagen lägger de in på nytt.

#### Lösenfrasen

Kopiorna är krypterade med lösenfrasen (AES-256). Lagringstjänsten kan alltså inte läsa dem.

**Utan lösenfrasen går kopiorna inte att läsa.** På servern ligger den i `~/.config/nav-erp-backup/passphrase` hos kontot som kör gawd, och den försvinner med servern. Spara den därför på ett ställe till, och skriv ut nödbladet, där den också står.

En lösenfras som finns byts aldrig ut, eftersom de gamla kopiorna då inte skulle gå att läsa. Finns det redan kopior hos lagringen när du sätter upp en ny server frågar `sudo gawd extern sätt-upp` efter lösenfrasen de har, och provar den mot kopiorna innan något sparas. Små bokstäver går bra, och bindestrecken kan utelämnas.

#### Nödbladet

När servern är borta behövs det som bara fanns på den. Nödbladet samlar det på ett papper:

- adressen till gawd, versionen, katalogen och kontot
- krypteringsnyckeln `SECRETS_KEY` och lösenfrasen
- för varje lagring: raden som lägger upp den på en ny server, och tomma rader för vem kontot hos lagringstjänsten står på och var inloggningen finns
- stegen på en ny server, i ordning
- för en lagring med [raderingslås](#raderingslas): en tom rad för var inloggningen som kan häva låset finns, och vad du gör först efter ett [intrång](#efter-ett-intrang).

Så skriver du ut det:

1. Logga in på servern från din dator och kör `sudo gawd nödblad`.
2. Markera allt mellan de två raderna med likhetstecken och kopiera det.
3. Klistra in det i Anteckningar (inte Word) och skriv ut.
4. Stäng Anteckningar **utan att spara**.
5. Rensa urklippshistoriken. I Windows: Windows-tangenten + V, sedan **Rensa alla**.
6. Tryck Enter på servern när bladet är utskrivet. Då töms skärmen.
7. Fyll i de tomma raderna för hand.

En lagring som du har loggat in på i webbläsaren, eller som använder en nyckelfil, går inte att skriva av från ett papper. Då säger bladet hur du loggar in på nytt eller skaffar en ny nyckel. Inloggningen i webbläsaren görs på en dator som har både webbläsare och rclone, eftersom servern saknar webbläsare.

**Den som har bladet kan läsa allt i gawd.** Förvara det inlåst, på en annan plats än servern. gawd sparar inte bladet i någon fil, och visar det inte i webbläsaren, eftersom trafiken i det lokala nätet inte är krypterad.

Skriv ut ett nytt blad när du har bytt lagring, eller lösenord eller nyckel till den, och förstör det gamla. Utan kopia utanför servern, och på en Mac och en Synology, har bladet krypteringsnyckeln och var säkerhetskopiorna ligger.

> **Exempel:** Anna skriver ut två blad. Det ena ligger i företagets bankfack och det andra i kassaskåpet hemma hos ägaren. När de byter lagringstjänst två år senare skriver hon ut nya och river de gamla.

#### Ny server när den gamla är borta

Ta fram [nödbladet](#nodbladet). Stegen står också på det, med era egna värden ifyllda.

1. Installera gawd på den nya servern med raden under [Installera på en server](#installera-pa-en-server). Skapa ingen användare: användarna följer med kopian.
2. Öppna inställningarna med `sudo nano /home/gawd/Nav-ERP/.env` och byt raden som börjar med `SECRETS_KEY=` mot raden på nödbladet. Kör sedan `sudo gawd starta`. (`omstart` räcker inte, den läser inte om filen.)
3. Installera programmen för kopiorna: `sudo apt install gnupg rclone`.
4. Lägg upp lagringen med raden som står under dess namn på nödbladet. Den börjar med `sudo -u gawd -H rclone config create`.
5. Kör `sudo gawd extern sätt-upp`. Svara med lagringens namn och mapp som de står på bladet. Har ni flera lagringar anger du dem en i taget. Tryck Enter när alla är inlagda, och skriv lösenfrasen när den efterfrågas. Svara ja på frågan *Ska gawd på den här servern ersättas med en kopia därifrån?* Då tas ingen kopia av den tomma databasen.
6. Kör `sudo gawd extern lista` och välj den nyaste raden under `daglig`. Datumet står i namnet. Har någon raderat eller förstört kopiorna gör du som under [Efter ett intrång](#efter-ett-intrang).
7. Hämta den med `sudo gawd extern hämta <raden>`.
8. Läs in den med raden som steg 7 slutar med: `sudo gawd återställ "<fil>"` (se [Återställa en säkerhetskopia](#aterstalla-en-sakerhetskopia)).
9. Kör `sudo gawd extern sätt-upp` en gång till, med Enter på varje fråga. Nu tas en kopia varje natt igen, från den nya servern.

gawd öppnas sedan på den nya serverns adress, med samma inloggningar som förut.

Saknar du nödbladet går det ändå, om du har lösenfrasen och inloggningen till lagringstjänsten. Skriv då `ny` i steg 5 och lägg upp lagringen där. Saknar du `SECRETS_KEY` skriver ni in lösenord och nycklar på nytt under System, se [Krypteringsnyckeln](#krypteringsnyckeln).

> **Exempel:** Serverns disk har gått sönder. Anna hämtar nödbladet ur bankfacket, installerar gawd på en ny dator och följer stegen. `sudo gawd extern lista` visar nattens kopia, och efter `hämta` och `återställ` är gawd som klockan 03.15 i natt. Det som skrevs in under morgonen lägger de in på nytt.

#### Inställningar och logg

För den som sköter servern. Inställningarna står i `~/.config/nav-erp-backup/config` hos kontot som kör gawd, och varje körning loggas i `~/backups/nav-erp/offsite.log`.

- `DAILY_DAYS` är antalet dagar och `MONTHLY_COPIES` antalet månader. Saknas `MONTHLY_COPIES` gäller `MONTHLY_YEARS`, antalet år, som i äldre versioner. De ska vara hela tal, minst 1. Annars rensas ingenting, och loggen säger vilken inställning som är fel.
- Det som räknas är dagar och månader **som har en kopia**, hur gamla de än är. Slutar en lagring att ta emot kopior töms den alltså inte. En ny server som använder samma lagring rensar bort den gamla serverns kopior först när den har fått egna.
- Mappar med ett datum som inte har varit än räknas inte och rensas inte. Loggen säger till om de finns.
- `LOCKED_REMOTES` är lagringarna där gawd har provat att servern inte kan radera kopiorna. Raden skrivs av `sätt-upp` och `lås`. Ändra den inte för hand: på en lagring som står där göms gamla kopior bara.
- Varje lagring rensas för sig, efter att nattens kopia har laddats upp. Går databasen inte att kopiera rensas ingenting.
- Varje fil har en `.sha256`-fil bredvid sig, med en kontrollsumma. Den laddas upp sist.
- Körs kopian av ett annat konto på servern, till exempel root, säger `sudo gawd extern` vilket. Den fortsätter att gå som förut. Vill du ändra den kör du `sudo gawd extern sätt-upp`, som visar raden att skriva.
- Utan `sudo` kan kommandot inte se de andra kontona. Då frågar `sätt-upp` *Körs kopian utanför servern redan av ett annat konto på den här servern?*, men bara när gawd känner till kopior som kontot saknar inställningar för. Svara nej om gawd är flyttat hit från en annan server.
- Skripten är `scripts/offsite-backup.sh` och `scripts/offsite-restore.sh`. De körs av servicekontots cron klockan 03.15 varje natt och klockan 05 den 1:a varje månad.

#### Regler och rättigheter för raderingslåset

Till steg 3 och 4 under [Raderingslås](#raderingslas).

**Reglerna**, för en tjänst som tar emot dem som JSON. Heter er mapp något annat än `Nav-ERP` byter du det på båda ställena. Annars städas ingenting, och lagringen växer.

```json
{
  "Rules": [
    {
      "ID": "gawd-daglig",
      "Status": "Enabled",
      "Filter": { "Prefix": "Nav-ERP/daglig/" },
      "NoncurrentVersionExpiration": { "NoncurrentDays": 35 },
      "Expiration": { "ExpiredObjectDeleteMarker": true }
    },
    {
      "ID": "gawd-manad",
      "Status": "Enabled",
      "Filter": { "Prefix": "Nav-ERP/manad/" },
      "NoncurrentVersionExpiration": { "NoncurrentDays": 35 },
      "Expiration": { "ExpiredObjectDeleteMarker": true }
    }
  ]
}
```

Ställer du in dem för hand ska gamla versioner (noncurrent versions) tas bort efter 35 dagar under `Nav-ERP/daglig/` och `Nav-ERP/manad/`. Ta också bort ensamma raderingsmarkeringar (expired delete markers) där. Avbrutna uppladdningar (incomplete multipart uploads) kan tas bort efter 7 dagar. Lägg **ingen** regel på `Nav-ERP/arkiv/`: där skulle ett årsarkiv som någon har gömt eller skrivit över försvinna.

**Rättigheterna för serverns nyckel.** Byt `min-bucket` mot namnet på er bucket:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket", "s3:ListBucketVersions", "s3:GetBucketVersioning", "s3:GetBucketLocation"],
      "Resource": ["arn:aws:s3:::min-bucket"]
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:GetObjectVersion",
        "s3:GetObjectRetention",
        "s3:PutObject",
        "s3:DeleteObject",
        "s3:AbortMultipartUpload",
        "s3:ListMultipartUploadParts"
      ],
      "Resource": ["arn:aws:s3:::min-bucket/*"]
    },
    {
      "Effect": "Deny",
      "Action": ["s3:DeleteObjectVersion", "s3:BypassGovernanceRetention", "s3:PutObjectRetention", "s3:PutObjectLegalHold"],
      "Resource": ["arn:aws:s3:::min-bucket/*"]
    },
    {
      "Effect": "Deny",
      "Action": [
        "s3:PutBucketObjectLockConfiguration",
        "s3:PutBucketVersioning",
        "s3:PutLifecycleConfiguration",
        "s3:PutBucketPolicy",
        "s3:DeleteBucketPolicy",
        "s3:DeleteBucket"
      ],
      "Resource": ["arn:aws:s3:::min-bucket"]
    }
  ]
}
```

`s3:DeleteObject` ska vara med. Den gömmer bara, och behövs för att gawd ska kunna rensa gamla kopior. De två sista delarna säger vad nyckeln **aldrig** får: radera versioner, röra låset, och ändra bucketens inställningar.

## Windows

Systemet kan köras på en Windows-dator med **Docker Desktop** och WSL 2 — samma containrar som på en Linux-server. Windows är inte testat i projektet, så se det som ett alternativ för utvärdering eller en mindre installation. Installationsstegen står i README:n under *Köra på Windows*.

- Lägg repot inne i WSL (t.ex. `~/Nav-ERP` i Ubuntu-terminalen), inte under `C:\`.
- Backup- och återställningsskripten ovan är bash-skript och körs i WSL-terminalen. Den nattliga dumpen schemaläggs med cron inne i WSL eller med Windows Schemaläggaren (`wsl bash ~/Nav-ERP/scripts/backup-db.sh`).
- **Ladda ner en kopia på begäran** under **System → Säkerhetskopiering** fungerar som vanligt i webbläsaren.
- Datorn måste vara igång för att systemet ska nås.

## Sökmotorer

gawd|ERP ber sökmotorerna att hålla sig borta.

- `/robots.txt` stänger ute alla sökrobotar, och varje sida har `noindex`.
- En installation som nås från internet, till exempel en demo, hamnar därför inte på Google.
- Inloggningssidan räknas inte heller som en dubblett i Search Console för en domän som också har en webbplats.

Ska företaget synas i sökningar är det en egen webbplats som ska göra det, inte affärssystemet.

## Tekniska begränsningar

**Formulärens rullistor hämtar högst 1000 poster.** Registerlistorna (artiklar, kunder, ordrar …) söker och bläddrar serversidigt och skalar till tusentals poster, och artikelval görs med den sökbara artikelväljaren. Men vissa rullistor i formulär hämtar fortfarande hela registret, upp till 1000 poster: kund- och leverantörsval, ordervalen i Inleverans/Utleverans och orderlistan i stämpelterminalen. Växer ett register förbi det behöver rullistan ersättas med en sökbar väljare.

**Rapporterna ligger på flera ställen.** De analyserande rapporterna ligger under modulen de handlar om: statistiken under **Försäljning** och **Inköp**, och leveransprecision, kassation och kalkylutfall under **Tillverkning** (se [Rapporter](/hjalp/rapporter)). De ekonomiska rapporterna (Balansräkning, Resultaträkning, Momsrapport) hör till bokföringen och nås från **Ekonomi & lön**.

**Planeringen sker per dag.**

- **Tillverkning → Beläggning** visar last mot kapacitet per resurs, som vecka eller dag.
- **Planera** lägger tillverkningsordrarnas operationer på ledig kapacitet dag för dag (se [Planera](/hjalp/tillverkning#planera)).
- Ordningen inom en dag sätts för hand i [Körplan](/hjalp/tillverkning#ordningen-inom-dagen) och styr bara körplanen, utskriften och terminalens sortering — aldrig datumen.
- Planering på klockslag, som ordningen i maskinen timme för timme, ingår medvetet inte.
- Kopplingen mellan en förälder-TO och komponentens TO (pegging) finns sedan tidigare, se [Halvfabrikat sent](/hjalp/tillverkning#halvfabrikat-sent).
