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
| `sudo gawd status` | Version, adress, tjänsternas läge och senaste säkerhetskopian |
| `sudo gawd uppdatera` | Uppdaterar till senaste versionen — säkerhetskopierar databasen först |
| `sudo gawd uppdatera 0.8.42` | Uppdaterar till en viss version, eller går tillbaka till den. Har en nyare version hunnit ändra databasen stannar kommandot utan att ha ändrat något, och visar hur du går tillbaka ändå (se [Gå tillbaka till en äldre version](#ga-tillbaka-till-en-aldre-version)) |
| `sudo gawd version` | Visar vilken version som körs |
| `sudo gawd säkerhetskopia` | Tar en säkerhetskopia av databasen nu |
| `sudo gawd loggar` | Visar loggarna (`sudo gawd loggar api` bara API:ts); Ctrl+C avslutar |
| `sudo gawd starta`, `stoppa`, `omstart` | Startar, stoppar eller startar om gawd — datan finns kvar |
| `sudo gawd kod` | Engångskoden för den första användaren |
| `sudo gawd adress` | Adressen gawd öppnas på — `sudo gawd adress 192.168.1.60` (eller ett namn) byter den och startar om gawd |
| `sudo gawd exempeldata` | Skapar ett påhittat företag att prova med — bara på en tom installation, se [Exempeldata](/hjalp/system#exempeldata) |
| `sudo gawd börja-om` | Tömmer databasen och startar gawd som en ny installation — säkerhetskopierar först och kräver att du skriver RADERA |
| `sudo gawd hjälp` | Alla kommandon |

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

1. Ladda ner en sista säkerhetskopia under **System → Säkerhetskopiering** (**Ladda ner säkerhetskopia**). Den innehåller hela databasen, även ritningar, underlag och arkiverade fakturor, och kan läsas in i en ny installation av gawd senare (se [Backup](#backup)).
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

Databasen dumpas varje natt av `scripts/backup-db.sh`, som körs via cron.

Installationsskriptet för en server lägger in det själv, kl. 02.30. På en Mac sköter installationsskriptet det också (med macOS egen schemaläggare), och på en Synology lägger du in uppgiften i DSM (se [Installera på Synology NAS](#installera-pa-synology-nas)).

Har du installerat för hand lägger du raden i crontab för servicekontot som kör gawd|ERP (i README:ns installation heter det `gawd`; `crontab -e` som det kontot):

```
30 2 * * * /home/gawd/Nav-ERP/scripts/backup-db.sh >> "$HOME/backups/nav-erp/backup.log" 2>&1
```

Kör aldrig gawd|ERP:s skript som root, och lägg bara servicekontot i gruppen `docker` — medlemskap i den gruppen är i praktiken root-behörighet på servern. Undantaget är en Synology, där gawd hör till root och både `gawd` och den schemalagda säkerhetskopian körs som root (se [Installera på Synology NAS](#installera-pa-synology-nas)).

- Dumparna hamnar i `~/backups/nav-erp/` (i hemkatalogen för användaren som kör skriptet) som `erp-ÅÅÅÅ-MM-DD_TTMM.sql.gz` och sparas i **30 dagar** (äldre rensas automatiskt). Tas två kopior samma minut slutar den andra på `-2.sql.gz`.
- Varje körning loggas i `backup.log` med tid, filnamn och storlek. Kontrollera den ibland: en misslyckad dump skriver `FEL:` och lämnar ingen halvfärdig fil efter sig.
- Katalog, retention och databasnamn kan styras med miljövariablerna `ERP_BACKUP_DIR`, `ERP_BACKUP_RETENTION_DAYS` och `ERP_DB_NAME`.

> **Exempel:** På måndagsmorgonen kontrollerar Anna att säkerhetskopiorna går. `sudo gawd status` visar när den senaste togs, och i `/home/gawd/backups/nav-erp/backup.log` står en rad per natt med tid, filnamn och storlek. Står det `FEL:` på någon rad tar hon reda på varför samma dag.

### Ladda ner en kopia på begäran

En administratör kan när som helst hämta en färsk, komplett dump via **System → Säkerhetskopiering** i webbgränssnittet (samma `.sql.gz`-format). Det är praktiskt inför en riskabel ändring eller för att flytta systemet.

> **Exempel:** Innan Anna läser in 2 000 nya artiklar från en fil laddar hon ner en kopia under **System → Säkerhetskopiering**. Blir importen fel kan kopian läsas in på servern med `scripts/restore-db.sh` (se nedan), och databasen är då som före importen.

### Återställa en säkerhetskopia

Återställ en dump med `scripts/restore-db.sh`. Skriptet rensar databasen och läser in dumpen, efter bekräftelse — skriv `ÅTERSTÄLL`:

```bash
scripts/restore-db.sh ~/backups/nav-erp/erp-2026-07-20_0230.sql.gz
```

På en Linux-server som är installerad med skriptet kör du det som servicekontot `gawd`, i katalogen `/home/gawd/Nav-ERP`. Kontot blir du med `sudo -iu gawd`, och sedan går du till katalogen med `cd Nav-ERP`.

> **Exempel:** En felaktig import på eftermiddagen den 20 juli har ställt till det i artikelregistret, och ni bestämmer er för att gå tillbaka till nattens kopia. Ni kör kommandot ovan med filen `erp-2026-07-20_0230.sql.gz` och skriver `ÅTERSTÄLL`. Allt som registrerades i gawd efter 02.30 den natten är då borta och måste göras om.

Eller manuellt — rensa då schemana först, annars stannar inläsningen på att tabellerna redan finns (det är just detta skriptet gör åt dig):

```bash
docker compose exec -T postgres psql -U erp -d erp \
  -c 'DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
gunzip -c ~/backups/nav-erp/erp-2026-07-20_0230.sql.gz | docker compose exec -T postgres psql -U erp -d erp
```

Både `public` och `drizzle` måste bort: dumpen innehåller migrationsjournalen `drizzle.__drizzle_migrations`, och den skapas redan när `api`-containern startar.

Vill du bara titta i en dump utan att röra driften — återställ den i en engångsdatabas i stället (`CREATE DATABASE erp_kontroll;` och kör `ERP_DB_NAME=erp_kontroll scripts/restore-db.sh <fil> --yes`).

### Gå tillbaka till en äldre version

`sudo gawd uppdatera <version>` går också bakåt, så länge databasen passar den äldre versionen. Kommandot jämför innan det ändrar något.

Databasens ändringar går inte att backa. Har en nyare version ändrat databasen stannar kommandot, och gawd fortsätter att köras som förut. Vill du gå tillbaka ändå läser du in säkerhetskopian från före uppdateringen. **Allt som skrivits in i gawd efter den kopian försvinner.**

Kommandot visar raderna färdiga att köra, med rätt mapp och rätt säkerhetskopia. Kör dem en i taget, precis som de står, i den här ordningen:

1. **Stoppa gawd men låt databasen vara igång** (`docker compose … stop api web`). Använd inte `gawd stoppa` här: det stoppar databasen också, och då går kopian inte att läsa in.
2. **Spara databasen som den är nu** med `sudo gawd säkerhetskopia`. Då finns det senaste kvar i en fil.
3. **Läs in kopian från före uppdateringen** med `restore-db.sh`, och skriv `ÅTERSTÄLL` när skriptet frågar.
4. **Kör samma `sudo gawd uppdatera <version>` igen.** Nu passar databasen, och gawd startar med den äldre versionen.

Starta inte gawd mellan steg 3 och 4. Den nyare versionen ändrar databasen så fort den startar, och då får du börja om från steg 1. Ångrar du dig före steg 3 startar du gawd som vanligt med `sudo gawd starta`.

På en server börjar raderna med `sudo`. Det går bra här, trots regeln att inte köra gawds skript som root: `restore-db.sh` skriver inga filer på servern.

Säkerhetskopiorna på servern sparas i 30 dagar. Är kopian från före uppdateringen borttagen, och har du den inte någon annanstans, går det inte att gå tillbaka.

Går databasen inte att läsa stannar kommandot också när du går bakåt, eftersom det då inte vet om databasen passar. En uppdatering framåt stoppas inte av det.

> **Exempel:** Anna uppdaterar från 0.8.57 till 0.8.58 på morgonen och vill gå tillbaka en timme senare. `sudo gawd uppdatera 0.8.57` svarar att 0.8.57 är för gammal för databasen, och visar de fyra raderna. Hon kör dem i tur och ordning och läser in kopian som togs när hon uppdaterade. Den enda order som hann läggas in under timmen lägger hon in på nytt.

### Krypteringsnyckeln

**`SECRETS_KEY` ingår inte i backupen.** De API-nycklar och lösenord som sparas under System ligger krypterade i databasen med nyckeln `SECRETS_KEY` i `.env` (se README:ns installation).

- Spara en kopia av nyckeln i en lösenordshanterare eller ett kassaskåp, skilt från kopiorna. Då avslöjar en kopia som hamnar fel inga nycklar.
- Återställs en dump på en server med en annan nyckel läses de sparade nycklarna och lösenorden som tomma och skrivs in igen under System. Resten av datan påverkas inte.
- När `api` startar krypteras nycklar och lösenord som fortfarande ligger okrypterade (från en version före 0.8.33, eller en äldre dump).

> **Exempel:** Servern går sönder, och ni läser in den senaste kopian i gawd på en ny server. Har den nya serverns `.env` samma `SECRETS_KEY` som den gamla fungerar de sparade API-nycklarna och lösenorden direkt. Med en ny nyckel är de tomma, och ni skriver in dem igen under System.

### Krypterad extern backup (bokföringslagen)

Den nattliga dumpen ligger på **samma disk** som databasen och sparas bara 30 dagar. Den skyddar mot misstag, inte mot en trasig disk, brand eller stöld.

Bokföringslagen (7 kap.) kräver att räkenskapsinformationen bevaras **på ett betryggande sätt i 7 år** efter utgången av det kalenderår då räkenskapsåret avslutades. Därför finns en krypterad kopia utanför servern, byggd på `rclone` (valfri lagringstjänst) och `gpg` (AES-256):

| Mapp på målet | Innehåll | Sparas |
|---|---|---|
| `daglig/ÅÅÅÅ-MM-DD/` | krypterad dump, varje natt 03:15 | 30 dagar (`DAILY_DAYS`) |
| `manad/ÅÅÅÅ-MM/` | månadens första dagliga kopia | 8 år (`MONTHLY_YEARS`) |
| `arkiv/ÅÅÅÅ/` | räkenskapsårets **SIE 4-fil** + full dump | raderas aldrig |

Varje fil har en `.sha256`-fil bredvid sig. **Sätt upp från grunden**, som servicekontot, med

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

- **Årsarkiv** efter varje årsbokslut: `scripts/offsite-backup.sh arkiv 2026` lägger räkenskapsårets SIE 4-fil (ett öppet standardformat som går att läsa utan PostgreSQL om sju år) och en full dump i `arkiv/2026/`. Etiketten är räkenskapsårets namn i **Ekonomi & lön → Räkenskapsår**.
- **Lista och hämta:** `scripts/offsite-restore.sh lista` visar kopiorna. `scripts/offsite-restore.sh hämta <fil> [katalog]` laddar ner, kontrollerar summan och dekrypterar. En `.sql.gz` läses sedan in med `scripts/restore-db.sh` som ovan.
- **Provåterställning:** `scripts/offsite-restore.sh verifiera` hämtar senaste dagliga kopian, kontrollerar summan, dekrypterar och testar att dumpen är komplett. Körs automatiskt varje månad; resultatet hamnar i `~/backups/nav-erp/offsite.log` (`OK:`/`FEL:`).

**Återställa på en ny server.** När den gamla servern är borta finns lösenfrasen bara där du sparade den. Lägg in den innan skriptet körs, annars skapar skriptet en ny lösenfras som inte kan läsa de gamla kopiorna.

1. Installera gawd på den nya servern som vanligt. Ge `.env` samma `SECRETS_KEY` som den gamla servern hade, om du har den sparad (se [Krypteringsnyckeln](#krypteringsnyckeln)).
2. Som servicekontot, lägg in den sparade lösenfrasen. Raden frågar efter den utan att visa den, och den hamnar inte i kommandohistoriken:

   ```bash
   mkdir -p ~/.config/nav-erp-backup
   read -rs -p "Lösenfras: " p; (umask 077; printf '%s' "$p" > ~/.config/nav-erp-backup/passphrase); unset p; echo
   ```

3. Kör `scripts/offsite-backup-setup.sh` och lägg upp samma lagringstjänst i `rclone config` som förut. Skriptet ska säga *Befintlig lösenfras behålls*.
4. `scripts/offsite-restore.sh lista` visar kopiorna. Hämta den senaste med `scripts/offsite-restore.sh hämta <fil>`.
5. Läs in den dekrypterade `.sql.gz`-filen med `scripts/restore-db.sh <fil>` (se [Återställa en säkerhetskopia](#aterstalla-en-sakerhetskopia)).

> **Exempel:** Serverns disk har gått sönder. Ni installerar gawd på en ny dator, klistrar in lösenfrasen ur lösenordshanteraren i steg 2 och lägger upp samma molnlagring i `rclone config`. `offsite-restore.sh lista` visar gårdagens kopia under `daglig/`, och efter `hämta` och `restore-db.sh` är gawd som i går kväll.

> **Exempel:** När årsbokslutet för 2026 är klart kör ni `scripts/offsite-backup.sh arkiv 2026`. I `arkiv/2026/` hos lagringstjänsten ligger då räkenskapsårets SIE 4-fil och en full dump, och de raderas aldrig. Om sju år kan SIE-filen läsas av ett annat bokföringsprogram, även om gawd inte finns kvar.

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
