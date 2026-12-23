# Grunddata

**Inköp → Grunddata** i gawd|ERP (även under Försäljning och Artiklar) samlar de små register som delas av flera moduler: leveransvillkor, betalningsvillkor, speditörer, enheter, kollityper, artikelkoder, förlustorsaker och kvalitetsorsaker. Varje post har en **kod** och en **benämning**, båda unika inom sitt register.

## Leveransvillkor

Villkor för hur gods levereras, t.ex. `DAP · Levererat angiven plats`.

Utöver kod och benämning har leveransvillkoren två fält:

- **Förklaring** — en enkel beskrivning av vad villkoret innebär i praktiken: vem som betalar frakten och var risken går över. Texten redigeras i fältet **Förklaring (valfritt)** när du öppnar en post. Ett tomt fält visas som `—` i listan. Förklaringen visas bara här i registret, inte på ordrar eller utskrifter.
- **Benämning (engelska)** (kolumn och fält) — skrivs på dokument på engelska. Är den tom används den svenska benämningen.

Så lägger du upp villkoren:

- **Förifyll Combiterms** lägger in de elva standardvillkoren ur Combiterms 2020 (EXW, FCA, FAS, FOB, CFR, CIF, CPT, CIP, DAP, DPU, DDP). De får svenska benämningar, färdiga förklaringar och engelska benämningar (t.ex. *Delivered at Place* för DAP). Knappen är säker att trycka flera gånger: befintliga poster rörs aldrig, och egna ändringar av kod/benämning/förklaring bevaras.
- **+ Ny leveransvillkor** för egna villkor.

> **Exempel:** Efter **Förifyll Combiterms** finns `DAP · Levererat angiven plats` med den engelska benämningen *Delivered at Place*. En kund med språket engelska får *Delivered at Place* på orderbekräftelsen, och en svensk kund får "Levererat angiven plats".

## Betalningsvillkor

T.ex. `30 · 30 dagar netto`. Skapa med **+ Ny betalningsvillkor**.

**Koden styr förfallodatum** på kund- och leverantörsfakturor:

- Är koden ett antal dagar blir förfallodatum fakturadatum plus så många dagar. Det gäller till exempel `30` (högst fyra siffror), och också importens `30_2` när två villkor fick samma kod.
- En annan kod (`FORSKOTT`, `2/10`) ger inget förfallodatum.

Fältet **Benämning (engelska)** är texten på dokument som skrivs på engelska (t.ex. *30 days net*). Tomt = den svenska benämningen.

> **Exempel:** En faktura daterad 1 december med villkoret `30` förfaller 31 december. Med villkoret `FORSKOTT` får fakturan inget förfallodatum.

## Speditörer

Fraktbolag, t.ex. `DHL · DHL Freight`. Skapa med **+ Ny speditör**.

## Enheter

Måttenheter, t.ex. `st · Styck` och `kg · Kilogram`. Enheterna används som artiklarnas **grundenhet** och som **alternativa enheter** med omräkningsfaktor på artikelkortet (se kapitlet Artiklar).

**Kod (engelska)** (kolumn och fält) är enheten som den skrivs på dokument på engelska. Tomt = koden används som den är. Standardenheterna får sina engelska koder automatiskt: st blir pcs, tim blir h och förp blir pkg. kg, g, m, m2, m3 och l behåller sin kod.

- **Lägg till standardenheter** lägger in de vanligaste enheterna (st, kg, g, m, m2, m3, l, tim, förp). Knappen är säker att trycka flera gånger — befintliga poster rörs aldrig.
- **+ Ny enhet** för egna enheter.
- Borttagning med **Flytta och ta bort** är till för att slå ihop dubbletter, t.ex. `ST` och `st`.
  - Omräkningsfaktorn på varje rad rörs inte — bara enhetsreferensen byts.
  - Flytten förutsätter därför att posterna faktiskt är samma enhet. Att slå ihop olika enheter (t.ex. kg → g) gör att antal på befintliga rader läses fel.

> **Exempel:** Importen har skapat både `ST` och `st`. Du öppnar `ST`, trycker **Ta bort**, väljer `st` under **Flytta kopplingarna till** och trycker **Flytta och ta bort**. Allt som pekade på `ST` pekar nu på `st`. Hade du i stället flyttat `kg` till `g` hade en rad med 5 kg blivit 5 g, eftersom bara enheten byts, inte antalet.

## Kollityper

Förpackningstyper för artiklar, t.ex. `EUR · EUR-pall` och `KRT · Kartong`. Väljs på artikelkortets **Förpackning**-sektion tillsammans med **Antal per kolli** (se kapitlet [Artiklar](/hjalp/artiklar)).

- **Lägg till standardkollityper** lägger in de vanligaste (EUR-pall, halvpall, kvartspall, kartong, kolli, rullbur, låda, säck). Knappen är säker att trycka flera gånger — befintliga poster rörs aldrig.
- **+ Ny kollityp** för egna typer.

Kollitypernas kolumn **Frakt** sammanfattar fraktuppgifterna. Klicka på den för dialogen **Fraktuppgifter — <kollityp>**. Fälten är:

- **Kolliart** (Paket eller Pall)
- **Längd (mm)**, **Bredd (mm)** och **Höjd (mm)** för full förpackning
- **Egenvikt (kg)**
- **Flakmeter** (tomt = transportören räknar från måtten)
- **Stapelbar**.

Uppgifterna används för kolliförslaget på en [försändelse](/hjalp/forsaljning#frakt). Standardkollityperna EUR-pall, halvpall och kvartspall får fotavtryck och egenvikt när de läggs in med **Lägg till standardkollityper**.

> **Exempel:** Hyllplanen 3008 packas i kartong, KRT. Du klickar i kolumnen **Frakt** på KRT och anger **Kolliart** Paket, 1250 × 450 × 120 mm och **Egenvikt (kg)** 1. När en order med hyllplan ska skickas utgår kolliförslaget på försändelsen från de måtten.

## Artikelkoder

Koderna som artiklar kan märkas med för urval och gruppering i listor, t.ex. `PLAT · Plåtdelar`.

- Varje post har **kod**, **benämning** och en valfri **Beskrivning** (högst 300 tecken, visas som kolumn).
- Skapa med **+ Ny artikelkod** — det kräver behörigheten **Artiklar**.
- Koden sätts på artikelkortet och i Ny artikel, se [Artikelkoder](/hjalp/artiklar#artikelkoder) i kapitlet Artiklar.
- Används en artikelkod på artiklar flyttas de till en annan kod du väljer när du tar bort den (administratörer).

## Förlustorsaker

Orsakerna man väljer när en offert markeras som **Förlorad** (se [Giltighetstid och förlorade offerter](/hjalp/forsaljning#giltighetstid-och-forlorade-offerter)), t.ex. `PRIS · Pris` och `LEVTID · Leveranstid`.

Från början finns fem: Pris, Leveranstid, Valde annan leverantör, Projektet lades ned och Inget svar från kunden. De kan ändras och tas bort som alla andra poster.

- **+ Ny förlustorsak** för egna orsaker. **Kod** skrivs med versaler och siffror (högst 10 tecken), **Benämning** högst 100. Båda måste vara unika.
- **Aktiv**: en inaktiv orsak kan inte väljas när en ny offert markeras som förlorad. Den finns kvar på de offerter som redan använder den och i [Offertuppföljningen](/hjalp/rapporter#offertuppfoljning).
- Borttagning och flytt av kopplingar fungerar som för övriga register (se nedan). Offerterna som använde orsaken flyttas då till den du väljer.

> **Exempel:** Ni förlorar ofta offerter när kunden vill ha en annan stålkvalitet. Lägg till `STAL · Fel stålkvalitet`, så får den en egen rad under **Per förlustorsak** i Offertuppföljningen.

## Kvalitetsorsaker

Orsakerna som [avvikelser](/hjalp/kvalitet) och kassationer väljer ur, t.ex. `TRANSPORT · Transportskada` och `MATERIAL · Materialfel`. Registret finns som fliken **Kvalitetsorsaker** här och under **Tillverkning → Kvalitetsorsaker**.

Kolumnerna och kryssrutorna styr var orsaken kan väljas. Minst en måste vara ikryssad:

| Kryssruta | Orsaken kan väljas |
|---|---|
| **Kund** | på kundreklamationer |
| **Leverantör** | på leverantörsavvikelser |
| **Intern** | på interna avvikelser |
| **Kassation** | när kasserat antal rapporteras |

**Benämning (engelska)** skrivs på reklamationer och reklamationsbesked till en motpart med språket engelska. Tomt = den svenska benämningen.

- **+ Ny kvalitetsorsak** för egna orsaker. **Kod** skrivs med versaler och siffror (högst 10 tecken), **Benämning** högst 100. Båda måste vara unika. Att skapa och ändra orsaker kräver rättigheten **Kvalitet**.
- **Aktiv**: en inaktiv orsak kan inte väljas på nya avvikelser eller kassationer, men finns kvar där den redan används.
- **Ta bort** (administratörer) fungerar som för övriga register. Används orsaken flyttas avvikelserna och kassationerna som använder den till en annan orsak du väljer under **Flytta kopplingarna till**.
- Finns minst en aktiv orsak med **Kassation** krävs en orsak vid kassation. Annars anges den som fritext som tidigare. Se [Kvalitet](/hjalp/kvalitet#kassation-och-orsaker).

## Importera grunddata

Registren i det här kapitlet, och [varugrupperna](/hjalp/artiklar#varugrupper), kan läsas in från Excel eller CSV. Klicka **Importera** på registrets flik, eller öppna **System → Importera och exportera**. Där finns också en mall för varje register, och en export av det som redan finns. Det kräver en administratör. Hur sidan fungerar står i [Importera och exportera](/hjalp/importera).

Varje rad är en post, och **koden** avgör vilken:

- Finns koden redan uppdateras de celler som är ifyllda. En tom cell ändrar ingenting.
- Finns den inte skapas posten. Saknas benämningen får posten sin kod som benämning.
- Koden hittas även om stora och små bokstäver skiljer sig. En befintlig kod ändras aldrig av filen.
- Två poster kan inte ha samma benämning. Två rader i filen får däremot byta benämning med varandra.
- Med **Hoppa över rader som redan finns** läggs bara de nya till.

En post som inte står i filen lämnas som den är. Importen tar aldrig bort något.

Några register har egna regler:

- **Kvalitetsorsaker** — orsaken måste gälla minst ett av kund, leverantör, internt och kassation, när filen är inläst.
- **Varugrupper** — nummerserien och kostnadsstället måste finnas. Kostnadsställen kan släppas i en fil samtidigt, nummerserien läggs upp under **System → Nummerserier** först. Ett inaktivt kostnadsställe får stå kvar men inte väljas. Momssatsen är 25, 12, 6 eller 0.
- **Betalningsvillkor** — bara ett villkor vars kod är ett antal dagar, till exempel 30, ger en förfallodag på fakturan.

Alla kolumner förklaras i [Importmallar](/hjalp/importmallar).

> **Exempel:** Ni har era leveransvillkor och betalningsvillkor i ett Excelblad från det gamla systemet. Kryssa för **Leveransvillkor** och **Betalningsvillkor** under **Mallar och export** och klicka **Ladda ned tomma mallar**. Klistra in koderna och benämningarna på varsitt blad och släpp arbetsboken under **Importera**. Kontrollen visar till exempel *14 nya · 2 ändras*, och först när du klickar **Importera** sparas något.

## Användning och regler

- Redigera en post genom att klicka på benämningen. Dubbletter av kod eller benämning avvisas.
- Villkoren och speditören väljs på kund-/leverantörskortets flik **Villkor & frakt**. Där anges också partens **kundnummer hos speditören**.

**Behörighet:** vem som får skapa och ändra posterna:

| Register | Behörighet |
|---|---|
| Leveransvillkor, betalningsvillkor, speditörer, enheter och kollityper | **Artiklar**, **Inköp** eller **Försäljning**. Det gäller också **Förifyll Combiterms**, **Lägg till standardenheter**, **Lägg till standardkollityper** och kollitypernas fraktuppgifter. |
| Förlustorsaker | **Försäljning** |
| Artikelkoder | **Artiklar** |
| Kvalitetsorsaker | **Kvalitet** |

**Ta bort** är förbehållet administratörer i alla register. Knapparna visas bara för den som får använda dem. Övriga ser registren i läsläge.

### Ta bort en post

Öppna en post och klicka **Ta bort** för att radera den.

- Används posten ingenstans visas frågan `Ta bort <namn>?`, och posten tas bort.
- Används posten på andra rader visar dialogen `Posten används av:` med en rad per typ av koppling (t.ex. `3 kunder`, `2 leverantörer`, `5 kundorder`, `1 faktura`, `12 artiklar`, `4 orderrader`). Välj en annan post i samma register under **Flytta kopplingarna till** och klicka **Flytta och ta bort**. Alla kopplingar flyttas till den valda posten i samma transaktion, sedan raderas originalet.
- Finns ingen annan post i registret visas i stället `Lägg först till den post kopplingarna ska flyttas till.`

Efter en flytt:

- Redan utfärdade fakturor behåller det ursprungliga betalningsvillkorets text på utskriften, eftersom den stämplas vid fakturering. Offert-/order-PDF:er visar den nya postens villkor.
- För speditörer flyttas även företagets eget fraktbolagskonto (Företagsinformation) med. Om den nya speditören redan har ett eget konto tappas det borttagna kontot i stället.

Rutinen används typiskt för att städa bort dubbletter som importen av kunder/leverantörer skapar automatiskt utifrån namn.

> **Exempel:** Kundimporten har skapat `30 · 30 dagar netto` och `30_2 · 30 dgr netto`. Du öppnar `30_2` och trycker **Ta bort**. Dialogen visar `Posten används av:` med bland annat `12 kunder`. Du väljer `30` under **Flytta kopplingarna till** och trycker **Flytta och ta bort**. Kunderna har nu `30`, men fakturor som redan utfärdats med `30_2` visar fortfarande texten "30 dgr netto".
