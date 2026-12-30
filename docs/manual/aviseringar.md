# Aviseringar

Aviseringar samlar det som behöver åtgärdas just nu: försenade ordrar, negativa saldon, förfallna fakturor och utskick som misslyckats.

- Sidan öppnas med klockan i toppremsan (se [Toppremsan](/hjalp/komma-igang#toppremsan)).
- En sammanfattning med antalet per typ visas på Översikten i kortet **Att bevaka**.

## Aviseringarna försvinner av sig själva

En avisering lagras aldrig. Den är en fråga mot nuläget som ställs varje gång du öppnar sidan eller Översikten. När ordern levereras, fakturan betalas eller saldot fylls på försvinner den. Det finns därför inget att kvittera eller dölja.

> **Exempel:** Diskhon har saldot −2 efter en utleverans och står under **Negativt saldo**. När IO-1024 tas emot blir saldot positivt, och nästa gång du öppnar sidan är raden borta. Ingen behöver kvittera den.

## Typerna

Typerna grupperas per område (se [Sidan Aviseringar](#sidan-aviseringar)) och står i fast ordning inom området: röda före gula. Inom en typ står det äldsta eller mest akuta först.

Områdena nedan står i samma ordning som på sidan. Varje typ har sin färg inom parentes.

### Inköp

- **Leverantörsfakturor att betala** (röd om förfallen, annars gul) — attesterad leverantörsfaktura med belopp kvar att betala och förfallodatum senast om så många dagar som inställningen **Leverantörsfakturor att betala inom (dagar)** anger (förval 7). Fakturor som ligger i en pågående betalningsomgång tas inte med, eftersom de redan är på väg att betalas.
- **Försenade inköpsordrar** (gul) — order med status utkast, skickad, bekräftad eller delvis mottagen där en rad med rest har ett ankomstdatum som har passerat.
  - Bekräftat leveransdatum gäller före önskat.
  - Raden börjar med orderns status (*Utkast · 3 dagar försenad · leveransdatum …*). En order som aldrig skickades (**Utkast**) eller som leverantören inte har bekräftat (**Skickad**) syns alltså direkt.
  - **Öppna listan** öppnar [Inköpsorder](/hjalp/inkop#inkopsorder) filtrerad på **Sen**.
- **Inköp som kommer för sent för behovet** (gul) — öppna inköpsordrar (utkast, skickad, bekräftad eller delvis mottagen) med en rad som kommer efter att det den täcker behövs: en tillverkningsorders material, en kundorder eller ett negativt saldo, se [Till — vad raden täcker](/hjalp/inkop#till-vad-raden-tacker).
  - Raden visar antalet rader, hur många arbetsdagar för sent och när det behövs (*2 rader · upp till 5 arbetsdagar för sent · behövs från 2026-11-24*). Den länkar till inköpsordern, tidigaste behov först.
  - Till skillnad från **Försenade inköpsordrar** ser den framåt: datumet har inte passerat, men det hinner inte.
  - **Öppna listan** öppnar [Inköpsorder](/hjalp/inkop#inkopsorder) filtrerad på **Kommer för sent för behovet**, som visar samma ordrar.
- **Behöver beställas** (gul) — inköpsförslagens rader med förslaget att köpa eller lägga ut på legotillverkning: artikeln ligger under beställningspunkten eller räcker inte till behovet. Raderna grupperas på artikelns **förvalda leverantör**, se [Behöver beställas per leverantör](#behover-bestallas-per-leverantor).
- **Fakturor i inkorgen att granska** (gul) — fakturor i [Fakturainkorgen](/hjalp/inkop#fakturainkorg) som är **Ny**, **Tolkad** eller **Osäker**, alltså de som visas under **Att granska**. Raden länkar till inkorgen. Menyn **Inköp** krävs.

> **Exempel:** I dag är det 20 november. IO-1024 ska leverera diskhoar den 30 november, men TO-1042 behöver dem från den 24 november. Datumet på IO-1024 har inte passerat, så den står inte under **Försenade inköpsordrar**. Den står däremot under **Inköp som kommer för sent för behovet**, med *behövs från 2026-11-24*, så att du hinner be leverantören om en tidigare leverans.

### Försäljning

- **Förfallna kundfakturor** (röd) — utfärdad kundfaktura med belopp kvar att betala och ett förfallodatum som har passerat.
- **Offerter att följa upp** (röd om utgången, annars gul) — offert (status Offert) vars **Giltig t.o.m.** har passerat eller infaller inom så många dagar som inställningen **Offerter att följa upp inom (dagar)** anger (förval 7).
  - Raden visar *Gick ut 2026-10-15* eller *Går ut 2026-10-24 (om 3 dagar)* och länkar till offertkortet.
  - Listan är [Offerter](/hjalp/forsaljning#offerter) filtrerad på status Offert.
  - Offerter utan giltighetstid tas inte med.
- **E-fakturor som inte gick fram** (röd) — fakturor vars senaste sändning i produktion misslyckades eller avvisades och som inte har någon pågående sändning. Sändningar i sandlådan räknas aldrig.
- **Försenade kundordrar** (gul) — order med status bekräftad eller under tillverkning där en rad med rest har ett leveransdatum som har passerat. Offerter och levererade ordrar räknas aldrig. **Öppna listan** öppnar [Kundorder](/hjalp/forsaljning#kundorder) filtrerad på **Sen**, som använder samma regel.
- **Kundordrar med leverans i fara** (gul) — order med status bekräftad eller under tillverkning där [leveransläget](/hjalp/forsaljning#leveranslage) säger att leveransen inte ser ut att hålla:
  - en rad med rest är **Sen**, **Saknar täckning** eller täcks av en tillverkningsorder med **Halvfabrikat sent**, eller
  - en tillverkningsorder under raden har **Material saknas** eller **Material sent**.

  Raden visar skälet — *Sen 3 arbetsdagar · beräknad leverans 2026-12-08 (lovat 2026-12-04)*, *Saknar täckning på 2 rader*, eller annars det allvarligaste under raderna: *Material saknas · lovat 2026-12-04*, *Halvfabrikat sent · …* eller *Material sent · …*. Den länkar till kundordern, ordrarna med tidigast lovat datum först. Till skillnad från **Försenade kundordrar** ser den framåt: ordern kan vara i fara långt före leveransdatumet. **Öppna listan** öppnar [Kundorder](/hjalp/forsaljning#leverans-i-fara-i-kundorderlistan) filtrerad på **Leverans i fara**, som visar samma ordrar.

> **Exempel:** KO-1043 till Storkök Norr är lovad den 4 december. Den är inte försenad än, men tillverkningsordern för bänkarna saknar diskhoar. Ordern står redan nu under **Kundordrar med leverans i fara** med *Material saknas · lovat 2026-12-04* — långt innan den skulle hamna under **Försenade kundordrar**.

### Tillverkning

- **Sena tillverkningsordrar** (gul) — tillverkningsordrar som är Frisläppta eller Pågår och som är **Sena** enligt produktionsplaneringen, alltså samma **Sen** som tillverkningsorderlistan och tillverkningsordern visar. **Öppna listan** öppnar listan filtrerad på **Sen**.
- **Behöver tillverkas** (gul) — tillverkningsförslagens rader med förslaget att tillverka, även konfigurerade artiklar.
- **Helgdagar som saknas** (gul) — innevarande år har inga [helgdagar](/hjalp/personal-tid#helgdagar) alls, eller nästa år har inga och det är högst 30 dagar kvar till nyår. Raden öppnar **Scheman → Helgdagar** med rätt år valt, där du klickar på **Förifyll svenska helgdagar**. Aviseringen visas bara när det finns ett aktivt veckoschema.

### Lager

- **Negativt saldo** (röd) — artikelns totala saldo över alla lagerplatser är mindre än 0. Raden visar artikelnummer, benämning och saldo.
- **Utgångna batcher** (röd om utgången, annars gul) — batcher med saldo på ospärrade lagerplatser vars utgångsdatum har passerat eller infaller inom så många dagar som inställningen **Batcher som går ut inom (dagar)** (förval 30). Raden länkar till [Spårbarhet](/hjalp/lager#utgangsdatum-och-fefo).

### Kvalitet

- **Mätinstrument att kalibrera** (gul om kalibreringen närmar sig, annars röd) — [mätinstrument](/hjalp/kvalitet#matinstrument) som är underkända, som aldrig har kalibrerats, där dagen för nästa kalibrering har passerat eller där den infaller inom så många dagar som inställningen **Kalibrering inom (dagar)** anger (förval 30).
  - Raden visar numret, benämningen, vad som gäller (till exempel *Skulle ha kalibrerats 2026-11-11*) och vem som har instrumentet. Den länkar till instrumentets kort.
  - Aviseringen försvinner när en godkänd kalibrering registreras. Ett instrument med kortare kalibreringsintervall än gränsen kommer tillbaka nästan direkt. Spärrade och kasserade instrument tas inte med, och inte heller de som inte ska kalibreras.
- **Avvikelser som passerat Åtgärd senast** (gul) — öppna [avvikelser](/hjalp/kvalitet) (**Registrerad** eller **Utreds**) där **Åtgärd senast** har passerat, äldsta först. Raden visar numret, rubriken, datumet och motparten och länkar till avvikelsen. Listan är avvikelserna med rutan **Försenade** ibockad.

### Ekonomi

- **Räkenskapsår som saknas** (röd om dagens datum inte täcks, annars gul) — det senaste [räkenskapsåret](/hjalp/ekonomi#rakenskapsar-och-perioder) tar slut inom 30 dagar, eller har redan tagit slut, och inget nytt är upplagt. Utan ett nytt år går det inte att bokföra eller utfärda fakturor. Aviseringen försvinner när året lagts upp.
- **Återkommande verifikat som misslyckats** (röd) — en rad för **varje** månad som en återkommande post inte kunde skapa och som ännu inte rättats, med orsaken. Orsaken kan till exempel vara en låst period (i läget Bokför direkt) eller ett inaktiverat konto i mallen.
  - Månader som hoppats över medan posten var pausad räknas inte.
  - Raden länkar till [Återkommande verifikat](/hjalp/ekonomi#aterkommande-verifikat), där **Kör nu** försöker igen.
  - Aviseringen försvinner när månaden skapats eller posten tagits bort.
- **Omatchade bankposter** (gul) — poster på ett kontoutdrag som är äldre än 10 dagar och ännu inte är matchade mot bokföringen. Raden visar dag, text, belopp och bankkonto och länkar till [Bankavstämning](/hjalp/ekonomi#bankavstamning) för kontot, där posterna matchas eller bokförs. Aviseringen försvinner när posten matchats.
- **Leasingavtal att säga upp eller avsluta** (röd om slutdatumet har passerat, annars gul) — [leasingavtal](/hjalp/ekonomi#leasingavtal) som inte är avslutade, där sista dagen att säga upp eller slutdatumet infaller inom så många dagar som inställningen **Leasingavtal att säga upp inom (dagar)** anger (förval 30), eller där slutdatumet redan har passerat. Raden visar avtalets nummer, objekt och leasegivare och länkar till avtalet. Aviseringen försvinner när avtalet avslutas eller förlängs.
- **Bokningar utan kostnadsställe** (gul) — bokförda rader på ett konto med **Kräver kostnadsställe** som saknar kostnadsställe. I praktiken är det rader som automatkonteringen bokat utan, eftersom manuella verifikat inte kan bokföras utan. Raden länkar till [Verifikat](/hjalp/ekonomi#verifikat). Ekonomi-rättigheten krävs.

> **Exempel:** Kontot i mallen för den återkommande hyran har inaktiverats, så april kunde inte skapas. Aviseringen visar april med orsaken. Du byter konto i mallen och klickar **Kör nu** under Återkommande verifikat. När april har skapats försvinner raden.

### System

Typerna här ser bara administratörer.

- **E-fakturor kunde inte hämtas** (röd) — hämtningen av mottagna e-fakturor misslyckades vid senaste körningen, eller mottagna e-fakturor kunde inte läsas och väntar i mottagningsloggen. Raden länkar till sidan E-faktura, se [Mottagning](/hjalp/system#mottagning).
- **Utskick som misslyckades** (röd) — mejl med status **Misslyckat** de senaste 14 dagarna, utan ett senare lyckat utskick av samma dokument. Testmejl räknas inte.
- **Säkerhetskopia utanför servern att åtgärda** (röd, eller gul när något bara behöver ses över) — något är fel med [säkerhetskopian utanför servern](/hjalp/system#utanfor-servern). Raden säger vad du ska göra. Den visas när:
  - ingen kopia har kommit fram på två dygn, eller när gawd inte känner till någon kopia alls (en ny installation får sju dagar på sig)
  - månadens kopia inte har kommit fram den 3:e, fast de dagliga gör det
  - den senaste kopian inte klarade provet, eller när inget prov har gjorts på 40 dagar
  - ett stängt räkenskapsår saknar årsarkiv
  - kopian sköts på annat sätt och ingen har kontrollerat den på 90 dagar.
- **Tillägg som inte tar emot händelser** (röd) — tillägg som har misslyckade leveranser de senaste 7 dagarna utan en lyckad leverans efter det. Raden länkar till [Tillägg](/hjalp/tillagg#leveranser-och-felsokning).
- **E-postlådan för fakturor kunde inte läsas** (röd) — e-postlådan som läses av [Fakturaskanning](/hjalp/system#fakturaskanning) har inte gått att läsa vid senaste körningen. Raden visar orsaken och länkar till inställningssidan, där **Testa anslutning** kan hjälpa. Aviseringen försvinner när en körning lyckas.
- **E-postlådan för ordererkännanden kunde inte läsas** (röd) — samma sak för lådan under [E-postlåda för ordererkännanden](/hjalp/system#e-postlada-for-ordererkannanden).

### Datumen

Datumen för order räknas som på [Översikten och i planeringen](/hjalp/komma-igang#oversikten): radens eget leveransdatum gäller före orderns. För kundorder jämförs radens leveransdatum (annars orderns) med dagens datum.

## Vem ser vad

Du ser bara de typer som din behörighetsgrupp ger. Typen hör till området med samma namn som menyn:

- **Negativt saldo**: menyn **Lager**.
- **Utgångna batcher**: menyn **Lager**.
- **Förfallna kundfakturor**, **E-fakturor som inte gick fram**, **Offerter att följa upp**, **Försenade kundordrar** och **Kundordrar med leverans i fara**: menyn **Försäljning**.
- **Leverantörsfakturor att betala**, **Försenade inköpsordrar**, **Inköp som kommer för sent för behovet**, **Behöver beställas** och **Fakturor i inkorgen att granska**: menyn **Inköp**.
- **Sena tillverkningsordrar**, **Behöver tillverkas** och **Helgdagar som saknas**: menyn **Tillverkning**.
- **Räkenskapsår som saknas**, **Återkommande verifikat som misslyckats**, **Leasingavtal att säga upp eller avsluta**, **Bokningar utan kostnadsställe** och **Omatchade bankposter**: menyn **Ekonomi**.
- **Avvikelser som passerat Åtgärd senast** och **Mätinstrument att kalibrera**: menyn **Kvalitet**.
- **Utskick som misslyckades**, **Säkerhetskopia utanför servern att åtgärda**, **Tillägg som inte tar emot händelser**, **E-postlådan för fakturor kunde inte läsas**, **E-postlådan för ordererkännanden kunde inte läsas** och **E-fakturor kunde inte hämtas**: bara administratörer.

Administratörer ser allt. Sidan kräver minst en meny. Även ett konto med **Endast läsning** ser aviseringarna.

> **Exempel:** Johan har en behörighetsgrupp med bara **Tillverkning**. Han ser **Sena tillverkningsordrar**, **Behöver tillverkas** och **Helgdagar som saknas**, men inte de förfallna fakturorna eller det negativa saldot.

## Sidan Aviseringar

Sidan är grupperad per område: **Inköp**, **Försäljning**, **Tillverkning**, **Lager**, **Kvalitet**, **Ekonomi** och **System**.

- Varje område har en rubrik med det sammanlagda antalet och en röd prick om någon av dess typer har en röd rad, annars en gul.
- Under rubriken står en ruta per typ som har något att visa, med rubrik, antal och raderna.
- Typer och områden utan aviseringar visas inte. Finns ingenting alls står det "Inget att bevaka just nu."
- Har mer än ett område något att visa finns en rad med områdena överst. Ett klick på ett område hoppar till dess rubrik.

Typerna hör till området där saken åtgärdas, alltså menyn som ger rätt att se dem (se [Vem ser vad](#vem-ser-vad)). Typerna som bara administratörer ser står under **System**.

Rutorna och raderna:

- Varje ruta visar de fem första raderna. **Visa fler (N)** under raderna fäller ut resten på sidan, och **Visa färre** fäller ihop dem igen. **Öppna listan** öppnar den vanliga listan för typen.
- Varje rad länkar till kortet där saken åtgärdas: kundorder, inköpsorder, tillverkningsorder, faktura eller leverantörsfaktura. Negativt saldo och behovsraderna länkar till artikelöversikten.
- En rad utan kort, t.ex. ett misslyckat testmejl, är vanlig text. Länkar till sidor du inte får öppna visas också som vanlig text.
- Antalet är alltid det verkliga antalet, men högst 200 rader visas per typ, även utfällt.
- **Beräknad hh:mm** visar när uppgifterna räknades fram (svensk tid). **Uppdatera** räknar om. Inköps- och tillverkningsförslagen återanvänds i högst en minut, så **Behöver beställas** och **Behöver tillverkas** kan släpa något efter.
- Går det inte att läsa en typ visas den med ett felmeddelande, medan de övriga visas som vanligt.

> **Exempel:** Rutan **Försenade kundordrar** har 8 rader. Du ser de fem första och under dem **Visa fler (3)**, som fäller ut de tre sista. Vill du sortera och filtrera ordrarna själv väljer du **Öppna listan**, som öppnar kundorderlistan filtrerad på **Sen**.

## Behöver beställas per leverantör

Rutan **Behöver beställas** är grupperad på artikelns förvalda leverantör. Varje grupp har leverantörens namn (en länk till leverantörskortet) och antalet som rubrik.

- Leverantörerna står i namnordning, men gruppen **Utan förvald leverantör** står alltid först. Där saknas leverantör på artikelkortet, och raden länkar dit. Ange leverantör på artikelkortets flik **Inköp**.
- Förslagen om legotillverkning ligger i samma grupper som köpförslagen, hos operationens leverantör.
- Även här visas de fem första raderna, under sina leverantörsrubriker, tills du väljer **Visa fler (N)**.

### Skapa inköpsorder från rutan

Har du rätt att skapa inköpsorder finns en kryssruta på varje rad och **Markera alla** i varje leverantörsgrupp. Gruppen **Utan förvald leverantör** har inga kryssrutor, eftersom det inte finns någon leverantör att beställa från.

1. Kryssa i raderna, eller välj **Markera alla** i en grupp. **Markera alla** markerar leverantörens alla rader och fäller därför ut rutan, så att du ser allt som markeras.
2. Välj **Skapa inköpsorder (N)**, som visas i rutans rubrik när du markerat något.
3. Svara på frågan "Skapa inköpsorder för N artiklar? En inköpsorder skapas per leverantör, köp och lego var för sig."

Inköpsordrarna skapas som **Utkast** på samma sätt som **Skapa ordrar** i [Inköpsförslag](/hjalp/inkop#skapa-inkopsordrar): samma leverantörs- och prisregler, samma datumregler och samma varningar.

- Resultatet visas överst under **Skapade inköpsorder** med ordernumren som länkar till ordrarna. Fel visas per artikel.
- En leverantör som har både köp- och legoförslag markerade får **två** inköpsordrar, en för köp och en för lego.
- Efter skapandet räknas listan om, och förslagen som blev ordrar försvinner.

> **Exempel:** Under en av plåtleverantörerna står tre rader: två plåtar och en legobockning. Du väljer **Markera alla** i gruppen och sedan **Skapa inköpsorder (3)**. Efter frågan skapas två inköpsordrar som **Utkast**, en för de två köpen och en för legot, och deras nummer står under **Skapade inköpsorder**.

Vem som får skapa:

- Gruppen hör till menyn **Inköp** (se ovan), så det är den som har Inköp som skapar inköpsorder här. I Inköpsförslag får även **Tillverkning** skapa dem med **Skapa ordrar**.
- Konton med **Endast läsning** kan inte skapa order.

Visas högst 200 rader per typ står det **+ N till** under en leverantörsgrupp som har fler, när rutan är utfälld. Länken öppnar Inköpsförslag. Rubrikens antal är alltid gruppens verkliga antal.

På Översikten visar kortet **Att bevaka** bara typen **Behöver beställas** med antalet, se nedan.

## Att bevaka på Översikten

Kortet **Att bevaka** på Översikten är en sammanfattning av sidan: en rad per typ som har något att visa, med typens namn, en röd eller gul prick och antalet, under samma områdesrubriker som sidan.

- Ett klick på en rad öppnar sidan Aviseringar vid den typen, med raderna utfällda.
- **Visa alla (N)** öppnar sidan, där N är det sammanlagda antalet.
- En typ som inte gick att läsa visas med ett streck i stället för antal.

## Daglig sammanställning via e-post

Längst ned på sidan, under **Daglig sammanställning via e-post**, kan du få aviseringarna som ett mejl. Det är valfritt och slås på för dig själv:

- **Skicka mig en sammanställning varje arbetsdag**: slår på mejlet. Valet sparas direkt.
- Kryssrutorna under **Ta med** väljer vilka typer mejlet innehåller. Du ser bara typerna du får se, och har du kryssat i alla följer mejlet också nya typer.
- **Säkerhetskopia utanför servern att åtgärda** är alltid med för administratörer. Rutan är ikryssad och går inte att ändra: en kopia som har slutat fungera märks annars först när den behövs.
- Texten under kryssrutan visar vilken e-postadress mejlet går till och, om du får läsa inställningen, klockan hur dags det skickas.
- Saknar ditt konto e-postadress varnar sidan, och då kan inget mejl skickas. Adressen anges under **System → Användare**.
- Är SMTP inte konfigurerat varnar sidan administratörer, eftersom inga mejl skickas då (se [E-post (SMTP)](/hjalp/system#e-post-smtp)).
- Även ett konto med **Endast läsning** kan slå på och ändra sin egen sammanställning.

Så fungerar utskicket:

- Mejlet skickas klockan **Skicka sammanställningen klockan** (förval 07:00, svensk tid) på arbetsdagar, alltså måndag till fredag utom heldagshelger.
- Har servern varit nere skickas dagens mejl så fort den är igång igen, men aldrig för tidigare dagar.
- Finns inget att bevaka skickas inget mejl.
- Ämnet är t.ex. "gawd: 5 saker att bevaka — tisdag 21 oktober". Mejlet har en rubrik per typ med antal och högst 20 rader, och sist en länk till **Aviseringar** med texten "Ändra vad du får".
- Raderna länkar till korten om **gawds adress** är angiven, annars står texten "Öppna gawd för att se detaljerna".
- Ett misslyckat mejl försöks inte igen samma dag. Det syns dagen därpå som **Utskick som misslyckades** för administratörer.
- Alla sammanställningar loggas i [E-postloggen](/hjalp/system#e-postlogg) med dokumenttypen **Daglig sammanställning**. **Skicka om** finns inte för dem, eftersom innehållet vore inaktuellt.

> **Exempel:** Inköparen kryssar i **Skicka mig en sammanställning varje arbetsdag** och under **Ta med** bara **Försenade inköpsordrar** och **Behöver beställas**. Varje arbetsdag klockan 07:00 får hon ett mejl med de två typerna. En morgon när inget är försenat och inget behöver beställas kommer inget mejl alls.

## Inställningar

Administratörer ställer in aviseringarna under **System → Inställningar**, kortet **Aviseringar**. Fälten sparas när du lämnar dem, se [Inställningar](/hjalp/system#installningar).
