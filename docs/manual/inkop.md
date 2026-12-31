# Inköp

Inköpsmodulen i gawd|ERP omfattar leverantörsregistret, inköpsförslag, förfrågningar (prisförfrågningar), inköpsorder med mottagning, fakturaunderlag, fakturainkorg och leverantörsfakturor.

## Översikt

Menyvalet **Inköp** öppnar modulens sida, där alla inköpsfunktioner ligger grupperade i ett rutnät:

- **Inköp** — **Inköpsförslag**, **Inköpsorder**, **Förfrågningar**, **Ordererkännanden** och **Inleverans**.
- **Leverantörsfakturor** — **Leverantörsfakturor**, **Fakturainkorg** och **Fakturaunderlag**.
- **Reskontra** — **Öppna poster** och **Betalningar**.
- **Rapporter** — **Orderförteckning inköp** och **Inköpsstatistik** (se kapitlet [Rapporter](/hjalp/rapporter)).
- **Register** — **Leverantörer** och **Grunddata**.

Knappen **+ Ny inköpsorder** leder till orderlistan där ordern registreras. Nyckeltal och bevakningslistor för hela verksamheten finns på **Översikt**, startsidan.

Inköpsorderlistan och orderkorten ligger under **Inköp → Inköpsorder** (`/inkop/ordrar`). Gamla länkar och bokmärken till ett orderkort på den tidigare adressen skickas vidare automatiskt.

## Leverantörer

**Inköp → Leverantörer** listar alla leverantörer med kolumnen **Lev.nr** först. Sökrutan matchar leverantörsnummer, namn, kontaktperson och organisationsnummer.

**+ Ny leverantör** registrerar:

- **Leverantörsnummer** — valfritt. Lämnas fältet tomt tilldelas nästa nummer automatiskt ur nummerserien, se [Nummerserier](/hjalp/system#nummerserier).
- namn och vårt kundnummer
- valuta, 3 bokstäver, till exempel SEK eller EUR
- adress med postnummer, postort och **Land**
- **Organisationsnummer**, **VAT-nummer** och **Betalningssätt** — valfria.

**Sök i företagsregistret** står överst när en administratör har kopplat gawd till [Företagsregistret](/hjalp/system#foretagsregistret). Skriv leverantörens namn eller organisationsnummer, välj **Sök** och sedan **Fyll i uppgifterna**. Namn, adress och nummer läggs in i formuläret, och du kan ändra dem innan du sparar.

Kontaktpersoner läggs upp på leverantörskortets flik **Kontakter**. Knappen **Importera** läser in leverantörer, kontakter och leveransadresser från exportfiler (se [Importera leverantörer](#importera-leverantorer)).

Klicka på leverantörens namn för att öppna **leverantörskortet**. Det har fyra flikar.

Fliken **Allmänt**:

- **Leverantörsnummer** — unikt internt nummer. Det kan skrivas över i efterhand, men upptagna nummer avvisas. Numret skrivs inte ut på några dokument.
- **Vårt kundnummer** — vårt kundnummer i leverantörens system. När det är ifyllt skrivs det ut som "Vårt kundnummer hos er" på förfrågan och inköpsorder.
- namn, aktiv, adress, postnummer, postort och valuta
- **Land** — ISO-2-kod, till exempel "SE", "DE" eller "CN". Standardvärdet är "SE". Landet avgör leverantörens förvalda momskod, se [Land och momskod](#land-och-momskod).

Fliken **Adresser**:

- En lista med valbara **Leveransadresser** (**+ Ny leveransadress**). Var och en har **Benämning** (till exempel "Huvudlager"), adress, postnummer och postort.
- Knappen **Kopiera från adressen** i dialogen fyller i adressfälten från Allmänt-flikens adress. Den visas bara när en adress finns.
- En adress kan markeras som **Förvald**. Högst en adress åt gången är förvald; markeras en ny flyttas markeringen automatiskt.
- Till skillnad från kundkortets adressflik finns ingen fakturaadress här. Leverantörens adress på Allmänt-fliken används som den.

Fliken **Villkor & frakt**:

- organisationsnummer, med **Slå upp** som jämför kortet med [Företagsregistret](/hjalp/system#foretagsregistret) och varnar för till exempel konkurs. Se [samma knapp på kundkortet](/hjalp/forsaljning#villkor-frakt).
- VAT-nummer, **Momskod (förval)** och **Kostnadsställe (förval)** (när det finns kostnadsställen)
- leveransvillkor, betalningsvillkor, speditör och kundnummer hos speditör. Villkor och speditörer väljs ur registren under [Grunddata](/hjalp/grunddata) och visas med sitt namn, till exempel "30 dagar netto".
- förvalen **Frakt på vårt konto** och **E-post för inköpsorder**, se [Leverantörens förval på nya dokument](#leverantorens-forval-pa-nya-dokument)
- leverantörens **Leveransdagar**, **Dagarna avser** och **Transportdagar**, se [Leveransdagar](#leveransdagar).

Fliken **Kontakter**:

- Flera kontakter per leverantör med namn, telefon, mobil, e-post och kommentar.
- En kontakt kan markeras som **Huvudkontakt** och visas då överst.

Uppe till höger på kortet finns **+ Ny förfrågan** och **+ Ny inköpsorder**. Båda skapas med leverantören förvald.

> **Exempel:** Du lägger upp Exempel Stålhandel AB och lämnar **Leverantörsnummer** tomt, så leverantören får nästa nummer i serien. På fliken **Allmänt** skriver du **Vårt kundnummer** 44120, som stålhandeln har gett er. Varje förfrågan och inköpsorder till dem visar sedan "Vårt kundnummer hos er" 44120.

### Kopiera till kund

När ni också säljer till en leverantör behöver den läggas upp som kund. **Kopiera till kund** uppe till höger på leverantörskortet skapar en ny kund med leverantörens uppgifter, så att du slipper skriva in dem igen. Knappen visas för den som får lägga upp kunder (behörigheten Försäljning).

- Kunden får leverantörens namn, adress (som besöksadress) med postnummer, postort och **Land**, organisationsnummer, VAT-nummer, kontaktperson, e-post, telefon, **Valuta** och **Språk**, alla kontakter (med huvudkontakten) och leveransadresserna. Leveransadresserna får leverantörens land.
- Det som bara gäller affärerna åt ena hållet följer inte med: villkoren (leverans- och betalningsvillkor, speditör och kundnummer hos speditör), leveransdagarna, **Vårt kundnummer**, **E-post för inköpsorder**, **Frakt på vårt konto**, momskod, kostnadsställe och betalningsuppgifterna. Fyll i det som behövs på det nya kundkortet, till exempel fakturaadressen och betalningsvillkoret.
- **Kundnummer** i dialogen är valfritt. Lämnas fältet tomt får kunden nästa nummer i nummerserien.
- Finns redan en kund med samma organisationsnummer eller samma namn nämner dialogen den, med en länk. Du kan ändå skapa en ny.

**Skapa kund** öppnar det nya kundkortet. Kopian är en engångskopia: ändringar på leverantören efteråt förs inte över till kunden, eller tvärtom. I [händelseloggen](/hjalp/system#handelselogg) står *Kopierad från leverantör* med leverantörens nummer och namn.

Vägen åt andra hållet är **Kopiera till leverantör** på kundkortet, se [Kopiera till leverantör](/hjalp/forsaljning#kopiera-till-leverantor).

> **Exempel:** Exempel Stålhandel AB köper ert plåtspill. Du trycker **Kopiera till kund**, lämnar **Kundnummer** tomt och trycker **Skapa kund**. Den nya kunden har stålhandelns namn, adress, kontakter och leveransadresser, men betalningsvillkoret och fakturaadressen fyller du i själv.

### Betalning

Fliken **Villkor & frakt** har sektionen **Betalning**. Där väljer du **Betalningssätt** — **Bankgiro**, **Plusgiro**, **Bankkonto**, **IBAN** eller **Utländskt kontonummer** — och fyller i uppgifterna för det valda sättet. En leverantör utan betalningssätt kan inte betalas via betalfil.

gawd kontrollerar siffrorna (kontrollsiffran på bankgiro och plusgiro, IBAN-kontrollen) och sparar dem utan mellanslag och bindestreck. Fel visas under respektive fält när du klickar **Spara betalningsuppgifter**.

Varje ändring av en leverantörs betaluppgifter — även när leverantören läggs upp med dem — får en rad **Betaluppgifter ändrade** i [händelseloggen](/hjalp/system#handelselogg), med värdena före och efter och vem som ändrade.

- **Bankkonto** (svenskt konto) tar **Clearingnummer** och **Kontonummer**.
  - Clearingnummer i 8-serien (Swedbank) ska vara 5 siffror, till exempel 8327-9. Övriga banker har 4 siffror (*Clearingnumret ska vara 4 siffror (bara 8-serien, Swedbank, har 5)*).
  - Ett konto i 8-serien skickas alltid som 15 siffror. Clearingnummer och kontonummer får därför tillsammans vara högst 15 siffror — annars stoppas det redan här i stället för vid exporten.
- **IBAN** gäller IBAN från alla länder, inte bara svenska. **BIC** är frivillig inom SEPA-området och krävs för IBAN i övriga länder (*BIC krävs för IBAN utanför SEPA-området*).
- **Utländskt kontonummer** är för konton i länder utan IBAN, till exempel USA, Kanada och Australien. Se nedan.

**Utländskt kontonummer:**

- Fyll i **Kontonummer**: bokstäver och siffror, högst 34 tecken.
- Identifiera mottagarbanken med **BIC** och/eller ett nationellt bank-id. Antingen BIC eller bank-id måste anges (*Ange BIC eller bank-id (t.ex. ABA routing number)*).
- Välj bank-id:ts typ i **Bank-id (typ)** — *USA – ABA routing number*, *Kanada – CPA routing number*, *Australien – BSB*, *Storbritannien – sort code*, *Hongkong – bank code*, *Indien – IFSC*, *Nya Zeeland – bank/branch*, *Sydafrika – branch code* eller *Kina – CNAPS* — och skriv numret i **Bank-id**. Hjälptexten under fälten säger hur många siffror just den typen har.
- **Bankens namn** behövs hos vissa banker (Nordea) när mottagarbanken bara anges med bank-id.
- Mottagare i SEPA-området betalas med IBAN (*Mottagare i SEPA-området betalas med IBAN*).
- Leverantörens **Land** får inte vara **SE** (*Ett utländskt kontonummer kräver att leverantörens land inte är Sverige*).

För en mottagare utomlands — ett IBAN som inte börjar med SE eller ett utländskt kontonummer — visas också två fält:

- **Avgiftsfördelning** — **Delade avgifter (SHA)** (förval; vi betalar vår banks avgifter och mottagaren sin) eller **Vi betalar alla avgifter (OUR)**. Valet gäller internationella betalningar. En betalning i EUR inom SEPA-området skickas alltid med SEPA-avgifter, oavsett valet, och Nordea tar bara delade avgifter till en bank inom EU/EES.
- **Betalningskod (Skatteverket)** — tre siffror, förval **101** (varuexport/varuimport). Koden skrivs i betalfilen för betalningar över 150 000 kr, som banken rapporterar till Skatteverket (KU81), se [Utlandsbetalningar](#utlandsbetalningar).

En utländsk mottagare kräver dessutom **gatuadress** och **ort**. De fylls i på fliken **Allmänt**, i fälten **Adress** och **Postort**; **Land** sätts där också. Saknas de visar sektionen *En utländsk mottagare kräver gatuadress och ort*, och betalfilen kan inte exporteras.

Sparar du betalningsuppgifter som bryter mot reglerna, eller ändrar adress eller land så att de gör det, avvisas ändringen med felet vid fältet. På fliken **Allmänt** visas samma text överst.

> **Exempel:** Diskhoarna köps från Exempel Sinks Inc. i USA, som inte har IBAN. Du väljer **Utländskt kontonummer**, skriver kontonumret, väljer *USA – ABA routing number* i **Bank-id (typ)** och skriver routingnumret i **Bank-id**. Leverantören vill ha hela beloppet utan avdrag, så du väljer **Vi betalar alla avgifter (OUR)**, och **Betalningskod (Skatteverket)** får stå kvar på **101** eftersom ni köper varor.

### Leverantörens förval på nya dokument

Tre uppgifter på leverantörskortet fylls i automatiskt på nya dokument till leverantören. De gäller alla sätt att skapa dokumentet:

- **+ Ny inköpsorder**
- **Skapa ordrar** i Inköpsförslag
- **Behöver beställas**
- **Skapa inköpsorder** på tillverkningsorderns legooperation
- **Skapa inköpsorder** från en förfrågan.

Uppgifterna kan alltid ändras på dokumentet efteråt. En senare ändring på leverantörskortet rör inte dokument som redan finns.

- **Frakt på vårt konto** (fliken **Villkor & frakt**) — är förvalet påslaget får nya förfrågningar och inköpsordrar kryssrutan **Frakt på vårt konto** ifylld (se [Önskat leveransdatum](#onskat-leveransdatum) för vad den skriver ut). En inköpsorder som skapas från en förfrågan tar förfrågans val, inte leverantörskortets.
- **E-post för inköpsorder** (fliken **Villkor & frakt**) — adressen som inköpsordrar skickas till, till exempel leverantörens orderlåda. Är fältet tomt går ordern till huvudkontaktens e-post som förut, och saknas den till leverantörens **E-post**. Fältet gäller bara inköpsordrar; förfrågningar går till huvudkontakten.
- **Er referens** — en ny inköpsorder får namnet på leverantörens **Huvudkontakt** (fliken **Kontakter**) som **Er referens** när du inte anger något annat.

> **Exempel:** Exempel Stålhandel AB har förvalet **Frakt på vårt konto**, sin orderlåda i **E-post för inköpsorder** och Eva som **Huvudkontakt**. En ny inköpsorder till dem får **Frakt på vårt konto** ikryssad och Eva som **Er referens**. Mejlar du ordern går den till orderlådan, medan en förfrågan till samma leverantör går till Eva.

### Språk på leverantörens dokument

Fältet **Språk** på leverantörskortets flik **Allmänt** (och i dialogen **+ Ny leverantör**) är **Svenska** eller **Engelska**. Det styr språket på **förfrågan** och **inköpsorder** till leverantören. Förvalt är **Svenska**, och svenska dokument ser ut som förut.

Vid **Engelska**:

- skrivs etiketter, rubriker, villkor och enheter på engelska
- skrivs artiklarna med sin **Benämning (engelska)** och **Extra benämning (engelska)** när de är ifyllda, annars med den svenska texten
- skrivs tal med engelsk talskrivning (1,234.50); datum skrivs som förut
- förifylls ämne och meddelande i dialogen **Skicka via e-post** ur din e-postmall på leverantörens språk (se [E-postmallar](/hjalp/komma-igang#e-postmallar))
- visar förfrågans och inköpsorderns kort texten **Dokument på engelska** vid knapparna.

Språket gäller varje utskrift direkt — ett utskickat leverantörsdokument arkiveras inte. Leverantörsfakturor och interna dokument påverkas inte.

> **Exempel:** Exempel Edelstahl GmbH har **Språk** **Engelska**. Plåten 1012 har **Benämning (engelska)** *Sheet 1.5 mm*, men tätningslisten 1031 saknar en engelsk benämning. På inköpsordern står plåten som *Sheet 1.5 mm* och listen med sitt svenska namn, och ett belopp skrivs 1,234.50 i stället för 1 234,50.

### Land och momskod

Leverantörens **Land** (fliken **Allmänt**) och **Momskod (förval)** (fliken **Villkor & frakt**) styr hur en ny leverantörsfaktura från leverantören beskattas, se [Momskod och omvänd moms](#momskod-och-omvand-moms).

**Momskod (förval)** är en lista över aktiva momskoder för inköp. Lämnar du den på **Härleds ur landet** väljer gawd koden efter landet, och hjälptexten under fältet säger vilken:

| Land | Förvald momskod |
|---|---|
| **Sverige** | **Moms 25 %** |
| **annat EU-land** | **Inköp varor från EU 25 %** (omvänd moms på EU-varor) |
| **övriga länder** | **Inköp varor utanför EU (importmoms separat)** |

Köper du tjänster från leverantören, eller varor med en annan momssats, väljer du en annan kod som förval här eller på fakturan.

- Ändrar du **Land** på en leverantör som bara fått ett automatiskt förval följer koden med. Ett eget val ligger kvar.
- Står valutan på något annat än SEK men **Land** på **SE** varnar leverantörskortet: *Leverantören har annan valuta än SEK men land Sverige — kontrollera landet. Landet avgör momskoden på leverantörsfakturan (Sverige ger svensk moms, inte omvänd moms).* Det är nästan alltid en utländsk leverantör som fått förvalet.
- Leverantörer som lades upp innan landet fanns fick landet utläst ur sitt VAT-nummer, annars ur sitt IBAN (annars **SE**). Kontrollera **Land** på dina utländska leverantörer.

> **Exempel:** Exempel Edelstahl GmbH har **Land** DE och **Momskod (förval)** **Härleds ur landet**, så en ny faktura från dem får **Inköp varor från EU 25 %**. Fakturerar samma leverantör en tjänst väljer du **Inköp tjänster från EU 25 %** på just den fakturan.

### Leveransdagar

Vissa leverantörer levererar bara vissa veckodagar, eller skickar varor bara vissa dagar. Det anger du på leverantörskortets flik **Villkor & frakt**, och gawd använder det för att föreslå datum och varna när ett datum inte passar. Förslagen och varningarna är bara stöd — de spärrar aldrig något, och du kan alltid skriva ett eget datum.

Fälten på fliken **Villkor & frakt**:

- **Leveransdagar** — kryssrutorna **Mån**, **Tis**, **Ons**, **Tor**, **Fre**, **Lör** och **Sön**. Hjälptexten säger "Lämna tomt om alla dagar fungerar." Ingen dag vald betyder att leverantören saknar fasta dagar — alla arbetsdagar fungerar, och inga förslag eller varningar görs.
- **Dagarna avser** — väljer vad veckodagarna betyder: **Systemets förval (…)** (förvalets namn står inom parentes) eller ett av lägena **Ankomst till oss** respektive **Avsändning från leverantören**.
- **Transportdagar** — hur många arbetsdagar transporten tar. Tomt betyder systemets förval; platshållaren visar förvalet, till exempel *Förval: 0*.

Spara med **Spara**. Förvalet för läge och transportdagar sätts för alla leverantörer under [System → Inställningar → Leveransdagar](/hjalp/system#leveransdagar); en leverantör kan avvika. Veckodagarna har inget förval.

**Så räknas datumen:**

- **Ledtid och transportdagar räknas i arbetsdagar** — måndag–fredag utom helgdagar i [helgdagsregistret](/hjalp/personal-tid#helgdagar). En helgdag med eget dagschema (en kortdag) räknas som arbetsdag. Ett förslag räknas aldrig från en lördag eller söndag: en beräkning "från i dag" startar på nästa arbetsdag.
- Läget **Ankomst till oss**: veckodagarna är de dagar varorna kan komma fram till oss. Förslaget är den första sådan dag som ligger efter leverantörens ledtid och transportdagar.
- Läget **Avsändning från leverantören**: veckodagarna är de dagar leverantören skickar. Ankomsten är avsändningsdagen plus transportdagarna.
- **Ledtiden** är leverantörskatalogens **Ledtid (dagar)** på artikelkortets Inköp-flik (se [Artiklar](/hjalp/artiklar#inkop)) — arbetsdagar tills leverantören kan skicka. Ledtid och transportdagar adderas.

> **Exempel:** Exempel Stålhandel AB har **Leveransdagar** **Mån** och **Tor** i läget **Ankomst till oss** och inga transportdagar. Plåten har **Ledtid (dagar)** 3 hos dem. En inköpsorder som görs måndag 9 november får förslaget torsdag 12 november, eftersom tre arbetsdagar räcker precis till torsdagen. Med ledtid 4 landar beräkningen på fredagen, och förslaget blir nästa leveransdag, måndag 16 november.

> **Exempel:** Exempel Fästelement AB skickar måndagar och torsdagar och har 2 **Transportdagar**, i läget **Avsändning från leverantören**. Det som skickas torsdag 12 november kommer fram måndag 16 november, och det som skickas måndag 16 november kommer onsdag 18 november. Ett önskat datum tisdag 17 november passar inte, och gawd varnar.

**Var du ser det:**

- **Ny inköpsorder:** väljer du en leverantör med leveransdagar fylls **Önskat leveransdatum (valfritt)** i med den tidigast möjliga ankomstdagen från i dag. Ändrar du datumet själv rör förslaget det inte mer. Under fältet står leverantörens dagar, till exempel "Levereras till oss mån, tor" eller "Leverantören skickar mån, tor · 2 transportdagar".
- **Inköpsorderkortet:** samma sammanfattning visas under huvudets datum. I **Lägg till rad** och på raden **+ Ny rad** föreslås tidigaste ankomst när artikeln väljs, med artikelns ledtid i leverantörskatalogen (plus leverantörens dagar och transportdagar). Förslaget fylls i radens **Önskat leveransdatum** bara om det är senare än orderns datum eller ordern saknar datum — annars följer raden ordern.
- **Varningar** visas under datumfälten på ny inköpsorder och på inköpsorderkortets huvud och rader, bara när leverantören har leveransdagar. I ankomstläget: "Leverantören levererar inte till oss på onsdagar." (på en helgdag: "Leverantören levererar inte till oss på helgdagar."). I avsändningsläget: "Datumet passar inte leverantörens avsändningsdagar (mån, tor + 2 transportdagar)."
- **Skapa ordrar** i [Inköpsförslag](#inkopsforslag) sätter inköpsordrarnas datum efter leverantörens dagar, se [Önskat leveransdatum](#onskat-leveransdatum).

En **förfrågan** får varken förslag eller varning. Leverantörsimporten läser inte fälten — de sätts på kortet.

## Importera alla leverantörsfiler

Leverantörsexporten från ett annat system består av flera filer. Släpp alla på en gång under **System → Importera och exportera**; knappen **Importera** i leverantörsregistret öppnar samma sida. Stegen **Filer**, **Kontrollera** och **Resultat** beskrivs i [Importera och exportera](/hjalp/importera).

Så känns leverantörsfilerna igen:

- Villkor, Övrigt och Postadress (eller en äldre exports Lista-fil) som **Leverantörer**.
- Referenser som **Leverantörskontakter**.
- Leveransadress som **Leverantörernas adresser**. En mall eller egen fil med bara leverantörsnumret och adresskolumner med rubrikerna **Adressrad 1** eller **Stad** räknas också dit, även när **Adressnamn** är borttagen. Leverantörsmallens egna rubriker är **Adress** och **Postort**.
- En fil med leverantörsnummer och bankgiro, plusgiro, kontonummer eller IBAN som **Betaluppgifter**, se [Importera betaluppgifter](#importera-betaluppgifter).
- Besöksadress känns inte igen, eftersom gawd inte har någon besöksadress. Ta bort den ur listan.

Filerna läses in i rätt ordning hur de än släpps: leverantörerna först (Villkor och Övrigt före Postadress, så att det juridiska namnet står kvar), sedan kontakterna, leveransadresserna och sist betaluppgifterna.

> **Exempel:** Exporten från det tidigare affärssystemet är sex filer: Villkor, Övrigt, Postadress, Referenser, Leveransadress och Besöksadress. Du släpper alla sex. Besöksadress känns inte igen, så du tar bort den. De andra fem läses in i tur och ordning när du klickar **Importera 5 filer**.

## Importera leverantörer

Leverantörer, kontaktpersoner, leveransadresser och betaluppgifter är fyra filtyper: **Leverantörer**, **Leverantörskontakter**, **Leverantörernas adresser** och **Betaluppgifter**. De läses in under **System → Importera och exportera**, se [Importera och exportera](/hjalp/importera). Mallarnas kolumner förklaras i [Importmallar](/hjalp/importmallar#leverantorer) (kontakter: [Leverantörskontakter](/hjalp/importmallar#leverantorskontakter), leveransadresser: [Leverantörernas leveransadresser](/hjalp/importmallar#leverantorernas-leveransadresser)).

### Ordningen mellan exportfilerna

Släpper du filerna på en gång läses de in i den här ordningen av sig själva. Tar du dem en i taget ska du hålla samma ordning.

1. **Villkor** — skapar leverantörerna med kortnamn, betalningsvillkor, leveransvillkor och leveranssätt. Matchningen sker på leverantörsnummer; finns leverantören redan uppdateras den i stället.
2. **Övrigt** — organisationsnummer, VAT-nummer och vårt kundnummer hos leverantören. Liksom Villkor mappar filen det korta "Namn" och måste därför köras före Postadress.
3. **Postadress** — ersätter kortnamnet med det juridiska namnet ("Postadress – Namn") och fyller i adress och land.

Att tänka på:

- En äldre export har en enda **Lista**-fil i stället för Villkor och Övrigt. Den körs först på samma sätt.
- Kryssa inte i **Hoppa över rader som redan finns**. Då skrivs Övrigt- och Postadress-filernas fält aldrig in.
- Körs Villkor, Övrigt eller Lista i stället *efter* Postadress skriver kortnamnet över det juridiska namnet. Öppna då **Ändra kolumner** och sätt kolumnen "Namn" till **Importera inte**.
- Kontakter och leveransadresser kräver att leverantörerna finns, eller finns med i samma import.
- Exportens Besöksadress-fil har ingen motsvarighet i gawd och hoppas över. Någon fakturaadress finns inte på leverantörer.

> **Exempel:** I Villkor-filen heter leverantör 1015 bara *STÅLH*, och i Postadress-filen *Exempel Stålhandel AB*. Kör du Villkor, Övrigt och Postadress i den ordningen får leverantören det juridiska namnet. Ska du köra Villkor igen efteråt sätter du "Namn" till **Importera inte**, annars blir namnet *STÅLH* igen.

### Leverantörsfilen

Kolumner som känns igen automatiskt (exportfilens egna rubriker inom citattecken) och fältet de mappas mot:

- **Villkor-filen**: "Leverantör" → Leverantörsnummer, "Namn" → Namn (kortnamnet — ersätts av det juridiska namnet från Postadress), "Betalningsvillkor", "Leveransvillkor", "Leveranssätt" → Leveranssätt/speditör. Svarstid, Emballagevillkor, Betalningsplan och Rabatt saknar motsvarighet och lämnas omappade.
- **Övrigt-filen** (och en äldre exports **Lista**-fil): "Leverantör" → Leverantörsnummer, "Namn" → Namn (kortnamnet), "Organisationsnummer", "Momsreg.nr" → VAT-nummer, "Vårt kundnr" → Vårt kundnummer. Övriga kolumner (Leverantörsroll, Prioritet, Leverantörsgrupp, Webbsida, XML-valen m.fl.) saknar motsvarighet och lämnas omappade.
- **Postadress-filen**:
  - "Leverantör" → Leverantörsnummer och "Postadress – Namn" → Namn.
  - "Postadress – Adressrad 1/2/3" → Adress/Adressrad 2/Adressrad 3. De slås ihop till en adress med radbrytning; Adressrad 4 saknar motsvarighet.
  - "Postadress – Postnummer" → Postnummer och "Postadress – Stad" → Postort.
  - "Postadress – Land" och "Land" → Land (landskod med två bokstäver; tom cell ger **SE** på en ny leverantör).
  - Den kortare kolumnen "Namn" mappas automatiskt bara i Villkor-, Övrigt- och Lista-filerna. I Postadress- och övriga filer lämnas den omappad, så att det juridiska namnet aldrig skrivs över av misstag.

Övriga mappningsbara fält: Kontaktperson, E-post, E-post för inköpsorder, Telefon, Land, Valuta, Frakt på vårt konto (Ja/Nej), Betalningsvillkor, Leveransvillkor, Leveranssätt/speditör och Kundnummer hos speditör. De fyra sista fylls i på leverantörskortets flik **Villkor & frakt** och känns igen från rubriker som "Betalningsvillkor", "Leveransvillkor", "Leveranssätt"/"Speditör" och "Kundnummer hos speditör" (Villkor-filen eller en egen CSV).

**Leverantörsnummer** är obligatoriskt (märkt *). Namn behövs bara för nya leverantörer — kolumnen kan lämnas omappad, och cellen får vara tom vid uppdatering.

Regler att känna till:

- **Allt eller inget.** Har en rad fel läses ingenting ur filen in. Varningar stoppar aldrig importen.
- **Tomma celler skriver aldrig över.** Vid uppdatering lämnas fält med tom cell orörda; vid ny leverantör lämnas de tomma.
- **Valuta** versaliseras automatiskt ("eur" blir "EUR") och måste vara en kod på tre bokstäver — annars stoppas raden med felet "Ogiltig valutakod '…' — ange 3 bokstäver, t.ex. SEK". Tom valutakolumn ger **SEK** för nya leverantörer och rör inte befintliga.
- **Ogiltig e-postadress stoppar inte raden.** Adressen hoppas över med varningen "Ogiltig e-postadress '…' — fältet lämnades tomt", och fältet behåller sitt tidigare värde vid uppdatering.
- **Vårt kundnummer** fyller i vårt kundnummer hos leverantören på leverantörskortets flik **Allmänt** — det skrivs ut som "Vårt kundnummer hos er" på förfrågan och inköpsorder.
- Samma leverantörsnummer två gånger i filen ger fel på den andra raden.
- Numeriska leverantörsnummer räknar upp leverantörernas nummerserie, så nästa **+ Ny leverantör** får ett nummer ovanför det högsta importerade. Serien sänks aldrig, och leverantörsnummer med bokstäver importeras som de är utan att röra serien (se [Nummerserier](/hjalp/system#nummerserier)). Nollutfyllda nummer ("0001") behålls som de är.
- **Betalningsvillkor, Leveransvillkor och Leveranssätt skapas automatiskt** i respektive register om värdet i filen inte redan finns där (namn- eller kodmatchning, skiftlägesokänsligt). Kontrollen räknar upp dem efter **Skapas samtidigt**. Ett betalningsvillkor av typen "30 dagar netto" får koden **30**, vilket styr förfallodatumberäkningen (se [Leverantörsreskontra](#leverantorsreskontra)); övriga skapade poster får koden av namnet versaliserat.

> **Exempel:** Filen har leverantörsnummer 1001–1250 och betalningsvillkoret "30 dagar netto", som inte finns i registret. Villkoret står efter **Skapas samtidigt** i kontrollen och får koden **30**, som styr förfallodatumet. Efter importen får nästa **+ Ny leverantör** ett nummer över 1250.

Kolumnen **Aktiv** (Ja/Nej) gör en leverantör aktiv eller inaktiv. Tom cell lämnar leverantören som den är, och en ny leverantör utan värde blir aktiv. En inaktiv leverantör går inte att välja på nya förfrågningar och inköpsordrar.

### Kontaktfilen

Läser exportens **Referenser**-fil. Mappningsbara fält (filens rubrik inom citattecken där den skiljer sig från fältnamnet): Leverantörsnummer ("Leverantör"), Namn ("Referens – Namn"), Förvald, Telefon, Mobiltelefon, E-post, Anmärkning och Faxnummer. Faxnumret läggs till i Anmärkning som "Fax …", eftersom kontakter saknar ett eget faxfält. Leverantörsnummer och Namn är obligatoriska.

- Leverantören måste finnas i registret, eller finnas med i en leverantörsfil i samma import. Annars blir raden ett fel.
- En kontakt som redan finns hos leverantören (samma namn, skiftlägesokänsligt) hoppas över — kontakter uppdateras aldrig via import, bara skapas.
- Förekommer samma namn två gånger på samma leverantör i filen hoppas den senare raden över ("Kontakten förekommer flera gånger i filen"). Den första raden vinner, även om raderna skiljer sig i telefon, e-post eller anmärkning.
- Bara en kontakt per leverantör kan vara **Förvald**. Har leverantören redan en huvudkontakt (eller har en tidigare rad i filen redan satt en) blir raden en varning i stället, och kontakten skapas som vanlig kontakt.

> **Exempel:** Referenser-filen har två rader för kontakten Eva hos leverantör 1015, den andra med ett nytt mobilnummer. Den första raden skapar kontakten, och den andra hoppas över med "Kontakten förekommer flera gånger i filen". Det nya numret skriver du själv in på leverantörskortet.

### Leveransadressfilen

Läser exportens **Leveransadress**-fil. Filens rubriker "Leveransadress – …" känns igen automatiskt. Mappningsbara fält:

- Leverantörsnummer ("Leverantör")
- Namn ("Leveransadress – Namn") — etiketten på adressen; saknas den blir den "Leveransadress"
- Adressrad 1–3, som slås ihop som i leverantörsfilen
- Postnummer och Stad.

Leverantörsexporten saknar egna kolumner för postnummer och stad — de ligger i regel på Adressrad 3 och följer med i den sammanslagna adressen. "Leveransadress – Land" mappas inte.

- Leverantören måste finnas i registret, eller finnas med i en leverantörsfil i samma import.
- En rad utan adress hoppas över (exporten skriver en rad per leverantör även när ingen leveransadress är registrerad), liksom en adress som är identisk med leverantörens egen adress. Saknar raden postnummer och stad jämförs bara adressraderna — så en rad som bara upprepar leverantörens postadress skapar ingen extra leveransadress.
- En adress som redan finns registrerad på leverantören hoppas också över.
- Kryssrutan **Sätt som förvald leveransadress** gör att en leverantör som ännu saknar en förvald adress får sin första importerade adress som förvald — aldrig en till om leverantören redan har en förvald sedan tidigare.

## Importera betaluppgifter

Filtypen **Betaluppgifter** fyller i hur leverantörerna får betalt: bankgiro, plusgiro, kontonummer, IBAN och uppgifterna för utlandsbetalningar. De ligger i en egen fil, eftersom varje leverantör ska godkännas innan något sparas.

1. Exportera **Betaluppgifter** under **System → Importera och exportera → Mallar och export**. Filen har en rad per leverantör, även för dem som saknar uppgifter.
2. Fyll i det som saknas. **Leverantörsnummer** och till exempel **Bankgiro** räcker.
3. Släpp filen under **Importera** och klicka **Kontrollera**.
4. Kryssa i de leverantörer vars uppgifter stämmer. De nya uppgifterna står bredvid de gamla.
5. Klicka **Importera**. Bara de ikryssade sparas. Resten står som *Inte godkänd* i resultatet.

Leverantörerna visas i två grupper:

- **Ändras** — leverantörer som redan har uppgifter. Kryssa dem en i taget.
- **Saknar uppgifter i dag** — här finns **Godkänn alla**.

> **Falska besked om bytt konto är ett vanligt bedrägeri.** Ring leverantören på ett nummer du redan har innan du godkänner ett nytt bankgiro eller kontonummer. Ring inte numret i brevet eller mejlet som kom med det nya kontot.

Regler att känna till:

- Leverantören måste finnas, eller finnas med i en leverantörsfil i samma import. Den här filen skapar inga leverantörer.
- En tom cell lämnar fältet orört. Filen kan inte tömma ett fält; det görs på leverantörskortet.
- Har leverantören inget **Betalningssätt** och raden har ett enda konto, väljs betalningssättet efter kontot.
- Kontrollsiffrorna i bankgiro, plusgiro och IBAN prövas, som på leverantörskortet.
- Kolumnen **Namn** läses bara som kontroll. Heter leverantören något annat i gawd får raden en varning.
- Ändras en leverantörs betaluppgifter på kortet efter att du har kontrollerat filen, sparas inte den raden. Läs in filen en gång till och godkänn den nya ändringen.
- Varje ändring står i [händelseloggen](/hjalp/system#handelselogg) som **Betaluppgifter ändrade**. Importloggen visar bara de sista siffrorna i kontonumren.

> **Exempel:** Du har fått en lista med bankgironummer till tolv leverantörer. Elva saknar uppgifter i dag, så du går igenom dem och klickar **Godkänn alla**. Den tolfte, Exempel Stålhandel AB, står under **Ändras** med ett annat bankgiro än i dag. Du ringer dem, får veta att de inte har bytt och lämnar raden utan kryss. Elva leverantörer sparas och stålhandeln behåller sitt gamla bankgiro.

## Importera inköpspriser

Filtypen **Inköpspriser** läser in artiklarnas leverantörskatalog (fliken **Inköp** på artikelkortet, se [Artiklar](/hjalp/artiklar#inkop)) från exporten **Prislista Inköp**. Filen läses in under **System → Importera och exportera**, se [Importera och exportera](/hjalp/importera). Mallens kolumner förklaras i [Importmallar](/hjalp/importmallar#inkopspriser).

Två exportfiler känns igen:

- **Prislista-Inköp (Lista)** — en rad per artikel och leverantör med rubrikerna **Förvald**, **Leverantör** (leverantörsnumret), **Lev. art.nr**, **Pris** och **Rabatt**, som alla känns igen automatiskt. **Förvald** = Ja gör leverantören till artikelns **huvudleverantör**.
- **Prislista-Inköp (stafflat)** — samma rader men en rad per **staffelsteg**: kolumnen **Gränsvärde antal** och en andra **Pris**-kolumn (under **Ändra kolumner** heter den **Pris (2)** och läses som **Staffel: pris**). Grundpriset upprepas på varje rad. Filen saknar Förvald, så huvudleverantören lämnas orörd när den läses in.

Kolumner:

- Obligatoriska: **Artikelnummer** och **Leverantörsnummer**.
- Valfria: **Leverantörens artikelnummer**, **Pris**, **Rabatt (%)**, **Huvudleverantör (Förvald)**, **Ledtid (dagar)**, **Staffel: från antal (Gränsvärde)** och **Staffel: pris**.
- Ledtiden (hela dagar, 0 tömmer) är leverantörens ledtid på katalograden. Exporten saknar kolumnen, men mallen och egna filer kan ha den. En köpt artikels ledtid kan också komma från artikelimportens Planering-fil.
- Namn, Ställpris och Prisdatum importeras inte.

Regler att känna till:

- Artikeln och leverantören måste finnas, eller finnas med i samma import (leverantören matchas på **leverantörsnummer**, se [Importera leverantörer](#importera-leverantorer)).
- **Rabatten räknas in i priset.** Filens Pris är bruttopriset och Rabatt en procentsats på det. Katalogen har inget rabattfält, så importen sparar nettopriset Pris × (1 − Rabatt/100) — för grundpriset och varje staffelsteg — och varnar på raden att rabatten bakats in. Tomt Pris ger en katalograd utan pris.
- **Staffeln ersätts som helhet** per artikel och leverantör när kolumnen Gränsvärde är mappad — den stafflade filen är en fullständig lista, så en leverantör utan staffelrader i filen får sin staffel rensad. Läser du den vanliga listan (utan Gränsvärde) rörs stegen inte alls. Ett gränsvärde på 1 eller lägre ignoreras med en varning (antal 1 är grundpriset), och ett gränsvärde utan pris eller samma gränsvärde två gånger är ett fel.
- **Huvudleverantör**: när kolumnen Förvald är mappad blir raden med Ja huvudleverantör och en tidigare huvudleverantör avmarkeras. Nej eller en tom cell tar bort markeringen från en befintlig katalograd. Två Ja på samma artikel i filen är ett fel.
- **Valuta**: en ny katalograd får leverantörens valuta (som när raden läggs upp på artikelkortet), och priset tolkas i den. En befintlig katalograd behåller sin valuta.
- En leverantör som redan finns i artikelns katalog uppdateras (pris, artikelnummer, huvudleverantör och staffel). Med **Hoppa över rader som redan finns** lämnas hela katalograden orörd, staffel inräknad. Se [Hoppa över befintliga rader](/hjalp/artiklar#hoppa-over-befintliga-rader).

> **Exempel:** Plåten 1012 står i Prislista-Inköp (Lista) med **Pris** 120 och **Rabatt** 10 hos Exempel Stålhandel AB. Katalograden får priset 108 kr, och kontrollen varnar på raden att rabatten är inräknad. Läser du sedan den stafflade filen, där plåten har stegen från 50 och 100 st, ersätts stålhandelns staffel för plåten med just de två stegen.

## Inköpsförslag

**Inköp → Inköpsförslag** visar vad som behöver köpas och när — köpta artiklar och lego-operationer på tillverkningsordrar — och skapar inköpsordrarna och legoförfrågningarna.

Förslagen räknas med samma beräkning som [Tillverkningsförslag](/hjalp/tillverkning#tillverkningsforslag), och reglerna står där:

- vad som räknas som behov och inkommande
- [beställningspunkt och säkerhetslager](/hjalp/tillverkning#bestallningspunkt-sakerhetslager-orderkvantitet-och-avrundning)
- [prognos](/hjalp/tillverkning#prognos-som-behov)
- [tidsfasade förslag](/hjalp/tillverkning#tidsfasade-forslag) med senaste datum att beställa
- hur du väljer rader och ändrar antal ([Orderförslag och Skapa ordrar](/hjalp/tillverkning#orderforslag-och-skapa-ordrar)).

Inköpsförslag kräver rättigheten **Inköp** eller **Tillverkning**. Den som planerar produktionen kan alltså lägga materialbeställningarna. De skapas som **Utkast** som inköp sedan granskar och skickar. Att öppna, ändra och skicka inköpsordrarna kräver **Inköp**; utan den visas ordernumren i **Skapade ordrar** som vanlig text.

**Väntande tillverkningsförslag.** Står det till exempel *3 tillverkningsförslag är inte skapade än. Materialet till dem finns redan med här — skapa tillverkningsordrarna först.* ovanför listan, finns det förslag i Tillverkningsförslag som ännu inte blivit tillverkningsordrar. Materialet till dem är redan med här som härlett behov, men behovet blir skarpt först när tillverkningsordern finns. Länken **Öppna Tillverkningsförslag** tar dig dit.

### Köp och lego

Filtret **Köp och lego** / **Köp** / **Lego** i verktygsraden begränsar listan till antingen köpta artiklar eller [lego-rader](#lego-rader) (operationsbehov). Det är praktiskt eftersom lego-raderna alltid sorteras sist i listan.

### Skapa inköpsordrar

Markera raderna och klicka **Skapa ordrar**. Köpförslagen grupperas till **en inköpsorder per huvudleverantör**, i status **Utkast**:

- **Önskat leveransdatum** sätts efter behovet och leverantörens [leveransdagar](#leveransdagar), ledtid och transportdagar (se [Önskat leveransdatum](#onskat-leveransdatum)).
- **À-priset** kommer från leverantörskatalogen. Har huvudleverantören staffelsteg används steget för förslagets antal, annars grundpriset (se [Artiklar](/hjalp/artiklar#inkop)). Listan i sig visar bara grundpriset, så orderradens à-pris kan vara lägre än det som stod i listan.
- En rad utan huvudleverantör kan inte väljas (**Saknar huvudleverantör**). Lägg upp leverantören på artikelkortets Inköp-flik först.

Granska och skicka ordern från inköpsorderkortet som vanligt.

**Inköpens datum följer leverantören.**

- **Önskat leveransdatum** blir den senaste möjliga ankomsten **före** behovsdagen enligt leverantörens leveransdagar, men aldrig tidigare än den tidigast möjliga ankomsten med leverantörens ledtid (leverantörskatalogens **Ledtid (dagar)**) och transportdagar.
- Utan leveransdagar, ledtid och transportdagar blir det arbetsdagen före behovet.
- Hamnar leveransen efter behovet skapas ordern ändå, och en varning listas i resultatet efter **Skapa ordrar**, till exempel "IO-1042 · ART-1: Leveransen (2026-11-02) hinner inte före behovet (2026-10-21)".
- Kundorderns behov räknas här på avsändningsdagen, se [Leveransdagar](/hjalp/forsaljning#leveransdagar).

> **Exempel:** Plåten 1012 behövs torsdag 19 november och diskhoarna fredag 20 november. Båda har Exempel Stålhandel AB som huvudleverantör, och stålhandeln levererar till er måndagar och torsdagar. **Skapa ordrar** ger en inköpsorder i **Utkast** där plåten ska komma måndag 16 november, den senaste leveransdagen före behovsdagen, och diskhoarna torsdag 19 november — förutsatt att ledtiden hinner.

Kortet **Skapade ordrar** listar de nya inköpsordrarna:

- Varje rad har **Ladda ner PDF**, **Skriv ut** och **Maila**. **Maila** öppnar samma e-postdialog som inköpsorderkortet, med leverantörens e-postadress förifylld (leverantörens **E-post för inköpsorder**, annars huvudkontakten, annars leverantörens egen adress — som på kortet). En skickad order märks **Skickad**.
- Ordrarna skapas som **Utkast** och blir **Skickad** när de mejlas. **Bekräfta** inköpsordern på kortet när leverantörens ordererkännande har kommit; kortet visar samma påminnelse.
- Skapades fler än en inköpsorder ger raden **Alla inköpsorder (n st)** ett dokument med alla.

### Lego-rader

**Lego-rader** är märkta **Lego**, med tillverkningsorderns nummer och operation under artikeln. De är operationsbehov, inte artikelbehov:

- Varje ofärdig lego-operation på en tillverkningsorder som är Frisläppt eller Pågår föreslås med **orderantal minus redan beställt** (summan på ej makulerade inköpsorderrader mot operationen), utan kvittning mot lagersaldo.
- Förslagen grupperas till en inköpsorder i status **Utkast** per leverantör, med operationens styckpris som à-pris och ställpriset (ställpris + transportkostnad) på raden.
- Operationens priser är i kronor. Har leverantören en annan valuta räknas de om till den med inköpsorderns kurs.
- En operation utan leverantör kan inte väljas (**Saknar leverantör**) — sätt leverantören på operationen i beredningen.
- Planerade tillverkningsordrar ger inga lego-rader, eftersom operationerna snapshotas först vid frisläpp.

Samma inköpsorder kan skapas från TO-kortet, se [Legoinköp på TO-kortet](/hjalp/tillverkning#legoinkop-pa-to-kortet).

**Lego-radernas datum räknas bakåt från tillverkningsorderns Planerat färdigdatum**, eftersom en lego-operation aldrig planeras på egen kapacitet.

- Operationen måste vara **tillbaka** från leverantören arbetsdagen innan operationerna efter den behöver börja för att bli klara till färdigdatumet. Deras tid räknas utan kapacitetshänsyn (minst en dag per operation, som i ledtiden), med systeminställningen **Kötid mellan operationer (dagar)** före var och en av dem. Är lego-operationen sist är det färdigdatumet.
- **Behovsdatumet** är när varorna måste vara **hos** leverantören: legoresursens **Ledtid (dagar)** + **Kötid (dagar)** före det.
- **Senaste datum** är legoresursens **Ledtid beställning (dagar)** före behovsdatumet.
- Utan färdigdatum räknas behovsdatumet från tillverkningsorderns start.

> **Exempel:** Färdigdatumet är fredag 4 december, och lego-operationen är sist. Legoresursen har ledtid 15 + kötid 2 dagar och ledtid beställning 5 dagar. Operationen ska då vara tillbaka 4 december, godset ska vara hos leverantören 11 november, och du ska beställa senast 4 november.

**Lego-inköpsorderns Önskat leveransdatum** blir dagen operationen måste vara tillbaka, men aldrig tidigare än den tidigaste möjliga återkomsten om ordern läggs idag (idag + ledtid beställning + ledtid + kötid, i arbetsdagar).

- Hinner den inte före behovet skapas ordern ändå, och en varning listas i resultatet, till exempel "IO-1042 · ART-1: Leveransen (2026-12-09) hinner inte före behovet (2026-12-04)".
- Leverantörens fasta leveransdagar och transportdagar läses inte för lego.
- Har ordern flera lego-rader får ordern det tidigaste datumet, och en rad med senare datum får sitt eget.

### Skapa förfrågan för lego

Bredvid **Skapa ordrar** finns knappen **Skapa förfrågan**. Den agerar bara på de markerade **lego-raderna**; övriga markerade rader lämnas orörda, och knappen är inaktiv utan någon markerad lego-rad.

Knappen öppnar en dialog med de valda operationerna listade och en lista med leverantörer att kryssa i, förvalda med operationernas egna leverantörer. Till skillnad från **Skapa ordrar**, som alltid bokar mot operationens huvudleverantör, blir det här en förfrågan **per ikryssad leverantör** — praktiskt för att jämföra pris mellan flera legoleverantörer. Två förslag för samma artikel hamnar som två rader på leverantörens förfrågan.

En förfrågan är inget beställt. Raden ligger kvar i listan efteråt, nu med hänvisningen **Förfrågan FO-1024 (Skickad)** under sig (statusen ändras när förfrågan skickas eller besvaras).

- Flera förfrågningar står på samma rad: **Förfrågningar FO-1024 (Skickad), FO-1025 (Utkast)**.
- Fler än tre visar de tre första och **+ 2 till**, som visar resten.

Se [Legorader på förfrågan](#legorader-pa-forfragan) för hur raden drivs vidare.

Resultatet visas i kortet **Skapade förfrågningar**, med en rad per skapad förfrågan (FO-nummer, leverantör och antal rader), knapparna för att ladda ner/skriva ut PDF:en och **Maila** — precis som **Skapade ordrar**. Förfrågningarna skapas som **Utkast**, och att mejla en sätter den till **Skickad**.

> **Exempel:** TO-1042 har lego-operationen Op 30 Pulverlackering, och du vill jämföra två lackerare. Du markerar lego-raden, klickar **Skapa förfrågan** och kryssar i både Exempel Ytbehandling AB och Exempel Lack AB. Två förfrågningar skapas, och när du har mejlat den ena står det **Förfrågningar FO-1024 (Skickad), FO-1025 (Utkast)** under raden.

## Förfrågningar (prisförfrågan)

**Inköp → Förfrågningar** är rutinen för att begära pris från en leverantör innan beställning. Varje förfrågan får ett eget nummer i FO-serien.

### Skapa och driva en förfrågan

1. **Skapa.** Klicka **+ Ny förfrågan** (från listan eller leverantörskortet) och välj leverantör. Fyll eventuellt i **Önskat leveransdatum** — det skrivs ut på förfrågans PDF så att leverantören ser när vi behöver varorna — och en anteckning. Lägg rader med artikel, antal och enhet. **Á-priset är valfritt** och lämnas normalt tomt.
2. **Skicka** förfrågan till leverantören. **Skicka via e-post** under rubriken **E-post** mejlar förfrågan som PDF-bilaga och sätter status **Skickad** automatiskt (se [Skicka dokument via e-post](#skicka-dokument-via-e-post)). Skickas den utanför systemet klickar du i stället **Skicka förfrågan** i knappraden överst på förfrågningskortet.
3. **När svaret kommit:** klicka **Markera besvarad** och fyll i priserna på raderna med **Ändra** (status **Besvarad**). Rader kan läggas till, ändras och tas bort ända tills förfrågan beställs.
4. **Beställ:** klicka **Gör till inköpsorder**. En ny inköpsorder skapas med raderna kopierade (rader utan pris får 0), och förfrågan får status **Beställd** och länkas till ordern. Du hamnar direkt på inköpsordern.
5. **Avbryt förfrågan** kan göras när som helst före beställning (status **Avbruten**) och frågar först.

Kortet visar förfrågans steg **Utkast**, **Skickad**, **Besvarad** och **Beställd**, och e-posten och PDF:en ligger på fliken **Dokument**. Fliken **Förhandsvisning** visar PDF:en innan du skickar den, se [Skicka dokument via e-post](#skicka-dokument-via-e-post).

**Huvudet:**

- Förfrågan får automatiskt leverantörens **Leveransvillkor**, **Betalningsvillkor** och **Speditör**. De står i huvudet på förfrågningskortet och ändras direkt där (**Spara**, **Ångra ändringar** eller **Ctrl+S**, som på inköpsordern) tills förfrågan är beställd eller avbruten. De skrivs ut på PDF:en när de är satta.
- I huvudet finns också **Frakt på vårt konto**, som fungerar som på inköpsordern (se [Önskat leveransdatum](#onskat-leveransdatum)) och följer med när förfrågan görs till order. Kryssrutan är ifylld från början när leverantören har förvalet **Frakt på vårt konto** (se [Leverantörens förval på nya dokument](#leverantorens-forval-pa-nya-dokument)).

**Raderna:**

- Enhetsvalet fungerar som på inköpsorderrader: det förifylls med artikelns inköpsenhet, och ett byte räknar om antal/pris. Enheten följer med när förfrågan görs till inköpsorder.
- Rader läggs till direkt i radlistan med raden **+ Ny rad** (artikel, antal, enhet och ett valfritt á-pris; **Enter** lägger till). En rad för en legooperation läggs till med ikonen **Fler fält…**, som öppnar dialogen **Lägg till rad**.
- Medan en rad står öppen i **Ändra** är raden **+ Ny rad** och knapparna i knappraden (**Skicka förfrågan**, **Markera besvarad**, **Gör till inköpsorder**, **Avbryt förfrågan**) spärrade. Spara eller avbryt raden först — annars hade förfrågan skickats eller blivit order med det sparade antalet.
- När raden sparas skickas bara det du ändrat: ett orört antal, en orörd enhet och ett orört á-pris skickas inte med.

Radlistan visar **Belopp** per rad (antal × á-pris) och summerar längst ned. Så länge någon rad saknar pris heter summan **Summa besvarade** och räknar bara de prissatta raderna. När alla rader har pris heter den **Summa**.

**Leverantör i annan valuta.** Är leverantörens valuta en annan än SEK får ordern som **Gör till inköpsorder** skapar dagens kurs (se [växelkursen](#inkopsorder)). Saknas kurs för dagen skapas ingen order och förfrågan står kvar — lägg in kursen under [Ekonomi & lön → Valutakurser](/hjalp/ekonomi#valutakurser) och försök igen.

En förfrågan kan bara göras till inköpsorder en gång: klickar två personer samtidigt får den andra beskedet att förfrågan redan är beställd.

> **Exempel:** Du skickar FO-1024 till Exempel Stålhandel AB med tre rader: 50 skivor plåt 1012, 20 diskhoar och 200 m tätningslist. Stålhandeln svarar med pris på plåten och diskhoarna men inte på listen. När du har klickat **Markera besvarad** och fyllt i de två priserna står **Summa besvarade** under raderna. **Gör till inköpsorder** skapar sedan IO-1031, där listen har à-pris 0 tills du fyller i det.

| Status | Betydelse |
|---|---|
| Utkast | Registrerad men inte skickad |
| Skickad | Skickad till leverantören |
| Besvarad | Leverantören har svarat; priser ifyllda |
| Beställd | Konverterad till inköpsorder (låst) |
| Avbruten | Avbruten (låst) |

### Legorader på förfrågan

En förfrågan kan ha samma artikel på flera rader, också två legooperationer på samma artikel. Dialogen **Lägg till rad** och **Ny förfrågan** visar då notisen *Artikeln finns redan på förfrågan — den läggs till som en egen rad.*

Precis som en inköpsorderrad (se [Lego-rader](#rader-och-statusflode) nedan) kan en förfrågansrad köpa en legooperation i stället för att vara en vanlig artikelrad. I dialogen **Lägg till rad** väljer fältet **Legooperation** vad raden gäller:

- **Ingen (vanlig rad)**
- en av artikelns lego-operationer kopplad till en tillverkningsorder, till exempel **TO-1024 · Op 20 · Ytbehandling**
- eller, när en pågående TO saknas, direkt beredningens operation för en ren prisförfrågan utan TO-koppling (**Op 20 · Ytbehandling (beredning)**).

**Ställpriset:**

- Valet fyller i **Ställpris** från operationen.
- Operationens ställpris är i kronor. Har leverantören en annan valuta lämnas fältet tomt, och sparas raden utan ställpris räknas operationens ställpris om till leverantörens valuta med dagens kurs (finns ingen kurs blir raden utan ställpris).
- Ställpriset visas som en egen kolumn i radlistan och redigeras, liksom antal/enhet/á-pris, med radens **Ändra**. Fältet finns bara på lego-rader.
- Radens belopp räknas som antal × á-pris + ställpris, precis som på inköpsordern.

**Referensen till operationen.** Under artikelnamnet i radlistan visas en dämpad referensrad med operationen raden gäller, till exempel **Lego för TO-1024 · Op 20 · Ytbehandling** för en rad kopplad till en tillverkningsorder. En TO-lös rad (kopplad direkt mot beredningen) visar en kortare referens utan ordernummer. Samma referens skrivs ut på förfrågans PDF tillsammans med:

- **Ställpris: …**
- **Nettovikt: … kg**, när operationens **Visa nettovikt på legoinköpet** är ikryssad och artikeln har en vikt
- **Ytbehandling: … · Färg: …**, när artikeln har värden i de fälten (se [Artiklar](/hjalp/artiklar#allmant)).

**Gör till inköpsorder** för en legorad:

- En legorad som är kopplad till en tillverkningsorder tar med operationskopplingen och ställpriset till inköpsorderraden, så att [Inleverans](#inleverans) avrapporterar operationen som vanligt.
- En **TO-lös** legorad (en ren prisförfrågan mot beredningen) blir i stället en helt vanlig inköpsorderrad med ställpriset kvar. Ingenting rapporteras mot någon operation vid inleveransen, och ordermejlet har ingen ritningskälla för raden (kryssa i **Bifoga ritningar** om ritningen ändå ska med).
- Har flera förfrågningar skickats till olika leverantörer för samma TO-operation (för att jämföra pris) är det bara den ena som ska göras till order. **Gör till inköpsorder** på båda ger två inköpsorderrader som var för sig avrapporterar operationen vid inleverans, och Inköpsförslag räknar då operationen som beställd två gånger.

> **Exempel:** Pulverlackeringen av stativen på TO-1042 har gått ut som FO-1024 till Exempel Ytbehandling AB och FO-1025 till Exempel Lack AB. Ytbehandlaren är billigast, så du gör FO-1024 till inköpsorder och avbryter FO-1025. Då beställs operationen bara en gång, och inleveransen av IO:n rapporterar den på TO-1042.

**Uppdatera beredningens legopris.** När en legorad har fått ett pris visas knappen **Uppdatera beredningens legopris** — från status **Besvarad**, och även efter **Beställd**.

- Den skriver radens styckpris, ställpris och förfrågans leverantör till artikelns beredningsoperation, efter bekräftelsen "Skriv styckpris, ställpris och leverantör till beredningens operation Op 20?".
- Uppdateringen sker aldrig automatiskt — det är alltid ett medvetet klick.
- Beredningens legopriser är i kronor. Har leverantören en annan valuta räknas priserna om med dagens kurs. Finns ingen kurs för dagen skrivs ingenting: felet *Ingen kurs för EUR … — ange kursen själv* ber dig lägga in kursen under [Ekonomi & lön → Valutakurser](/hjalp/ekonomi#valutakurser).

> **Exempel:** En lackerare i Tyskland svarar 10 EUR per styck. Med dagens kurs 11,50 skriver **Uppdatera beredningens legopris** 115 kr som styckpris på beredningens operation, tillsammans med ställpriset och lackeraren som leverantör.

## Inköpsorder

**Inköp → Inköpsorder** listar alla ordrar med sök och statusfilter.

- Du kan välja flera statusar samtidigt. Stängda, mottagna och avbrutna ordrar visas bara med **Visa avslutade**, se [Lista och kort](/hjalp/komma-igang#lista-och-kort).
- Statusfiltret har också **Sen**: ordrar som är utkast, skickade, bekräftade eller delvis mottagna där en rad med rest har ett ankomstdatum som har passerat (bekräftat leveransdatum före önskat). Det är samma urval som aviseringen [Försenade inköpsordrar](/hjalp/aviseringar). **Sen** är ingen egen status utan räknas fram när listan visas.
- På samma sätt visar **Kommer för sent för behovet** de öppna ordrar där någon rad kommer efter att det den täcker behövs, se [Till — vad raden täcker](#till-vad-raden-tacker).
- Filtret **Alla ordertyper** kan ställas på **Legoinköp** — ordrar med minst en [lego-rad](#rader-och-statusflode), alltså en rad som köper en operation på en tillverkningsorder — eller **Övriga inköp** (ordrar utan lego-rad). En order som blandar lego-rader och vanliga rader räknas som legoinköp.

Kolumnen **Bekräftad av leverantör** visar om leverantören har bekräftat ordern, se [Bekräftat leveransdatum](#bekraftat-leveransdatum). Kolumnen **Påmind** visar när leverantören senast fick en påminnelse och om vad, se [Påminn leverantören](#paminn-leverantoren).

Sökningen träffar ordernumret, leverantören, artiklarna på orderns rader (även orderns leverantörs eget artikelnummer för dem, som står på följesedeln) och [Leverantörens ordernummer](#leverantorens-ordernummer). Exporten till CSV följer filtret. Ikonknappen efter ordernumret öppnar en [Inköpsorderöversikt](/hjalp/komma-igang#orderoversikterna) i en flyttbar panel.

> **Exempel:** Det är måndag 16 november. IO-1024 är **Bekräftad** med leveransdatum fredag 13 november, och 40 av 100 skivor plåt har inte kommit. Med filtret **Sen** syns ordern i listan, och den står också i aviseringen Försenade inköpsordrar.

### Skapa

Klicka **+ Ny inköpsorder** i listan eller på leverantörskortet och fyll i:

- leverantör
- eventuellt **Önskat leveransdatum**, se [Önskat leveransdatum](#onskat-leveransdatum)
- **Växelkurs** — kronor per en enhet av leverantörens valuta. Valutan snapshotas från leverantören. För en leverantör i SEK är fältet låst till 1. För annan valuta visar det dagens kurs i grått, och lämnas det tomt används den.
- **Er referens** (leverantörens referens) och **Vår referens**
- **Frakt på vårt konto** och anteckning.

**Er referens** förifylls med leverantörens huvudkontakt och **Frakt på vårt konto** med leverantörens förval när leverantören väljs. Det du själv har skrivit eller kryssat i står kvar (se [Leverantörens förval på nya dokument](#leverantorens-forval-pa-nya-dokument)). Ordern får ett IO-nummer och skapas som **Utkast**.

Ordern får automatiskt leverantörens **Leveransvillkor**, **Betalningsvillkor** och **Speditör**. Skapas ordern från en förfrågan tas villkoren från förfrågan i stället. De skrivs ut på PDF:en när de är satta.

Inköpsorder skapas också från kundordern och tillverkningsordern med **Order på det som saknas** ([kundordern](/hjalp/forsaljning#order-pa-det-som-saknas), [tillverkningsordern](/hjalp/tillverkning#order-pa-det-som-saknas)):

- Raderna för orderns material och legooperationer läggs på leverantörens äldsta inköpsorder i **Utkast** (inköp och lego var för sig) eller på en ny.
- Raden får sitt eget **Önskat leveransdatum** när det skiljer sig från orderns.
- Orderns revision räknas upp när rader läggs på ett befintligt utkast.

En konfigurerbar mall i läget Variantartiklar (se [Artiklar](/hjalp/artiklar#varianter)) går inte att välja på inköpsorder- eller förfrågningsrader — artikelväljaren döljer den. Köp i stället en av dess varianter.

#### Växelkurs i annan valuta

Skickas ingen kurs med när ordern skapas hämtar gawd dagens kurs för leverantörens valuta — Riksbankens dagskurs eller en egen kurs från [Ekonomi & lön → Valutakurser](/hjalp/ekonomi#valutakurser), samma källa som leverantörsfakturans **Kurs**.

- En kurs du själv anger gäller alltid.
- Finns ingen kurs att hämta skapas ingen order: felet *Ingen kurs för EUR … — ange kursen själv* ber dig fylla i **Växelkurs**. Detsamma gäller **Gör till inköpsorder** från en förfrågan och **Skapa ordrar** i Inköpsförslag.
- En order i **SEK** har alltid kursen 1; en annan kurs avvisas.
- Kursen kan ändras under **Fler uppgifter** i orderhuvudet så länge ordern får ändras.

Kursen är viktig eftersom [inleveransen](#inleverans) värderar lagret till á-priset × orderns kurs — en EUR-order med kursen 1 lägger varorna i lager till en bråkdel av sin kostnad.

> **Exempel:** IO-1032 till Exempel Edelstahl GmbH gäller 20 diskhoar à 85 EUR, och dagens kurs är 11,20. Vid inleveransen värderas varje diskho till 952 kr. Med kursen 1 hade lagret fått diskhoarna för 85 kr styck.

#### Orderkortet

Överst på orderkortet står var du är — **Inköp › Inköpsorder › IO-…** — och knappraden med orderns åtgärder, huvudåtgärden sist. Under den står:

- ordernumret med status, och **Rev** och valuta till höger
- leverantörens namn som rubrik, klickbar till leverantörskortet
- orderns steg **Utkast**, **Skickad**, **Bekräftad**, **Delvis mottagen** och **Stängd**, med det aktuella markerat. En avbruten order visar bara sin status, och en äldre order som står i **Mottagen** visar också det steget.

Därunder ligger **orderhuvudet**. Du ändrar det direkt på kortet så länge ordern är i status Utkast, Skickad, Bekräftad eller Delvis mottagen:

- **Önskat leveransdatum**, **Bekräftat leveransdatum** och **Leverantörens ordernummer**
- **Er referens** och **Vår referens** — de skrivs ut på PDF:en när de är satta
- **Frakt på vårt konto**, de tre villkoren och **Anteckning**
- **Leveransadress**, som har en egen **Ändra** (se nedan)
- **Växelkurs** (bara när ordern inte är i SEK) och **Projekt**, som ligger under **Fler uppgifter**. **Fler uppgifter** är utfällt från början när något av dem är satt.

När du har ändrat något visas raden *Osparade ändringar i huvudet* med **Ångra ändringar** och **Spara** (eller **Ctrl+S**). Allt sparas i ett svep, och lämnar du sidan innan du sparat frågar gawd först. Valutan är låst till leverantörens valuta vid skapandet.

Under huvudet har kortet flikarna **Rader**, **Mottagning** (inleveranserna), **Avsändning** (bara när ordern har legorader eller avsändningar), **Förhandsvisning** (PDF:en som den ser ut när du skickar den), **Dokument** (e-post och PDF), **Avvikelser** och **Historik**. Fliken du väljer står i adressen, så en omladdning eller en länk visar samma flik.

Under **Fler uppgifter** i orderhuvudet kan ordern få ett **Projekt** (visas i huvudet när det är satt). Det följer med till leverantörsfakturan när fakturaunderlaget hämtas från ordern, se [Kostnadsställe och projekt på fakturan](#kostnadsstalle-och-projekt-pa-fakturan).

#### Leveransadress

Orderhuvudet har **Leveransadress** — dit leverantören ska leverera. Står där *Företagets leveransadress* används företagets egen adress.

Knappen **Ändra** vid fältet (samma status som för orderhuvudet) öppnar dialogen **Leveransadress** med **Namn**, **Adress** (flera rader går bra), **Postnummer**, **Ort** och **Land**. Fälten kan fyllas för hand eller med en genväg:

- **Hämta från kundorder (KO-…)** — en knapp per kundorder som orderns legoraders tillverkningsordrar hör till. Den visas när kundordern har en vald leveransadress.
- **Hämta från kund…** — välj kund och sedan en av kundens leveransadresser; namnet blir kundens namn.
- **Använd företagets adress** — rensar orderns egen adress.

Adressen sparas som en kopia på ordern: ändrar kunden adress senare ändras inte inköpsordern. Ändringen följer revisionsfrågan som övriga huvudfält.

Vart godset ska bestäms alltid i samma ordning:

1. orderns egen **Leveransadress**
2. annars företagets leveransadress (godsmottagning) i [Företagsinformation](/hjalp/system#foretagsinformation)
3. annars företagets adress.

**Leveransadress** skrivs alltid ut på inköpsorderns PDF (förfrågans PDF har ingen). Den är också adressen under **Färdigt gods levereras till** på pallkortet för [Avsändning lego](#avsandning-lego). Landet skrivs bara ut när det inte är Sverige.

**Direktleverans till kund:** låt legoleverantören leverera färdiga varor direkt till kunden genom att sätta kundens adress som **Leveransadress** (**Hämta från kundorder (KO-…)**). Inleverera sedan legoraden som vanligt när leveransen är bekräftad — varorna hamnar i eget lager som färdiga varor — och gör utleveransen på kundordern, som ger följesedel och faktura. Inköpsordern flyttar alltså inte själva varorna till kunden; det gör utleveransen.

> **Exempel:** Stativen till KO-5012 lackeras sist av Exempel Ytbehandling AB, och kunden Storkök Norr vill ha dem direkt från lackeraren. På legoordern klickar du **Ändra** vid **Leveransadress** och sedan **Hämta från kundorder (KO-5012)**. När leveransen är bekräftad inlevererar du legoraden och gör utleveransen på KO-5012, som ger följesedel och faktura.

### Önskat leveransdatum

**Önskat leveransdatum** talar om för leverantören när vi vill ha varorna. Datumet i orderhuvudet gäller hela ordern och skrivs ut på inköpsorderns PDF som **Önskat leveransdatum: …** under ordernumret.

Ska en enskild rad komma ett annat datum sätter du radens eget datum:

- I **Lägg till rad** finns fältet **Önskat leveransdatum (valfritt)** — tomt betyder samma som ordern.
- På en befintlig rad redigeras datumet med **Ändra** (under benämningen). Töm fältet så följer raden ordern igen.
- En rad med eget datum visar **Önskat leveransdatum …** under benämningen på orderkortet, och på PDF:en skrivs datumet ut under raden. Rader som följer orderns datum får ingen egen rad — orderns datum gäller för dem.

Radens datum (annars orderns) är också det datum inleveransen räknas på i [artikelöversikten](/hjalp/artiklar#artikeloversikt) och i [färdigdatumsförslaget](/hjalp/tillverkning#foreslaget-fardigdatum).

Har leverantören [leveransdagar](#leveransdagar) fylls datumet i på **Ny inköpsorder** och i **Lägg till rad** med ett förslag, och ett datum som inte passar ger en varning (som aldrig spärrar).

> **Exempel:** IO-1024 har önskat leveransdatum 20 november, men tätningslisten behövs redan 13 november. Du ger listens rad ett eget datum med **Ändra**. På PDF:en står 20 november under ordernumret och 13 november under listens rad, och de andra raderna följer ordern.

**Ordrar från Skapa ordrar.** Inköpsordrar som **Skapa ordrar** i [Inköpsförslag](#skapa-inkopsordrar) skapar får:

- **á-priset ur leverantörskatalogen** — men bara när katalogradens valuta är densamma som orderns (leverantörens). Ett katalogpris i en annan valuta används inte; raden får á-pris 0 och fylls i för hand, precis som när pris saknas.
- **datumet satt automatiskt:** arbetsdagen före varje artikels första otäckta behov, där ordern får det tidigaste och rader med ett senare behov får sitt eget datum.

Har leverantören [leveransdagar](#leveransdagar), ledtid eller transportdagar följer datumet dem i stället: den senaste möjliga ankomsten **före** behovsdagen enligt leverantörens dagar, men aldrig tidigare än den tidigast möjliga ankomsten med ledtid och transportdagar. Hamnar leveransen efter behovet skapas ordern ändå, och en varning listas i resultatet.

Är leverantören utländsk och ingen kurs finns för dagen skapas ingen order för den leverantören. Artiklarna står kvar som förslag med felet *Ingen kurs för … — ange kursen själv*, medan övriga ordrar skapas.

Lego-inköpsordrar dateras efter tillverkningsorderns färdigdatum och legoresursens ledtider i stället, se lego-raderna under [Orderförslag och Skapa ordrar](/hjalp/tillverkning#orderforslag-och-skapa-ordrar).

**Frakt på vårt konto.** I orderhuvudet finns även kryssrutan **Frakt på vårt konto**. Kryssa i den när företaget står för frakten. Då skrivs företagets eget kundnummer hos den valda speditören ut bredvid speditören på inköpsorderns PDF ("Vårt kundnr: …"), så att leverantören kan boka frakten på rätt konto.

- Kundnumren läggs upp per speditör under [Företagsinformation → Speditörer](/hjalp/system#foretagsinformation). Finns inget kundnummer för orderns speditör skrivs inget extra ut.
- Kryssrutan är ifylld från början på en ny order när leverantören har förvalet **Frakt på vårt konto** (se [Leverantörens förval på nya dokument](#leverantorens-forval-pa-nya-dokument)).

> **Exempel:** Ni har kundnumret 778899 hos speditören Exempel Frakt, inlagt under Företagsinformation. IO-1024 har Exempel Frakt som speditör och **Frakt på vårt konto** ikryssad, så PDF:en visar "Vårt kundnr: 778899" bredvid speditören. Leverantören bokar då transporten på ert konto.

### Bekräftat leveransdatum

När leverantören har bekräftat ordern fyller du i **Bekräftat leveransdatum** i orderhuvudet. Datumet gäller direkt på alla rader som inte har ett eget bekräftat datum — det är förifyllt på raderna.

**Bekräfta** i knappraden fyller i datumen åt dig när ingen har gjort det:

- Saknar orderhuvudet ett bekräftat leveransdatum får det orderns **Önskat leveransdatum**, och en rad med ett eget önskat datum får det som sitt bekräftade datum.
- Ett bekräftat datum som du redan har fyllt i, på ordern eller på en rad, ändras inte.
- Ordern får ingen ny revision, och i **Historik** står vilka datum som fylldes i.
- Har kortet osparade ändringar säger gawd till, eftersom datumen tas från det som är sparat.

**Skicka via e-post** gör ett Utkast till **Skickad** men fyller inte i några datum, eftersom leverantören inte har svarat än.

> **Exempel:** IO-1024 har önskat leveransdatum 20 november, och listens rad har sitt eget önskade datum 13 november. Leverantören bekräftar per telefon att allt kommer som önskat. Du klickar **Bekräfta**: ordern får det bekräftade datumet 20 november och listens rad 13 november.

**Nytt datum i huvudet.** Har några rader som inte är mottagna ett eget bekräftat datum när du sparar ett nytt datum i huvudet, frågar gawd om de ska följa orderns nya datum. Frågan anger hur många rader det gäller och deras datum.

- **Uppdatera raderna** tar bort radernas egna datum, så att de följer ordern.
- **Avbryt** låter raderna behålla sina datum. Huvudet sparas i båda fallen.
- Rader som redan är mottagna ändras aldrig.

**Bekräfta rader…** Bekräftar leverantören rad för rad, eller kommer raderna olika dagar, använder du **Bekräfta rader…** i knappraden. Knappen finns när ordern är Skickad, Bekräftad eller Delvis mottagen och har rader kvar att ta emot. Dialogen listar de raderna med restantal och önskat leveransdatum, och du fyller i leverantörens datum per rad:

- **Som önskat** fyller i radens önskade leveransdatum, och **Alla som önskat** gör det på alla rader.
- Ett tomt fält betyder att raden följer orderns bekräftade datum. Töm fältet för att ta bort radens eget datum.
- **Spara** sparar bara raderna du har ändrat. Ordern får ingen ny revision, eftersom datumet är leverantörens svar och inte står på PDF:en.

En enskild rad kan också ändras med **Ändra** (fältet **Bekräftat leveransdatum**, med texten "Tomt = som ordern" under), och fältet finns i **Lägg till rad**.

> **Exempel:** Leverantören bekräftar plåten till 20 november men diskhoarna först 27 november. I **Bekräfta rader…** klickar du **Som önskat** på plåtens rad och skriver 27 november på diskhoarnas rad. **Spara** sparar de två raderna, och ordern behåller sin revision.

**Kommer för sent för behovet.** Efter **Bekräfta** och **Bekräfta rader…** visar kortet rutan **Kommer för sent för behovet** när en rad nu kommer efter att det den täcker behövs, till exempel *Rad 2 (50-2003) kommer 2026-12-05 — behövs 2026-11-24 för TO-1050 (KO-1234, lovat 2026-12-04).* Rutan stoppar ingenting; den säger bara till, så att du kan be leverantören om ett tidigare datum eller planera om. Se [Till — vad raden täcker](#till-vad-raden-tacker).

**Vilket datum som gäller.** Det bekräftade datumet går alltid före det önskade. [Artikelöversikten](/hjalp/artiklar#artikeloversikt), [färdigdatumsförslaget](/hjalp/tillverkning#foreslaget-fardigdatum), inköps- och tillverkningsförslagen och [Leveranstidskontrollen](/hjalp/forsaljning#leveranstidskontroll) räknar varorna på det första datum som finns i den här ordningen:

1. radens bekräftade datum
2. orderns bekräftade datum
3. radens önskade datum
4. orderns önskade datum.

Det bekräftade datumet skrivs inte ut på inköpsorderns PDF, eftersom det är leverantören som har lämnat det.

**Kolumnerna Bekräftat och Leveransdatum:**

- Kolumnen **Bekräftat** i orderraderna visar radens bekräftade leveransdatum: radens eget, annars orderns. **Nej** (markerat) betyder att leverantören inte har bekräftat en rad som har något kvar att ta emot. En rad som är helt mottagen, och raderna på en mottagen, stängd eller avbruten order, visar – när de saknar datum.
- Kolumnen **Leveransdatum** i inköpsorderlistan och bevakningslistan på [Översikten](/hjalp/komma-igang#oversikten) visar **nästa leveransdatum**: det tidigaste datumet bland raderna som inte är fullt mottagna. Ordern visas alltså som sen så fort en rad är sen, även när resten kommer senare. Leveransprecisionsrapporten mäter fortfarande mot orderns **Önskat leveransdatum**.

**Bekräftad av leverantör.** Kolumnen **Bekräftad av leverantör** i inköpsorderlistan visar om leverantören har bekräftat ordern. Den räknas på raderna som återstår att ta emot, och en rad räknas som bekräftad när den har ett bekräftat leveransdatum, sitt eget eller orderns:

| Värde | Betyder |
|---|---|
| **Ja** | Alla de raderna är bekräftade. |
| **Delvis** | Några av raderna är bekräftade. Det kan till exempel vara en rad med eget bekräftat datum när ordern saknar ett. |
| **Nej** | Ingen av raderna är bekräftad. |
| – | Mottagna, stängda och avbrutna ordrar, som inte har något kvar att vänta på. |

Det är samma regel som kolumnen **Bekräftat** på orderkortet, så **Delvis** betyder att några rader där visar **Nej**.

- **Delvis** och **Nej** är markerade, eftersom leverantören fortfarande är skyldig en bekräftelse.
- En order blir **Bekräftad** när du klickar **Bekräfta**, som också fyller i datumen, så ett **Utkast** och en **Skickad** order visar normalt **Nej**.
- En Bekräftad order kan ändå visa **Delvis** eller **Nej**, till exempel när ordern saknar önskat leveransdatum eller när ett bekräftat datum har tömts.
- Exporten till CSV har samma kolumn.

Samma sak syns på fler ställen:

- Listan bredvid orderkortet visar det på en tredje rad under varje öppen order, till exempel *Leverantören har bekräftat delvis* under *IO-1020 · lev 11-19* och statusen **Utkast**. **Delvis** och **Nej** är markerade även där.
- På [Översikten](/hjalp/komma-igang#oversikten) visar kortet **Inleveranser denna vecka** båda sakerna under varje order: statusen och leverantörens bekräftelse, till exempel *Utkast · Leverantören har inte bekräftat* eller *Bekräftad · Leverantören har bekräftat delvis*.
- Aviseringen [Försenade inköpsordrar](/hjalp/aviseringar) inleder varje rad med orderns status, till exempel *Utkast · 3 dagar försenad · leveransdatum …*. Där syns direkt om en sen order aldrig blev skickad.

### Till — vad raden täcker

På en öppen order (Utkast, Skickad, Bekräftad eller Delvis mottagen) står under varje rads benämning vad raden köps till:

- **Till TO-1050 → KO-1234 Kund AB · behövs 2026-11-24** — materialet till en tillverkningsorder, behövs när den startar. Pilen visar kundordern (eller kundordrarna) som tillverkningsordern i sin tur täcker, hela vägen upp genom halvfabrikaten; **lager** när den tillverkar till lager.
- **Till KO-1300 Kund CD · behövs 2026-12-03** — en handelsvara som går direkt till en kundorder, behövs den dag ordern ska skickas.
- **Till Op 20 på TO-1050 → … · behövs tillbaka 2026-11-24** — en lego-rad: operationen måste vara tillbaka från leverantören det datumet för att tillverkningsordern ska bli klar i tid.
- **Till negativt lagersaldo** — saldot är redan minus, raden fyller det först.
- **Till lager** — det raden köper utöver behoven.

Täcker raden flera behov står antalet per behov. **N dagar för sent** (markerat) betyder att raden kommer efter att behovet ska vara täckt. Radens ankomstdatum är det bekräftade leveransdatumet, annars det önskade, och dagarna räknas i arbetsdagar.

> **Exempel:** IO-1024 köper 120 skivor plåt 1012. Under raden står att 100 st går till TO-1042 → KO-5012 Storkök Norr, som behövs 2026-11-24, och 20 st **Till lager**. Bekräftar leverantören raden till torsdag 2026-11-26 markeras den **2 dagar för sent**.

Kopplingen sparas inte utan räknas fram när kortet visas, på samma sätt som [Täcks av](/hjalp/tillverkning#tacks-av-och-gar-till) på tillverkningsordern: lagret och de öppna inköps- och tillverkningsordrarna fördelas på behoven i datumordning. Därför kan den ändras när ett tidigare behov kommer in — då går raden dit i stället.

- Tas kundorderraden bort eller avbryts ordern kan en rad i **Utkast** som köptes till den tas bort samtidigt (se [När kundordern ändras](/hjalp/forsaljning#nar-kundordern-andras)). En skickad orders rader står kvar.
- Inköpsorderlistans statusfilter **Kommer för sent för behovet** visar de ordrar som har en sådan rad, och samma ordrar står i aviseringen **Inköp som kommer för sent för behovet** under [Aviseringar](/hjalp/aviseringar).
- På tillverkningsordern heter samma sak **Material sent**, och på kundordern gör den leveransen **i fara**.

### Teoretisk vikt och pris per kg

Stålhandeln prissätter och fakturerar plåt, rör och stång per kg, efter den teoretiska vikten. Har artikeln **Material och form** ifyllda (se [Material och form på artikeln](/hjalp/artiklar#material-och-form-pa-artikeln)) står det under radens benämning vad raden väger, till exempel *Teoretisk vikt 240 kg · 45,00 SEK/kg*.

- **Vikten** är antalet gånger artikelns vikt per grundenhet. Den räknas med **leverantörens handelsdensitet** för materialet. Saknar leverantören en egen används materialets handelsdensitet, och saknas den också används den fysiska densiteten.
- När vikten inte bygger på materialets handelsdensitet står densiteten i en parentes, till exempel *(leverantörens 7,93)* eller *(fysisk 7,80)*. Håll muspekaren över raden för att se vilken densitet som användes.
- Har artikeln en egen **Vikt per meter (kg/m)** — leverantörens tabellvärde — vägs raden med den i stället för med en densitet. En balk eller standardprofil vägs alltid så.
- **Priset per kg** är á-priset delat med vikten per enhet. Ett ställpris räknas inte in.
- **Teoretisk vikt för ordern** står under radlistan: summan för raderna som har en vikt, och hur många rader det gäller när inte alla har det.

I radens **Ändra** och i dialogen **Lägg till rad** finns fältet **Pris per kg**. Skriver du där leverantörens kilopris räknar gawd ut á-priset i radens enhet (fyra decimaler). Skriver du i stället ett á-pris visar fältet vilket kilopris det ger. Bredvid fältet står vikten per enhet och densiteten.

> **Exempel:** Plåten 1012 är en skiva 1 000 × 2 000 mm i 1,5 mm, som med handelsdensiteten 7,9 väger 23,7 kg. Stålhandeln tar 45 kr/kg. Du skriver 45 i **Pris per kg**, och á-priset blir 1 066,50 kr per skiva. En rad på 10 skivor visar *Teoretisk vikt 237 kg · 45,00 SEK/kg*, så att du kan jämföra med stålhandelns faktura per kg.

Ingen vikt visas när:

- artikeln saknar form
- varken materialet har en densitet eller artikeln en Vikt per meter
- grundenheten inte har en vikt, till exempel förp eller l
- artikeln lagerförs i kg, eftersom antalet då redan är vikten.

En artikel per styck behöver dessutom en längd.

Vikten sparas inte på ordern utan räknas fram varje gång kortet visas. Ändras formen eller en densitet syns det därför direkt, också på äldre ordrar.

### Leverantörens ordernummer

Leverantörens eget nummer på ordern, som brukar stå på leverantörens orderbekräftelse, följesedel och faktura. Fyll i det i fältet **Leverantörens ordernummer** i orderhuvudet (högst 50 tecken) och spara.

- Fältet kan ändras så länge ordern är i status Utkast, Skickad, Bekräftad eller Delvis mottagen.
- Ändrar du bara det här fältet frågar gawd inte om en ny revision, eftersom numret är leverantörens svar och inte en ändring av beställningen.
- Du kan också låta gawd fylla i det genom att läsa in leverantörens ordererkännande, se [Ordererkännanden](#ordererkannanden).

Numret används på flera ställen:

- **PDF:en.** Inköpsordern skriver ut numret som **Ert ordernummer**. Det är ju leverantörens eget ordernummer.
- **Listan.** Sökningen i **Inköp → Inköpsorder** träffar numret, och exporten har kolumnen **Leverantörens ordernummer**.
- **Fakturainkorgen.** Med **Matcha mot inköpsorder** hittar gawd inköpsordern när leverantörens ordernummer står på fakturan, se [Rader och inköpsorder](#rader-och-inkopsorder).
- **Byt leverantör.** Numret tas bort när du byter leverantör, se [Byt leverantör](#byt-leverantor).

> **Exempel:** Stålhandelns orderbekräftelse på IO-1024 har deras nummer 55871. Du skriver det i **Leverantörens ordernummer** och sparar, utan någon fråga om revision. När stålhandeln senare hänvisar till 55871 hittar du ordern genom att söka på numret i inköpsorderlistan.

### Rader och statusflöde

Överst på orderkortet ligger en **knapprad** med de åtgärder som är möjliga i orderns aktuella status, och under orderhuvudet radlistan.

Medan en rad står öppen i **Ändra** är raden **+ Ny rad**, **Bekräfta**, **Ta emot leverans**, **Avbryt order** och **Ändra status manuellt** spärrade. Spara eller avbryt raden först — annars hade ordern bekräftats och mejlats med det sparade antalet. **Avbryt order** frågar dessutom först (*Avbryta … ?*).

När en rad sparas skickas bara det du ändrat: ett orört antal, en orörd enhet och ett orört á-pris skickas inte med, så att en ändrad enhetsfaktura på artikeln inte räknar om raden i onödan.

#### Lägga till rader

Rader läggs till direkt i radlistan, där raden **+ Ny rad** står sist:

1. Sök artikel i fältet *+ Ny rad — sök artikel…*. Markören hoppar till antalet.
2. **Tab** går vidare till á-priset.
3. **Enter** (eller **Lägg till**) lägger till raden och tömmer fältet för nästa. **Esc** tömmer raden.

- Inköpsenheten väljs i förväg.
- Föreslår artikelns ledtid hos leverantören ett senare datum än orderns får raden det som eget **Önskat leveransdatum** (texten under radlistan säger det).
- Ikonen **Fler fält…** öppnar dialogen **Lägg till rad** med artikeln vald. Där finns radens egna önskade och bekräftade leveransdatum; dialogen tar artikel via artikelväljaren, antal, enhet och á-pris.
- Samma artikel kan ligga på flera rader på ordern, till exempel när leverantören levererar delar av antalet olika dagar. Dialogen visar då notisen *Artikeln finns redan på ordern — den läggs till som en egen rad.* men sparar ändå. Raderna har var sitt **Önskat leveransdatum** och **Bekräftat leveransdatum**, och staffelpriset räknas per rad (radens eget antal).
- Har artikeln en **Avrundning** (Lager-fliken på artikelkortet) avrundas antalet uppåt till närmaste multipel i grundenheten när raden sparas — skriver du 12 på en artikel med Avrundning 5 blir raden 15. Detsamma gäller förfrågningsrader.
- En konfigurerbar mall — i läget Variantartiklar eller Beställningsvara — visas inte i artikelväljaren på inköpsorder och förfrågan och kan inte köpas in (API:et svarar att artikeln är en mall respektive en beställningsvara). Se [Artiklar](/hjalp/artiklar#lager).

#### Pris och staffel

**Á-priset förifylls** från orderns leverantör i artikelns leverantörskatalog (fliken Inköp på artikelkortet) så snart artikel och antal är valda, med hänsyn till leverantörens staffel:

- Ändras antalet över ett staffelsteg räknas priset om.
- Kommer priset från ett staffelsteg står det under fältet (för **+ Ny rad** under radlistan), till exempel *Staffelpris från 100 st* (antalet i artikelns grundenhet, som staffeln). Skriver du ett eget pris försvinner raden.
- Ett á-pris du själv skrivit in ligger kvar även om antalet ändras ("manuellt vinner").
- Saknar leverantören pris för artikeln, eller har katalograden en annan valuta än ordern, lämnas fältet orört.
- Samma förifyllning gäller i **Ändra** på en befintlig rad när antalet ändras.

> **Exempel:** Stålhandeln har grundpriset 1 100 kr per skiva och ett staffelsteg från 100 st på 1 050 kr. Skriver du 80 skivor blir á-priset 1 100 kr; ändrar du till 120 blir det 1 050 kr, och *Staffelpris från 100 st* visas. Har du själv skrivit in 1 020 kr efter en förhandling ligger det priset kvar när antalet ändras.

#### Ändra och ta bort rader

Raderna kan ändras och tas bort så länge ordern är i status Utkast, Skickad, Bekräftad eller Delvis mottagen:

- **Ändra** ändrar antal, enhet, á-pris och radens **Önskat leveransdatum** och **Bekräftat leveransdatum**, samt **Ställpris** på lego-rader (se nedan).
- **Ta bort** finns i radens meny **⋯**, där också **Avvikelse** finns.
- Antalet kan aldrig sättas under det som redan är mottaget, och en rad med mottaget gods kan inte tas bort.

Radens artikelnummer är en länk till artikelkortet i artikelregistret, liksom artikelnumren under **Inleveranser** och **Avsändningar** på flikarna **Mottagning** och **Avsändning** (för den som får öppna artiklar, annars vanlig text).

#### Enhet, belopp och moms

**Enhet på raden:** dropdownen **Enhet** visar artikelns grundenhet och alternativa enheter (se [Artiklar](/hjalp/artiklar)) och förifylls med artikelns **Inköpsenhet**.

- Byter du enhet räknas ifyllt antal och à-pris om direkt (500 kg ⇄ 100 st vid faktorn 1 st = 5 kg).
- À-pris-etiketten visar `{valuta}/{enhet}` (`kr/{enhet}` i SEK, annars t.ex. `EUR/{enhet}` i orderns eller leverantörens valuta).
- Radantal och pris lagras alltid i grundenheten, men kortet och PDF:en visar raden i den valda enheten. PDF:en skriver antal och à-pris med upp till fyra decimaler (2,125 st à 1,4306 kr), beloppen med två.
- Lagersaldot förs alltid i grundenheten.

Kolumnen **Belopp** visar radens värde (antal × á-pris) i orderns valuta. Beloppet är detsamma oavsett vilken enhet raden visas i. På en **lego-rad** (se nedan) läggs ställpriset till en gång i radens belopp och summan.

**Moms** visas under radtabellen som **Netto**, **Moms … %** och **Totalt**. Samma belopp står sist på inköpsorderns PDF, där som **Summa exkl. moms**, **Moms … %** och **Summa inkl. moms**.

- Momsen avrundas till hela ören, så raderna går jämnt ihop (10,01 + 2,50 = 12,51).
- Momssatsen kommer från leverantörens **Momskod (förval)**, annars från koden som härleds ur leverantörens land (se [Land och momskod](#land-och-momskod)). Det är samma kod som en ny leverantörsfaktura förifylls med.
- En svensk momskod ger sin sats. Inköp från ett annat EU-land, utanför EU, med omvänd betalningsskyldighet eller momsfritt ger **0 %**, eftersom leverantören inte debiterar någon moms, och kortet säger det under raden.
- Koden läses när ordern visas eller skrivs ut. Ändras leverantörens momskod följer alltså även befintliga inköpsordrar med.
- Momsen bokförs inte förrän leverantörsfakturan attesteras.

> **Exempel:** En artikel lagerförs i st, där 1 st = 5 kg, men leverantören säljer per kg. Du väljer enheten kg och skriver 500 kg à 40 kr; raden lagras som 100 st à 200 kr, och **Belopp** är 20 000 kr i båda enheterna. Med leverantörens **Moms 25 %** visar kortet Netto 20 000,00, Moms 25 % 5 000,00 och Totalt 25 000,00.

#### Lego-rader på inköpsordern

**Lego-rader** skapas av [Inköpsförslag](#lego-rader) eller med **Skapa inköpsorder** i operationens **⋯**-meny på tillverkningsorderns kort (se [Legoinköp på TO-kortet](/hjalp/tillverkning#legoinkop-pa-to-kortet)) och är knutna till en operation på en tillverkningsorder.

- **Önskat leveransdatum** blir dagen operationen måste vara tillbaka för att tillverkningsordern ska bli klar till sitt färdigdatum (se lego-raderna under [Orderförslag och Skapa ordrar](/hjalp/tillverkning#orderforslag-och-skapa-ordrar)).
- Raden visar **Lego för** tillverkningsordernumret, operationen och eventuellt **Ställpris** under benämningen.
- Ställpriset (och antal, enhet, á-pris) redigeras med radens **Ändra**. Fältet visas bara på lego-rader, och tomt sparas som inget ställpris.
- På PDF:en skrivs samma TO-referens och ställpris ut under raden, samt **Nettovikt** (artikelns vikt × antal) när operationens **Visa nettovikt på legoinköpet** är ikryssad.
- Legoradernas ritningar följer **alltid** med, på utskriften och i mejlet (artikelns filer eller operationens uppladdade ritning, enligt operationens ritningsval).
- Inleverans av en lego-rad avrapporterar operationen automatiskt, se [Inleverans](#inleverans).

På en lego-rad står under benämningen *Lego för TO-… · Op …* och, när något har skickats, **Skickat** (se [Avsändning lego](#avsandning-lego)). Knappen **Avsändning** i knappraden (bara när ordern har legorader, är Utkast, Skickad, Bekräftad eller Delvis mottagen och du har rättigheten Inköp) öppnar rutinen med ordern förvald, och fliken **Avsändning** visar loggen med **Pallkort** och **Ångra…**.

#### Statusflödet

1. **Skicka** ordern till leverantören med **Skicka via e-post** (se [Skicka dokument via e-post](#skicka-dokument-via-e-post)). När mejlet har gått blir ordern **Skickad**, så att det syns att den är skickad. Lägger du ordern på annat sätt, till exempel per telefon, kan du sätta **Skickad** med **Ändra status manuellt** (se nedan).
2. **Bekräfta** ordern när leverantören har bekräftat den, till exempel med ett ordererkännande. Raderna blir då bekräftade enligt önskat leveransdatum, se [Bekräftat leveransdatum](#bekraftat-leveransdatum). Mejlet bekräftar aldrig ordern — det gör bara **Bekräfta**, från **Utkast** eller **Skickad**.
3. **Vid leverans:** klicka **Ta emot leverans**, ange rad, lagerplats, antal och **Bokför per** (förifyllt med i dag, se [Inleverans](#inleverans)) i dialogen och klicka **Ta emot** — ett inleveranssaldo bokförs i lagret. Delleveranser stöds (status **Delvis mottagen** tills allt är mottaget). Hela ordern rapporteras smidigast i rutinen [Inleverans](#inleverans), som nås direkt med knappen **Inleveransrutinen**.
4. **När allt är mottaget stängs ordern automatiskt** och får status **Stängd**; i fliken **Historik** står *Stängd automatiskt*. Det gäller också när du sänker antalet på en rad så att inget återstår.

- **Avbryt order** går att göra innan mottagning påbörjats.
- **Stäng order** behövs bara för en order som står i **Mottagen** — en äldre order från tiden innan ordrarna stängdes automatiskt, eller en som fått statusen med **Ändra status manuellt**.

| Status | Betydelse |
|---|---|
| Utkast | Rader kan läggas till och ändras; inte skickad, och kan inte tas emot förrän den är skickad eller bekräftad |
| Skickad | Mejlad till leverantören men inte bekräftad; mottagning kan ske; rader fortfarande redigerbara |
| Bekräftad | Bekräftad av leverantören (**Bekräfta**); mottagning kan ske; rader fortfarande redigerbara |
| Delvis mottagen | Några rader delvis mottagna |
| Mottagen | Allt mottaget — bara äldre ordrar och manuellt satt status; stängs med **Stäng order** |
| Stängd | Allt mottaget (stängs automatiskt) eller avslutad |
| Avbruten | Avbruten |

> **Exempel:** IO-1024 på 100 skivor plåt mejlas och blir **Skickad**. Stålhandelns ordererkännande kommer, och du klickar **Bekräfta**. Först kommer 60 skivor och ordern blir **Delvis mottagen**; när de sista 40 tas emot stängs den automatiskt och får status **Stängd**.

### Ångra inleverans

Sektionen **Inleveranser** på inköpsorderkortets flik **Mottagning** listar varje inleverans som gjorts på ordern — med **Ta emot leverans** eller i rutinen [Inleverans](#inleverans) — senaste först: **Tid**, **Artikel**, **Antal** (i radens enhet), **Lagerplats** och vem som tog emot (**Av**). En inleverans som bokförts per ett tidigare datum visar det datumet under **Tid**, med **Registrerad** och registreringsdagen under. Ett ångrande registreras alltid i dag.

Du kan ångra på två sätt:

- **Ångra** på raden i listan backar exakt den inleveransen, efter en bekräftelse.
- Direkt efter en inleverans — **Ta emot leverans** på kortet eller **Rapportera inleverans** i rutinen — visar gawd också en notis nere till höger, till exempel *Inlevererat 4 st 1001.*, med **Ångra**. Den backar just den inleveransen (i rutinen alla rader som togs emot, den sista först) utan någon extra fråga. Kan en av dem inte ångras står det i notisen hur många som hann ångras.

Ångrandet går till så här:

- **Lagret:** varorna tas ut ur lager igen från den lagerplats de togs emot på. Finns de inte kvar där (de har förbrukats, flyttats eller levererats) vägras ångra, och felmeddelandet visar hur mycket som finns kvar. Blir en tillfällig lagerplats tom städas den bort som efter vilket annat uttag som helst.
- **Ordern:** radens mottagna antal minskar och orderstatusen räknas om. En **Stängd** (eller **Mottagen**) order öppnas igen som **Delvis mottagen**, och när inget längre är mottaget blir ordern **Bekräftad** igen — eller **Skickad**, om den togs emot utan att ha bekräftats. Nästa inleverans som tar emot resten stänger den på nytt.
- **Lego-rad:** på en **lego-rad** ångras samtidigt rapporteringen som inleveransen gjorde på tillverkningsordern: operationens antal dras av, materialet läggs tillbaka i lager och färdiga varor från en sista operation tas ut ur lager igen. Allt sker på en gång, eller inte alls. Är tillverkningsordern inte längre öppen (till exempel **Stängd**) kan inleveransen inte ångras.

> **Exempel:** IO-1024 är **Bekräftad**. Johan tar emot 40 st tätningslist 1031, men det kom bara 4. Han trycker **Ångra** i notisen *Inlevererat 40 st 1031.*, ordern är **Bekräftad** igen, och han tar emot 4 st. Hade listen redan hunnit plockas till en order hade ångrandet vägrats, med besked om hur mycket som finns kvar på lagerplatsen.

Knapparna **Etiketter** och **Pallkort** till höger om rubriken **Inleveranser** skriver ut inleveransetiketter och pallkort för alla inleveranser som inte är ångrade. Radens **⋯**-meny har **Skriv ut etikett** och **Skriv ut pallkort** för just den inleveransen. Etiketter och pallkort beskrivs under [Etiketter och pallkort vid inleverans](#etiketter-och-pallkort-vid-inleverans).

En ångrad inleverans ligger kvar i listan, överstruken och märkt **Ångrad** med tid och vem som ångrade.

- Ångra kräver samma behörighet som att ta emot leverans (Inköp) och går när ordern är **Delvis mottagen**, **Mottagen** eller **Stängd** — en stängd order öppnas igen.
- När allt på en rad är ångrat kan raden tas bort. De ångrade inleveranserna ligger då kvar i listan med artikeln **Borttagen rad**.
- Ångrade inleveranser räknas inte i artikelns **Inleveranslogg**, i lagervärderingens senaste inköpspris eller i leveransprecisionen.

Inleveranser som gjordes innan funktionen fanns (oktober 2026) finns också i listan och kan ångras. Undantaget är lego-inleveranser som gjordes innan tillverkningens rapporteringslogg fanns, eller vars avrapportering misslyckades.

### Byt leverantör

En order som ska läggas hos en annan leverantör behöver inte göras om. Knappen **Byt leverantör…** på orderkortet finns så länge ordern är **Utkast**, **Skickad** eller **Bekräftad** (och du har behörigheten Inköp) och gäller både vanliga inköpsordrar och legoinköpsordrar.

1. Välj leverantören under **Ny leverantör**. gawd visar direkt vad bytet innebär — inget sparas ännu.
2. Läs förhandsvisningen: **Valuta och kurs**, det som hämtas **Från den nya leverantören** och varje rad med nuvarande pris → nytt pris och varifrån priset kommer.
3. Spara med **Byt leverantör**.

**Priserna.** En rad där den nya leverantören har ett pris i leverantörskatalogen (artikelkortets flik **Inköp**, med staffel för radens antal) får det priset — raden är märkt *katalog*. Katalogpriset används bara när det är i orderns nya valuta. Övriga rader behåller sitt pris och är märkta **Se över priset**: *oförändrat* när valutan är densamma, *omräknat* när ordern byter valuta. En legorad läser aldrig katalogen; dess ställpris räknas om på samma sätt.

**Valutan.** Har den nya leverantören en annan valuta byter ordern valuta och får dagens kurs (samma källa som när en order skapas). Priser som inte kommer ur katalogen räknas om så att värdet i kronor är detsamma. Saknas dagens kurs visas fältet **Växelkurs** — ange kursen och välj **Förhandsvisa**. Har leverantörerna samma valuta behåller ordern sin kurs.

**Från den nya leverantören** hämtas, precis som på en ny order: **Leveransvillkor**, **Betalningsvillkor**, **Speditör**, **Frakt på vårt konto** och **Er referens** (leverantörens huvudkontakt). **Vår referens**, **Önskat leveransdatum** (på ordern och raderna), **Notering**, **Projekt**, **Leveransadress** och radernas antal och enheter ändras inte.

**Bekräftat leveransdatum tas bort**, både orderns och radernas egna — det var den gamla leverantörens löfte. Dialogen säger då *Bekräftat leveransdatum tas bort — den nya leverantören bekräftar sitt eget.* Fyll i datumet igen när den nya leverantören har bekräftat.

**Leverantörens ordernummer tas bort** av samma skäl. Dialogen säger *Leverantörens ordernummer (…) tas bort — det hör till den gamla leverantören.* I **Historik** finns det gamla numret kvar.

**En skickad eller bekräftad order går tillbaka till Utkast.** Dialogen säger *Ordern går tillbaka till Utkast. Meddela … att ordern inte gäller längre.* — gawd skickar inget till den gamla leverantören. Bekräfta och skicka sedan ordern till den nya leverantören som vanligt. Ordern behåller sitt nummer, **Rev** höjs med ett och bytet loggas i **Historik** som **Leverantör bytt**.

> **Exempel:** IO-1024 hos Exempel Stålhandel AB är **Bekräftad**, men stålhandeln kan inte leverera i tid. Du väljer Exempel Edelstahl GmbH under **Ny leverantör**, och förhandsvisningen visar att ordern byter till EUR med dagens kurs, att plåten får Edelstahls katalogpris och att tätningslisten är märkt **Se över priset** (*omräknat*). Efter **Byt leverantör** står ordern i **Utkast** med **Rev** höjd med ett. Du meddelar stålhandeln själv att ordern inte gäller längre.

**När leverantören inte kan bytas.** Har något redan hänt med ordern hos den gamla leverantören visas orsaken i dialogen och **Byt leverantör** är avstängd:

- ordern har en inleverans — ångra den först (se [Ångra inleverans](#angra-inleverans)); en ångrad inleverans hindrar inte,
- ordern har en avsändning till legoleverantören — ångra avsändningen först (se [Avsändning lego](#avsandning-lego)),
- ordern är kopplad till en leverantörsfaktura, även ett utkast — ta bort kopplingen eller avbryt fakturan; en avbruten faktura hindrar inte,
- ordern hör till en avvikelse hos den nuvarande leverantören (en makulerad avvikelse hindrar inte),
- ordern är delvis mottagen, mottagen, stängd eller avbruten.

Har någon ändrat ordern, kursen eller katalogpriset efter att förhandsvisningen hämtades sparas inget: dialogen visar *Förhandsvisningen gäller inte längre — granska ändringarna igen.* tillsammans med den nya förhandsvisningen.

**Legoinköpsorder.** Tillverkningsorderns legooperation har kvar sin egen leverantör — den styr vart *kommande* legoinköp för operationen föreslås. Ändra den på tillverkningsordern om även de ska gå till den nya leverantören. En förfrågan som ordern skapades från ändras inte.

### Påminn leverantören

När leverantören inte har svarat på en inköpsorder, eller godset dröjer, skickar du en påminnelse med e-post. Det finns två sorters påminnelser:

| Påminnelse om | Gäller | Mejlet |
|---|---|---|
| **Ordererkännande** | En **Skickad** order — leverantören har inte bekräftat den | Ber leverantören bekräfta ordern och leveransdatum |
| **Leverans** | En **Skickad**, **Bekräftad** eller **Delvis mottagen** order med rader kvar att ta emot | Listar raderna som återstår med antal och leveransdatum, och märker de som är försenade |

Inköpsordern bifogas som PDF. Påminnelsen ändrar inte orderns status. Från inköpsordern kan den också skickas med [ditt eget e-postprogram](/hjalp/komma-igang#skicka-med-ditt-eget-e-postprogram).

**På inköpsordern:**

1. **Påminn leverantör…** öppnar en dialog där du väljer **Om ordererkännande** eller **Om leverans**. Den som inte gäller ordern är avstängd.
2. **Ämne** och **Meddelande** förifylls ur din e-postmall för påminnelsen, se [E-postmallar](/hjalp/komma-igang#e-postmallar). **Mottagare** är inköpsorderns mottagare. Du kan ändra allt och lägga till **Kopia**.
3. I en påminnelse om leverans står `{rader}` kvar i meddelandet. Där skriver gawd in raderna som återstår när mejlet skickas eller öppnas i ditt e-postprogram, som de står just då, till exempel *- 1002 Plåt 2 mm: 4 st, bekräftat leveransdatum 2026-12-05 (försenad)*. Tar du bort `{rader}` skickas ingen radlista.

Efteråt står **Påmind 2026-12-08 · leverans** i orderns huvud, och påminnelsen syns i e-posthistoriken under fliken **Dokument** och som **Påminnelse skickad** i **Historik**.

**Flera på en gång:** i inköpsorderlistan kryssar du i ordrarna — valet står kvar när du bläddrar eller filtrerar — och väljer **Påminn om ordererkännande…** eller **Påminn om leverans…**.

- Dialogen visar vilka ordrar som påminns och vilka som hoppas över (till exempel en bekräftad order vid påminnelse om ordererkännande).
- Varje order får ett eget mejl med din e-postmall på leverantörens språk, till orderns mottagare.
- Är det fler påminnelser än gränsen **Varna vid fler påminnelser än** under [System → Inställningar](/hjalp/system#installningar) (förvalt 10) varnar dialogen, och knappen heter **Skicka 14 påminnelser ändå** — kontrollera urvalet innan du skickar.
- Påminnelserna skickas en i taget, alltid med gawd. Går någon inte iväg (till exempel för att leverantören saknar e-postadress) visar dialogen vilka och varför, och de andra skickas ändå.

En påminnelse som inte gick iväg finns i [E-postloggen](/hjalp/system#e-postlogg) och kan skickas om därifrån.

> **Exempel:** Det är måndag 16 november. IO-1024 är **Bekräftad**, men 40 skivor plåt som skulle ha kommit i fredags saknas. Du klickar **Påminn leverantör…**, väljer **Om leverans** och skickar. Mejlet listar plåten som försenad, och orderns huvud visar sedan **Påmind 2026-11-16 · leverans**.

### Manuell statusändring

Knappen **Ändra status manuellt** längst till höger i orderkortets knapprad låter dig sätta vilken status som helst, åt vilket håll som helst — även från Avbruten eller Stängd. Välj status i dialogen och klicka **Byt status**. En bekräftelsedialog visas, eftersom ändringen hoppar över orderflödets regler.

Statusbytet bokför **aldrig** lager — inleveranser som redan är bokförda ligger kvar, och inget tas emot av att sätta status Mottagen.

> **Exempel:** IO-1033 beställdes per telefon och mejlades aldrig, så den står i **Utkast**. Du sätter **Skickad** med **Ändra status manuellt**, och ordern kan tas emot när godset kommer.

### Texter på inköpsorder

Vill du skriva något till leverantören som inte hör till en artikelrad — leveransvillkor, ring före leverans, hur godset ska packas — lägger du en **text** på inköpsordern. Orderns **Anteckning** är däremot intern och skrivs aldrig ut.

Klicka **+ Ny text** under raderna, eller **⋯** → **Lägg till text…** på en rad. Dialogen **Text** fungerar som den gör på kundordern (se [Texter på offert och kundorder](/hjalp/forsaljning#texter-pa-offert-och-kundorder) för verktygsraden och vad som händer med inklistrad text):

- **Text:** skrivs på en vit yta som visar hur texten ser ut på pappret — typsnitt, storlek, fet, kursiv, understruken, genomstruken, färg, rubrik, listor och justering. Högst 2 000 tecken.
- **Placering:** **Före raderna**, **Efter raderna** eller **Under rad …**. En text under en rad skrivs direkt under raden på inköpsordern.
- **Skrivs ut på:** **Inköpsorder** är förvald. Tas kryssrutan bort är texten **Intern** och syns bara i gawd.

Klicka på en text, eller **⋯** → **Ändra…** respektive **Ta bort**. Texterna kan läggas till och ändras så länge ordern går att ändra, alltså i **Utkast**, **Skickad**, **Bekräftad** och **Delvis mottagen**. En text på en **Mottagen**, **Stängd** eller **Avbruten** order kan inte ändras. Att ta bort en rad tar bort radens texter med den, och bekräftelsen säger det. Användare utan Inköp ser texterna men inga knappar.

Frågan om ny revision (se [Revision](#revision)) kommer när ändringen rör det som skrivs ut på inköpsordern — en ny, ändrad eller borttagen text med **Inköpsorder** ikryssad. En intern text ger ingen fråga.

> **Exempel:** På IO-1024 till Exempel Fästelement lägger du en rubrik **Leveransvillkor** och en numrerad lista — *1. Ring före leverans*, *2. Lasta av vid port 3* — **Före raderna**. Under raden med plåten skriver du *Leverera på pall, max 800 kg* med **Inköpsorder** ikryssad. Du svarar **OK** på revisionsfrågan, och PDF:en får **Inköpsorder IO-1024 / 2** med båda texterna.

### Revision

Ordern har ett revisionsnummer (**Rev** i orderkortets huvud) som börjar på 1.

- Varje gång orderns innehåll sparas — ändringar i orderhuvudet (leveransdatum, växelkurs, referenser, anteckning, villkor) på raderna (lägg till, ändra, ta bort) och i texter som skrivs ut på inköpsordern — ställs frågan **"Ska ordern få en ny revision?"**. **OK** räknar upp revisionen med 1, och **Avbryt** sparar ändringen utan att revisionen ändras.
- Hela orderhuvudet sparas i ett svep, så frågan kommer en gång även om du ändrar flera fält samtidigt.
- Statusändringar, inleveranser och e-postutskick påverkar inte revisionen.
- Revisionen skrivs ut direkt efter ordernumret på inköpsorderns PDF (till exempel **Inköpsorder IO-1024 / 2**), så att leverantören ser vilken version av ordern de har. Utskriften kan stängas av med inställningen **Visa orderns revision på dokument** (se [System](/hjalp/system)).

> **Exempel:** IO-1024 har **Rev** 1 och är skickad. Du ändrar antalet plåt från 100 till 120 och svarar **OK** på frågan, så ordern får **Rev** 2 och PDF:en rubriken **Inköpsorder IO-1024 / 2**. Skriver du sedan bara in leverantörens ordernummer kommer ingen fråga, eftersom det fältet aldrig ger en ny revision.

Sektionen **Historik** längst ner på orderkortet visar orderns egna händelser — se [Händelselogg](/hjalp/system#handelselogg).

## Ordererkännanden

Skickar leverantören ett **ordererkännande** (orderbekräftelse) som PDF eller foto läser gawd in det, föreslår vilken inköpsorder det hör till och fyller i leverantörens ordernummer och leveransdatum. Du granskar förslaget bredvid originalet och trycker **Bekräfta ordern** — först då ändras inköpsordern.

Ordererkännandet kan komma in på tre sätt:

- **Inköp → Ordererkännanden.** Dra och släpp filerna på uppladdningsytan eller klicka **Ladda upp filer** (PDF, JPEG eller PNG, högst 20 MB per fil och högst 20 åt gången). gawd letar upp leverantören och inköpsordern ur texten.
- **Läs in ordererkännande…** i knappraden på inköpsorderkortet (när ordern är Utkast, Skickad, Bekräftad eller Delvis mottagen). Du väljer filen och hamnar direkt på granskningen med den ordern vald. Finns samma fil redan tar gawd dig till den befintliga posten.
- **E-post.** Med en egen e-postlåda för ordererkännanden (System → Fakturaskanning, se [E-postlåda för ordererkännanden](/hjalp/system#e-postlada-for-ordererkannanden)) läses bifogade ordererkännanden in av sig själva, med källan **E-post**.

Varje fil får ett eget **OE**-nummer. Listan har:

- flikarna **Att granska**, **Inlästa**, **Avvisade** och **Alla**
- ett filter på **Källa** (**Uppladdad**, **Från inköpsordern**, **E-post**)
- kolumnerna **Nr**, **Inkommen**, **Källa**, **Fil**, **Leverantör**, **Inköpsorder** (länk till ordern), **Lev. ordernr**, **Leveransdatum** och **Status** (**Ny**, **Tolkad**, **Inläst**, **Avvisad**).

> **Exempel:** Exempel Stålhandel AB mejlar en PDF där det står "Er order IO-1024", deras ordernummer 55871 och "Leverans v. 47". Du drar filen till **Inköp → Ordererkännanden**. gawd föreslår IO-1024, fyller i 55871 och sätter leveransdatumet till fredag 20 november, märkt **Osäker — kontrollera mot originalet**. Stämmer det med originalet trycker du **Bekräfta ordern**.

### Vad som läses

gawd läser PDF:ens textlager och hittar:

- leverantören
- vårt ordernummer (till exempel IO-1005, eller leverantörens "Er order")
- leverantörens eget ordernummer
- ordererkännandets datum
- leveransdatumet. Står leveransen som en vecka, till exempel "v. 49", blir datumet **fredagen** den veckan och fältet märks **Osäker — kontrollera mot originalet**.

Foton och inskannade PDF utan textlager läses inte av reglerna. Då visas bilden bredvid ett tomt förslag, och du fyller i fälten för hand eller trycker **Tolka med AI**.

**Tolka med AI.** När AI-tolkning är inställd för ordererkännanden (System → Fakturaskanning, **Läge för ordererkännanden**, se [AI-tolkning](/hjalp/system#ai-tolkning)) finns knappen **Tolka med AI** på granskningssidan.

- AI:n läser också raderna: leverantörens artikelnummer, antal, à-pris och leveransdatum per rad.
- Raderna kopplas till inköpsorderns rader på leverantörens artikelnummer, vårt artikelnummer eller antal och pris. En rad som skiljer sig från ordern får **Ändra antal** / **Ändra pris** att kryssa i.
- Med läget **Automatiskt när reglerna inte räcker** tolkar AI:n av sig själv ett ordererkännande som är ett foto eller en inskannad PDF, eller där reglerna inte hittade inköpsordern eller leveransdatumet.
- Leverantören och inköpsordern matchas alltid här i gawd, och inget ändras på inköpsordern förrän du trycker **Bekräfta ordern**.

### Granska ett ordererkännande

Klicka på en post i listan. **Originalet** ligger till vänster och förslaget till höger. Fälten är:

- **Inköpsorder** — leverantörens öppna inköpsorder att välja bland, förvald till den som gawd föreslår. Byter du order visas den orderns rader. Hittades leverantören inte finns inget att välja; läs då in ordererkännandet från inköpsorderkortet i stället.
- **Leverantörens ordernummer** (högst 50 tecken) och **Bekräftat leveransdatum** — förifyllda ur ordererkännandet, annars ur ordern. Det du skriver skrivs aldrig över av **Tolka igen**.
- **Raderna** — **Artikel**, **Beställt**, **Mottaget**, **À-pris**, **Önskat** och **Bekräftat**. Ett datum du skriver på en rad gäller bara den raden; lämnar du fältet tomt följer raden ordern. När ordererkännandet har rader som hör till orderraderna visas dess antal, pris och datum bredvid (märkt **Erk.**). Skiljer sig antal eller pris kan du kryssa **Ändra antal** och **Ändra pris** per rad; omarkerat ändras inget.
- **Leverantörens pris och standardpriset** — får raden ett nytt pris (eller har den redan ordererkännandets pris) och skiljer sig det från leverantörens pris i artikelns leverantörskatalog eller från artikelns standardpris, visas en rad under orderraden. Där väljer du för varje orderrad för sig:
  - **Uppdatera leverantörens pris** skriver priset i leverantörskatalogen. Det är priset som gäller för radens antal som ändras: staffelsteget när ett steg gäller, annars grundpriset. Leverantörens pris ändras bara när katalogen har samma valuta som inköpsordern; annars, eller när leverantören inte finns i artikelns leverantörskatalog, står det varför.
  - **Uppdatera standardpris** skriver priset per grundenhet i kronor, omräknat med inköpsorderns kurs, som artikelns standardpris. Det kräver behörigheten **Artiklar** och gäller inte tillverkade artiklar, vars standardpris kommer från kalkylen.

  Inget är förvalt, och på en legorad visas inga av valen — dess pris hör till operationen.

Under förslaget kan kontrollerna som tolkningen gjorde visas, och ett fält som inte är säkert märks **Osäker — kontrollera mot originalet**. **Tolka igen** läser filen på nytt.

> **Exempel:** Ordererkännandet på IO-1024 har plåten för 1 080 kr per skiva, mot orderns 1 100 kr. Du kryssar **Ändra pris** på raden, och under den visas att priset skiljer sig från leverantörens pris i katalogen. Kryssar du också **Uppdatera leverantörens pris** får katalogen 1 080 kr när du bekräftar — i staffelsteget om ett steg gäller för radens antal, annars som grundpris.

### Bekräfta ordern

**Bekräfta ordern** gör allt i en enda transaktion på den valda inköpsordern:

- skriver **Leverantörens ordernummer** och **Bekräftat leveransdatum** på ordern;
- sätter bekräftat datum på de rader du fyllt i, och rader utan datum får samma fyllning som vid **Bekräfta** (önskat datum blir bekräftat där inget redan är bekräftat);
- ändrar antal och pris på de rader du kryssat för — och bara då ökas orderns revision, en gång. Datum och nummer ger ingen ny revision. Antalet kan aldrig bli lägre än det som redan är mottaget;
- uppdaterar leverantörens pris och standardpriset där du kryssat för det. Båda syns sedan i artikelns prishistorik;
- sätter ordern till **Bekräftad** om rutan **Bekräfta ordern (status Bekräftad)** är ikryssad (förval). Är ordern redan Bekräftad eller Delvis mottagen behåller den sin status.

Det går alltså också på en redan bekräftad order, till exempel när leverantören skickar ett reviderat ordererkännande — de nyare datumen gäller.

- Kommer någon rad nu efter att det den täcker behövs, visar den inlästa posten rutan **Kommer för sent för behovet** med raderna (se [Till — vad raden täcker](#till-vad-raden-tacker)).
- Posten får status **Inläst** och visar vem som gjorde det och när, med länk till ordern.
- Ordern måste vara öppen; en stängd eller avbruten order nekas.

> **Exempel:** Två dagar senare skickar stålhandeln ett reviderat ordererkännande där diskhoarna kommer en vecka senare. Du läser in det och trycker **Bekräfta ordern** igen. Ordern behåller status **Bekräftad** och får ingen ny revision, eftersom bara ett datum ändrades. Behövs diskhoarna till en tillverkningsorder före det nya datumet visar posten rutan **Kommer för sent för behovet**.

### Dokument på inköpsordern

Filen följer med inköpsordern: fliken **Dokument** har avsnittet **Ordererkännanden** med OE-numret (länk till granskningen), filnamnet (öppnar filen i en ny flik), datum och status.

### Avvisa, Återställ och Ta bort

- **Avvisa…** flyttar ett ordererkännande som inte ska läsas in (fel mottagare, en dubblett) till **Avvisade**; du anger en **Orsak**.
- **Återställ** lägger tillbaka det under **Att granska**.
- **Ta bort** tar bort posten och filen för alltid och finns bara på avvisade ordererkännanden — ett inläst är inköpsorderns dokument.

## Inleverans

**Inköp → Inleverans** är rutinen för att rapportera mottagning av hela inköpsorder på en gång. En rad med en **tjänst** räknas upp på ordern men läggs aldrig i lager — [tjänster lagerförs inte](/hjalp/artiklar#artikeltyper).

1. **Välj order** i fältet **Inköpsorder**. Sök på ordernummer, leverantör, artikelnummer eller benämning — till nytta när följesedeln bara visar leverantörens artiklar, inte vårt IO-nummer. Varje träffrad visar datum, status och antal restrader.
   - Så länge ingen order är vald visas i stället tabellen **Mottagbara ordrar** under sökfältet: samtliga ordrar i status **Skickad**, **Bekräftad** eller **Delvis mottagen**, nyast först. Klicka på ordernumret för att välja ("Inga ordrar väntar på inleverans." om listan är tom).
   - Från inköpsorderkortet når du rutinen med ordern förvald via knappen **Inleveransrutinen**.
2. **Välj Lagerplats**, som gäller hela rapporteringen. Väljer du en [spärrad lagerplats](/hjalp/lager#sparrade-lagerplatser) (märkt *(spärrad)*) hamnar godset i karantän och räknas inte förrän spärren släpps eller godset flyttats. **Bokför per** är förifyllt med i dag och gäller också hela rapporteringen, se nedan.
3. **Fyll i antalen.** Radtabellen visar per rad, allt i radens enhet: **Beställt** (totalt antal på raden), Enhet, **Mottaget** och **Rest** (beställt minus mottaget, det som återstår att leverera in).
   - Fältet **Ta emot nu** är förifyllt med restantalet — om inte rutan **Inleverans** under **Rest som förslag i antalsfältet** i [System → Inställningar](/hjalp/system#installningar) är omarkerad; då börjar fältet tomt.
   - Justera antalen. Rader som sätts till 0 eller lämnas tomma hoppas över. Är alla tomma får du beskedet "Ingen rad har något antal att ta emot. Fyll i Ta emot nu." och ingenting bokförs.
   - Antalet räknas om till grundenheten när saldot bokförs.
4. **Klicka Rapportera inleverans.** Varje rad bokförs som ett inleveranssaldo i lagret och orderstatusen uppdateras (**Delvis mottagen** tills allt är mottaget, därefter **Stängd**). Eventuella fel visas per rad.

Enstaka rader kan fortfarande tas emot direkt på inköpsorderkortet med **Ta emot leverans**.

> **Exempel:** Godset till IO-1024 kommer: 60 skivor plåt av 100 och alla 20 diskhoar. Lisa väljer IO-1024 och lagerplatsen A1 och ändrar plåtens **Ta emot nu** från 100 till 60. Efter **Rapportera inleverans** är ordern **Delvis mottagen**, och plåten har 40 kvar i **Rest**.

**Spårade artiklar:**

- En rad på en **serienummerstyrd** artikel (nummer vid inleverans) har fältet **Skanna nummer** med ett nummer per styck; alla krävs. Varje styck blir ett eget kvitto som kan ångras för sig — se [Serienummer](/hjalp/lager#serienummer).
- En rad på en **batchstyrd** artikel har fältet **Batch** (skriv eller skanna leverantörens batchnummer; tomt blir inköpsorderns nummer) och knappen **Dela på flera batcher** för en rad som kommer i flera batcher — se [Batchnummer och spårbarhet](/hjalp/lager#batchnummer-och-sparbarhet).
- En batchstyrd rad har också fältet **Utgångsdatum (valfritt)**.

**Överleverans.** Hur mycket mer än beställt som får tas emot på en rad styrs av inställningen **Tillåten överleverans på inköpsorder (%)** under [System → Inställningar](/hjalp/system#installningar). Standard är 0 (aldrig mer än beställt), och ett tomt fält betyder ingen gräns.

- Överleveransen tas emot i samma inleverans — skriv in hela det mottagna antalet i **Ta emot nu** (eller **Antal** i dialogen).
- En rad som blivit fullt mottagen visas inte längre i inleveransen, och radens antal kan inte ändras till mindre än det som tagits emot.
- Går antalet över gränsen avvisas raden med ett felmeddelande som anger den tillåtna procentsatsen.

**Lego-rader avrapporterar operationen automatiskt — och bokför inget inleveranssaldo för raden.** När en rad som är knuten till en lego-operation (skapad från [Inköpsförslag](#lego-rader)) inlevereras rapporteras det mottagna antalet som **Antal OK** på tillverkningsorderns operation. Material som är kopplat till operationen dras enligt de vanliga reglerna.

- Till skillnad från vanliga rader bokförs **inget** inleveranssaldo för raden: en lego-rad köper en operation på artikeln som redan tillverkas, inte gods.
- Är lego-operationen tillverkningsorderns **sista** operation läggs det mottagna antalet in i lager som tillverkningsorderns färdiga varor (artikeln själv, inte en inköpsrad), och ordern blir **Klar** när hela antalet kommit — se [Tillverkning](/hjalp/tillverkning#inleverans-fran-sista-operationen). Annars lagerförs det färdiga godset när en senare operation rapporteras eller ordern slutförs.
- Den inleverans som gör raden fullt mottagen markerar samtidigt operationen som **Klar**.
- Bekräftelsen visar hur många legooperationer som avrapporterades.
- Är tillverkningsordern redan **Klar** avrapporteras operationen som en [efterrapportering](/hjalp/tillverkning#efterrapportera-pa-en-klar-order) — inga fler färdiga varor läggs in.
- Kan operationen inte avrapporteras (till exempel för att tillverkningsordern är Stängd) registreras mottagningen på ordern ändå, och en varning visas på raden.

> **Exempel:** TO-1042 bygger 10 stativ, och den sista operationen, Op 30 Pulverlackering, görs av Exempel Ytbehandling AB på IO-1035. När de 10 lackade stativen tas emot på IO-1035 rapporteras 10 som **Antal OK** på Op 30, stativen läggs i lager som TO-1042:s färdiga varor och tillverkningsordern blir **Klar**. Ingen inköpsrad läggs i lager.

**Materialbrist på legorader.** Dras det material som hör till lego-operationen och saldot inte räcker styr inställningen **Materialbrist vid rapportering** (System → Inställningar, se [Tillverkning](/hjalp/tillverkning#materialbrist-vid-rapportering)):

- Med **Varning** får du frågan "Det saknas ingående delar: … Rapportera ändå?" **innan** inleveransen bokförs — svarar du nej bokförs ingenting.
- Med **Spärr** bokförs inleveransen ändå, men operationen avrapporteras inte och en varning visas på raden. Fyll på lagret och rapportera operationen från TO-kortet.

### Etiketter och pallkort vid inleverans

Efter **Rapportera inleverans** visas raden **Skriv ut för det som togs emot:** med knapparna **Etiketter** och **Pallkort**.

- De gäller det som just togs emot, även när en annan rad gav ett fel.
- Knapparna försvinner när du väljer en annan order, skannar nästa leverans, rapporterar igen eller ångrar från notisen.
- Samma knappar finns i sektionen **Inleveranser** på inköpsorderkortets flik **Mottagning** (se [Ångra inleverans](#angra-inleverans)).
- Rader med en tjänst får ingen etikett.

**Etiketter** öppnar etikettdialogen med samma format som artikeletiketterna: **A4-ark (70 × 37 mm, 24 per ark)** med **Börja på etikett** eller **Etikettskrivare (100 × 50 mm)**, och **Antal per etikett**. Formatet du väljer kommer webbläsaren ihåg till nästa gång. Varje inleverans får en etikett:

- **Artikelnumret** står stort med det mottagna antalet och enheten bredvid. Under dem står benämningen.
- Under benämningen står **inköpsordern** och **leverantören**, **Mottagen** med datumet och **lagerplatsen**, och **batchen** (med utgångsdatum) eller **serienumret**.
- Artikelnumret står också som **streckkod** (Code 128) längst ner, så att etiketten kan skannas. Ett artikelnummer som inte kan bli en streckkod (å, ä, ö, eller för långt) får en QR-kod i hörnet.

En serienummerrad får en etikett per serienummer. Lagret skrivs ut framför lagerplatsen bara när **Flera lager** är påslaget.

**Pallkort** öppnar pallkortsdialogen med en ruta per inlevererad rad. Den fungerar som utleveransens: **Totalt antal**, **Antal kolli** och antal per kolli. Med flera rader hoppar **Antal kolli** 0 över raden. Pallkortet har rubriken **PALLKORT** och **INLEVERANS** och skrivs på övre halvan av arket så att det kan vikas. Det visar:

- **Artikelnummer**, **Benämning**, **Antal** och **Kolli 1 av 2**,
- **Leverantör** och **Inköpsorder**,
- **Lagerplats** och **Mottagen** (datum och tid, eller bara datumet för en inleverans per ett tidigare datum),
- **Mottagen av** och, när de finns, **Batch** och **Serienummer**.

Artikelnumret och inköpsordern får en streckkod eller QR-kod efter inställningen **Kod på pallkort** (se [Inställningar](/hjalp/system#installningar)). En serienummerinleverans hamnar på ett kort med numren i rutan **Serienummer**. En ångrad inleverans kan inte skrivas ut.

> **Exempel:** Lisa har tagit emot 60 skivor plåt och 20 diskhoar på IO-1024. Hon klickar **Pallkort**, sätter **Antal kolli** 0 på diskhoarna och delar plåten på två kollin med 30 skivor. Två pallkort skrivs ut, *Kolli 1 av 2* och *Kolli 2 av 2*, med IO-1024, leverantören och lagerplatsen A1.

### Inleverans per ett tidigare datum

En leverans som kom men inte registrerades kan bokföras per dagen den kom. Välj den dagen i **Bokför per**. Fältet återgår till i dag när du väljer en annan order.

- **Lagret:** godset räknas in i lagervärderingen och bokslutets **Lagerförändring** per det datumet. Priset är inköpsorderns som vanligt.
- **Mottagen:** ordern räknas som mottagen det datumet i [leveransprecisionen](/hjalp/rapporter#leveransprecision), i artikelns **Inleveranslogg**, i [Fakturaunderlag](#fakturaunderlag) och i listan **Inleveranser** på ordern.

En **legorad** inlevereras alltid per i dag, eftersom inleveransen rapporterar operationen på tillverkningsordern. Har ordern legorader är **Bokför per** därför spärrat. En rad med en tjänst får datumet, men läggs inte i lager.

Datumet vägras på samma sätt som för en justering, se [Bokför per ett tidigare datum](/hjalp/lager#bokfor-per-ett-tidigare-datum).

> **Exempel:** Plåten till IO-1024 kom fredag 13 november, men ingen hann registrera den. På måndagen väljer Lisa 2026-11-13 i **Bokför per**. Lagervärderingen och leveransprecisionen räknar då med att plåten kom på fredagen, och listan **Inleveranser** visar fredagens datum med måndagen under **Registrerad**.

### Skanna i inleveransen

Överst i rutinen finns skanningsfältet (**Skanna inköpsorder, artikel eller lagerplats…**). Skanna med handskanner eller med knappen **Kamera**, precis som på [Artiklar & lager → Skanna](/hjalp/lager#skanna). På en telefon görs inleveransen i [mobildelen](/hjalp/mobilen#inleverans), med samma regler. Under fältet visas vad den senaste skanningen gjorde; en varning visas i rött (och telefonen vibrerar, där det går).

**Inköpsordern** väljer ordern.

- Inköpsorderns PDF har ordernumret som streckkod uppe till höger (inställningen **Streckkod på inköpsorder** under [System → Inställningar](/hjalp/system#installningar), på som standard), så en utskriven order kan skannas direkt.
- En order som inte är **Skickad**, **Bekräftad** eller **Delvis mottagen** kan inte väljas ("IO-1006 kan inte tas emot — Utkast").
- Har du redan räknat något på en annan order frågar rutinen först — **Byt order** släpper det räknade.

**Lagerplatsens etikett** (LP-koden) väljer **Lagerplats**. En plats som inte har något saldo kan vara inaktiv — den aktiveras igen när varorna tas emot på den.

**Artikeln** — artikelnumret eller **Streckkod (EAN)** på förpackningen — räknar en enhet på artikelns rad, i radens enhet.

- Den första artikelskanningen på en order nollställer de förifyllda restantalen, och raden **Räknar skannade artiklar — rader med 0 tas inte emot.** visas: det är bara det du har räknat som tas emot.
- Antalen kan rättas för hand när som helst (Enter i fältet flyttar tillbaka markören till skanningsfältet), och **Fyll i restantal** går tillbaka till restantalen.
- Skannas mer än restantalet varnar rutinen ("… — mer än restantalet"). Om överleveransen godtas avgör inställningen för överleverans när du rapporterar.
- En artikel som inte finns på ordern ("… finns inte på IO-…") eller som redan är helt mottagen räknas inte.
- Ligger artikeln på flera rader räknas skanningen på raden med **tidigast leveransdatum** först (radens bekräftade datum, annars orderns bekräftade, sedan det önskade; rader utan datum sist, sedan radordningen) och går vidare till nästa rad när den är fylld.
- Rader med en **tjänst** (till exempel frakt) räknas inte heller — de behåller sitt restantal när skanningen börjar och skrivs för hand.

**GS1-koder** (se [Skanna](/hjalp/lager#skanna) — skannern ska skicka gruppseparatorn, **Ctrl+]** i skanningsfältet):

- På en batchstyrd rad räknas +1, och **Batch** och **Utgångsdatum (valfritt)** fylls i om de är tomma (det du skrivit själv står kvar). Är batchen en annan än radens läggs en ny batchdel till med 1 (**Dela på flera batcher**).
- På en serienummerrad läggs numret i radens lista, och antalet blir antalet nummer. Ett nummer som redan finns varnar och räknas inte. Skannas en serienummerrad utan nummer räknas den inte — nästa kod som inte är plats, artikel eller order tas som dess serienummer.
- På en ospårad rad räknas +1 som förut och kodens övriga fält ignoreras.

**Artikel innan ordern är vald.** Skannar du en artikel utan att ha valt order letar rutinen upp de mottagbara ordrar som väntar på artikeln. Finns den bara på en order väljs ordern och skanningen räknas. Finns den på flera visas de under **Ordrar som väntar på …** — klicka på ordernumret, så räknas skanningen på den ordern (**Visa alla** visar hela listan igen).

Avsluta med **Rapportera inleverans** som vanligt.

> **Exempel:** Johan skannar streckkoden på den utskrivna IO-1024 och sedan etiketten på lagerplatsen A1. Han skannar EAN-koden på var och en av de 20 diskhoarnas kartonger, och diskhoarnas rad räknas upp till 20 medan plåtens rad står på 0. Efter **Rapportera inleverans** tas bara diskhoarna emot.

## Avsändning lego

**Inköp → Avsändning lego** (`/inkop/avsandning`) rapporterar gods som du skickar till en legoleverantör — det som leverantören ska behandla (ytbehandla, lacka, svetsa …) innan det kommer tillbaka på [inleveransen](#inleverans).

Avsändningen är en logg: den **påverkar inte lagret** och ändrar inte orderstatusen. Materialet på tillverkningsordern dras först när legoraden **inleveras**, som förut.

1. **Välj order** i fältet **Inköpsorder** (bara Utkast, Skickad, Bekräftad och Delvis mottagen med minst en legorad) eller klicka på ordernumret i tabellen **Inköpsordrar med legorader**. Du når också rutinen med ordern förvald:
   - från inköpsorderkortet via knappen **Avsändning**
   - från tillverkningsorderns operationsrad via **⋯ → Avsändning IO-…** (en post per öppen inköpsorder som köper operationen; kräver rättigheten Inköp).
2. **Fyll i vad som skickas.** Tabellen visar bara orderns legorader:
   - **Artikel**
   - **Lego för** (tillverkningsorder, operationsnummer och benämning), med artikelns **Ytbehandling** och **Färg** i dämpad text under — bara de som är ifyllda, till exempel *Ytbehandling: Förzinkad · Färg: RAL 9010*
   - **Beställt** och **Skickat** (det som redan rapporterats och inte ångrats)
   - **Att skicka**, förifyllt med beställt minus skickat (aldrig under 0), och **Kolli**, förifyllt med 1.

   Skriv över vad som skickas. Rader med 0 hoppas över. Skickar du mer än beställt visas en varning, men du kan ändå rapportera.
3. **Skriv en valfri Anteckning och klicka Rapportera avsändning.** Dialogen **Pallkort** öppnas direkt. Antal kolli är förifyllt från raden, och totalen delas jämnt över kollina. Ändra per kolli vid behov och klicka **Skriv ut**.

**Pallkortet till legoleverantören** skrivs på leverantörens språk. Det innehåller:

- artikel och antal
- legoleverantören och dess adress
- **Färdigt gods levereras till** (inköpsorderns [Leveransadress](#skapa))
- **Ytbehandling** och **Färg**
- **Inköpsorder** (kodad som streckkod) och **Tillverkningsorder** (med operation)
- **Skickat av**.

Kortet är kompakt så att det går att vika.

> **Exempel:** 10 stativ från TO-1042 ska pulverlackeras av Exempel Ytbehandling AB på IO-1035. Johan öppnar **Avsändning** på IO-1035, där **Att skicka** redan är 10, ändrar **Kolli** till 2 och klickar **Rapportera avsändning**. Pallkortsdialogen delar stativen 5 och 5 på två kollin, och lagersaldot är oförändrat tills lackeringen kommer tillbaka och inlevereras.

Under tabellen visar loggen **Avsändningar** varje avsändning med tid, **Skickat av**, raderna (antal, enhet och kolli) och anteckning, nyast först.

- **Pallkort** skriver ut korten igen.
- **Ångra…** tar tillbaka hela avsändningen efter en bekräftelse: **Skickat** minskar med lika mycket, och avsändningen visas överstruken med *Ångrad* och vem som ångrade. En ångrad avsändning har inget pallkort.

Samma logg finns på inköpsorderkortets flik **Avsändning**.

## Fakturaunderlag

**Inköp → Fakturaunderlag** är arbetslistan över **inlevererade inköpsorder som väntar på en leverantörsfaktura**. Det är vyn du stämmer av inkommande leverantörsfakturor mot: varje rad är en inköpsorder som (helt eller delvis) tagits emot.

Listan visar en rad per inköpsorder med:

- **Ordernr** (länk till orderkortet) och **Leverantör**
- **Mottaget** — senaste inleveransdatum
- **Mottaget värde** — summan av mottaget antal × à-pris
- **Fakturastatus**.

Som standard visas bara **ej fakturerade** order. Filtret uppe till höger växlar mellan **Ej fakturerade**, **Fakturerade** och **Alla**, och du kan filtrera på leverantör och söka på ordernummer/leverantör.

- Är ordern ännu inte fakturerad visas knappen **Skapa faktura**. Den öppnar dialogen **Ny leverantörsfaktura** förifylld på ordern: orderns rader hämtas som fakturaunderlag (mottaget antal, IO-matchade), och du fyller bara i leverantörens fakturanummer och kontrollerar beloppen (se [Leverantörsfakturor](#leverantorsfakturor) nedan).
- Är ordern redan fakturerad visas **Fakturerad** med en länk till leverantörsfakturan. En avbruten faktura räknas inte som fakturerad — ordern ligger då kvar i arbetslistan.

> **Exempel:** IO-1024 har fått 60 skivor plåt à 1 100 kr, så raden i Fakturaunderlag visar **Mottaget värde** 66 000 kr. När stålhandelns faktura kommer klickar du **Skapa faktura**, skriver deras fakturanummer och jämför beloppen med pappret. Därefter är ordern borta ur **Ej fakturerade** och står under **Fakturerade** som **Fakturerad**, med länk till fakturan.

## Leverantörsfakturor

**Inköp → Leverantörsfakturor** är leverantörsreskontran — registret över mottagna leverantörsfakturor. Varje faktura får ett eget internt registreringsnummer i **LF**-serien, utöver leverantörens eget fakturanummer. Samma fakturanummer kan återanvändas för olika leverantörer, men inte två gånger för samma leverantör.

### Från faktura till betald

En leverantörsfaktura går igenom fyra steg, och fakturakortet visar dem överst: **Utkast → Godkänd → Betalning → Betald**. Under stegen står vad nästa steg är.

1. **Registrera** fakturan — från [Fakturainkorgen](#fakturainkorg), från [Fakturaunderlag](#fakturaunderlag) eller med **+ Ny leverantörsfaktura**. Den blir ett **Utkast**.
2. **Godkänn** den på fakturakortet. Då bokförs den och hamnar under fliken **Att betala**.
3. **Betala** den på ett av två sätt:
   - **Skapa betalfil** — gawd skriver en betalfil som du laddar upp i internetbanken, se [Betalfiler](#betalfiler). Fakturan står som **I betalfil BO-7** tills filen är exporterad, och sedan som **Skickad till banken**.
   - **Registrera betalning…** — när fakturan redan är betald i internetbanken.
4. **Betald** blir fakturan av sig själv: när betalningen registreras, eller — med en betalfil — när bankens debiteringsavi läses in under **Bankfiler** eller med **Bekräfta utförd** på betalfilen, se [Bekräfta betalningar](#bekrafta-betalningar).

> **Exempel:** Stålhandelns faktura på 82 500 kr kommer till Fakturainkorgen och registreras som **Utkast**. Ekonomiansvarig klickar **Godkänn**, och fakturan bokförs och hamnar under **Att betala**. Den läggs i betalfilen BO-7 och står som **I betalfil BO-7**, efter exporten som **Skickad till banken**, och blir **Betald** när bankens debiteringsavi läses in.

### Listan och flikarna

Flikarna ovanför listan visar ett steg i taget:

| Flik | Visar |
|---|---|
| **Alla** | Alla fakturor |
| **Att godkänna** | Utkast som väntar på **Godkänn** |
| **Att betala** | Godkända fakturor med ett öppet belopp — även de som ligger i en betalfil som inte är exporterad än |
| **Väntar på banken** | Fakturor i en betalfil som är skickad till banken men inte bekräftad |
| **Betalda** | Betalda fakturor |

Under flikarna står vad du gör i fliken.

- Kolumnen **Status** visar var fakturan står: **Utkast**, **Att betala**, **I betalfil BO-7**, **Skickad till banken · BO-7**, **Betald** eller **Avbruten**.
- **Förfaller** är rött och märkt *förfallen* när datumet har passerat och fakturan inte är betald.
- **Öppet** visar vad som återstår att betala (– för utkast och avbrutna fakturor).
- I den smala listan bredvid fakturakortet väljer du samma lägen med knapparna överst.
- Exporten (CSV och Excel) har kolumnerna **Betalning**, **Betalfil** och **Öppet belopp**.

### Betala från listan

Under **Att betala** har varje rad en kryssruta. När du kryssar i fakturor visas antalet och summan per valuta, och två knappar:

- **Skapa betalfil** skapar en betalfil av de valda fakturorna och öppnar den, se [Skapa betalfil](#skapa-betalfil). Det går inte med en kreditfaktura (den kvittas med **Registrera betalning…**), med en leverantör som saknar betalningsuppgifter eller innan **System → Bank** är ifyllt — texten under knapparna säger vad som hindrar.
- **Registrera betalning…** öppnar dialogen **Registrera betalning** med de valda fakturorna ikryssade, för fakturor som redan är betalda i internetbanken. En betalning gäller en leverantör och en valuta, så knappen är avstängd när du har valt fakturor från flera leverantörer eller i flera valutor. Dialogen fungerar som [Registrera betalning](#registrera-betalning) under **Betalningar**, och efteråt visar en notis betalningens UTB-nummer.

En faktura som redan ligger i en betalfil kan inte kryssas i. Samma kryssrutor och knappar finns under [Öppna poster](#oppna-poster).

### Skapa en faktura

Klicka **+ Ny leverantörsfaktura**. I huvudet anges **Leverantör**, **Leverantörens fakturanummer**, **Fakturadatum**, **Förfallodatum**, **Nettobelopp**, **Momskod**, **Momssats**, **Momsbelopp**, **Bruttobelopp** och **Notering**. Beloppen i huvudet matas in från pappersfakturan och är det som gäller — så att frakt och öresavrundning alltid stämmer.

**Momsen förifylls.**

- **Momskod** förifylls från leverantören: leverantörens egen **Momskod (förval)**, annars koden som härleds ur dess land, se [Land och momskod](#land-och-momskod). Väljer du en annan leverantör byts koden.
- Koden styr **Momssats**. En svensk momskod med moms ger sin egen sats (**Moms 25 %** ger 25 %). Omvänd moms, **Momsfri** och **Inköp varor utanför EU (importmoms separat)** — där leverantören inte debiterar någon moms — ger **0 %**. Då är **Momssats** låst (avstängd, med texten *Låst till 0 % — momskoden tar ingen debiterad moms.*), så att fakturan inte kan sparas med en moms som **Godkänn** sedan avvisar.
- När du fyller i **Nettobelopp** räknas **Momsbelopp** ut som nettobeloppet × **Momssats**, och **Bruttobelopp** som netto + moms. Med en kod som inte tar någon moms blir **Momsbelopp** alltså 0.
- Skriver du själv i **Momsbelopp** eller **Bruttobelopp** rörs fältet inte längre. Välj en annan **Momskod** (eller, för en svensk momskod, **Momssats**) så räknas momsen om igen.
- Skriver du ändå ett momsbelopp på en kod som inte tar någon visar dialogen *Momsbelopp ska vara 0 med den här momskoden — fakturan kan annars inte godkännas. Välj en svensk momskod om leverantören har debiterat moms.*

Kontrollera alltid beloppen mot pappersfakturan.

Visas en varning under **Momskod** eller **Leverantör** är den bara en upplysning, aldrig ett hinder: *Leverantören har annan valuta än SEK men land Sverige — kontrollera landet på leverantörskortet.* betyder att leverantören troligen har fel **Land**. Landet styr den förvalda momskoden, så en utländsk leverantör som står som **SE** får svensk moms i stället för omvänd moms.

> **Exempel:** Fakturan från Exempel Stålhandel AB har netto 66 000 kr. Med leverantörens **Moms 25 %** fyller gawd i **Momsbelopp** 16 500 kr och **Bruttobelopp** 82 500 kr. En faktura från Exempel Edelstahl GmbH får i stället **Inköp varor från EU 25 %**, **Momssats** låses till 0 % och **Momsbelopp** blir 0.

**Rader.** Rader kan läggas till med **Beskrivning**, **Artikel** (valfri — frakt- och avgiftsrader saknar artikel), **Antal**, **À-pris** och **Momskod**.

- **Momskod** tom betyder **Följer fakturan (…)**, med fakturans kod i parentes. Annars får raden en egen momskod, till exempel frakt med svensk moms på en faktura i övrigt med omvänd moms.
- Det är huvudets **Momsbelopp** som bokförs; radens momskod styr vilket kostnadskonto och vilken omvänd moms raden får.
- Radens belopp räknas ut automatiskt (Antal × À-pris).
- Rader kan också läggas till i efterhand på fakturakortet så länge fakturan är i **Utkast**.

**Hämta underlag från inköpsorder.** När leverantören är vald visas **Hämta underlag från inköpsorder** med en lista över leverantörens inlevererade order (status Delvis mottagen, Mottagen eller Stängd).

1. Välj en order.
2. Välj **Mottaget antal** (bara inlevererade rader, med mottaget antal) eller **Beställt antal** (alla rader, med beställt antal).
3. Klicka **Hämta orderrader**.

Raderna fylls i som en förhandsgranskning där enskilda rader kan tas bort innan du sparar. À-priset tas från orderraden, och varje rad blir automatiskt IO-matchad (se nedan). Är **Nettobelopp** tomt fylls det i från radsumman, och momsen och bruttobeloppet räknas ut därifrån som ovan. Raderna följer fakturans **Momskod**. Har leverantören inga inlevererade order visas i stället en upplysning, och du kan mata in raderna för hand som vanligt.

**Betalas till en annan leverantör.** Ibland kommer fakturan från någon annan än leverantören du beställde av, till exempel ett factoringbolag eller ett moderbolag.

- Välj då leverantören du beställde av under **Leverantör** (så att dess inköpsorder går att hämta), kryssa i **Betalas till en annan leverantör** och välj leverantören fakturan ska betalas till under **Betalas till**.
- Fakturan registreras på den leverantören — det är den som syns i reskontran och får betalningen — medan raderna förblir matchade mot inköpsordern.
- På fakturakortet kan leverantören ändras under **Leverantör (betalas till)** så länge fakturan är ett **Utkast**. Valutan följer då med från den nya leverantören, och bytet loggas i **Historik** som **Leverantör bytt**.

> **Exempel:** Exempel Fästelement AB har sålt sina fordringar till ett factoringbolag, och fakturan ska betalas dit. Du väljer Exempel Fästelement AB under **Leverantör** och hämtar raderna från IO-1036, kryssar i **Betalas till en annan leverantör** och väljer factoringbolaget under **Betalas till**. I reskontran står fakturan på factoringbolaget, men raderna är fortfarande matchade mot IO-1036.

### Leverantörsfaktura i utländsk valuta

Fakturan registreras i **leverantörens valuta**. Står leverantören som EUR anger du beloppen i EUR, och fälten heter då **Nettobelopp (EUR)**, **Momsbelopp (EUR)** och **Bruttobelopp (EUR)**. Texten *Leverantören fakturerar i EUR — ange beloppen i EUR. Kursen räknar om dem till SEK, och fakturan bokförs i SEK när den godkänns.* påminner om det. För en faktura i SEK ändras ingenting.

**Kurs.** Under **Fakturadatum** visas fältet **Kurs (SEK per 1 EUR)**.

- Det förifylls med kursen för fakturadatumet — Riksbankens dagskurs (senaste bankdag före eller på datumet), eller en egen kurs från [Ekonomi & lön → Valutakurser](/hjalp/ekonomi#valutakurser).
- Under fältet står varifrån kursen kommer: *Riksbanken 2026-10-23. Källa: Sveriges Riksbank.*, *egen kurs i Valutakurser 2026-10-23*, *manuell* (du har skrivit kursen själv) eller *inköpsorderns kurs*.
- Ändrar du **Fakturadatum** hämtas kursen på nytt — men inte över en kurs du själv har skrivit i fältet. Väljer du en leverantör med annan valuta börjar fältet om för den valutan.
- Skriver du i fältet gäller din kurs. **Använd kursen för fakturadatumet** (visas då) tar tillbaka den uppslagna.
- Hittas ingen kurs visas *Ingen kurs för EUR 2026-10-24 — ange kursen själv*, och du skriver den från fakturan eller bankens kurslista. Är fakturan kopplad till en inköpsorder i samma valuta används i sista hand inköpsorderns växelkurs.
- Utan kurs vid **Skapa faktura** avvisas fakturan med samma text.

**Momslagens regel.** Mervärdesskattelagen (8 kap. 21 §) kräver att beloppet räknas om till kronor med den senaste kurs som Riksbanken eller ECB har publicerat när den beskattningsgrundande händelsen inträffar — oftast leveransen, inte alltid fakturadatumet. Kursen för fakturadatumet är förvalet; skiljer sig leveransdagen ändrar du **Kurs** (i utkast, se nedan). Kursen gäller både momsen och kostnaden.

Under beloppsfälten visas **I SEK vid godkännande: netto … kr · moms … kr · brutto … kr** — vad fakturan bokförs som, se [Bokföring av leverantörsfakturan](#bokforing-av-leverantorsfakturan). Rader som hämtas från en inköpsorder kommer med orderns à-priser — kontrollera att de är i fakturans valuta; beloppen i huvudet är det som gäller.

> **Exempel:** Exempel Edelstahl GmbH fakturerar 1 000 EUR med fakturadatum 23 oktober 2026, och **Kurs (SEK per 1 EUR)** förifylls med Riksbankens 11,131. Raden **I SEK vid godkännande** visar att fakturan bokförs som 11 131 kr. Levererades varorna en annan dag ändrar du **Kurs** till kursen för leveransdagen innan du godkänner.

**Valuta på fakturakortet.**

- Raden överst visar **Kurs: 11,131 · Riksbanken 2026-10-23. Källa: Sveriges Riksbank** och, för en godkänd faktura, **Öppet belopp** i fakturans valuta med det bokförda värdet i kronor — *Öppet belopp: 1 000,00 EUR (11 131,00 kr bokfört)*.
- Rubrikerna i radlistan får valutan (**À-pris (EUR)**, **Belopp (EUR)**).
- Efter **Godkänn** visar kortet **Nettobelopp i SEK**, **Momsbelopp i SEK** och **Bruttobelopp i SEK** — leverantörsskulden som bokfördes — under beloppen i fakturans valuta.

**Kursen i ett utkast.** I utkast har huvudet fältet **Kurs (SEK per 1 EUR)** och, under beloppen, raden **I SEK vid godkännande**; båda visar det som sparas. Fältet visar den sparade kursen med källan under.

- Ändrar du **Fakturadatum** slår gawd upp kursen för det nya datumet — fältet visar den direkt och **Spara faktura** sparar den — utom när den sparade kursen är en som du själv har skrivit: den ligger kvar.
- Skriver du en kurs i fältet gäller den (källa *manuell*) och sparas som den är. **Använd kursen för fakturadatumet** (visas när kursen är skriven eller sparad av dig) tar tillbaka den automatiska kursen — fältet visar då kursen för fakturadatumet och **Spara faktura** sparar den.
- Byter du **Leverantör (betalas till)** till en med samma valuta behålls kursen, och en kurs du skrivit i samma sparning följer med.
- Byter du till en leverantör med annan valuta ersätts fältet **Kurs** av en notis — fakturan får den nya valutan när du sparar och kursen hämtas för fakturadatumet. En kurs du skrivit gäller bara den gamla valutan och sparas inte. Kontrollera beloppen, som då gäller den nya valutan.

**Äldre utkast utan kurs.** Ett utkast som sparades i utländsk valuta innan kurser fanns saknar bekräftad kurs. Kortet varnar *Fakturan är i EUR men kursen är inte bekräftad (ett äldre utkast utan kurs), och fakturan kan inte godkännas före dess. Kursen för fakturadatumet visas i Kurs nedan — Spara faktura bekräftar den, eller skriv in en egen kurs.* Fältet **Kurs** visar då kursen för fakturadatumet (hittas ingen visas *Ingen kurs för EUR …* och du skriver kursen själv), och **Godkänn** avvisas tills kursen är sparad.

### Momskod och omvänd moms

Fakturans **Momskod** gäller alla rader utan egen momskod och det som blir över av **Nettobelopp** efter raderna (frakt och avgifter som bara står i huvudet).

- På fakturakortet ändras den i huvudet så länge fakturan är ett **Utkast**. I kolumnen **Momskod** i radlistan står radens egen kod, eller **Följer fakturan**. Efter **Godkänn** visar kortet bara koden.
- Bara aktiva momskoder för inköp kan väljas — svensk moms och momsfritt, inköp från EU, inköp utanför EU och omvänd betalningsskyldighet i Sverige. Importmomskoderna används bara för [importmomsen](/hjalp/ekonomi#importmoms).

| Momskod | När |
|---|---|
| **Moms 25 %**, **12 %**, **6 %** | Leverantören har debiterat svensk moms — huvudets **Momsbelopp** är den moms som bokförs |
| **Momsfri** | Ingen moms |
| **Inköp varor från EU 25 %** (och 12 / 6 %), **Inköp tjänster från EU 25 %** | Köp från ett annat EU-land — leverantören debiterar ingen moms, du redovisar den själv |
| **Inköp tjänster utanför EU 25 %** | Tjänster från ett land utanför EU |
| **Inköp varor i Sverige, omvänd betalningsskyldighet**, **Inköp tjänster i Sverige, omvänd betalningsskyldighet** | Svenska leverantörer som inte debiterar moms (t.ex. byggtjänster, skrot) |
| **Inköp varor utanför EU (importmoms separat)** | Varor från ett land utanför EU — ingen moms på fakturan; importmomsen bokförs på tullbeslutet, se [Importmoms](/hjalp/ekonomi#importmoms) |

Under **Momskod** står en förklaring när koden inte tar någon debiterad moms:

- För **Inköp varor från EU 25 %** och de andra omvända koderna: *Leverantören debiterar ingen moms med den här momskoden — gawd beräknar momsen när fakturan godkänns och bokför den som både utgående och ingående moms.*
- För **Momsfri**: *Momsfritt — leverantören debiterar ingen moms på fakturan.*
- För **Inköp varor utanför EU (importmoms separat)** finns ingen omvänd moms — varan importeras och momsen bokförs separat — och förklaringen är i stället *Varor från ett land utanför EU: leverantören debiterar ingen svensk moms. Importmomsen redovisas separat när tullbeslutet kommer — se Bokför importmoms i Momsrapporten.* Importmomsen bokförs alltså aldrig på leverantörsfakturan utan med **Bokför importmoms** när tullbeslutet kommer, se [Importmoms](/hjalp/ekonomi#importmoms).

**Beräknad moms (omvänd).** Med en omvänd momskod är **Momsbelopp** 0 — leverantören har inte debiterat någon moms. gawd beräknar i stället momsen på underlaget och visar den i avsnittet **Beräknad moms (omvänd)** på fakturakortet, med **Momskod**, **Underlag** och **Moms** per kod och en **Summa**.

- Det är samma beräkning som bokförs när fakturan godkänns: momsen krediteras som utgående moms och debiteras som ingående moms (till exempel 2614 → ruta 30 och 2645 → ruta 48). Ingen moms läggs på skulden — **Bruttobelopp** är det som ska betalas.
- Avsnittet visas bara när fakturan har omvända rader — alltså aldrig för **Inköp varor utanför EU (importmoms separat)**.
- På en faktura i utländsk valuta är **Underlag** och **Moms** i SEK: fakturans netto omräknat med kursen, eftersom momsen beräknas på beloppet i kronor.

> **Exempel:** Exempel Edelstahl GmbH fakturerar 10 000 kr med **Inköp varor från EU 25 %**. **Momsbelopp** är 0, och **Beräknad moms (omvänd)** visar underlaget 10 000 kr och momsen 2 500 kr. Vid **Godkänn** bokförs 2 500 kr både som utgående och ingående moms, och leverantörsskulden blir 10 000 kr.

**Varningar på kortet.** Överst på fakturakortet (utom på en makulerad faktura) visas fakturans varningar i en varningsruta. De hindrar aldrig något — **Godkänn** bokför det fakturan säger — utan pekar ut de två typiska misstagen:

- *Momskoden MP25 har 25 % moms men fakturan har inget momsbelopp — kontrollera momskoden (utlandsköp ska ha en omvänd kod)* — en svensk momskod med moms täcker en del av en faktura med nettobelopp, men fakturan har inget **Momsbelopp**. Oftast är det ett utlandsköp som borde ha en omvänd kod, eller ett bortglömt belopp.
- *Leverantören har annan valuta än SEK men land Sverige — kontrollera landet* — leverantörens **Land** är troligen fel.

**Moms på en kod utan moms.** Har fakturan ett **Momsbelopp** men en momskod som inte tar någon debiterad moms (omvänd moms, momsfritt eller import) varnar kortet: *Fakturan har momsbelopp, men momskoden … tar ingen debiterad moms (omvänd moms, momsfritt eller import). Välj en svensk momskod eller ange momsbelopp 0.* **Godkänn** avvisas då (**"Fakturan har moms, men momskoden tar ingen debiterad moms (omvänd moms, momsfritt eller import) — välj en svensk momskod eller ange momsbelopp 0."**). Välj en svensk momskod eller sätt **Momsbelopp** till 0.

### Underlag — leverantörens faktura

Leverantörens egen faktura sparas som **underlag** på leverantörsfakturan, så att verifikationen och dess underlag finns på samma ställe.

- I **+ Ny leverantörsfaktura** finns fältet **Underlag — leverantörens faktura (PDF/bild)**. Välj en eller flera filer (PDF, JPEG eller PNG, max 20 MB per fil), så laddas de upp när fakturan skapas.
- På fakturakortet finns avsnittet **Underlag** med filerna — klicka på filnamnet för att öppna fakturan — och ett filval för att ladda upp fler, till exempel en sida som kom senare.

Underlaget är **räkenskapsinformation** och ska enligt bokföringslagen sparas i sju år. Därför gäller:

- Så länge fakturan är **Utkast** kan en fil tas bort med **Ta bort** (om fel fil valdes).
- Efter **Godkänn** — och på en avbruten faktura — kan underlag bara **läggas till**, aldrig tas bort.
- Varje uppladdning och borttagning loggas i fakturans **Historik** (**Underlag uppladdat**/**Underlag borttaget**), och för varje fil sparas en kontrollsumma (SHA-256, visas när du håller muspekaren över filnamnet) som visar att filen är oförändrad sedan uppladdningen.

Underlagen lagras i databasen och följer därmed med i varje säkerhetskopia (se [Säkerhetskopiering](/hjalp/system#sakerhetskopiering)).

### IO-matchning

En fakturarad kan kopplas till en rad på en inköpsorder.

- Artikeln måste vara densamma, annars nekas kopplingen.
- Leverantören behöver inte vara densamma — fakturan kan betalas till en annan leverantör än den du beställde av (se ovan). På fakturakortet erbjuds rader från fakturaleverantörens inköpsorder och från fakturans egen inköpsorder.
- Systemet visar pris- och antalsavvikelse mot ordern/mottaget.
- Matchningen påverkar inte lagersaldot — lagret bokfördes redan vid inleveransen.

> **Exempel:** Fakturaraden för plåten är kopplad till IO-1024, där á-priset är 1 100 kr och 60 skivor är mottagna. Fakturan tar 1 120 kr för 62 skivor, och kortet visar att både priset och antalet avviker, så att du kan fråga stålhandeln innan du godkänner.

### Betalningsreferens

**Betalningsreferens** är antingen **OCR** (från leverantörens inbetalningskort, kontrolleras med kontrollsiffra) eller **Meddelande**.

- Referensen kan ändras i utkast och på godkända fakturor, men inte medan fakturan ingår i en betalfil (*Ingår i betalfil BO-7*).
- Utan referens skickas "Faktura {fakturanummer}".
- Till ett bankkonto får meddelandet vara högst 12 tecken, så där skickas bara fakturanumret.

> **Exempel:** Fakturan 10045 saknar OCR. Till leverantörens bankgiro skickas meddelandet "Faktura 10045", men till ett bankkonto bara "10045".

### Statusflöde

Statusflödet är **Utkast → Godkänd → Betald**:

- **Godkänn** flyttar Utkast → Godkänd. Har du ändrat fakturahuvudet utan att spara sparar **Godkänn** det först, och knappen är spärrad medan fältet för **Lägg till rad** är ifyllt (lägg till raden eller töm fältet först). Samtidigt **bokförs** fakturan automatiskt, se [Bokföring av leverantörsfakturan](#bokforing-av-leverantorsfakturan) nedan.
- **Betald** sätts automatiskt — det finns ingen knapp för det. Så snart en registrerad betalning stänger fakturans öppna post helt (se [Leverantörsreskontra](#leverantorsreskontra) nedan) blir statusen Betald av sig själv, och en makulerad betalning som gjorde detta öppnar fakturan igen till **Godkänd**.
- **Avbryt** frågar först och går från Utkast eller Godkänd → Avbruten. Avbryts en **Godkänd** faktura bokförs samtidigt en **omföring** av attestens verifikat. En **Godkänd** faktura med registrerade betalningar kan inte avbrytas — makulera betalningarna först.

Avbruten är ett slutläge. Betald kan gå tillbaka till Godkänd (se ovan), men aldrig längre än så — det finns ingen väg tillbaka till Utkast. Huvud och rader kan bara ändras i läget **Utkast**.

| Status | Betydelse |
|---|---|
| Utkast | Registrerad; huvud och rader redigerbara |
| Godkänd | Godkänd för betalning (låst för redigering, bokförd) |
| Betald | Öppet belopp 0 — kan öppnas igen till Godkänd om betalningen makuleras |
| Avbruten | Avbruten, bara möjligt från Utkast eller Godkänd utan registrerade betalningar (slutläge) |

De fakturor som rör en viss artikel syns även i sektionen **Leverantörsfakturor** på artikelkortets Inköp-flik (se [Artiklar](/hjalp/artiklar)).

Sektionen **Historik** längst ner på fakturakortet visar fakturans egna händelser — se [Händelselogg](/hjalp/system#handelselogg).

### Kostnadsställe och projekt på fakturan

Finns det kostnadsställen eller projekt (se [Kostnadsställen och projekt](/hjalp/ekonomi#kostnadsstallen-och-projekt)) har fakturahuvudet fälten **Kostnadsställe** och **Projekt**, som gäller alla rader utan egna. Varje rad kan få egna i **Lägg till rad**.

- Listan **Kostnadsställe** har, när raden har en artikel, valen **Varugruppens förval** (kostnadsstället som varugruppen är inställd på, om något) och **Följer fakturan** (raden får inget eget kostnadsställe utan tar fakturans). Utan artikel finns bara **Följer fakturan**.
- Listan **Projekt** har **Följer fakturan**, som lämnar projektet till huvudet.
- Kolumnen **Kostnadsställe / projekt** visar vad raden har.
- Förval är leverantörens **Kostnadsställe (förval)** (leverantörskortet, fliken **Villkor & frakt**), annars varugruppens, och inköpsorderns **Projekt** när underlaget hämtas från en inköpsorder.
- Objekten bokförs på kostnadsraden när fakturan godkänns; restraden tar alltid fakturans objekt.

> **Exempel:** Exempel Stålhandel AB har **Kostnadsställe (förval)** Produktion, och IO-1024 har projektet Storköksprojektet. Hämtar du underlaget från IO-1024 får fakturan Produktion och projektet i huvudet. Rader som står på **Följer fakturan** bokförs på dem när fakturan godkänns.

### Bokföring av leverantörsfakturan

**Godkänn** bokför fakturan automatiskt — du behöver aldrig knappa in något verifikat för hand. Verifikatet hamnar i serien **L** (Leverantörsfakturor) och får beskrivningen **Leverantörsfaktura LF-… (leverantörens fakturanummer) — leverantörens namn**. Attesten och verifikatet sker i ett och samma steg: antingen blir båda av, eller ingetdera.

**Fakturadatum styr bokföringsperioden.** Verifikatet dateras med fakturans **Fakturadatum**, inte med dagens datum — det är alltså fakturadatumets period som måste vara öppen. Är perioden låst: ändra **Fakturadatum** på utkastet (huvudet är redigerbart i **Utkast**) eller lås upp perioden under **Ekonomi & lön → Räkenskapsår**.

Konteringen utgår från **huvudets** belopp, som du matat in från pappersfakturan:

- **Leverantörsskuld** krediteras med **Bruttobelopp** (standardkonto **2440 Leverantörsskulder**).
- **Ingående moms** debiteras med **Momsbelopp** på momskodens konto för ingående moms (**2640 Ingående moms** för svensk moms, se [Momskoder](/hjalp/ekonomi#momskoder)).
- **Kostnaden** debiteras rad för rad. För svensk moms, momsfritt och *Inköp varor utanför EU* gäller: har radens artikel en varugrupp med en konteringsregel styr regeln kostnadskontot; annars används standardkontot **4010 Inköp material och varor**. Rader utan artikel (frakt, avgifter) hamnar alltid på standardkontot.
- **Omvänd moms.** För en omvänd momskod (till exempel **Inköp varor från EU 25 %**) styr bara en konteringsregel för varugruppen och exakt den momskoden kostnadskontot. Annars används momskodens eget kostnadskonto (4515 för EU-varor, 4535 för EU-tjänster, 4531 för tjänster utanför EU, 4415/4425 för omvänd betalningsskyldighet i Sverige) — aldrig "Alla momskoder"-regeln eller standardkontot, så att underlaget alltid hamnar i rätt ruta. Den beräknade momsen krediteras som utgående moms och debiteras som ingående moms (se [Momskod och omvänd moms](#momskod-och-omvand-moms)), och kostnaden är nettobeloppet — ingen moms ligger på leverantörsskulden.
- **Skillnaden mellan Nettobelopp och radernas summa** — frakt och öresavrundning som inte ligger på egna rader — bokförs på fakturans momskod (för svensk moms på standardkontot). Det blir ingen egen rad i verifikatet om beloppet hamnar på ett konto som någon av fakturans övriga rader redan bokförs på med samma kostnadsställe och projekt — då slås beloppen ihop till en rad per konto. Har fakturan inga rader alls hamnar hela nettobeloppet där.

> **Exempel:** Stålhandelns faktura har netto 66 000 kr, moms 16 500 kr och brutto 82 500 kr. Plåtraden är 65 500 kr, och 500 kr frakt står bara i huvudet. Utan konteringsregel för plåtens varugrupp bokför **Godkänn** 2440 kredit 82 500, 2640 debet 16 500 och 4010 debet 66 000 — frakten slås ihop med plåten, eftersom båda hamnar på 4010.

**Faktura i utländsk valuta.** Allt i verifikatet är i SEK:

- Leverantörsskulden är exakt **Bruttobelopp** × kursen avrundat till ören (*Bruttobelopp i SEK* på kortet).
- Momsen bokförs som **Momsbelopp** × kursen, och varje rad som radbeloppet × kursen.
- Det som raderna inte förklarar — frakt och öresavrundning — tas av den sista kostnadsraden, så att verifikatet alltid går ihop.
- Omvänd moms beräknas på kronbeloppet (fakturans netto i SEK).
- Verifikatets beskrivning får valuta, belopp och kurs: **Leverantörsfaktura LF-… (leverantörens fakturanummer) — leverantörens namn, EUR 1 234,00 à 11,131000**.
- Leverantörsreskontran (öppet belopp, förfallolistan, betalningar) fortsätter att räknas i fakturans valuta; det bokförda värdet i kronor visas bredvid.

På fakturakortet visas **Verifikat L-…** med en länk till verifikatet (till exempel **L-2026-12**: serie, räkenskapsår och löpnummer). Numret är en länk för den som har behörighet till [Ekonomi](/hjalp/ekonomi) (administratörer och användare vars behörighetsgrupp ger Ekonomi, se [Behörighetsgrupper](/hjalp/system#behorighetsgrupper)); för andra visas det som text. Det är attesten som ger fakturan sitt L-verifikat — betalningen bokförs separat, i sin egen serie **U**, när den registreras i [Leverantörsreskontra](#leverantorsreskontra) nedan.

**Avbryt** på en **Godkänd** faktura bokför en **omföring** av attestens verifikat — samma konton och belopp, men debet och kredit ombytta, daterad i dag och med beskrivningen **Makulering LF-… (leverantörens fakturanummer) — leverantörens namn**. Verifikat raderas aldrig, de rättas.

- Har verifikatet redan förts om för hand under **Ekonomi & lön → Verifikat** (**Omför**) och den omföringen är **bokförd** sker ingen ny omföring — makuleringen går igenom ändå.
- Ligger den manuella omföringen kvar som **Utkast** stoppas däremot makuleringen. Ett utkast är ingen rättelse i bokföringen (det går fortfarande att ta bort), så fakturan förblir **Godkänd** tills utkastet bokförs eller tas bort.
- Länken **Verifikat** på fakturakortet (attestens verifikat) står kvar efter **Avbryt**, även på en makulerad faktura — medvetet, så att spåret syns.
- Fakturor som godkändes innan automatkonteringen fanns saknar verifikat och makuleras rakt av.

**Om bokföringen inte går att genomföra stoppas åtgärden.** Fakturan behåller då sin status (**Utkast** vid Godkänn, **Godkänd** vid Avbryt) och inget nummer bränns i verifikatserien — nästa verifikat fortsätter obrutet. Det händer i dessa fall:

- **Bokföringsperioden är låst** — för fakturadatumet vid Godkänn, för dagens datum vid Avbryt. Lås upp perioden under **Ekonomi & lön → Räkenskapsår** (**Lås upp period**, motivering krävs) och försök igen.
- **Inget räkenskapsår täcker datumet.** Lägg upp räkenskapsåret under **Ekonomi & lön → Räkenskapsår** först — perioderna skapas automatiskt.
- **Ett konto som konteringen behöver saknas eller är inaktivt** i kontoplanen. Lägg upp eller aktivera kontot under **Ekonomi & lön → Kontoplan** (**Förifyll BAS-urval** lägger in hela standardurvalet på en gång).
- **Huvudets belopp går inte ihop.** **Nettobelopp** + **Momsbelopp** måste vara exakt **Bruttobelopp**.
- **Fakturan har moms men momskoden tar ingen debiterad moms** — omvänd moms, momsfritt eller import. Välj en svensk momskod eller sätt **Momsbelopp** till 0.
- **Fakturan är i utländsk valuta men saknar kurs.** Gäller bara ett äldre utkast som sparades innan kurser fanns: **Godkänn** avvisas med *Fakturan är i utländsk valuta men saknar kurs — ange kursen innan fakturan godkänns.* Fältet **Kurs** i huvudet visar kursen för fakturadatumet: bekräfta den med **Spara faktura** (eller skriv en egen kurs först) och godkänn igen.
- **Fakturans bruttobelopp är noll.** Det finns ingenting att bokföra.

## Fakturainkorg

**Inköp → Fakturainkorg** tar emot leverantörsfakturor som PDF, foto eller e-post och tolkar dem till ett **förslag**. Du granskar förslaget bredvid originalet och trycker **Skapa leverantörsfaktura** — då skapas en leverantörsfaktura som **utkast**, med filen som underlag. Fakturan attesteras och bokförs sedan som vanligt (se [Leverantörsfakturor](#leverantorsfakturor)): **inget sker automatiskt**, varken attest eller bokföring.

Sidan och inställningarna kräver menyn **Inköp**. Inställningarna under **System → Fakturaskanning** är bara för administratörer, se [Fakturaskanning](/hjalp/system#fakturaskanning).

### Ladda upp och fota

Överst på sidan finns uppladdningsytan. **Dra och släpp** en eller flera filer på den, eller klicka **Ladda upp filer**. Filerna ska vara PDF, JPEG eller PNG, högst 20 MB per fil och högst 20 filer åt gången. På en mobil visas också **Fota faktura**, som öppnar kameran — fota fakturan rakt uppifrån med hela sidan i bild.

Under uppladdningsytan visas resultatet:

- vilka filer som lästes in, med länk till posten (till exempel **FI-12**)
- vilka som redan fanns i inkorgen (*finns redan i inkorgen som FI-7 (Tolkad)*)
- vilka som inte kunde läsas in, med orsak (till exempel *Filtypen stöds inte — ladda upp PDF, JPEG eller PNG*).

En dubblett eller en felaktig fil stoppar inte de övriga filerna. Samma fil kan inte ligga i inkorgen två gånger; en avvisad fil räknas inte som dubblett. Varje fil får ett eget **FI**-nummer.

> **Exempel:** Du drar tre PDF:er till uppladdningsytan. Två blir FI-12 och FI-13, och den tredje visas som *finns redan i inkorgen som FI-7 (Tolkad)* eftersom den laddades upp i förra veckan. De två nya hamnar under **Att granska**.

### E-postlådan

gawd kan också läsa en e-postlåda och lägga fakturorna i brevens bilagor i inkorgen, se [Fakturaskanning](/hjalp/system#fakturaskanning). Posterna har då **E-post** som **Källa**, med avsändaren efter.

- Bilagor av typen PDF läses in. JPEG och PNG läses bara in när brevet saknar PDF, och små bilder (till exempel signaturlogotyper) hoppas över.
- Andra filtyper, som XML, läses inte in.
- Högst 10 bilagor per brev läses in.
- Brevet flyttas till mappen för inlästa.

### E-faktura

Leverantörer som skickar e-faktura via Peppol hamnar i inkorgen av sig själva när **Ta emot e-faktura** är påslaget under [System → E-faktura](/hjalp/system#mottagning). Posterna har **E-faktura** som **Källa** och är redan tolkade ur e-fakturans XML — leverantör, fakturanummer, datum, belopp, betalningsreferens och rader fylls i utan att någon text behöver läsas ur en PDF. Granska och skapa leverantörsfakturan som vanligt; gawd skapar aldrig fakturan åt dig.

- **Mottagen via Peppol** visar avsändaren och när fakturan kom. En post från testmiljön märks **Testläge (sandlåda)**.
- Skickade leverantören en PDF som bilaga visas den som originalet. Annars ritar gawd en **Visningskopia av e-faktura** att granska mot, och den blir fakturans underlag. Visningskopian skriver antal, à-pris och momssats som leverantören angav dem (upp till fyra decimaler, till exempel 25,5 %), radens rabatt och tillägg under raden och, i summeringen, fakturans **Rabatt**, **Tillägg** och **Förskott** — raderna går att räkna ihop till **Att betala**.
- **Ladda ned original (XML)** hämtar e-fakturan som den kom; bilagorna i den listas med nedladdningslänkar. XML-filen sparas som räkenskapsinformation och finns kvar även när posten är **Skapad**: leverantörsfakturan visar den under Underlag som **E-faktura (original, XML)**.
- **Tolka med AI** finns inte för e-fakturor, eftersom uppgifterna redan är exakta. **Tolka igen** finns kvar och läser XML-filen på nytt — använd den efter **Skapa leverantör** så att en ny leverantör matchas mot fakturan.
- Kommer samma faktura två gånger (samma avsändare och fakturanummer) skapas ingen ny post; det syns som **Dubblett** i mottagningsloggen.
- Bifogar leverantören samma PDF på flera e-fakturor (till exempel sina allmänna villkor som första bilaga) blir varje faktura ändå en egen post. Från den andra fakturan används gawds **Visningskopia av e-faktura** som fil, med anmärkningen att den bifogade PDF:en redan finns i inkorgen för en annan e-faktura. Finns samma PDF redan som en uppladdad eller mejlad post räknas e-fakturan som dubblett, eftersom det är samma faktura.

### Listan

Flikarna ovanför listan väljer vad som visas:

- **Att granska** — fakturor som är **Ny**, **Tolkad** eller **Osäker** (förval).
- **Skapade** — fakturor som blivit leverantörsfakturor.
- **Avvisade** — fakturor som avvisats.
- **Alla**.

Kolumnerna är **Nr**, **Inkommen**, **Källa** (**Uppladdad**, **E-post** med avsändare eller **E-faktura**), **Fil**, **Leverantör** (den tolkade), **Fakturanr**, **Att betala** och **Status**. För en **Skapad** faktura visar **Leverantör**, **Fakturanr** och **Att betala** den skapade leverantörsfakturans värden, så som de sparades. Sökfältet söker på filnamn, FI-nummer, avsändare, ämne, leverantör och fakturanummer, och filtret **Alla källor** väljer uppladdade, e-postade eller e-fakturor.

Statusen är:

- **Ny** — filen är inläst men har ännu inte tolkats.
- **Tolkad** — ett förslag finns och alla viktiga fält är säkra.
- **Osäker** — ett förslag finns, men leverantören, fakturanumret, fakturadatumet, förfallodatumet eller beloppet är inte säkert. Kontrollera dem mot originalet.
- **Skapad** — leverantörsfakturan är skapad; registreringsnumret (till exempel **LF-31**) är en länk till den.
- **Avvisad** — fakturan är avvisad.

Aviseringen **Fakturor i inkorgen att granska** på [Aviseringar](/hjalp/aviseringar) och på Översikten räknar fakturorna under **Att granska**.

### Granska en faktura

Klicka på en post i listan. På en bred skärm ligger **Originalet** till vänster och förslaget till höger. På en mobil ligger originalet överst och kan fällas ihop med **Dölj originalet** (och fram igen med **Visa originalet**). En PDF visas i sidan, en bild kan **Förstoras** och **Förminskas**, och **Öppna i ny flik** visar filen i fullstorlek.

Förslaget har samma fält som **+ Ny leverantörsfaktura**: **Leverantör**, **Leverantörens fakturanummer**, **Fakturadatum**, **Förfallodatum**, **Betalningsreferens** (**OCR** eller **Meddelande**), **Inköpsorder**, **Momskod**, **Nettobelopp**, **Momssats**, **Momsbelopp**, **Bruttobelopp**, **Kostnadsställe** och **Projekt** (när sådana finns), **Notering** och **Rader**. Momskoden väljs som på en vanlig leverantörsfaktura, se [Momskod och omvänd moms](#momskod-och-omvand-moms). En leverantör i utländsk valuta får samma **Kurs** som där, se [Leverantörsfaktura i utländsk valuta](#leverantorsfaktura-i-utlandsk-valuta).

**Det du skriver gäller.** Ett fält du har ändrat skrivs aldrig över när du trycker **Tolka igen** eller **Tolka med AI** — den nya tolkningen fyller bara i de fält du inte rört. Skriver du i **Nettobelopp** räknas **Momsbelopp** och **Bruttobelopp** om, tills du skrivit i dem själv.

Ovanför formuläret kan en varningsruta visa:

- kontrollerna som tolkningen gjorde, till exempel att netto + moms inte stämmer med beloppet att betala;
- *Leverantören har redan en faktura med det här fakturanumret* med länk till den, om det är en dubblett;
- **Osäker** — något viktigt fält är inte säkert tolkat;
- om AI-tolkningen misslyckades, med orsaken.

#### Osäker, AI och Inlärt

Under ett fält kan det stå var värdet kommer ifrån eller att det inte är säkert:

- **Osäker — kontrollera mot originalet** — värdet hittades men tolkningen är inte säker på det.
- **Hittades inte — fyll i för hand** — fältet gick inte att läsa ut.
- **AI** — värdet kommer från AI-tolkningen.
- **Inlärt** — värdet hittades med en etikett som gawd lärt sig av en tidigare faktura från samma leverantör. Varje gång du skapar en leverantörsfaktura från inkorgen lär sig gawd var den leverantörens fakturanummer, datum och belopp står, så nästa faktura tolkas säkrare.
- **Från inköpsorder** — värdet eller raden kommer från inköpsordern.

Meddelandena försvinner under ett fält när du själv skrivit i det.

> **Exempel:** Exempel Fästelement AB skriver sitt fakturanummer efter etiketten "Dok.nr", som reglerna inte känner igen, så fältet visar **Hittades inte — fyll i för hand**. Du skriver numret och skapar leverantörsfakturan. På nästa faktura från dem hittas numret efter samma etikett och märks **Inlärt**.

**Reglerna och AI.** Tolkningen använder alltid reglerna först: de läser PDF:ens textlager helt lokalt.

- Reglerna hittar leverantören på organisationsnummer, momsnummer, bankgiro, plusgiro eller IBAN med rätt kontrollsiffra. Ett organisationsnummer med fel kontrollsiffra matchar bara en leverantör som har exakt samma nummer på kortet. Leverantören märks då **Osäker**, med en kontroll om att numret har fel kontrollsiffra.
- Företagets egna nummer (från [Företagsinformation](/hjalp/system#foretagsinformation)) räknas aldrig, eftersom de står på fakturan som köparens.
- Fakturanumret hittas efter en etikett som **Fakturanummer** eller **Fakturanr**, eller i rubriken (*Faktura 10045*).
- Foton och inskannade PDF utan textlager kan inte tolkas av reglerna. Då visas bilden bredvid ett tomt förslag som du fyller i för hand, eller med **Tolka med AI** om den är inställd (se [Fakturaskanning](/hjalp/system#fakturaskanning)).
- **Tolka igen** kör reglerna på nytt. Knappen visas bara för PDF:er med textlager, eftersom reglerna inte kan läsa en bild eller en inskannad PDF. Ett förslag från AI skrivs aldrig över av reglerna.
- **Tolka med AI** visas bara när AI-tolkning är inställd. Knapparna visar **Tolkar…** medan tolkningen pågår — AI-tolkning kan ta upp till en minut, och under tiden kan du inte skapa eller avvisa fakturan.

#### Vad som skickas till AI-tjänsten

Utan en API-nyckel lämnar ingen fil gawd. Med företagets egen API-nyckel skickas **bara fakturafilen och företagets namn och organisationsnummer** till AI-tjänsten (Anthropic), och bara när AI-tolkning körs:

- automatiskt i läget **Automatiskt när reglerna inte räcker** — för e-post bara när avsändaren är en känd leverantör eller användare och e-postservern har verifierat avsändarens domän, så att reklam och förfalskade avsändare inte kostar pengar; högst 100 per dag
- annars när du trycker **Tolka med AI**.

Leverantörsregistret och inköpsordrarna skickas aldrig; leverantören och inköpsordern matchas i gawd på svaret. AI:ns svar är bara ett förslag som du granskar.

#### Leverantör som saknas

Matchar ingen leverantör fakturan visas *Ingen leverantör matchade fakturan.* och knappen **Skapa leverantör**. Den öppnar **Ny leverantör** förifylld med namn, organisationsnummer, VAT-nummer, adress och betalningsuppgifter (bankgiro, plusgiro eller IBAN) från fakturan. När du tryckt **Skapa leverantör** där kommer du tillbaka till fakturan, med den nya leverantören vald.

Passar flera leverantörer visas *Flera leverantörer passar fakturan — välj rätt i listan ovan.*

#### Rader och inköpsorder

Har AI läst raderna visas de under **Rader**, annars är listan tom. Varje rad har **Beskrivning**, **Artikel**, **Antal**, **À-pris** och **Belopp**, kan tas bort med **Ta bort**, och nya rader läggs till med **+ Rad**. En rad som tolkningen inte är säker på märks **Osäker**.

**Artikel** föreslås av gawd och kan bytas eller tömmas med artikelväljaren. En rad som kopplas till en rad på inköpsordern (nedan) får orderradens artikel. Övriga rader — när ingen inköpsorder matchades, eller raden inte finns på ordern — får sin artikel så här:

- leverantörens artikelnummer på fakturan finns som **Leverantörens artikelnummer** hos leverantören på en artikels flik **Inköp** (se [Artiklar](/hjalp/artiklar#inkop));
- annars står vårt eget artikelnummer i radens text. AI:n skriver det som *Ert art.nr …* när leverantören tryckt vårt nummer på fakturan.

En artikel föreslås bara när träffen pekar ut exakt en artikel; annars lämnas fältet tomt. En e-faktura som anger vårt artikelnummer på raden får den artikeln, även när inköpsordern saknar den. Artiklarna föreslås också med **Matcha mot inköpsorder** avstängd. Väljer du en annan artikel på en rad som är kopplad till en orderrad försvinner kopplingen.

**Matcha mot inköpsorder.** Med inställningen **Matcha mot inköpsorder** föreslår gawd vilken inlevererad inköpsorder fakturan hör till (fältet **Inköpsorder**, märkt **Från inköpsorder**).

- Har fakturan inga rader från AI byggs raderna av inköpsordern, som med **Hämta orderrader** i **+ Ny leverantörsfaktura** — mottaget antal och inköpsorderns à-pris, märkta **Från inköpsorder**.
- **Hämta orderrader** med **Mottaget antal** eller **Beställt antal** ersätter raderna med ordern.
- Raderna kopplas till orderraderna så att pris- och antalsavvikelser visas på leverantörsfakturan, se [IO-matchning](#io-matchning).
- Står bara ett nummer utan inköpsorderns prefix på fakturan (till exempel *Ordernummer 1005*) märks förslaget **Osäker** — det kan vara leverantörens eget ordernummer. Är numret på fakturan precis det som står i [Leverantörens ordernummer](#leverantorens-ordernummer) på en av leverantörens inköpsordrar, föreslås den ordern utan att märkas osäker.
- Byter du **Leverantör** töms **Inköpsorder**, raderna från ordern tas bort och övriga rader förlorar sin koppling till orderraderna.

> **Exempel:** Stålhandelns faktura hänvisar till "Ordernummer 55871", som är det nummer du skrev in som **Leverantörens ordernummer** på IO-1024. gawd föreslår IO-1024 utan att märka den osäker och bygger raderna av det mottagna: 60 skivor plåt à 1 100 kr, märkta **Från inköpsorder**. Hade fakturan bara sagt "Ordernummer 1024" hade förslaget märkts **Osäker**.

#### Skapa leverantörsfaktura

**Skapa leverantörsfaktura** skapar leverantörsfakturan som utkast och öppnar den. Filen följer med som **Underlag** och ligger kvar som räkenskapsinformation; den kan inte tas bort från utkastet. Är fakturanumret redan använt för leverantören visas felet och ingenting skapas. Inkorgsposten blir **Skapad** och kan inte ändras.

#### Avvisa, Återställ och Radera

- **Avvisa…** flyttar en faktura som inte ska bokföras (reklam, en dubblett, fel mottagare) till **Avvisade**; du anger en **Orsak**. En avvisad faktura visar orsaken, vem som avvisade och när.
- **Återställ** lägger tillbaka den under **Att granska**.
- **Radera** tar bort posten och filen för alltid och frågar först. Bara en avvisad faktura kan raderas; en skapad faktura sparas som underlag på leverantörsfakturan.

## Leverantörsreskontra

Leverantörsreskontran håller reda på vilka leverantörsfakturor som fortfarande har ett öppet belopp och registrerar de betalningar (utbetalningar) som stänger dem.

### Öppna poster

**Inköp → Öppna poster** listar varje godkänd leverantörsfaktura som fortfarande har ett öppet belopp. Kolumnerna är:

- **Faktura** — registreringsnumret i LF-serien, med leverantörens eget fakturanummer under. Klicka på fakturanumret för att öppna fakturakortet.
- **Leverantör**
- **Förfallodatum** — rött och märkt "förfallen" när datumet har passerat
- **Belopp** och **Öppet belopp** — i fakturans valuta. En EUR-faktura visar till exempel **1 000,00 EUR** med **kurs 11,131** under.
- **Öppet i SEK** — visas när en faktura i utländsk valuta finns på sidan: det öppna beloppets bokförda värde i kronor. Det är den kolumnen du summerar, aldrig valutabelopp tillsammans med kronor.
- **Betalfil** — vilken betalfil fakturan ingår i.

Filtrera på leverantör eller kryssa i **Endast förfallna**; sökfältet matchar registreringsnummer, fakturanummer och leverantörsnamn. Kryssrutorna och knapparna **Skapa betalfil** och **Registrera betalning…** fungerar som under fliken **Att betala**, se [Betala från listan](#betala-fran-listan).

Förfallodatumet räknas fram ur leverantörens betalningsvillkor om fältet lämnas tomt när fakturan registreras (se [Skapa en faktura](#skapa-en-faktura) ovan). Anges det för hand vinner det alltid, och det ändras aldrig i efterhand av sig själv.

> **Exempel:** Stålhandeln har betalningsvillkoret 30 dagar netto, och fakturan daterad 2 november registreras med **Förfallodatum** tomt. Den får förfallodatumet 2 december och står i **Öppna poster** tills den är betald. Från 3 december är datumet rött och märkt "förfallen", och fakturan syns med **Endast förfallna**.

### Registrera betalning

**Inköp → Betalningar** listar alla registrerade betalningar: UTB-nummer, datum, leverantör, belopp i betalningens valuta, konto, verifikat och status. Finns en betalning i utländsk valuta på sidan visas även **Draget i SEK**.

Knappen **+ Registrera betalning** öppnar registreringsformuläret. Samma formulär öppnas som dialog med **Registrera betalning…** på fakturakortet, under fliken **Att betala** och under **Öppna poster** — då med leverantören given och fakturorna ikryssade.

1. Välj **Leverantör** — leverantörens öppna poster hämtas in i en tabell nedanför. Till skillnad från kundreskontran finns ingen OCR-sökning här: leverantörsfakturor matchas alltid manuellt mot posterna. En faktura som ligger i en betalfil är märkt **I betalfil BO-7** och kan inte kryssas i — den blir betald när banken bekräftar betalfilen.
2. Kryssa i de fakturor betalningen gäller. Varje ikryssad rad visar leverantörens **Fakturanr**, **Öppet belopp** och ett redigerbart **Belopp**, förifyllt med öppet belopp. En betalning kan inte blanda valutor: har du kryssat i en EUR-faktura är fakturor i andra valutor avstängda (*En betalning kan inte blanda valutor — välj bara fakturor i EUR*). Fältet till höger om beloppet visar direkt vad som händer:
   - **Stänger posten** — beloppet matchar öppet belopp exakt.
   - **Stänger posten · avskrivning X,XX kr** — beloppet ligger inom toleransen (se nedan) men matchar inte exakt; mellanskillnaden bokförs som öres-/kronutjämning och posten stängs ändå.
   - **Delbetalning · rest X,XX kr** — beloppet ligger utanför toleransen; posten förblir öppen med resten kvar.
   - **Beloppet överstiger öppet belopp** — beloppet är för högt även med toleransen inräknad; posten kan inte stängas med det beloppet.
   - **Beloppet måste ha samma tecken som öppet belopp** — en kreditfaktura (negativt öppet belopp) kräver ett negativt belopp och en vanlig faktura ett positivt. Förhandsvisningen säger även **Ange ett belopp** när fältet är tomt och **Ange ett belopp skilt från 0** vid 0. Står någon av de röda texterna är **Registrera betalning** inaktiv tills beloppet är rättat.

   En leverantörs kreditfaktura har ett negativt öppet belopp — beloppet på dess rad anges också negativt.
3. Hur mycket en betalning får missa öppet belopp med och ändå räknas som fullt betald ställs in under **Ekonomi & lön → Konteringsregler** som **Betalningstolerans (kr)** — samma inställning som styr kundreskontrans betalningar. På en faktura i utländsk valuta räknas toleransen om till fakturans valuta med fakturans kurs, och texten vid raden anger valutan (**Stänger posten · avskrivning 0,44 EUR**).
4. Fyll i **Betalkonto** (förvalt till kontot under Ekonomi → Konteringsregler → **Bank/betalkonto**, samma standardvärde som kundreskontran), **Betalningsdatum** (dagens datum förvalt) och en valfri **Notering**. **Summa** räknas fram automatiskt som summan av de ikryssade radernas belopp — för en SEK-betalning är det detta belopp som bokförs mot betalkontot.
5. För en faktura i utländsk valuta, fyll i **Belopp i SEK (draget från kontot)** och eventuell **Bankavgift** — se [Utbetalning i utländsk valuta](#utbetalning-i-utlandsk-valuta).
6. Klicka **Registrera betalning**.

> **Exempel:** Betalningstoleransen är 1 kr. Stålhandelns faktura har öppet belopp 82 500,40 kr, och banken drog 82 500,00 kr. Du skriver 82 500,00 i **Belopp**, och raden visar **Stänger posten · avskrivning 0,40 kr**. Hade du skrivit 80 000 hade det stått **Delbetalning · rest 2 500,40 kr**.

**Kvittning av kreditfaktura.** Kryssar du i poster vars belopp tar ut varandra helt inom samma betalning — till exempel en leverantörs kreditfakturas negativa belopp mot en vanlig fakturas positiva, utan att någon av raderna hamnar inom toleransen och får en avskrivning — blir betalningens **Summa** 0 och inget verifikat bokförs, eftersom inga pengar har rört sig i banken. Det är en ren kvittning mellan leverantörens egna poster, och listan visar **—** i kolumnen **Verifikat** för en sådan betalning.

> **Exempel:** Exempel Fästelement AB har skickat en kreditfaktura på −1 250 kr för fel skruv och en ny faktura på 1 250 kr. Du kryssar i båda i samma betalning, med −1 250 och 1 250 som belopp. **Summa** blir 0, båda posterna stängs, och inget verifikat bokförs.

### Utbetalning i utländsk valuta

En faktura i EUR betalas i EUR: **Belopp** och **Summa** är i fakturans valuta, men banken drar kronor från betalkontot. Därför frågar formuläret även efter:

- **Belopp i SEK (draget från kontot)** — vad som faktiskt lämnade bankkontot, inklusive bankens avgift.
  - Fältet förifylls med kursen för **Betalningsdatum** × beloppet. Hjälptexten säger vilken kurs: *Förifyllt med kursen 11,20 för 2026-10-24 × 1 000,00 EUR. Källa: Sveriges Riksbank.* — källtexten står med när kursen är Riksbankens.
  - Det är beloppet på kontoutdraget som ska gälla — **skriv av det därifrån**. Skriver du i fältet slutar gawd att räkna om det.
  - Hittas ingen kurs lämnas fältet tomt med en upplysning. Utan belopp avvisas betalningen (*En betalning i EUR behöver beloppet i SEK som drogs från kontot.*).
- **Bankavgift** — bankens avgift i kronor, om du vet den. Avgiften ingår i beloppet som drogs från kontot och bokförs som **Bankkostnader** i stället för att hamna i kursdifferensen.

Under fälten visar formuläret vad betalningen leder till: **Avräknas mot skulden: 11 131,00 kr (bokfört värde).** och **Kursvinst 31,00 kr** eller **Kursförlust 12,50 kr** (eller **Ingen kursdifferens**). Det är samma uträkning som sparas.

> **Exempel:** Fakturan från Exempel Edelstahl GmbH på 1 000 EUR bokfördes till 11 131 kr. Enligt kontoutdraget drog banken 11 150 kr, varav 50 kr i avgift. Du skriver 11 150 i **Belopp i SEK (draget från kontot)** och 50 i **Bankavgift**: betalningen avräknar 11 131 kr mot skulden, 50 kr blir bankkostnad och formuläret visar **Kursvinst 31,00 kr**.

**Bokföring.** Utbetalningen bokförs i serien **U**, allt i SEK:

- Leverantörsskulden debiteras med det bokförda värdet av det som betalas — kronorna fakturan bokades till. En delbetalning tar sin andel och den sista betalningen resten, så en faktura betald i flera delar frigör exakt sin skuld.
- Betalkontot krediteras med **Belopp i SEK**.
- **Bankavgift** debiteras på **Bankkostnader**.
- Skillnaden bokförs som **Kursförlust** (mer kronor lämnade banken än skulden bokades till) eller **Kursvinst**.

Standardkontona **Kursvinst**, **Kursförlust** och **Bankkostnader** ställs in under [Ekonomi & lön → Konteringsregler](/hjalp/ekonomi#standardkonton). Verifikatets beskrivning får betalningens valuta och belopp: **Betalning UTB-… — leverantörens namn, EUR 1 000,00**.

Efter **Registrera betalning** visar sidan en notis med resultatet — *Betalning UTB-12 registrerades — Kursvinst 31,00 kr.* Betalningskortet visar **Belopp**, **Draget från kontot**, **Bankavgift** och kursdifferensen, med fakturans kurs och **Avräknat i SEK** per rad. På fakturakortet har tabellen **Betalningar** kolumnen **Avräknat i SEK**. Att **Makulera** en betalning bokför en omföring av hela verifikatet, kursdifferensen och bankavgiften inräknade, och fakturan öppnas igen med sitt bokförda värde.

En kvittning (**Summa** 0) flyttar inga pengar och tar varken **Belopp i SEK** eller **Bankavgift**. Har de kvittade fakturorna olika kurser blir det ändå en kursdifferens, och formuläret visar den.

Fakturor i utländsk valuta kan också betalas med en betalfil (se [Utlandsbetalningar](#utlandsbetalningar)). Då anger du **Belopp i SEK** och **Bankavgift** per post i **Bekräfta utförd** — eller så hämtas de ur bankens debiteringsavi — och utbetalningen bokförs på samma sätt som här.

**Betalningar på fakturakortet.** Har fakturan betalningar visas de i en egen sektion **Betalningar** på fakturakortet, under raderna:

- **Datum**
- **Betalning** — länk till betalningens UTB-nummer; en makulerad betalning märks **· Makulerad** efter numret
- **Belopp** och **Avskrivning**
- **Verifikat** — länk för den som har behörighet till Ekonomi, annars bara text. En ren kvittning visar **– (kvittning)** i stället.

Så länge fakturan står som **Att betala** (godkänd, med ett öppet belopp och inte i en betalfil) visar kortet knappen **Registrera betalning…**, som öppnar dialogen med fakturan ikryssad.

### Makulera betalning

På betalningens detaljsida (klicka på UTB-numret i listan) finns knappen **Makulera** under **Åtgärder**, synlig så länge betalningen inte redan är makulerad. En bekräftelsedialog visas, eftersom åtgärden:

- bokför en omföring av betalningens verifikat (om den bokförde något)
- öppnar de fakturor betalningen stängde igen. De får tillbaka exakt det öppna belopp de hade innan betalningen, och statusen går tillbaka till **Godkänd**.

En kvittning utan eget verifikat kan makuleras precis som en betalning med bankbelopp; det finns då inget att omföra, bara fakturorna som öppnas igen. En redan makulerad betalning visar statusen **Makulerad** och kan inte makuleras igen.

## Betalfiler

En betalfil är en betalningsomgång som gawd skriver som en pain.001-fil. Filen laddas upp i internetbankens filöverföring och attesteras där. Ingenting bokförs när filen skapas, eftersom banken kan avvisa betalningar. Utbetalningarna bokförs först när banken har bekräftat dem.

Förutsättningar: **System → Bank** är ifyllt (administratör), leverantören har ett **Betalningssätt** och fakturan är **Godkänd**.

### Skapa betalfil

1. Under **Leverantörsfakturor → Att betala** eller **Öppna poster** kryssar du i fakturorna. Raden ovanför tabellen visar summan av de valda posterna per valuta (till exempel **12 000,00 kr · 3 400,00 EUR**) — kronor och andra valutor läggs aldrig ihop.
2. Klicka **Skapa betalfil**.

- En faktura som redan ingår i en betalfil kan inte kryssas i.
- **Skapa betalfil** är avstängd med en förklaring när en kreditfaktura är vald (den kvittas med **Registrera betalning…**) eller en leverantör saknar betalningsuppgifter.
- Fakturor i utländsk valuta och leverantörer med IBAN i andra länder eller utländskt kontonummer kan väljas — se [Utlandsbetalningar](#utlandsbetalningar).

Omgången får ett nummer i serien **BO-** och en post per faktura, med beloppet som är öppet (i fakturans valuta) och betalningsdagen satt till förfallodagen (eller idag om fakturan redan har förfallit).

- Betalfilens sida visar **Belopp** per valuta.
- Tabellen **Poster** har kolumnen **Typ** — **Inrikes**, **SEPA** eller **Utland**, för en annan valuta än SEK med valutan efter punkt (**Utland · USD**).
- Kolumnen **Referens** visar vad mottagaren får: fakturans **OCR**-nummer eller **Meddelande**, och för en faktura utan betalningsreferens det meddelande gawd skriver i filen (fakturanumret, kortat till bankens gräns för betalsättet).

En faktura i en levande omgång är *reserverad*: den kan inte registreras manuellt under **Betalningar**, inte makuleras och inte få ny betalningsreferens förrän omgången är klar.

**Utkastet.** I utkastet kan du:

- **Ändra** belopp (högst det öppna beloppet, för en delbetalning) och betalningsdag
- **Ta bort** poster
- **Lägg till fakturor** — listar alla betalbara öppna poster och har fältet **Sök** (leverantör, löpnummer eller fakturanummer). Det du redan markerat står kvar när du söker.
- **Makulera omgång**.

Bara det du ändrar sparas: för en post vars betalningsdag redan har passerat kan du ändra beloppet och låta dagen vara (*Betalningsdagen har passerat och flyttas till idag när filen exporteras.*). Varningar som *Mottagarens namn skickas som "Svets och Montage i Exempelby AB"* visar hur banken kommer att se texten (bankernas teckenmängd saknar t.ex. `&`).

Utkastet visar också i förväg vad exporten skulle vägra: under fakturan står problemen per post i rött, och överst listas de under *Betalfilen kan inte exporteras än:*. Så länge något står där är **Exportera betalfil** avstängd. Rätta problemet på leverantörskortet, i **Företagsinformation** eller under **System → Bank** och ladda om sidan.

> **Exempel:** Du kryssar i tre fakturor från svenska leverantörer på sammanlagt 12 000 kr och en faktura från Exempel Edelstahl GmbH på 3 400 EUR, som betalas till ett tyskt IBAN. Raden ovanför tabellen visar **12 000,00 kr · 3 400,00 EUR**. **Skapa betalfil** ger BO-7 med fyra poster — tre **Inrikes** och en **SEPA** — var och en med fakturans förfallodag som betalningsdag.

### Utlandsbetalningar

En betalfil kan betala utomlands, i fakturans valuta. gawd delar in varje post efter fakturans valuta och mottagarens konto:

- **Inrikes** — SEK till bankgiro, plusgiro, svenskt bankkonto eller svenskt IBAN, precis som förut.
- **SEPA** — EUR till ett IBAN i SEPA-området (EU-länderna, Island, Liechtenstein, Norge, Schweiz, Storbritannien m.fl.). Betalningen skickas som SEPA-betalning med SEPA-avgifter.
- **Utland** — allt annat: andra valutor än EUR, IBAN utanför SEPA, utländskt kontonummer och SEK till ett utländskt konto. Avgifterna följer leverantörens **Avgiftsfördelning**. Kolumnen **Betalsätt** visar valet (*Delade avgifter (SHA)* eller *Vi betalar alla avgifter (OUR)*, för SEPA *SEPA-avgifter (SLEV)*) och mottagarens land och bank.

Betalningen dras alltid från företagets SEK-konto och banken växlar — gawd skickar fakturans belopp i fakturans valuta, och ingenting bokförs när filen skapas. Bankgiro, plusgiro och svenska bankkonton tar bara emot SEK: en faktura i annan valuta till en leverantör med ett sådant konto avvisas (*Bankgiro, plusgiro och svenska bankkonton tar bara emot SEK — leverantören behöver IBAN för en betalning i annan valuta*), så leverantören behöver IBAN eller utländskt kontonummer.

**Det banken kräver.** Leverantören behöver gatuadress och ort (fliken **Allmänt**), och mottagarbanken måste kunna identifieras: IBAN, och för IBAN utanför SEPA även BIC, eller ett utländskt kontonummer med BIC och/eller bank-id. Bankerna skiljer sig åt, och gawd följer varje banks regler:

- **SEB** kräver mottagarbankens BIC (*SEB kräver mottagarbankens BIC för utlandsbetalningar*).
- **Nordea** kräver bankens namn när bara bank-id anges och tar högst 105 tecken för namn, gatuadress och ort tillsammans.
- **Swedbank** tar bara bank-id av typen USA och Kanada, och **Handelsbanken** sex av typerna (*Swedbank tar inte bank-id av typen GBDSC — ange mottagarbankens BIC*).

Företaget behöver dessutom:

- Ett **IBAN** i **Företagsinformation** att betala från. Alla fyra banker dras utomlands från IBAN, och Swedbank, som inrikes dras från bankgiro, behöver alltså ett IBAN för utlandsbetalningar (*Swedbank kräver IBAN som debiteringskonto för utlandsbetalningar — lägg in det i Företagsinformation*). Det IBAN-kontot ska vara ett svenskt konto (SE…).
- För Nordea: företagets ort i Företagsinformation (*Företagets ort saknas — Nordea kräver den för utlandsbetalningar*).

Saknas IBAN varnar **System → Bank** (se [Bank](/hjalp/system#bank)); inrikes betalningar påverkas inte.

**Teckenmängd.** Utlandsbetalningar skickas utan å, ä och ö: å, ä och æ blir a, ö och ø blir o, ü blir u, ß blir ss och & blir *and* i namn, adress och meddelande. Utkastet visar vad som skickas, till exempel *Mottagarens namn skickas som "Muller and Sohne GmbH"* för *Müller & Söhne GmbH*. Inrikes betalningar behåller sin teckenmängd.

**Rapportering till Skatteverket (KU81).** Banken rapporterar betalningar till utlandet över 150 000 kr till Skatteverket, och betalningen ska då bära leverantörens **Betalningskod (Skatteverket)**.

- gawd räknar värdet med dagens kurs (**Ekonomi & lön → Valutakurser**) och skriver koden i filen när värdet **överstiger** 150 000 kr.
- Posten markeras i kolumnen **Typ** med *Rapporteras till Skatteverket, kod 101* och motvärdet i kronor, och exportdialogen listar de rapporterade posterna.
- Går det inte att hitta någon kurs för valutan visas *Kursen för EUR saknades, så betalningen rapporteras för säkerhets skull* i kolumnen **Typ**, och utkastet varnar med *Kurs för EUR saknas — betalningen rapporteras till Skatteverket med betalningskod 101 för säkerhets skull (ange kursen under Ekonomi → Valutakurser)*. Koden skrivs då alltid, eftersom en onödig kod är ofarlig men en saknad kod ger en rättelse till Skatteverket.
- Det gäller även betalningar i SEK till utländska konton.

> **Exempel:** En betalning på 20 000 EUR till Exempel Edelstahl GmbH är med dagens kurs 11,13 värd 222 600 kr, alltså över 150 000 kr. gawd skriver leverantörens betalningskod 101 i filen, och kolumnen **Typ** visar *Rapporteras till Skatteverket, kod 101* med motvärdet i kronor. En betalning på 3 400 EUR till samma leverantör får ingen kod.

### Exportera och ladda upp

**Exportera betalfil** kontrollerar filen mot bankens regler, arkiverar den (med kontrollsumma, som räkenskapsinformation) och laddar ner den. Betalningsdagar som har passerat flyttas till idag. Ladda upp filen i internetbanken.

- Filen kan laddas ner igen med **Ladda ner fil**, men den skapas aldrig om.
- Om banken avvisar hela filen: **Makulera omgång** och skapa en ny.

Prova den första filen i bankens testverktyg (Swedbank Validex, SEB Test Bench). Gör det även för den första utlandsbetalningen — SEPA och internationella betalningar har egna regler hos varje bank.

### Bekräfta betalningar

Banken bekräftar betalningarna i en debiteringsavi (camt.054). Det finns två sätt att bekräfta dem i gawd.

**Med debiteringsavin:**

1. Under **Inköp → Bankfiler** väljer du **Läs in bankfil**. Filens sida visar vilket **Konto** avin gäller och varnar om det inte är något av företagets konton under Företagsinformation (IBAN, bankgiro eller plusgiro).
2. Poster som hör till en betalfil och har exakt betalfilens belopp är **Matchad**. När du läser in en ny fil bokförs de direkt: de registreras som utbetalningar (serie U) på bankens bokföringsdag, en faktura som därmed är helt betald blir **Betald**, och en notis säger hur många betalningar som bokfördes.
3. Övriga poster — **Beloppet avviker**, **Retur**, **Okänd** — väntar på filens sida. Där kryssar du i dem och trycker **Bokför valda** (eller markerar dem **Hanterad utanför gawd**).

En post som inte gick att bokföra (till exempel för att perioden är låst) visar orsaken och kan bokföras med **Bokför valda** när felet är rättat.

**Utan avi:** saknas avin används **Bekräfta utförd** på betalfilen.

- Välj **Betalningsdag** och kryssa i de betalningar som banken har genomfört.
- Förvalda är de poster vars betalningsdag har kommit (alla väntande om ingen har det), och en varning visas om datumet ligger före betalningsdagen i filen för någon vald post.
- Poster du bockar ur väntar kvar på banken.

Omgången är **Exporterad · 2 av 3 bekräftade** tills varje post är bekräftad, avvisad eller återförd. Då blir den **Bekräftad**.

> **Exempel:** BO-7 har tre poster. Bankens debiteringsavi innehåller två av dem med exakt betalfilens belopp, så de blir **Matchad** och bokförs direkt när du läser in filen, och de två fakturorna blir **Betald**. Omgången står som **Exporterad · 2 av 3 bekräftade** tills den tredje betalningen är bekräftad.

**Utlandsbetalningar i Bekräfta utförd.** En post i utländsk valuta bokförs i SEK, så den behöver beloppet som banken drog från kontot.

- I **Bekräfta utförd** visar varje vald post i utländsk valuta fälten **Belopp i SEK (draget från kontot)** och **Bankavgift**.
- Beloppet förifylls med kursen för **Betalningsdag** × beloppet, men det är kontoutdragets belopp som ska gälla — skriv av det. Avgiften ingår i beloppet och bokförs som bankkostnad.
- Under fälten visar dialogen vad utbetalningen leder till: **Avräknas mot skulden: 11 131,00 kr (bokfört värde).** och **Kursvinst …** eller **Kursförlust …**, samma uträkning som vid [Utbetalning i utländsk valuta](#utbetalning-i-utlandsk-valuta).
- **Bekräfta utförd** är avstängd tills varje vald post i utländsk valuta har ett belopp i SEK; poster i SEK bokförs som förut.

**Utlandsbetalningar i debiteringsavin.** Läser du in debiteringsavin (camt.054) sköts det av sig självt:

- En utlandsbetalning matchas på det belopp som skickades i fakturans valuta (avin anger det som ursprungligt belopp), och bokförs med postens belopp i SEK och, när banken anger dem, bankens avgifter.
- På filens sida visar kolumnen **Belopp** det utländska beloppet med **… kr från kontot**, **Bankens kurs** och **varav avgifter**, och under **Läge** står vad som bokförs (*Bokförs med 11 131,00 kr draget från kontot, varav bankavgift 95,00 kr.*).
- Nordea anger inga avgifter i avin — då hamnar avgiften i kursdifferensen (*Banken anger ingen avgift — en eventuell avgift hamnar i kursdifferensen.*).
- Anger avin inget belopp i fakturans valuta blir läget **Beloppet avviker**; bekräfta då för hand med **Bekräfta utförd** på betalfilen.
- En separat avgiftspost från banken matchas inte utan visas som **Okänd** och kan markeras **Hanterad utanför gawd**.

**Betalning i SEK till utlandet.** En post i kronor till ett utländskt konto (betalningstyp SEPA eller Internationell) där banken har dragit sin avgift tillsammans med betalningen känns också igen. Är avins belopp exakt betalfilens belopp plus de avgifter avin anger som inräknade, blir läget **Matchad** och under **Läge** står *Bokförs med 10 050,00 kr draget från kontot, varav bankavgift 50,00 kr.* Utbetalningen stänger fakturan med sitt eget belopp, och avgiften bokförs som bankkostnad (**Bankkostnader**, förval 6570) i samma verifikat.

- Förklarar avgifterna inte hela skillnaden — eller anger avin inga — blir läget **Beloppet avviker** som förut, och en inrikes betalning måste alltid ha exakt betalfilens belopp.
- Kommer en sådan betalning i retur med ett annat belopp än det som drogs från kontot bokförs returen inte automatiskt; makulera utbetalningen för hand under **Betalningar**.

En returnerad utlandsbetalning makulerar utbetalningen med en omföring av dess belopp i SEK, och det går bara om banken återförde exakt samma belopp i SEK som den drog. Annars bokförs ingenting (*Returen gäller ett annat belopp i kronor än utbetalningen tog från kontot. Makulera utbetalningen manuellt under Betalningar och bokför skillnaden för hand.*).

**Lägen i bankfilen:**

| Läge | Betyder |
|---|---|
| **Beloppet avviker** | Bankens belopp skiljer sig från betalfilens — kontrollera i internetbanken och bekräfta manuellt. Gäller det en retur bokförs ingenting automatiskt, utan du makulerar utbetalningen för hand under **Betalningar** om det behövs. |
| **Redan bekräftad** | Omgångsposten är redan bekräftad för hand. Raden visar utbetalningens UTB-nummer, och du markerar bankfilsposten med **Hanterad utanför gawd** så att den räknas som hanterad. |
| **Okänd** | Till exempel kortköp. |
| **Hanterad utanför gawd** | Markerad som hanterad. |

**Ångra** tar tillbaka markeringen.

**Fel och dubbletter:**

- Läser du in en fil som redan är inläst visas *Filen är redan inläst* med länk till den befintliga filen.
- Poster som fanns i en tidigare fil hoppas över med besked om vilken fil de kom från och filens egna varningar.
- Misslyckas en enskild post (till exempel för att bokföringsperioden är låst) visas orsaken per post, och övriga bokförs ändå. Felet står kvar tills posten byter läge (bokförs, markeras **Hanterad utanför gawd** eller bekräftas för hand).
- Ett oväntat fel visas som *Ett oväntat fel inträffade — se serverns logg.* — detsamma gäller raderna i **Bekräfta utförd**.

Både en bokförd utbetalning och betalfilens post får varsin rad i [Händelseloggen](/hjalp/system#handelselogg), även när bankfilen bokför dem.

### Avvisade och returnerade betalningar

- **Markera som avvisad** används när internetbanken visar att en betalning inte gick iväg. Fakturan blir fri igen och kan läggas i en ny betalfil.
- Returnerar banken en utförd betalning (till exempel *AC01* fel kontonummer) visas den som **Retur** i nästa bankfil. **Bokför valda** makulerar utbetalningen med en omföring på returdagen, och fakturan blir en öppen post igen (*Återförd*).
- Att makulera en utbetalning från en betalfil för hand under **Betalningar** ger samma resultat, och betalfilens historik får raden **Post returnerad** även då.

> **Exempel:** Betalningen till Exempel Fästelement AB i BO-7 kommer tillbaka med *AC01*, eftersom kontonumret var fel. Posten står som **Retur** i nästa bankfil, och **Bokför valda** makulerar utbetalningen så att fakturan blir öppen igen. Du rättar kontonumret på leverantörskortet och lägger fakturan i en ny betalfil.

## Skicka dokument via e-post

**Se PDF:en innan du skickar.** Fliken **Förhandsvisning** på förfrågnings- och inköpsorderkortet visar PDF:en precis som leverantören får den, med **Ladda ner PDF** och **Skriv ut**.

- PDF:en skapas av det sparade dokumentet. Har du osparade ändringar säger fliken det, och PDF:en uppdateras när du sparar.
- Artiklarnas filer visas inte, eftersom de bifogas var för sig i mejlet. Bara ritningarna till legorader ligger sist också här.
- På telefon och surfplatta öppnar du PDF:en med **Ladda ner PDF** eller **Skriv ut** i stället.

> **Exempel:** Du har gett en rad på IO-1024 ett eget önskat leveransdatum. Under **Förhandsvisning** ser du att datumet står under raden, och skickar sedan ordern från fliken **Dokument**.

Förfrågnings- och inköpsorderkorten har en sektion **E-post** på fliken **Dokument**. gawd skickar mejlen när [E-post (SMTP)](/hjalp/system#e-post-smtp) är inställt, och du kan alltid skicka dem med ditt eget e-postprogram:

- **Skicka via e-post** öppnar en dialog med **Mottagare**, **Kopia**, **Ämne** och **Meddelande** — alla redigerbara. Ämne och meddelande kommer från din e-postmall, se [E-postmallar](/hjalp/komma-igang#e-postmallar).
- **Skicka** i dialogen skickar mejlet med gawd. **Öppna i e-postprogram** gör det klart så att du kan skicka det från Outlook eller Apple Mail, se [Skicka med ditt eget e-postprogram](/hjalp/komma-igang#skicka-med-ditt-eget-e-postprogram).
- **Mottagare** är förifylld: för en inköpsorder med leverantörens **E-post för inköpsorder** när den är ifylld, annars — och alltid för en förfrågan — med huvudkontaktens e-post. Saknas den används en eventuell e-postadress från leverantörsimporten eller en äldre registrering.
- Under **Kopia** kryssar du i de av leverantörens kontakter (fliken **Kontakter**) som också ska få mejlet — till exempel säljaren — och kan skriva fler adresser i fältet **Fler adresser, åtskilda med kommatecken**. Högst 10 adresser. Kopian skickas som kopia (Cc), visas efter mottagaren i utskickshistoriken — "(kopia: …)" — och följer med när ett misslyckat utskick skickas om.
- Dokumentet bifogas som PDF med företagsuppgifter och logotyp från [Företagsinformation](/hjalp/system).
- Har någon av orderns artiklar filer visas de i en lista, till exempel *2 av 3 filer följer med*. Filerna som är ikryssade för **Inköp** på artikelkortet är förvalda (se [Filer som följer med på dokument](/hjalp/artiklar#filer-som-foljer-med-pa-dokument)). Kryssa i eller ur för just det här mejlet, eller använd **Välj alla** och **Välj inga**. Filerna bifogas var för sig med sina originalnamn.
- Legorader — på både inköpsorder och förfrågan — bifogar sina ritningar **alltid**: artikelns filer eller operationens egen uppladdade ritning, enligt operationens val **Använd artikelns ritningar** (se [Legorader på förfrågan](#legorader-pa-forfragan) ovan). I listan står de som *Legorad, följer alltid med* och går inte att kryssa ur.
- **Statuskoppling:** en förfrågan i **Utkast** blir **Skickad** — men bara om utskicket lyckas. En inköpsorder i **Utkast** blir **Skickad**, också bara om utskicket lyckas, men aldrig **Bekräftad** — det blir den först när du klickar **Bekräfta**. Från senare statusar skickas mejlet om utan att statusen ändras. Skickar du med ditt eget e-postprogram ändras statusen när du svarar **Ja, markera som skickat**. Beställda/avbrutna förfrågningar och avbrutna ordrar kan inte mejlas; en stängd order kan mejlas.
- **Ladda ner PDF** hämtar dokumentet utan att skicka något, och **Skriv ut** öppnar utskriftsdialogen. Filerna som är ikryssade för **Inköp** ligger sist i PDF:en. Bredvid står till exempel *2 filer följer med utskriften · Ändra*, där du väljer andra filer för just den utskriften. En DXF kan inte skrivas ut, bara mejlas.
- Kortets utskickshistorik visas under knapparna; hela loggen finns i [System → E-postlogg](/hjalp/system), där misslyckade utskick kan skickas om.

> **Exempel:** Du mejlar IO-1024 till Exempel Stålhandel AB. **Mottagare** är förifylld med deras orderlåda, och under **Kopia** kryssar du i säljaren Eva. Plåtens två filer, ritningen och DXF:en, är ikryssade i listan och följer med. När mejlet har gått står ordern som **Skickad**.
