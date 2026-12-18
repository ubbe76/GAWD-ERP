# Kvalitet

Gruppen **Kvalitet** i menyn **Tillverkning** samlar reklamationer och avvikelser:

- kundens reklamation på något vi levererat
- ett fel i det vi fått från en leverantör
- ett fel vi hittar själva i produktionen.

Varje avvikelse är ett ärende med orsak, utredning, åtgärd, kostnad och koppling till kund eller leverantör, order, artikel och tillverkningsorder.

Gruppen har **Avvikelser**, uppföljningen i rapporterna **Leveransprecision** och **Kassation**, och registret **Kvalitetsorsaker**, som också finns under Grunddata.

Avvikelsen bokför ingenting och flyttar inget lager. För karantän och kassation i lagret, se [Spärrade lagerplatser](/hjalp/lager#sparrade-lagerplatser).

- Kostnaderna på ärendet är underlag för uppföljning.
- Dokumenten som ärendet leder till — kreditfaktura, ersättningsorder, inköpsorder, tillverkningsorder — skapas med de vanliga rutinerna och kopplas till ärendet.

**Avvikelser** och **Kvalitetsorsaker** kräver rättigheten **Kvalitet** (se [Behörighet](#behorighet)). Rapporterna **Leveransprecision** och **Kassation** i samma grupp kräver **Rapporter**.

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

## Uppföljning

- [**Leveransprecision**](/hjalp/rapporter#leveransprecision) kan grupperas per **Motpart** med avvikelser, andel felfria leveranser, reklamerat antal och avvikelsekostnad per leverantör och kund.
- [**Kassation**](/hjalp/rapporter#kassationsstatistik) grupperar på orsak.
- Aviseringen **Avvikelser som passerat Åtgärd senast** på [Aviseringar](/hjalp/aviseringar) listar öppna ärenden där **Åtgärd senast** har passerat. Den ses av den som har menyn **Kvalitet** och länkar till listan med rutan **Försenade** ibockad.

## Behörighet

**Avvikelser** och **Kvalitetsorsaker** i gruppen **Kvalitet** under **Tillverkning** öppnas med rättigheten **Kvalitet** i behörighetsgruppen (se [Behörighetsgrupper](/hjalp/system#behorighetsgrupper)).

- Vid uppgraderingen fick varje grupp som redan hade **Försäljning**, **Inköp** eller **Tillverkning** även **Kvalitet**. Senare skapade grupper får den på vanligt sätt.
- Rättigheten behövs för att skapa och ändra avvikelser och orsaker.
- Den behövs också, utöver respektive moduls meny, för genvägarna som skapar dokument åt ett ärende.
- Den som saknar den ser ändå sektionen **Avvikelser** på kort man får öppna, men bara som text.
- Att ta bort en kvalitetsorsak (**Ta bort**) är för administratörer.

> **Exempel:** Ni har tagit bort **Kvalitet** från gruppen Sälj, som har **Försäljning**. En säljare ser då sektionen **Avvikelser** på kundorderkortet som text, men knappen **Ny reklamation** visas inte.
