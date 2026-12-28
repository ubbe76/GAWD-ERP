# Kvalitet

Gruppen **Kvalitet** i menyn **Tillverkning** samlar reklamationer och avvikelser, och era [mätinstrument](#matinstrument) med kalibreringar.

En avvikelse är till exempel

- kundens reklamation på något vi levererat
- ett fel i det vi fått från en leverantör
- ett fel vi hittar själva i produktionen.

Varje avvikelse är ett ärende med orsak, utredning, åtgärd, kostnad och koppling till kund eller leverantör, order, artikel och tillverkningsorder.

Gruppen har **Avvikelser**, **Mätinstrument**, uppföljningen i rapporterna **Leveransprecision** och **Kassation**, och registret **Kvalitetsorsaker**, som också finns under Grunddata.

Avvikelsen bokför ingenting och flyttar inget lager. För karantän och kassation i lagret, se [Spärrade lagerplatser](/hjalp/lager#sparrade-lagerplatser).

- Kostnaderna på ärendet är underlag för uppföljning.
- Dokumenten som ärendet leder till — kreditfaktura, ersättningsorder, inköpsorder, tillverkningsorder — skapas med de vanliga rutinerna och kopplas till ärendet.

**Avvikelser**, **Mätinstrument** och **Kvalitetsorsaker** kräver rättigheten **Kvalitet** (se [Behörighet](#behorighet)). Rapporterna **Leveransprecision** och **Kassation** i samma grupp kräver **Rapporter**.

## Avvikelser

**Tillverkning → Avvikelser** är listan över alla ärenden. Som förval visar den de öppna (**Registrerad** och **Utreds**).

- Sök på nummer, rubrik, kund, leverantör, artikel eller referens.
- Filtrera på **Typ**, **Status** (**Öppna**, en enskild status eller **Alla statusar**), **Orsak** och **Ansvarig**.
- Rutan **Försenade** visar ärenden där **Åtgärd senast** har passerat.
- **Exportera** hämtar samma urval som en fil (**CSV** eller **Excel**).

Kolumnerna är **Nr**, **Datum**, **Typ**, **Rubrik**, **Motpart**, **Artikel**, **Orsak**, **Ansvarig**, **Åtgärd senast** (röd när datumet har passerat och ärendet är öppet), **Status** och **Nettokostnad**. Klicka på numret eller rubriken för att öppna kortet.

Ärendena numreras **AV-1**, **AV-2** och så vidare. Nummerserien heter **Avvikelse** och ändras i **System → Nummerserier** som övriga serier.

> **Exempel:** Anna är kvalitetsansvarig och vill se vad hon ligger efter med. Hon kryssar i **Försenade** och väljer sig själv i **Ansvarig**. Listan visar hennes öppna ärenden där **Åtgärd senast** har passerat, med datumet i rött.

### Typer

| Typ | Gäller | Motpart | Kan kopplas till |
|---|---|---|---|
| **Kundreklamation** | kunden reklamerar något vi levererat | kräver en kund | kundorder, orderrad, faktura och tillverkningsorder |
| **Leverantörsavvikelse** | något vi fått från en leverantör är fel | kräver en leverantör | inköpsorder, orderrad och tillverkningsorder |
| **Intern avvikelse** | ett fel vi hittar själva, till exempel ett produktionsfel | ingen kund eller leverantör | en tillverkningsorder |

Typen väljs när ärendet skapas och kan inte ändras efteråt.

## Ny avvikelse

Skapa ett ärende med **+ Ny avvikelse** i listan, eller med knapparna som fyller i sammanhanget åt dig:

- **Ny reklamation** på kundorderkortet, kundfakturakortet och kundkortet.
- **Ny avvikelse** på inköpsorderkortet, leverantörskortet och tillverkningsorderkortet.
- **Reklamera** på en orderrad på kundordern och **Avvikelse** på en orderrad på inköpsordern. Knappen ligger i radens meny **⋯** så länge raderna går att ändra, annars som en egen knapp på raden. Raden, ordern och artikeln fylls i.
- **Skapa avvikelse** på en rad under **Kassationer** på tillverkningsordern. Tillverkningsordern, operationen, artikeln, kasserat antal och rubriken fylls i, och kassationens orsak om den också gäller interna avvikelser.

Knapparna finns bara för den som har rättigheten **Kvalitet**.

Så skapar du ärendet:

1. Välj **Typ**. Steget hoppas över när du kommer från ett kort.
2. Fyll i fälten på kortet nedan. **Rubrik** är obligatorisk, och för kund och leverantör även **Kund** respektive **Leverantör**.
3. **Skapa avvikelse** öppnar det nya kortet.

> **Exempel:** Storkök Norr ringer: diskbänken 3004 från KO-1043 kom fram med en buckla i diskhon. Du öppnar kundordern och väljer **Reklamera** på raden med bänken. Kunden, ordern, raden och artikeln är redan ifyllda. Du skriver rubriken "Buckla i diskhon", skriver kundens ärendenummer i **Kundens referens** och trycker **Skapa avvikelse**. Ärendet får numret AV-12.

## Avvikelsekortet

Överst på kortet visas **Status**, typen och vem som registrerade ärendet, samt knapparna **Ladda ner PDF**, **Skriv ut** och statusknapparna.

I ett öppet ärende är fälten redigerbara. Spara med **Spara**, som bara skickar fälten du ändrat och visar en notis efteråt.

- Osparade ändringar varnar innan du lämnar sidan, och statusknapparna väntar tills du sparat.
- Samma gäller **Kostnader**, **Kopplade dokument** (inklusive Skapa ersättningsorder, Skapa inköpsorder och Skapa tillverkningsorder) och **Bilder och filer**. De låses med texten *Spara ändringarna innan du …* tills kortet är sparat, eftersom en ändring där läser in ärendet på nytt.

Fälten på kortet:

- **Rubrik**, **Datum** (förval i dag), **Orsak**, **Ansvarig** och **Åtgärd senast**. **Orsak** visar de aktiva [Kvalitetsorsaker](#kvalitetsorsaker) som gäller ärendets typ. Listan **Ansvarig** visar alla aktiva användare.
- **Kund** eller **Leverantör** och **Kundens referens** respektive **Leverantörens referens** — motpartens eget ärendenummer.
- **Gäller** — dokumenten och artikeln, se nedan.
- **Beskrivning**, **Orsaksanalys**, **Åtgärd** och **Förebyggande åtgärd**.
- **Beslut** (kund och leverantör): **Godkänd** eller **Avslagen**. Vid en kundreklamation betyder Godkänd att vi godkänner kundens reklamation. Vid en leverantörsavvikelse betyder Godkänd att leverantören har godkänt vår reklamation.

**Gäller** har fälten **Kundorder** och **Orderrad**, **Faktura** (kund), **Inköpsorder** och **Orderrad** (leverantör), **Tillverkningsorder** och **Operation**, **Artikel** och **Antal**.

- Antalet anges i artikelns lagerenhet.
- Väljer du en orderrad eller en tillverkningsorder sätts artikeln till radens respektive orderns artikel. Byter du rad eller order nollställs eller byts artikeln.
- Dokumenten måste höra ihop: kundordern och fakturan till kunden, inköpsordern till leverantören, raden till sin order och operationen till sin tillverkningsorder. Annars visas ett felmeddelande som säger vilket fält det gäller.
- Kunden eller leverantören kan inte bytas så länge ärendet har kopplade dokument. Ta bort kopplingarna först.

Är ärendet **Avslutad** eller **Makulerad**, eller saknar du rättigheten **Kvalitet**, visas uppgifterna som text. Kunden, leverantören, dokumenten och artikeln är länkar till de som du får öppna.

### Status och flöde

Ett ärende går **Registrerad** → **Utreds** → **Avslutad**. Knapparna överst på kortet är:

- **Börja utreda** — från Registrerad till Utreds.
- **Avsluta** — från Registrerad eller Utreds.
  - Ärendet måste ha en **Åtgärd** ifylld och sparad.
  - En kundreklamation eller leverantörsavvikelse måste ha ett **Beslut**. Dialogen **Avsluta AV-n** frågar efter beslutet. En intern avvikelse har inget beslut.
- **Makulera** — från Registrerad eller Utreds. Dialogen kräver en **Orsak till makuleringen**, som stannar på ärendet. Makulerade ärenden räknas inte i rapporterna.
- **Öppna igen** — från Avslutad tillbaka till Utreds. Beslut och texter behålls.

Fälten, kostnaderna, kopplingarna och filerna kan bara ändras i ett öppet ärende. I ett avslutat ärende ändrar du dem efter **Öppna igen**. En makulerad avvikelse kan inte öppnas igen.

> **Exempel:** Anna trycker **Börja utreda** på AV-12. Transportören medger skadan, och Storkök Norr får en ny bänk med en ersättningsorder. Anna skriver "Ny diskbänk skickad utan kostnad" i **Åtgärd**, sparar och trycker **Avsluta**. Dialogen **Avsluta AV-12** frågar efter beslutet, och hon väljer **Godkänd**, eftersom ni godkänner kundens reklamation.

### Kostnader

Sektionen **Kostnader** (bara för den som får se priser) listar kostnadsraderna och **Nettokostnad**. Lägg till en rad med **Typ**, **Beskrivning (valfritt)** och **Belopp (SEK)**, sedan **Lägg till**:

- **Material**, **Arbete**, **Frakt**, **Kreditering** och **Övrigt** är kostnader.
- **Ersättning** — till exempel leverantörens kreditering — minskar nettokostnaden.

**Nettokostnad** är kostnaderna minus ersättningarna.

> **Exempel:** På AV-12 lägger Anna till Material 4 200 kr för den nya bänken och Frakt 600 kr. Transportören betalar 3 000 kr för skadan, och den raden läggs till som **Ersättning**. **Nettokostnad** blir 4 200 + 600 − 3 000 = 1 800 kr.

Två slags rader räknas automatiskt och märks **Härledd**:

- en kopplad **utfärdad kreditfaktura** räknas som en Kreditering med kreditfakturans nettobelopp, märkt *Från kreditfaktura …*
- en kopplad **leverantörskreditnota** (en attesterad eller betald leverantörsfaktura med negativt nettobelopp) räknas som en Ersättning, märkt *Från leverantörsfaktura …*.

Utkast räknas aldrig. De härledda raderna går inte att ta bort — ta bort kopplingen till dokumentet i stället.

### Kopplade dokument

Sektionen **Kopplade dokument** visar dokumenten som ärendet har lett till, med nummer, status och när de kopplades.

Knapparna skapar dokumenten med de vanliga rutinerna och kopplar dem i samma steg. De visas bara i ett öppet ärende, för den som har både **Kvalitet** och den modulens meny.

| Knapp | Ärende | Gör |
|---|---|---|
| **Skapa kreditfaktura** | kundreklamation med en utfärdad eller betald faktura | Frågar och skapar en kreditfakturakladd mot fakturan och öppnar den. Kreditfakturan räknas som en härledd kostnad när den är utfärdad. |
| **Skapa ersättningsorder** | kundreklamation | En ny kundorder för kunden med artikeln och antalet från ärendet, à-pris 0 och noteringen *Ersättning för AV-n*. |
| **Skapa inköpsorder** | leverantörsavvikelse | En ny inköpsorder hos leverantören med artikeln och antalet som första rad och noteringen *Ersättning för AV-n*. Priset hämtas ur leverantörens priser om de finns, annars 0 — kontrollera raden. |
| **Skapa tillverkningsorder** | kundreklamation eller intern avvikelse | En ny tillverkningsorder för omarbete eller ersättning på artikeln och antalet från ärendet. |

> **Exempel:** På AV-12 trycker Anna **Skapa ersättningsorder**. gawd skapar en kundorder till Storkök Norr med diskbänken 3004, 1 st, à-pris 0 och noteringen *Ersättning för AV-12*. Ordern syns direkt under **Kopplade dokument**.

**Koppla dokument** är för ett följddokument som skapats på annat sätt:

1. Välj **Dokumenttyp**: **Kreditfaktura**, **Kundorder**, **Inköpsorder**, **Tillverkningsorder** eller **Leverantörsfaktura**, beroende på typ.
2. Sök fram dokumentet. Det måste höra till samma kund eller leverantör.

En och samma kreditfaktura eller leverantörsfaktura kan bara kopplas till ett ärende.

**Ta bort koppling** tar bort kopplingen men aldrig dokumentet. Ett dokument som har tagits bort visas som *borttaget*.

> **Exempel:** AV-13 är en leverantörsavvikelse om repig plåt. Leverantören skickar en kreditnota på 2 500 kr netto, som registreras som leverantörsfaktura på vanligt sätt. Anna kopplar den till AV-13 med **Koppla dokument** och **Leverantörsfaktura**. När kreditnotan är attesterad står den under **Kostnader** som en härledd Ersättning på 2 500 kr, märkt *Från leverantörsfaktura …*.

### Bilder och filer

Sektionen **Bilder och filer** tar emot foton och dokument till ärendet: PDF, JPEG eller PNG, högst 20 MB.

- Ladda upp med filväljaren, eller tryck **Fota** på mobilen för att ta ett foto direkt med kameran.
- Filnamnet öppnar filen.
- Filerna kan tas bort med **Ta bort** så länge ärendet är öppet. De är inte räkenskapsinformation.

### Historik

**Historik** är ärendets egen logg, äldst först: skapat, statusbyten, ändrade fält, kostnader, kopplingar, filer och skickade e-postmeddelanden, med tid och användare.

## Skriva ut och skicka

**Ladda ner PDF** och **Skriv ut** överst på kortet ger ärendets rapport. Rapportens namn beror på typen:

| Typ | Rapport | Skickas med |
|---|---|---|
| Kundreklamation | **Reklamationsbesked** | **Skicka reklamationsbesked** |
| Leverantörsavvikelse | **Reklamation** | **Skicka reklamation** |
| Intern avvikelse | **Avvikelserapport** | **Skicka avvikelserapport** |

Rapporten visar nummer, datum, motpart, referenser, artikel och antal, beskrivning och orsak. Den visar aldrig kostnader eller priser, och tillverkningsordernumret bara på den interna rapporten. **… med analys och åtgärd (PDF)** under **E-post** tar dessutom med orsaksanalys, åtgärd, förebyggande åtgärd och beslut.

Språket:

- Rapporten till en kund eller leverantör skrivs på motpartens **Språk**: **Svenska** eller **Engelska**, se [Dokument på engelska](/hjalp/forsaljning#dokument-pa-engelska).
- Mejlets ämne och meddelande förifylls ur din [e-postmall](/hjalp/komma-igang#e-postmallar) på samma språk.
- En intern avvikelserapport är alltid på svenska.

Utskicket under **E-post**:

- Rapporten skickas som PDF-bilaga med **Skicka reklamationsbesked** (eller **Skicka reklamation** / **Skicka avvikelserapport**) eller varianten **… med analys och åtgärd**.
- Mottagaren är förvald till kundens eller leverantörens kontakt.
- **Öppna i e-postprogram** i dialogen gör mejlet klart så att du skickar det från [ditt eget e-postprogram](/hjalp/komma-igang#skicka-med-ditt-eget-e-postprogram).
- Utskicket loggas i [E-postloggen](/hjalp/system#e-postlogg) och på kortet, men ändrar inte ärendets status. Det går i alla statusar.
- **Skicka om** i E-postloggen kräver rättigheten **Kvalitet**.

> **Exempel:** Leverantören i AV-13 har **Språk** **Engelska**. Anna väljer **Skicka reklamation** i varianten **… med analys och åtgärd**. Leverantören får en engelsk **Reklamation** som PDF med orsaksanalysen och åtgärden, men utan kostnader. Ärendets status ändras inte av utskicket.

## Kvalitetsorsaker

Orsakerna som avvikelser och kassationer väljer ur. Registret finns under **Tillverkning → Kvalitetsorsaker** och som fliken **Kvalitetsorsaker** under [Grunddata](/hjalp/grunddata#kvalitetsorsaker).

- Varje orsak har en **Kod** (versaler och siffror, högst 10 tecken) och en **Benämning**.
- Kryssrutorna **Kund**, **Leverantör**, **Intern** och **Kassation** styr var orsaken kan väljas. Minst en måste vara ifylld.
- **Benämning (engelska)** skrivs på reklamationer och reklamationsbesked till en kund eller leverantör med språket engelska. Lämnas fältet tomt skrivs den svenska benämningen.

> **Exempel:** Orsaken SVETS, Svetsfel, har **Intern** och **Kassation** ikryssade. Den kan väljas på interna avvikelser och när kasserat antal rapporteras, men inte på en kundreklamation.

## Kassation och orsaker

Finns minst en aktiv orsak med **Kassation**:

- måste man välja en **Orsak** när kasserat antal rapporteras i [stämpelterminalen](/hjalp/terminal), under [Pågående arbete](/hjalp/tillverkning) och på tillverkningsordern
- blir fritexten en valfri **Kommentar**.

Saknas sådana orsaker anges **Kassationsorsak** som fritext som tidigare.

Kassationerna på tillverkningsordern visar orsakens namn och kommentaren, och [kassationsrapporten](/hjalp/rapporter#kassationsstatistik) grupperar på orsaken.

> **Exempel:** Lisa stämplar ut från svetsningen på TO-1042 med 9 OK och 1 kasserad. Terminalen kräver en **Orsak**, och hon väljer Svetsfel och skriver "porer i fogen" som **Kommentar**. I kassationsrapporten hamnar kassationen under Svetsfel.

## Mätinstrument

**Tillverkning → Mätinstrument** är registret över skjutmått, mikrometrar, vinkelhakar, momentnycklar och andra instrument ni mäter med. Där ser du vilka instrument som finns, vem som har dem och när de ska kalibreras nästa gång.

- Sök på nummer, benämning, serienummer eller innehavare. Även typ, tillverkare, modell och platsen där instrumentet förvaras går att söka på.
- **Status** visar från början **Ej kasserade**. **Att åtgärda** visar de instrument som behöver kalibreras: de som är **Underkänd**, **Ej kalibrerad**, **Förfallen** eller **Kalibreras snart**. **Alla** tar med de kasserade.
- **Typ** visar bara en sorts instrument, till exempel skjutmåtten.
- **Exportera** hämtar samma urval som en fil (**CSV** eller **Excel**).

Kolumnerna är **Nummer**, **Benämning**, **Typ**, **Innehavare**, **Förvaras**, **Tillåten avvikelse**, **Senast kalibrerad**, **Avvikelse** (vid den senaste kalibreringen), **Nästa kalibrering** och **Status**. Klicka på numret eller benämningen för att öppna kortet.

> **Exempel:** Labbet kommer till verkstaden på torsdag. Anna, som är kvalitetsansvarig, väljer **Att åtgärda** i **Status** och ser fem instrument med innehavare. Hon vet direkt vem hon ska hämta dem hos.

### Instrumentets status

gawd räknar ut statusen. Du ställer aldrig in den själv.

| Status | Betyder |
|---|---|
| **Kalibrerad** | Den senaste kalibreringen är godkänd och det är gott om tid till nästa. |
| **Kalibreras snart** (gul) | Nästa kalibrering är inom 30 dagar. Vill ni ha en annan gräns ändras den i **Kalibrering inom (dagar)**, se [Inställningar](/hjalp/system#aviseringar). |
| **Förfallen** (röd) | Dagen för nästa kalibrering har passerat. |
| **Ej kalibrerad** (röd) | Instrumentet ska kalibreras, men ingen kalibrering är registrerad. |
| **Underkänd** (röd) | Den senaste kalibreringen blev underkänd. Mät inte med instrumentet. **Nästa kalibrering** är tom tills en ny kalibrering är godkänd. |
| **Kalibreras inte** | Instrumentet har inget kalibreringsintervall, till exempel ett måttband. |
| **Spärrad** | Någon har spärrat instrumentet. Det ska inte användas. |
| **Kasserad** | Instrumentet är taget ur bruk för gott. |

Ett spärrat instrument står som **Spärrad** även om kalibreringen har förfallit under tiden.

Gränsen för **Kalibreras snart** är densamma för alla instrument. Ett instrument som kalibreras oftare än så, till exempel en våg varje månad, står därför nästan alltid som **Kalibreras snart**. Har ni flera sådana kan en kortare gräns passa bättre.

Aviseringen **Mätinstrument att kalibrera** påminner om de röda och gula instrumenten, se [Aviseringar](/hjalp/aviseringar#kvalitet).

### Nytt mätinstrument

1. Klicka **+ Nytt mätinstrument** i listan.
2. Skriv en **Benämning**. Det är det enda som måste fyllas i.
3. Fyll i det andra du vet:
   - **Nummer** — det som instrumentet är märkt med. Lämnar du fältet tomt får instrumentet nästa nummer i serien, **MI-1**, **MI-2** och så vidare.
   - **Typ** — till exempel Skjutmått. Typer ni har använt förut kommer upp som förslag.
   - **Serienummer** och **Förvaras** — var instrumentet ligger när ingen har det.
   - **Kalibreringsintervall (månader)** — 12 är ifyllt från början. Töm fältet för ett instrument som inte ska kalibreras.
   - **Tillåten avvikelse (±)** — hur mycket instrumentet får visa fel, åt båda hållen. Skriv till exempel 0,03. Se [Avvikelse och tillåten avvikelse](#avvikelse-och-tillaten-avvikelse).
   - **Enhet för avvikelse** — till exempel mm, µm, Nm eller %. Den måste fyllas i när det finns en tillåten avvikelse.
   - **Senast kalibrerad** — dagen sparas som en godkänd kalibrering, så att nästa kan räknas ut.
   - **Innehavare** — den som har instrumentet nu.
   - **Fler uppgifter** — **Tillverkare**, **Modell**, **Mätområde**, **Upplösning** och **Anteckning**.
4. **Spara** öppnar instrumentets kort.

> **Exempel:** Ni köper ett digitalt skjutmått som levereras kalibrerat den 1 december 2026. Anna märker det SKJ-07, skriver benämningen "Skjutmått 150 mm, digitalt", låter intervallet stå på 12 månader, skriver 0,03 och mm som tillåten avvikelse och fyller i 2026-12-01 i **Senast kalibrerad**. Instrumentet blir **Kalibrerad**, och nästa kalibrering är 2027-12-01.

### Kortet

Överst på kortet står statusen i klartext, till exempel *Kalibreras senast 2027-12-01*, hur mycket instrumentet avvek vid den senaste kalibreringen och vem som har det. Därunder finns

- **Uppgifter** — fälten från när instrumentet lades upp. Ändra och klicka **Spara**. Även numret går att ändra.
- **Innehavare** — alla som har haft instrumentet, med datum.
- **Kalibreringar** — varje kalibrering med resultat, avvikelse och intyg.
- **Filer** — bruksanvisning, foto och annat som hör till instrumentet: PDF, JPEG eller PNG, högst 20 MB. Intyg läggs på sin kalibrering.
- **Historik** — vem som ändrat vad. Visas bara för administratörer.

### Tilldela och återlämna

En anställd kan ha flera instrument, men ett instrument har bara en innehavare i taget. Du kan börja från vilket håll du vill, resultatet är detsamma:

- **På instrumentets kort:** klicka **Tilldela**, välj **Anställd** och klicka **Tilldela**. Har någon redan instrumentet heter knappen **Byt innehavare**. Instrumentet behöver inte återlämnas först.
- **På den anställdes kort:** öppna fliken **Mätinstrument** och klicka **+ Tilldela mätinstrument**, se [Mätinstrument på personalkortet](/hjalp/lon#matinstrument).

När instrumentet kommer tillbaka klickar du **Återlämna**. Det kan också göras från båda korten. Har någon annan fått instrumentet sedan du öppnade sidan säger gawd till och ändrar ingenting. Ladda om sidan, så ser du vem som har det.

- Dagen är i dag om du inte ändrar den. Den kan inte ligga i framtiden, och inte före dagen då instrumentet senast bytte händer.
- Är instrumentet spärrat, underkänt eller förfallet frågar gawd innan det tilldelas. Svara **Tilldela ändå** om det är meningen, till exempel när någon ska köra det till labbet.
- Bara aktiva anställda går att välja. Är innehavaren inte längre aktiv står *(har slutat)* efter namnet, tills instrumentet återlämnas eller någon annan får det.

> **Exempel:** Johan har haft mikrometern MIK-02 sedan i våras och lämnar den direkt till Lisa. Anna öppnar kortet, klickar **Byt innehavare** och väljer Lisa. Under **Innehavare** står nu Lisa med *Har det nu*, och Johan med dagen då han fick instrumentet och dagen då han lämnade det.

### Registrera en kalibrering

Klicka **Registrera kalibrering** på instrumentets kort när det är kalibrerat:

1. **Kalibrerad** — dagen då det gjordes. I dag är ifyllt.
2. **Avvikelse** — hur mycket instrumentet visade fel. Den tillåtna avvikelsen står under fältet. Lämna tomt om du inte vet.
3. **Resultat** — **Godkänd**, **Godkänd efter justering** eller **Underkänd**. Är avvikelsen större än den tillåtna föreslår gawd **Underkänd**.
4. **Utförd av** och **Intygsnummer** — labbet eller den hos er som kalibrerade, och numret på intyget.
5. **Nästa kalibrering** — lämna tomt, så räknas dagen ut från intervallet. Den visas under fältet. Fyll bara i en dag om labbet har satt en annan. Den måste vara efter **Kalibrerad**. Med **Underkänd** finns fältet inte.
6. **Intyg** — välj intyget som PDF, JPEG eller PNG, högst 20 MB. Flera filer går bra.
7. Klicka **Spara**.

Kalibreringarna står på kortet med den senaste först. Klicka på intygets filnamn för att öppna det. I radens meny **⋯** finns **Ändra**, **Ta bort** och, när det finns ett intyg, **Ta bort intyget …**. Ett intyg som du får i efterhand lägger du till med **Ändra**.

- Det är kalibreringen med det senaste datumet som bestämmer statusen. Du kan alltså lägga in gamla kalibreringar i efterhand utan att något annat ändras.
- Görs två kalibreringar samma dag gäller den som registrerades sist.
- Ändrar du **Kalibreringsintervall (månader)** räknas nästa kalibrering om, om inte en egen dag är angiven.

> **Exempel:** Skjutmåttet SKJ-07 kommer tillbaka från labbet den 24 november 2027 med intyget KAL-0418. Anna klickar **Registrera kalibrering**, väljer dagen, skriver 0,02 i **Avvikelse (mm)**, labbets namn och intygsnumret och väljer PDF-filen i **Intyg**. Nästa kalibrering blir 2028-11-24.

### Avvikelse och tillåten avvikelse

På instrumentet står hur mycket det får visa fel: **Tillåten avvikelse (±)**. På varje kalibrering står hur mycket det visade fel: **Avvikelse**. Båda har samma enhet, den i **Enhet för avvikelse**.

- Visade instrumentet för lite skriver du ett minustecken, till exempel -0,02. gawd jämför utan att bry sig om tecknet: med ±0,03 är både 0,03 och -0,03 tillåtet, men inte 0,04.
- Har labbet mätt på flera ställen skriver du den största avvikelsen.
- Justerades instrumentet skriver du avvikelsen **före** justeringen. Det är den som säger om tidigare mätningar kan vara fel.
- Är avvikelsen större än den tillåtna sätts **Resultat** till **Underkänd**. Du kan välja något annat. Väljer du **Godkänd** frågar gawd innan kalibreringen sparas.
- Det är alltid **Resultat** som bestämmer instrumentets status, aldrig talen.

I listan **Kalibreringar** står *Mer än tillåtna ±0,03 mm* under en avvikelse som är för stor. gawd jämför med den tillåtna avvikelse som står på instrumentet nu. Ändrar du den kan texten komma eller försvinna på gamla kalibreringar, men resultatet ändras inte.

Byter du enhet gäller den nya även avvikelserna på de kalibreringar som redan finns. Talen räknas inte om.

> **Exempel:** Skjutmåttet SKJ-07 får avvika ±0,03 mm. Labbet skriver att det visar 0,05 mm för mycket. Anna skriver 0,05 i **Avvikelse (mm)**, och **Resultat** blir **Underkänd**. Sedan ser hon på intyget att labbet justerade skjutmåttet. Då väljer hon **Godkänd efter justering** och låter 0,05 stå kvar.

### När ett instrument blir underkänt

Ett underkänt instrument kan ha visat fel en längre tid. Gör så här:

1. Klicka **Registrera kalibrering**, skriv felet i **Avvikelse**, välj **Underkänd** i **Resultat** om det inte redan är valt och skriv i **Anteckning** vad som var fel.
2. Hämta instrumentet och klicka **Återlämna**. Innehavaren står kvar tills du gör det.
3. Se överst på kortet vilka som **Har haft instrumentet** sedan den förra godkända kalibreringen. Fråga dem vad de har mätt, och kontrollmät det som kan vara fel.
4. Hittar du detaljer med fel mått, skapa en [avvikelse](#ny-avvikelse).
5. Bestäm vad som ska hända med instrumentet:
   - **Det går att justera.** Registrera en ny kalibrering när det är gjort. Blir den godkänd går instrumentet att använda igen.
   - **Det får vänta.** [Spärra](#sparra-kassera-och-ta-bort) det, så slutar aviseringen att påminna.
   - **Det är slut.** Kassera det.

gawd vet vem som har haft instrumentet och när, men inte vilka order det har använts på.

> **Exempel:** Vinkelhaken MI-4 blir underkänd den 3 december: den visar 0,3 mm fel. Den godkändes senast den 14 januari, och kortet visar att Erik hade den till den 1 augusti och Lisa efter det. Anna frågar båda. Erik har bara använt den till grova stativ, men Lisa har riktat in bockningen på TO-1042 med den. Anna kontrollmäter bänkarna på TO-1042 och skapar en intern avvikelse för de två som är sneda.

### Spärra, kassera och ta bort

Valen finns i menyn **⋯** överst på kortet.

- **Spärra** — när instrumentet inte ska användas just nu, till exempel för att det har tappats i golvet. Skriv ett **Skäl**. Innehavaren står kvar. **Häv spärr** gör att det kan användas igen.
- **Kassera** — när instrumentet är slut för gott. Skriv ett **Skäl**. Det återlämnas samtidigt och försvinner ur listan, men kalibreringar, intyg och tidigare innehavare finns kvar. Ett kasserat instrument kan inte tilldelas eller kalibreras. **Ta i bruk igen** ångrar kasseringen, men instrumentet får inte tillbaka sin innehavare, och var det spärrat är det fortfarande spärrat.
- **Ta bort** — när instrumentet lades upp av misstag. Valet finns bara så länge det aldrig har haft någon kalibrering eller innehavare.

Spärrade och kasserade instrument ger ingen avisering.

> **Exempel:** Lisa tappar höjdmätaren MI-5 i golvet. Anna väljer **Spärra** och skriver skälet "Tappad i golvet, ska kontrolleras". Kontrollen visar att pelaren är skev, och en ny kostar mindre än en reparation. Anna väljer **Kassera**.

### Importera mätinstrument

Har ni redan instrumenten i en Excellista kan ni läsa in den. Klicka **Importera** i **Mätinstrument**, eller öppna **System → Importera och exportera**. Det kräver en administratör. Mallens kolumner beskrivs i [Importmallar](/hjalp/importmallar#matinstrument).

**Numret** avgör vilket instrument raden gäller:

- Finns numret redan uppdateras de celler som är ifyllda. En tom cell ändrar ingenting.
- Finns det inte läggs instrumentet upp. Då krävs också en **Benämning**.

Några kolumner fungerar på ett eget sätt:

- **Senast kalibrerad** läggs till som en ny kalibrering, om dagen är senare än den senaste i gawd. Annars ändras inget.
- **Resultat** hör till den dagen: **Godkänd**, **Godkänd efter justering** eller **Underkänd**. Är cellen tom, eller saknas kolumnen, blir kalibreringen godkänd. Är avvikelsen större än den tillåtna blir den i stället underkänd.
- **Avvikelse** hör också till den dagen och läses bara när den ger en ny kalibrering.
- **Tillåten avvikelse (±)** och **Avvikelse** kan skrivas med eller utan enhet, till exempel 0,03 eller ±0,03 mm. Är enheten en annan än instrumentets säger kontrollen till. gawd räknar inte om mellan enheter.
- **Nästa kalibrering** behövs bara när dagen är en annan än intervallet ger. Den läses bara tillsammans med en ny dag i **Senast kalibrerad**.
- **Innehavare (anställningsnummer)** är anställningsnumret. Ett namn går också bra, om bara en anställd heter så. Personen måste finnas i gawd och vara aktiv. Har någon annan instrumentet byter det innehavare från i dag.

Innan du sparar visar kontrollen vilka **Kalibreringar** och **Tilldelningar** som läggs till. Underkända är utmärkta.

Exporten under **Mallar och export** har samma kolumner. Spärr, kassering, äldre kalibreringar, intyg och tidigare innehavare följer inte med. Läser du in filen i en ny installation blir därför ett kasserat eller spärrat instrument ett vanligt instrument igen. Kryssa i **Bara aktiva** när du exporterar, så lämnas de kasserade utanför. Ett underkänt instrument är underkänt även där.

> **Exempel:** Ni har 40 instrument i en Excellista med kolumnerna Nr, Benämning, Senast kalibrerad, Intervall och Ansvarig. Släpp filen på sidan. gawd känner igen kolumnerna, och kontrollen visar 40 nya. Två rader har fel: de ansvariga har slutat och är inte aktiva. Töm cellerna, släpp filen igen och klicka **Importera**.

## Uppföljning

- [**Leveransprecision**](/hjalp/rapporter#leveransprecision) kan grupperas per **Motpart** med avvikelser, andel felfria leveranser, reklamerat antal och avvikelsekostnad per leverantör och kund.
- [**Kassation**](/hjalp/rapporter#kassationsstatistik) grupperar på orsak.
- Aviseringen **Avvikelser som passerat Åtgärd senast** på [Aviseringar](/hjalp/aviseringar) listar öppna ärenden där **Åtgärd senast** har passerat. Den ses av den som har menyn **Kvalitet** och länkar till listan med rutan **Försenade** ibockad.
- Aviseringen **Mätinstrument att kalibrera** listar instrumenten som är underkända, aldrig har kalibrerats, har förfallit eller ska kalibreras snart. Den ses av den som har menyn **Kvalitet** och länkar till listan med **Att åtgärda** valt.

## Behörighet

**Avvikelser**, **Mätinstrument** och **Kvalitetsorsaker** i gruppen **Kvalitet** under **Tillverkning** öppnas med rättigheten **Kvalitet** i behörighetsgruppen (se [Behörighetsgrupper](/hjalp/system#behorighetsgrupper)).

- Vid uppgraderingen fick varje grupp som redan hade **Försäljning**, **Inköp** eller **Tillverkning** även **Kvalitet**. Senare skapade grupper får den på vanligt sätt.
- Rättigheten behövs för att skapa och ändra avvikelser, mätinstrument och orsaker.
- Den som har **Personal & lön** men inte **Kvalitet** kan tilldela och återlämna mätinstrument på personalkortet, men inte öppna instrumentens kort.
- Den behövs också, utöver respektive moduls meny, för genvägarna som skapar dokument åt ett ärende.
- Den som saknar den ser ändå sektionen **Avvikelser** på kort man får öppna, men bara som text.
- Att ta bort en kvalitetsorsak (**Ta bort**) är för administratörer.

> **Exempel:** Ni har tagit bort **Kvalitet** från gruppen Sälj, som har **Försäljning**. En säljare ser då sektionen **Avvikelser** på kundorderkortet som text, men knappen **Ny reklamation** visas inte.
