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

## Installera på en server

På en server med **Ubuntu** eller **Debian** (x86 eller 64-bitars ARM) installeras gawd med ett enda kommando:

```bash
curl -fsSL https://raw.githubusercontent.com/ubbe76/GAWD-ERP/main/scripts/installera.sh | sudo bash
```

Vill du läsa skriptet först laddar du ner det, läser det och kör det sedan med `sudo bash installera.sh`.

Skriptet frågar bara efter adressen som användarna ska öppna gawd på. Förvalet är serverns adress i nätverket. Sedan gör skriptet resten:

1. Kontrollerar servern: operativsystem, minne (minst 1 GB fritt, gärna 2 GB), disk och att porten är ledig (3000, annars föreslås en annan).
2. Installerar Docker från Dockers eget paketförråd om det saknas.
3. Skapar servicekontot `gawd`, som äger programmet, inställningarna och säkerhetskopiorna.
4. Hämtar den senaste versionen av gawd till `/home/gawd/Nav-ERP`.
5. Skriver inställningsfilen `.env` med nya slumpade lösenord och nycklar — inget behöver redigeras.
6. Hämtar det färdigbyggda programmet (omkring 1 GB) och startar gawd. Den första starten skapar databasen och tar några minuter.
7. Lägger upp en säkerhetskopia av databasen varje natt kl. 02.30 och installerar kommandot `gawd`.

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
- Bokföringslagen kräver dessutom en säkerhetskopia på en annan plats än servern, se [Krypterad extern backup](#krypterad-extern-backup-bokforingslagen).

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
- **Säkerhetskopia:** databasen säkerhetskopieras varje natt kl. 02.30 till `~/backups/nav-erp`. Sov Macen då görs kopian när den vaknar.
- **Vaken på ström:** skriptet frågar om Macen ska hållas vaken när den är ansluten till ström (skärmen släcks ändå) och starta igen efter ett strömavbrott. En Mac som sover svarar inte.
- **Kommandot `gawd`** körs utan `sudo` på en Mac: `gawd status`, `gawd uppdatera` och de andra i tabellen nedan.

Till sist visar skriptet adressen, engångskoden och krypteringsnyckeln, som på en server. På Macar, iPhone och iPad fungerar också Macens namn, till exempel `http://macmini.local:3000`.

> **Exempel:** Kontorets Mac mini ska köra gawd. Anna loggar in på kontot som gawd ska höra till och kör kommandot i Terminal. Docker Desktop saknas, så hon svarar ja, och installationen frågar efter Macens lösenord. Hon svarar också ja till att hålla Macen vaken på ström. Efteråt når kollegorna gawd på `http://macmini.local:3000` från sina Macar och iPhones.

Bra att veta om en Mac som server:

- gawd körs så länge någon är inloggad på Macen och Docker Desktop är igång. Ska Macen starta gawd själv efter en omstart behövs **automatisk inloggning** (Systeminställningar → Användare och grupper), som inte går att kombinera med FileVault.
- Frågar Macen om Docker får ta emot inkommande anslutningar, svara **Tillåt** — annars når de andra datorerna inte gawd.
- Bokföringslagen kräver en säkerhetskopia på en annan plats än datorn. Skriptet för [krypterad extern backup](#krypterad-extern-backup-bokforingslagen) finns ännu bara för Linux; på en Mac tar Time Machine med `~/backups/nav-erp` till en disk som kan förvaras någon annanstans.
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
- **Säkerhetskopior:** säkerhetskopian varje natt hamnar inne i LXC:n. Säkerhetskopiera också hela LXC:n med Proxmox (**Datacenter → Backup**, läget *Snapshot* går medan gawd körs) till en annan disk eller en Proxmox Backup Server. Programmet följer med, så en sådan kopia blir 2–3 GB även med en liten databas.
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
- **Extern säkerhetskopia:** bokföringslagen kräver en kopia på en annan plats än NAS:en. Lägg till mappen `docker/nav-erp-backups` i en **Hyper Backup**-uppgift till en extern disk eller en molntjänst.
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
| `sudo gawd status` | Version, adress, tjänsternas läge och senaste säkerhetskopian. Varnar när kopian är äldre än två dygn, och säger till om en återställning blev avbruten |
| `sudo gawd uppdatera` | Uppdaterar till senaste versionen — säkerhetskopierar databasen först |
| `sudo gawd uppdatera 0.8.42` | Uppdaterar till en viss version, eller går tillbaka till den. Har en nyare version hunnit ändra databasen stannar kommandot utan att ha ändrat något, och visar hur du går tillbaka ändå (se [Gå tillbaka till en äldre version](#ga-tillbaka-till-en-aldre-version)) |
| `sudo gawd version` | Visar vilken version som körs |
| `sudo gawd säkerhetskopia` | Tar en säkerhetskopia av databasen nu |
| `sudo gawd återställ` | Visar de senaste säkerhetskopiorna och hur en läses in. Ändrar ingenting |
| `sudo gawd återställ <fil>` | Läser in en säkerhetskopia i stället för det som finns nu — frågar först, och sparar det som fanns före i en fil (se [Återställa en säkerhetskopia](#aterstalla-en-sakerhetskopia)) |
| `sudo gawd loggar` | Visar loggarna (`sudo gawd loggar api` bara API:ts); Ctrl+C avslutar |
| `sudo gawd starta`, `stoppa`, `omstart` | Startar, stoppar eller startar om gawd — datan finns kvar |
| `sudo gawd kod` | Engångskoden för den första användaren |
| `sudo gawd adress` | Adressen gawd öppnas på — `sudo gawd adress 192.168.1.60` (eller ett namn) byter den och startar om gawd |
| `sudo gawd exempeldata` | Skapar ett påhittat företag att prova med — bara på en tom installation, se [Exempeldata](/hjalp/system#exempeldata) |
| `sudo gawd börja-om` | Tömmer databasen och startar gawd som en ny installation. Kräver att du skriver RADERA, och sparar det som fanns före i en fil |
| `sudo gawd hjälp` | Alla kommandon |

**Kommandot hette `nav` före version 0.8.53.** Det gamla namnet fungerar fortfarande och gör samma sak. Är gawd installerat med en äldre version får du det nya namnet så här:

1. Uppdatera med `sudo nav uppdatera` (på en Mac och i Proxmox LXC `nav uppdatera`).
2. Kör `sudo nav status` en gång. Då läggs `gawd` till.

Får kommandot inte lägga till namnet på en Mac visar `nav status` raden du ska köra, med `sudo` framför.

**Servicekontot på en server heter `gawd`, men `naverp` i äldre installationer.** Kontot fungerar likadant och ska inte döpas om. De sista raderna i `sudo gawd hjälp` visar vilket konto och vilken mapp din installation har. Står det `naverp` där skriver du `naverp` i stället för `gawd` när manualen nämner kontot eller mappen `/home/gawd`. Kommandot heter `gawd` i båda fallen.

Vid en uppdatering körs databasens ändringar automatiskt när gawd startar. Går det inte att ta säkerhetskopian före uppdateringen stannar kommandot, och ingenting är uppdaterat. Går något fel senare finns det här kvar:

- Säkerhetskopian från före uppdateringen, i `/home/gawd/backups/nav-erp` (på en Mac `~/backups/nav-erp`, på en Synology `docker/nav-erp-backups`).
- På en Mac och en Synology dessutom den förra versionens filer, i en mapp med `.forra` efter namnet (`~/Nav-ERP.forra`, `docker/nav-erp.forra`). De ligger kvar till nästa uppdatering.
- Den förra versionens program. Det tas bort först när gawd har öppnat med den nya versionen.

Svarar inte gawd efter uppdateringen, eller går det inte att öppna med den nya versionen, säger kommandot det. Se varför med `sudo gawd loggar api`. Hur du kommer tillbaka till den förra versionen står under [Gå tillbaka till en äldre version](#ga-tillbaka-till-en-aldre-version).

> **Exempel:** En ny version av gawd har släppts. Anna loggar in på servern och kör `sudo gawd uppdatera`. Kommandot tar först en säkerhetskopia, hämtar den nya versionen och väntar tills gawd svarar igen. Efteråt visar `sudo gawd status` den nya versionen och att tjänsterna är igång.

> **Exempel:** Routern har gett servern en ny adress, 192.168.1.60, och ingen når gawd på den gamla. Anna kör `sudo gawd adress 192.168.1.60` på servern. gawd startar om och öppnas nu på `http://192.168.1.60:3000`. Reservera sedan adressen i routern, så att den inte byts igen.

> **Exempel:** Ni har provat gawd med `sudo gawd exempeldata` och vill nu börja använda det på riktigt. Kör `sudo gawd börja-om` och skriv RADERA när kommandot frågar. Databasen töms, och den första användaren skapas på nytt på `/register` med engångskoden från `sudo gawd kod`. Det som fanns före ligger bland säkerhetskopiorna i en fil som slutar på `-fore-borja-om.sql.gz`. Ångrar ni er läser ni in den med `sudo gawd återställ`.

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
- **utanför servern**, krypterat, när [den externa backupen](#krypterad-extern-backup-bokforingslagen) är uppsatt.

Observera att backupen täcker **databasen**, som innehåller allt inklusive uppladdade ritningar, underlag och arkiverade fakturor samt företagslogotyp. Själva volymen `erp_postgres_data` säkerhetskopieras inte separat.

### Säkerhetskopian varje natt

Databasen kopieras varje natt av `scripts/backup-db.sh`, som körs via cron.

Installationsskriptet för en server lägger in det själv, kl. 02.30. På en Mac sköter installationsskriptet det också (med macOS egen schemaläggare), och på en Synology lägger du in uppgiften i DSM (se [Installera på Synology NAS](#installera-pa-synology-nas)).

Har du installerat för hand lägger du raden i crontab för servicekontot som kör gawd|ERP (i README:ns installation heter det `gawd`; `crontab -e` som det kontot):

```
30 2 * * * /home/gawd/Nav-ERP/scripts/backup-db.sh >> "$HOME/backups/nav-erp/backup.log" 2>&1
```

Kör aldrig gawd|ERP:s skript som root, och lägg bara servicekontot i gruppen `docker` — medlemskap i den gruppen är i praktiken root-behörighet på servern. Undantaget är en Synology, där gawd hör till root och både `gawd` och den schemalagda säkerhetskopian körs som root (se [Installera på Synology NAS](#installera-pa-synology-nas)).

- **Filerna** hamnar i `~/backups/nav-erp/` (i hemkatalogen för kontot som kör skriptet; på en Synology i `docker/nav-erp-backups`) och heter `erp-ÅÅÅÅ-MM-DD_TTMM.sql.gz`. Tas två kopior samma minut slutar den andra på `-2.sql.gz`. En kopia skrivs aldrig över.
- **De sparas i 30 dagar.** Äldre kopior rensas när nattens kopia är tagen, men bara om den lyckades. Slutar säkerhetskopieringen att fungera ligger de gamla alltså kvar. Har du flyttat gamla kopior till en ny server läser du in dem innan du skapar den första användaren där. Så länge gawd saknar användare rensas ingenting, men sedan gäller 30 dagar även de kopiorna. Filerna som `gawd återställ` och `gawd börja-om` sparar (`…-fore-aterstallning.sql.gz` och `…-fore-borja-om.sql.gz`) rensas på samma sätt.
- **Vill du behålla en kopia längre** flyttar du den till en annan katalog. Det räcker med en egen mapp inne i katalogen med säkerhetskopiorna: bara filer som ligger direkt i katalogen rensas.
- **Loggen** `backup.log` i samma katalog får en rad för varje kopia: tiden, `OK:`, filens namn och storlek. `rensade` står för en gammal kopia som togs bort. En fil som slutar på `.part` är en halv kopia, till exempel från ett strömavbrott, och rensas efter ett dygn.
  - `FEL:` betyder att det inte blev någon ny säkerhetskopia av gawd. Varför står på den raden eller på raderna före.
  - `VARNING:` betyder att kopian av gawd är tagen, men att något annat behöver ses över. Till exempel rensas inga gamla kopior så länge gawd saknar användare: på en ny server ligger de kvar tills du har läst in en av dem.
- **En annan katalog** anger du med hela sökvägen i `NAV_BACKUP_DIR` i `.env`. Då hittar även kommandot `gawd` kopiorna där. Står katalogen i stället som `ERP_BACKUP_DIR` i cronraden letar `gawd` på fel ställe. Loggen varnar för det varje natt och visar raden att skriva i `.env`.
- **Ett annat antal dagar** ger du med `ERP_BACKUP_RETENTION_DAYS=60` först i själva kommandot i cronraden. Det gäller bara den raden: `sudo gawd säkerhetskopia` och `sudo gawd uppdatera` rensar ändå efter 30 dagar.
- **`ERP_DB_NAME`** betyder *kopiera bara den här databasen*. Utan den kopieras varje databas som ligger i gawds Postgres, i var sin fil. Står den i din cronrad tar du bort den, så att inget blir utan kopia.

> **Exempel:** På måndagsmorgonen kör Anna `sudo gawd status`. Raden *Senaste säkerhetskopia: erp-2026-12-28_0230.sql.gz* visar att nattens kopia finns. Hade den senaste varit äldre än två dygn hade kommandot varnat för det. Då hade hon letat efter `FEL:` i `/home/gawd/backups/nav-erp/backup.log` och tagit reda på varför samma dag.

### Ladda ner en kopia på begäran

En administratör kan när som helst hämta en färsk, komplett kopia via **System → Säkerhetskopiering** i webbgränssnittet. Filen är av samma slag som nattens kopior och heter likadant, till exempel `erp-2026-12-25_1412.sql.gz`. Det är praktiskt inför en riskabel ändring eller för att [flytta systemet](#flytta-gawd-till-en-ny-server).

På servern gör `sudo gawd säkerhetskopia` samma sak. Den kopian ligger då redan på servern, bland de andra.

> **Exempel:** Innan Anna läser in 2 000 nya artiklar från en fil kör hon `sudo gawd säkerhetskopia` på servern. Blir importen fel läser hon in kopian med `sudo gawd återställ` (se nedan), och databasen är då som före importen.

### Återställa en säkerhetskopia

`sudo gawd återställ` läser in en säkerhetskopia i stället för det som finns i gawd nu. **Allt som skrivits in i gawd efter kopian försvinner** ur gawd. Det som fanns före sparas i en egen fil, så du kan ångra dig.

1. Kör `sudo gawd återställ` utan något mer. Kommandot visar de senaste kopiorna och ändrar ingenting.
2. Kör det igen med namnet på den kopia du vill ha:

   ```bash
   sudo gawd återställ erp-2026-07-20_0230.sql.gz
   ```

   Ett namn utan katalog letar kommandot efter där du står och bland säkerhetskopiorna. Ligger filen någon annanstans anger du hela sökvägen.
3. Vänta medan kopian kontrolleras och läses in bredvid databasen. gawd fungerar som vanligt under tiden. En stor databas kan ta en stund.
4. Läs det kommandot visar: vilken fil det är, vilket företag den kommer från, när den är tagen och när något senast ändrades i gawd före kopian. Stämmer det skriver du `ÅTERSTÄLL` (`ATERSTALL` går också, med stora eller små bokstäver). Svarar du något annat avbryts allt, och ingenting har ändrats.
5. gawd är nu borta i ungefär en minut. När kommandot säger **Klart** har gawd kopians innehåll. Alla måste logga in igen.

På en Mac och i Proxmox LXC skriver du `gawd återställ …` utan `sudo`. Är gawd installerat för hand och kommandot `gawd` saknas kör du i stället `scripts/nav.sh återställ <fil>` som servicekontot, i katalogen med `docker-compose.yml`.

> **Exempel:** En felaktig import på eftermiddagen den 20 juli har ställt till det i artikelregistret, och ni bestämmer er för att gå tillbaka till nattens kopia. Anna kör kommandot ovan. Hon ser *Kommer från: Verkstad AB* och *Tagen: 2026-07-20 kl. 02.30*, och skriver `ÅTERSTÄLL`. Allt som registrerades i gawd efter 02.30 den natten är då borta och måste göras om.

**Ångra en återställning.** Sista raden säger var det som fanns före är sparat, i en fil som slutar på `-fore-aterstallning.sql.gz`. Den ligger bland säkerhetskopiorna och läses in med samma kommando. Filen rensas efter 30 dagar.

**Ligger filen på din egen dator** kopierar du den först till servern, till exempel med `scp erp-2026-12-25_1412.sql.gz anna@192.168.1.50:`. Logga sedan in på servern och kör `sudo gawd återställ erp-2026-12-25_1412.sql.gz`. Får kontot som kör gawd inte läsa filen i din hemkatalog visar kommandot två rader: en som lägger filen bland säkerhetskopiorna, och en som läser in den. Kör dem som de står.

**Kommandot säger nej, utan att ha ändrat något,** när:

- filen är skadad, avbruten eller inte kommer från gawd
- filen är uppackad och slutar på `.sql`, till exempel för att webbläsaren packade upp den när du laddade ner den — kommandot visar raden som packar den igen och raden som sedan läser in den
- kopian är tagen med en nyare version av gawd än den som är installerad — uppdatera gawd först (en kopia från en äldre version går bra och görs om till den installerade versionen)
- disken har för lite ledigt utrymme — kommandot visar hur mycket som behövs och hur mycket som finns.

Går gawd inte att öppna med kopians innehåll lägger kommandot själv tillbaka det som fanns före, och säger det.

**Kopian kommer inte härifrån** visas när kopian hör till en annan installation än den du står i, eller är tagen före `gawd börja-om`. Då räcker det inte att skriva `ÅTERSTÄLL`. Kommandot vill ha namnet på det företag som ersätts, och visar det i frågan. Går namnet inte att skriva på ditt tangentbord, eller är inget företagsnamn inskrivet i gawd, skriver du `1 ÅTERSTÄLL`. På en ny installation där ingen användare är skapad behövs inget av detta.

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
5. Logga in på den nya serverns adress med samma användare och lösenord som förut. Sätt också upp den [externa backupen](#krypterad-extern-backup-bokforingslagen) på den nya servern, med samma lösenfras som på den gamla.

Avinstallera inte gawd på den gamla servern förrän ni har sett att allt finns på den nya.

> **Exempel:** Anna flyttar gawd från en gammal dator till en ny server på fredagseftermiddagen. Kopian heter `erp-2026-12-18_1630.sql.gz`. På den nya servern visar `sudo gawd återställ` att den kommer från Verkstad AB, och hon skriver `ÅTERSTÄLL`. På måndagen öppnar kollegorna gawd på den nya adressen och loggar in som vanligt.

### Titta i en kopia utan att röra gawd

Vill du bara titta i en kopia, med SQL, läser du in den i en tillfällig databas. Kör raderna en i taget, som servicekontot i katalogen med `docker-compose.yml` (på en server `sudo -iu gawd` och sedan `cd Nav-ERP`). Se först till att disken har plats: den tillfälliga databasen blir lika stor som den riktiga.

```bash
docker compose exec -T postgres psql -U erp -d postgres -c 'CREATE DATABASE kontroll_kopia;'
```

```bash
ERP_DB_NAME=kontroll_kopia scripts/restore-db.sh ~/backups/nav-erp/erp-2026-07-20_0230.sql.gz
```

**Kontrollera att skriptet säger `kontroll_kopia`** innan du skriver `ÅTERSTÄLL`. Utan `ERP_DB_NAME` ersätter det gawds riktiga databas, och det går inte att ångra.

Nu går kopian att läsa med `docker compose exec postgres psql -U erp -d kontroll_kopia`. Ta bort databasen när du är klar:

```bash
docker compose exec -T postgres psql -U erp -d postgres -c 'DROP DATABASE kontroll_kopia;'
```

På en Synology hör gawd till root. Gå till mappen med gawd (`cd /volume1/docker/nav-erp`) och skriv `sudo` före raderna med `docker compose`. Raden som läser in kopian blir:

```bash
sudo env ERP_DB_NAME=kontroll_kopia scripts/restore-db.sh /volume1/docker/nav-erp-backups/erp-2026-07-20_0230.sql.gz
```

En databas vars namn börjar på `kontroll_` tas aldrig med i säkerhetskopiorna. Det gör inte heller `erp_kontroll`, som manualen föreslog förut. Finns den kvar tar du bort den på samma sätt.

> **Exempel:** En artikel är borttagen, och ingen minns vilket pris den hade. Anna läser in kopian från i somras i `kontroll_kopia`, läser priset där och tar bort databasen igen. Kollegorna arbetar i gawd hela tiden.

### Gå tillbaka till en äldre version

`sudo gawd uppdatera <version>` går också bakåt, så länge databasen passar den äldre versionen. Kommandot jämför innan det ändrar något.

Databasens ändringar går inte att backa. Har en nyare version ändrat databasen stannar kommandot, och gawd fortsätter att köras som förut. Vill du gå tillbaka ändå läser du in säkerhetskopian från före uppdateringen. **Allt som skrivits in i gawd efter den kopian försvinner.**

Kommandot visar raderna färdiga att köra, med rätt mapp och rätt säkerhetskopia. Kör dem en i taget, precis som de står, i den här ordningen:

1. **Stoppa gawd men låt databasen vara igång** (`docker compose … stop api web`). Använd inte `gawd stoppa` här: det stoppar databasen också, och då går kopian inte att läsa in.
2. **Spara databasen som den är nu** med `sudo gawd säkerhetskopia`. Då finns det senaste kvar i en fil. Är kopian i steg 3 nästan 30 dagar gammal står `env ERP_BACKUP_RETENTION_DAYS=9999` före `gawd`, så att den inte rensas bort här.
3. **Läs in kopian från före uppdateringen** med `restore-db.sh`, och skriv `ÅTERSTÄLL` när skriptet frågar. Använd inte `gawd återställ` här: det startar den nyare versionen, som ändrar databasen igen.
4. **Kör samma `sudo gawd uppdatera <version>` igen.** Nu passar databasen, och gawd startar med den äldre versionen.

Starta inte gawd mellan steg 3 och 4. Den nyare versionen ändrar databasen så fort den startar, och då får du börja om från steg 1. Ångrar du dig före steg 3 startar du gawd som vanligt med `sudo gawd starta`.

På en server börjar raderna med `sudo`. Det går bra här, trots regeln att inte köra gawds skript som root: `restore-db.sh` skriver inga filer på servern.

Säkerhetskopiorna på servern sparas i 30 dagar. Är kopian från före uppdateringen borttagen, och har du den inte någon annanstans, går det inte att gå tillbaka.

Svarar databasen inte alls stannar kommandot åt båda hållen, utan att ha ändrat något. Framåt går säkerhetskopian före uppdateringen inte att ta, och bakåt går det inte att se om databasen passar.

> **Exempel:** Anna uppdaterar från 0.8.57 till 0.8.58 på morgonen och vill gå tillbaka en timme senare. `sudo gawd uppdatera 0.8.57` svarar att 0.8.57 är för gammal för databasen, och visar de fyra raderna. Hon kör dem i tur och ordning och läser in kopian som togs när hon uppdaterade. Den enda order som hann läggas in under timmen lägger hon in på nytt.

### Krypteringsnyckeln

**`SECRETS_KEY` ingår inte i backupen.** De API-nycklar och lösenord som sparas under System ligger krypterade i databasen med nyckeln `SECRETS_KEY` i `.env` (se README:ns installation).

- Spara en kopia av nyckeln i en lösenordshanterare eller ett kassaskåp, skilt från kopiorna. Då avslöjar en kopia som hamnar fel inga nycklar.
- Läses en kopia in på en server med en annan nyckel blir de sparade nycklarna och lösenorden tomma och skrivs in igen under System. Resten av datan påverkas inte.
- När `api` startar krypteras nycklar och lösenord som fortfarande ligger okrypterade (från en version före 0.8.33, eller en äldre kopia).

> **Exempel:** Servern går sönder, och ni läser in den senaste kopian i gawd på en ny server. Har den nya serverns `.env` samma `SECRETS_KEY` som den gamla fungerar de sparade API-nycklarna och lösenorden direkt. Med en ny nyckel är de tomma, och ni skriver in dem igen under System.

### Krypterad extern backup (bokföringslagen)

Säkerhetskopian varje natt ligger på **samma disk** som databasen och sparas bara 30 dagar. Den skyddar mot misstag, inte mot en trasig disk, brand eller stöld.

Bokföringslagen (7 kap.) kräver att räkenskapsinformationen bevaras **på ett betryggande sätt i 7 år** efter utgången av det kalenderår då räkenskapsåret avslutades. Därför finns en krypterad kopia utanför servern, byggd på `rclone` (valfri lagringstjänst) och `gpg` (AES-256):

| Mapp på målet | Innehåll | Sparas |
|---|---|---|
| `daglig/ÅÅÅÅ-MM-DD/` | krypterad kopia av databasen, varje natt 03:15 | 30 dagar (`DAILY_DAYS`) |
| `manad/ÅÅÅÅ-MM/` | månadens första dagliga kopia | 8 år (`MONTHLY_YEARS`) |
| `arkiv/<räkenskapsår>/` | räkenskapsårets **SIE 4-fil** + en kopia av databasen | raderas aldrig |

- Filerna heter som säkerhetskopiorna på servern, med `.gpg` efter: `erp-2026-12-25_0315.sql.gz.gpg`. Till och med version 0.8.57 började namnen på `nav-erp-`. De filerna läses in på samma sätt.
- Varje fil har en `.sha256`-fil bredvid sig, med en kontrollsumma.
- Gamla kopior rensas bara efter en natt då allt gick att spara. Slutar något fungera ligger de gamla alltså kvar. Loggen säger då varför: `VARNING: gamla kopior på … är inte rensade`.
- De 30 senaste dagarna som har kopior ligger alltid kvar, hur gamla kopiorna än är. En ny server rensar alltså inte bort den gamla serverns kopior på en gång, utan en dag i taget när den har fått egna.

**Sätt upp från grunden**, som servicekontot, med

```bash
scripts/offsite-backup-setup.sh
```

Efter en installation med skriptet på en server blir det `sudo -iu gawd /home/gawd/Nav-ERP/scripts/offsite-backup-setup.sh` (utan `sudo`, som i Proxmox LXC: `su - gawd -c /home/gawd/Nav-ERP/scripts/offsite-backup-setup.sh`). Installationsskriptet visade raden när det var klart.

Skriptet

1. kontrollerar att `gpg` och `rclone` finns
2. låter dig välja ett eller flera befintliga rclone-mål — eller skapa ett nytt med `rclone config` (t.ex. en svensk/EU-molntjänst via S3 eller WebDAV, en NAS via SFTP eller Google Drive)
3. skapar **lösenfrasen** som krypterar kopiorna
4. skriver `~/.config/nav-erp-backup/config`
5. lägger in cron (daglig kopia + **provåterställning** den 1:a varje månad)
6. kör valfritt en första kopia och provåterställning direkt.

Skriptet kan köras om när som helst för att byta eller lägga till mål. En befintlig lösenfras behålls.

**Lösenfrasen visas en gång vid installationen — spara den i en lösenordshanterare eller ett kassaskåp.** Utan den går kopiorna inte att läsa, och kopian på servern försvinner med servern.

**Förvaringsort:** huvudregeln är att räkenskapsinformation förvaras i Sverige. Elektronisk förvaring i ett annat EU-land kräver anmälan till Skatteverket, utanför EU krävs tillstånd. Välj en lagring i Sverige/EU eller stäm av med revisorn.

Övrigt:

- **Årsarkiv** efter varje årsbokslut: `scripts/offsite-backup.sh arkiv 2026` lägger två filer i `arkiv/2026/`: räkenskapsårets SIE 4-fil, `erp-2026.se` (ett öppet standardformat som går att läsa utan PostgreSQL om sju år), och en kopia av hela databasen. `2026` är räkenskapsårets namn i **Ekonomi & lön → Räkenskapsår**. Heter året *2026/2027* skriver du `arkiv 2026/2027`, och filerna hamnar i `arkiv/2026-2027/`. Ett namn med mellanslag skriver du inom citattecken. Finns året inte visar kommandot vilka som finns.
- **Lista och hämta:** `scripts/offsite-restore.sh lista` visar kopiorna. `scripts/offsite-restore.sh hämta <fil> [katalog]` laddar ner en fil, kontrollerar summan och dekrypterar. Anger du en mapp i stället för en fil, till exempel `…/arkiv/2026`, hämtas alla filer i den. En fil som redan finns här med ett annat innehåll skrivs aldrig över.
- **Läs in det du har hämtat:** `hämta` slutar med att visa raden, *Läs in den med: gawd återställ …*. Kör den som den står, som servicekontot. Kommandot gör samma sak som `sudo gawd återställ` (se [Återställa en säkerhetskopia](#aterstalla-en-sakerhetskopia)).
- **Provåterställning:** `scripts/offsite-restore.sh verifiera` hämtar kopian från den senaste dagen, kontrollerar summan, dekrypterar och testar att den är hel. Det blir `FEL:` också om kopian saknas eller är äldre än från i går: då har den externa backupen slutat fungera. Körs automatiskt varje månad; resultatet hamnar i `~/backups/nav-erp/offsite.log` (`OK:`/`FEL:`).

**Återställa på en ny server.** När den gamla servern är borta finns lösenfrasen bara där du sparade den. Lägg in den innan skriptet körs, annars skapar skriptet en ny lösenfras som inte kan läsa de gamla kopiorna.

1. Installera gawd på den nya servern som vanligt, men skapa ingen användare: användarna följer med kopian. Ge `.env` samma `SECRETS_KEY` som den gamla servern hade, om du har den sparad (se [Krypteringsnyckeln](#krypteringsnyckeln)).
2. Som servicekontot, lägg in den sparade lösenfrasen. Raden frågar efter den utan att visa den, och den hamnar inte i kommandohistoriken:

   ```bash
   mkdir -p ~/.config/nav-erp-backup
   read -rs -p "Lösenfras: " p; (umask 077; printf '%s' "$p" > ~/.config/nav-erp-backup/passphrase); unset p; echo
   ```

3. Gå till mappen med gawd (`cd ~/Nav-ERP`), kör `scripts/offsite-backup-setup.sh` och lägg upp samma lagringstjänst och samma mapp som förut. Skriptet ska säga *Befintlig lösenfras behålls*. Svara `n` på den sista frågan, *Köra en första kopia och en provåterställning nu?* — databasen är ju tom än.
4. `scripts/offsite-restore.sh lista` visar kopiorna. Hämta den senaste från den gamla servern med `scripts/offsite-restore.sh hämta <fil> ~/backups/nav-erp`.
5. Kör raden som `hämta` visar, och skriv `ÅTERSTÄLL` när kommandot frågar. När det säger **Klart** loggar ni in med samma användare och lösenord som på den gamla servern.
6. Kör `scripts/offsite-backup.sh` och sedan `scripts/offsite-restore.sh verifiera`, så vet ni att den externa backupen fungerar även från den nya servern.

> **Exempel:** Serverns disk har gått sönder. Anna installerar gawd på en ny dator, klistrar in lösenfrasen ur lösenordshanteraren i steg 2 och lägger upp samma molnlagring som förut. `offsite-restore.sh lista` visar nattens kopia under `daglig/`. Hon hämtar den, kör raden *Läs in den med: gawd återställ …* och skriver `ÅTERSTÄLL`. gawd är då som när kopian togs, kvart över tre på natten.

> **Exempel:** När årsbokslutet för 2026 är klart kör ni `scripts/offsite-backup.sh arkiv 2026`. I `arkiv/2026/` hos lagringstjänsten ligger då räkenskapsårets SIE 4-fil och en kopia av hela databasen, och de raderas aldrig. Om sju år kan SIE-filen läsas av ett annat bokföringsprogram, även om gawd inte finns kvar.

## Windows

Systemet kan köras på en Windows-dator med **Docker Desktop** och WSL 2 — samma containrar som på en Linux-server. Windows är inte testat i projektet, så se det som ett alternativ för utvärdering eller en mindre installation. Installationsstegen står i README:n under *Köra på Windows*.

- Lägg repot inne i WSL (t.ex. `~/Nav-ERP` i Ubuntu-terminalen), inte under `C:\`.
- Backup- och återställningsskripten ovan är bash-skript och körs i WSL-terminalen. Säkerhetskopian varje natt schemaläggs med cron inne i WSL eller med Windows Schemaläggaren (`wsl bash ~/Nav-ERP/scripts/backup-db.sh`).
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
