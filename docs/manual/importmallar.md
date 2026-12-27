# Importmallar

<!-- Genererad av `npm run generate:import-templates -w apps/api` ur apps/api/src/modules/import/service/field-help.ts — redigera inte för hand. -->

Varje import i gawd har en **Excelmall** att utgå från. Mallen laddas ned med **Ladda ned mall** under **System → Importera och exportera → Mallar och export**, eller här nedan. Hur filen läses in står i [Importera och exportera](/hjalp/importera). Den har två blad:

- **Import** — en rad med kolumnrubriker, i fetstil. Fyll i dina rader under rubrikerna. Varje rubrik har en kommentar som förklarar kolumnen (håll muspekaren över cellen). Kommentaren börjar med *Obligatorisk.* när kolumnen måste finnas med.
- **Instruktioner** — samma förklaringar i en tabell, med ett exempelvärde per kolumn. Bladet läses aldrig in.

Att känna till:

- En arbetsbok kan ha **flera blad**: varje ifyllt blad läses som en egen fil. Med **Ladda ned tomma mallar** får du mallarna för flera typer i en arbetsbok, med ett blad per typ. Låt bladen behålla sina namn, så att de känns igen.
- **Ta bort kolumner du inte använder.** Kolumnernas **ordning spelar ingen roll**: rubrikerna känns igen och kopplas till rätt fält.
- En **tom cell** lämnar normalt värdet orört på en befintlig post, **utom** i kolumner där tomt betyder något: Huvudleverantör och Staffel: från antal/Staffel: pris (Inköpspriser), Partiformningsregel (Artiklar) samt Kalkyl och Tidsenhet med Uppdatera befintliga operationer (Operationer). Vad tomt betyder står vid varje kolumn nedan.
- Tal skrivs med **decimalkomma eller punkt** (1 250,50 eller 1250.50).
- Ja/Nej-kolumner förstår **Ja/Nej**, **1/0** och **true/false** (de flesta även **X** för Ja). Exakt vilka ord som gäller står vid kolumnen.
- Mallens nummer- och kodkolumner (artikelnummer, resursnummer, postnummer, telefonnummer, procent med flera) är **textformaterade**. Då tar Excel inte bort inledande nollor eller gör om värdet till ett tal eller datum. Bygger du en egen fil bör du textformatera samma kolumner.

> **Exempel:** Tre befintliga artiklar ska få nya benämningar. Ladda ned artikelmallen, behåll kolumnerna **Artikelnummer** och **Benämning**, ta bort resten och fyll i tre rader. Efter importen har artiklarna de nya benämningarna, och inget annat på artikelkorten har ändrats.

Förklaringarna nedan visas också under **Ändra kolumner** när filen kontrolleras, vid det fält kolumnen är kopplad till, när **Visa förklaringar** är ikryssad (av på smala skärmar).

Reglerna för själva importen — vad som skapas, uppdateras eller hoppas över — står i respektive kapitel, länkat från varje avsnitt.

## Exportera registren som importfiler

**Exportera markerade** under **System → Importera och exportera → Mallar och export** hämtar det som redan finns i registren. Du får **mallens kolumner**, ifyllda så att importen läser tillbaka samma värden. Flera typer blir en arbetsbok med ett blad per typ, och i CSV en zip-fil med en fil per typ. En export som läses in oförändrad ändrar ingenting.

Så ändrar du många poster på en gång:

1. Kryssa för typen och klicka **Exportera markerade**.
2. Ändra i filen i Excel.
3. Släpp filen under **Importera**. Kontrollen visar vad som ändras.

> **Exempel:** Alla hyllplan ska få ett nytt säkerhetslager. Exportera artiklarna med **Urval** och hyllplanens **Varugrupp**, ändra kolumnen **Säkerhetslager** i Excel och läs in filen. Övriga kolumner har samma värden som i registret, så de ändras inte.

**Format** — **Excel (.xlsx)** eller **CSV**. I Excel-filen är tal riktiga tal, och nummer- och kodkolumnerna är textformaterade som i mallen.

**Artiklar** väljer vilka artiklar som ska med. Valet gäller det som hör till artiklar:

- **Alla artiklar**
- **Kopierat** — din egen lista från artikelregistret
- **Urval** med **Artikelnummer från**/**till**, **Varugrupp** och **Typ**.

Strukturen följer den överordnade artikeln. **Bara aktiva** gäller alla typer; kontakter och leveransadresser följer då sin kund eller leverantör.

**Fler än 10 000 rader** delas upp på flera blad (*Artiklar*, *Artiklar (2)*), eller i flera filer i en zip-fil (…-del-1, …-del-2) när du exporterar en enda typ. Släpp arbetsboken eller zip-filen som den är. En artikels operationer, strukturrader och priser hamnar alltid på samma blad.

**Rader som redan finns:**

- **Operationer** och **Struktur** uppdateras, eftersom **Uppdatera befintliga operationer** respektive **Uppdatera befintliga strukturrader** är ikryssat från början under **Val för filen**. Utan kryss är varje rad som redan finns ett fel.
- **Kontakter** och **leveransadresser** som redan finns hoppas alltid över. Bara nya rader i filen läggs till.
- **Betaluppgifter** sparas bara för de leverantörer du godkänner.
- Allt annat som redan finns — grunddata, artiklar, kunder, leverantörer, priser och lagersaldon — uppdateras med filens värden.
- **Hoppa över rader som redan finns** under **Val för filen** lämnar i stället allt som redan finns orört och listar raderna som överhoppade i resultatet. Operationer och strukturrader som redan finns blir då inget fel. Rutan går inte att kombinera med **Uppdatera befintliga operationer** eller **Uppdatera befintliga strukturrader**.

> **Exempel:** Du läser in en artikelexport från ett annat gawd, och hälften av artiklarna finns redan hos dig med egna priser och benämningar. Med **Hoppa över rader som redan finns** skapas bara de nya artiklarna, och dina befintliga behåller sina värden.

**Så är filerna uppställda:**

- Filen med alternativa enheter har grundenhetens rad (omräkningsfaktor 1) först för varje artikel.
- Operationernas tider står i operationens egen tidsenhet.
- Strukturens **Antal** står i radens enhet.
- Inköps- och kundprisernas staffelsteg står på egna rader under parets första rad.
- Lagersaldots **Antal** är dagens saldo per lagerplats, och **À-pris** lämnas tomt.

**Följer inte med:** det som importen inte har någon kolumn för, till exempel

- fler än ett ritningsnummer per artikel (det första exporteras)
- operationernas alternativa resurser
- kundprisregler som bara är en rabatt
- kundens engångsadresser
- rabatter per varugrupp
- anställdas PIN-kod, inloggning och saldon
- mätinstrumentens spärr och kassering, äldre kalibreringar, intyg och tidigare innehavare
- leverantörernas egna densiteter på ett material.

Ett negativt lagersaldo exporteras som det är, men kan inte läsas in.

Exporten kräver, som importen, en administratör.

## Artiklar

[Ladda ned mallen](/importmallar/importmall-artiklar.xlsx) — filtypen **Artiklar**. Reglerna beskrivs i [Artiklar](/hjalp/artiklar#importera-artiklar).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Artikelnummer** | Ja | Artikelns unika nummer, max 50 tecken. Finns numret redan uppdateras artikeln, annars skapas en ny. Mallens kolumn är textformaterad så att inledande nollor behålls. | SB-1200 |
| **Benämning** | Nej | Artikelns namn, max 255 tecken. Krävs för nya artiklar. Tom cell lämnar fältet orört på en befintlig post. | Diskbänk 1200 mm, rostfri |
| **Artikeltyp** | Nej | Tillverkad (även M), Köpt (även P eller K), Tjänst (även Lego) eller Fiktiv (även F) — Fiktiv ger en tillverkad fantomartikel. Tom cell ger valet Standardtyp för nya artiklar. Typen och fantomflaggan ändras aldrig på befintliga artiklar — en avvikelse ger en varning. | Tillverkad |
| **Enhet** | Nej | Grundenhetens kod, max 20 tecken (t.ex. st, kg, m). En okänd kod skapas i enhetsregistret med koden som namn; tom cell ger st för nya artiklar. Grundenheten ändras aldrig på befintliga artiklar. | st |
| **Varugrupp (kod)** | Nej | Varugruppens kod, 1–4 siffror. Varugruppen styr artikelns kontering och momssats. En kod som saknas i registret skapas med koden som namn och 25 % moms. Tom cell lämnar fältet orört på en befintlig post. | 1 |
| **Artikelkod** | Nej | Artikelkodens kod, max 20 tecken — ett urvals- och grupperingsbegrepp i listorna (Grunddata → Artikelkoder). En kod som saknas i registret skapas med koden som namn. Tom cell lämnar fältet orört på en befintlig post. | 100 |
| **Standardpris** | Nej | Standardkostnad per grundenhet i SEK, decimalkomma eller punkt, aldrig negativ (t.ex. 1 250,50). Tom cell lämnar fältet orört; ett annat värde än det sparade uppdaterar artikeln. | 1250,50 |
| **Försäljningspris** | Nej | Försäljningspris per grundenhet i SEK, decimalkomma eller punkt, 0 eller mer — fler än fyra decimaler avrundas med en varning. Tom cell lämnar priset orört; 0 är priset 0 kr. Ett annat pris än det sparade uppdaterar artikeln och syns i prishistoriken på Försäljning-fliken; samma pris ändrar inget. | 2490 |
| **Vikt (kg)** | Nej | Vikt i kilogram per grundenhet, decimalkomma eller punkt, aldrig negativ. Tom cell lämnar fältet orört på en befintlig post. | 18,5 |
| **Vikt per meter (kg/m)** | Nej | Vikt i kilogram per meter ur tabell — balkens eller standardprofilens vikt, och på andra former den teoretiska vikten i stället för den som räknas ur formen och materialets handelsdensitet, decimalkomma eller punkt, aldrig negativ, högst 4 decimaler (fler avrundas med en varning). 0 tömmer fältet. Tom cell lämnar fältet orört på en befintlig post. | 42,3 |
| **Material** | Nej | Materialets benämning, materialnummer eller en av dess andra beteckningar (som SS 2333, SS2333 eller 2333) ur registret Artiklar & lager → Material (stora och små bokstäver spelar ingen roll). Materialet måste finnas och vara aktivt — importen skapar inga material — och cellen måste peka ut exakt ett; ange materialnumret när flera material har samma benämning. Tom cell lämnar fältet orört på en befintlig post. | S235JR |
| **Form** | Nej | Artikelns form: Plåt, Plåtdetalj, Plattstång, Rundstång, Fyrkantstång, Sexkantstång, Rundrör, Fyrkant-/rektangelrör eller Balk/standardprofil. Formen läses tillsammans med radens Form-mått och ersätter den sparade formen i sin helhet — ett mått som formen kräver måste vara ifyllt, och ett tomt valfritt mått tas bort. Tom cell lämnar formen och måtten orörda. | Fyrkant-/rektangelrör |
| **Form: tjocklek (mm)** | Nej | Tjockleken på plåt, plåtdetalj och plattstång, i millimeter, decimalkomma eller punkt. Läses bara när Form är ifylld på raden; ett mått som formen inte har ignoreras med en varning. | 2 |
| **Form: bredd (mm)** | Nej | Bredden på plåt, plattstång och fyrkant-/rektangelrör, i millimeter, decimalkomma eller punkt. Läses bara när Form är ifylld på raden; ett mått som formen inte har ignoreras med en varning. | 40 |
| **Form: area (mm²)** | Nej | Plåtdetaljens area utan hål, i kvadratmillimeter, decimalkomma eller punkt — den utbredda plåtens yta, som artikelkortets Läs in DXF räknar fram. Vikten per styck är arean × tjockleken × densiteten. Läses bara när Form är ifylld på raden; ett mått som formen inte har ignoreras med en varning. | 12345,67 |
| **Form: höjd (mm)** | Nej | Höjden på fyrkant-/rektangelrör, i millimeter, decimalkomma eller punkt. Läses bara när Form är ifylld på raden; ett mått som formen inte har ignoreras med en varning. | 20 |
| **Form: diameter (mm)** | Nej | Rundstångens diameter, i millimeter, decimalkomma eller punkt. Läses bara när Form är ifylld på raden; ett mått som formen inte har ignoreras med en varning. | 25 |
| **Form: sida (mm)** | Nej | Fyrkantstångens sida, i millimeter, decimalkomma eller punkt. Läses bara när Form är ifylld på raden; ett mått som formen inte har ignoreras med en varning. | 20 |
| **Form: nyckelvidd (mm)** | Nej | Sexkantstångens nyckelvidd, i millimeter, decimalkomma eller punkt. Läses bara när Form är ifylld på raden; ett mått som formen inte har ignoreras med en varning. | 17 |
| **Form: ytterdiameter (mm)** | Nej | Rundrörets ytterdiameter, i millimeter, decimalkomma eller punkt. Läses bara när Form är ifylld på raden; ett mått som formen inte har ignoreras med en varning. | 60,3 |
| **Form: godstjocklek (mm)** | Nej | Godstjockleken på rundrör och fyrkant-/rektangelrör, i millimeter, decimalkomma eller punkt. Läses bara när Form är ifylld på raden; ett mått som formen inte har ignoreras med en varning. | 2 |
| **Form: standard** | Nej | Fyrkant-/rektangelrörets standard, som avgör förvalda hörnradier: EN 10219-2 (kallformat, KKR), EN 10210-2 (varmformat, VKR) eller EN 10305-5 (precisionsrör). Skriv standardens namn (med eller utan EN, mellanslag och bindestreck), Kallformat eller KKR, Varmformat eller VKR, Precisionsrör, eller koden en10219/en10210/en10305. Tom cell är EN 10219-2. Läses bara när Form är ifylld på raden; på en annan form ignoreras den med en varning. | EN 10219-2 |
| **Form: ytterradie (mm)** | Nej | Yttre hörnradien på fyrkant-/rektangelrör, valfri — tom cell räknar med radien som Form: standard ger för godstjockleken (tom standard = EN 10219-2), 0 ger skarpa hörn, i millimeter, decimalkomma eller punkt. Läses bara när Form är ifylld på raden; ett mått som formen inte har ignoreras med en varning. | 4 |
| **Form: innerradie (mm)** | Nej | Inre hörnradien på fyrkant-/rektangelrör, valfri — tom cell behåller standardens avstånd till ytterradien (för EN 10219-2 ytterradien minus godstjockleken), 0 ger skarpa hörn, i millimeter, decimalkomma eller punkt. Läses bara när Form är ifylld på raden; ett mått som formen inte har ignoreras med en varning. | 2 |
| **Form: längd (mm)** | Nej | Längden per styck (plåtens längd) för alla former utom plåtdetalj, valfri — tom cell betyder att artikeln säljs per meter, m² eller kg, i millimeter, decimalkomma eller punkt. Läses bara när Form är ifylld på raden; ett mått som formen inte har ignoreras med en varning. | 6000 |
| **Ytbehandling** | Nej | Fritext, max 200 tecken. Tom cell lämnar fältet orört på en befintlig post. | Borstad |
| **Färg** | Nej | Fritext, max 200 tecken. Tom cell lämnar fältet orört på en befintlig post. | Rostfri |
| **Extra benämning** | Nej | Fritext bredvid benämningen, max 2 000 tecken — radbrytningar i cellen behålls (Alt+Enter i Excel). Skrivs ut på de dokument som valts under System → Inställningar. Tom cell lämnar fältet orört på en befintlig post. | Rostfritt slipat, levereras i delar |
| **Benämning engelska** | Nej | Artikelns namn på engelska, max 255 tecken — skrivs ut i stället för benämningen på dokument till kunder och leverantörer med språket Engelska; saknas den används den svenska. Tom cell lämnar fältet orört på en befintlig post. | Sink unit 1200 mm, stainless |
| **Extra benämning engelska** | Nej | Extra benämning på engelska, max 2 000 tecken, radbrytningar behålls — skrivs ut på engelska dokument i stället för den svenska; saknas den används den svenska. Tom cell lämnar fältet orört på en befintlig post. | Brushed stainless steel, delivered in parts |
| **EAN** | Nej | Tillverkarens streckkod på förpackningen (EAN/GTIN): 8, 12, 13 eller 14 siffror med rätt kontrollsiffra. Unik — samma kod får inte finnas på en annan artikel. Används när varan skannas. Tom cell lämnar fältet orört på en befintlig post. | 7350000000016 |
| **Aktiv** | Nej | Ja/Nej, 1/0 eller true/false. Tom cell betyder aktiv för nya artiklar och lämnar befintliga orörda. | Ja |
| **Beställningspunkt** | Nej | Nivån i grundenhet som inköps- och tillverkningsförslagen fyller upp till för en lagerstyrd artikel: den jämför med det beräknade saldot (lager + inkommande − behov) och föreslår skillnaden när saldot ligger under. En orderstyrd artikel använder den inte (se Styrning). Decimalkomma eller punkt, aldrig negativ. 0 betyder ingen beställningspunkt och tömmer fältet; tom cell lämnar det orört. | 10 |
| **Orderkvantitet** | Nej | Fast orderstorlek i grundenhet — förslag rundas upp till en multipel av den. Importeras bara när Partiformningsregel är Fast orderstorlek eller den kolumnen saknas; finns kolumnen men är regeln något annat eller tom hoppas Orderkvantitet över med en varning. 0 tömmer fältet; tom cell lämnar det orört. | 25 |
| **Avrundning** | Nej | Steg i grundenhet som orderantal rundas upp till, större än 0 och högst 3 decimaler (fler avrundas med en varning). 0 tömmer fältet; tom cell lämnar det orört. | 1 |
| **Partiformningsregel** | Nej | Lagras inte — styr bara om Orderkvantitet läses: Fast orderstorlek betyder att kvantiteten importeras, allt annat (t.ex. Mot behov) och tom cell att den hoppas över på raden, med en varning. Ta bort kolumnen för att alltid läsa Orderkvantitet. | Fast orderstorlek |
| **Säkerhetslager** | Nej | Lägsta beräknade saldo i grundenheten, decimalkomma eller punkt, aldrig negativt. Faller saldot under det föreslår inköps- och tillverkningsförslagen påfyllning upp till säkerhetslagret — bara för en lagerstyrd artikel (se Styrning). 0 tömmer fältet. Tom cell lämnar fältet orört på en befintlig post. | 20 |
| **Styrning** | Nej | Lagerstyrd eller Orderstyrd. Orderstyrd köps eller tillverkas bara mot skarpa behov (kundorderrader, material på tillverkningsordrar) — Säkerhetslager och Beställningspunkt används inte. Lagerstyrd fylls på mot säkerhetslagret och beställningspunkten och tillverkas aldrig per kundorder. En ny artikel utan värde blir Orderstyrd. Tom cell lämnar fältet orört på en befintlig post. | Lagerstyrd |
| **Prognosstyrd** | Nej | Ja eller Nej (även 1/0). Ja gör att inköps- och tillverkningsförslagen planerar artikeln mot en prognos — snittförbrukningen eller de egna antalen på kortet Prognos — utöver de skarpa behoven. Gäller aktiva köpta och tillverkade artiklar. En ny artikel utan värde blir Nej. Tom cell lämnar fältet orört på en befintlig post. | Ja |
| **Spårning** | Nej | Ingen, Batch eller Serienummer. Batch gör att artikelns lager förs per batchnummer, Serienummer att varje styck får ett eget nummer. Kräver att inställningen Använd batch- och serienummer är på (annars radfel) och går inte att sätta på en tjänst eller fantomartikel; Ingen går alltid. En äldre fil med kolumnen Batchstyrd (Ja/Nej) läses också: Ja är Batch, Nej är Ingen. En ny artikel utan värde blir Ingen. Tom cell lämnar fältet orört på en befintlig post. | Ingen |
| **Hållbarhet (dagar)** | Nej | Hela dagar, 1–36500. En tillverkad batch får utgångsdatum = inleveransdagen + hållbarheten. 0 tömmer fältet. Tom cell lämnar fältet orört på en befintlig post. | 365 |
| **Ledtid (dagar)** | Nej | Hela dagar, aldrig negativt. En tillverkad artikel får värdet som Ledtid (dagar) på Lager-flikens planering; en köpt artikel får det som huvudleverantörens ledtid på Inköp-fliken (saknar artikeln huvudleverantör, i registret eller i kolumnen Leverantörsnummer, blir det en varning). En tjänst får ingen ledtid. 0 tömmer fältet. Tom cell lämnar fältet orört på en befintlig post. | 15 |
| **Artikelrevision** | Nej | Artikelns aktiva revision, max 20 tecken. Saknar artikeln revisionen läggs den till; den blir aktiv och den tidigare aktiva ligger kvar som inaktiv (kontrollen varnar när den aktiva byts). Importen tar aldrig bort en revision. Tom cell lämnar revisionerna orörda. | B |
| **Ritningsnummer** | Nej | Ett ritningsnummer på artikeln, max 50 tecken. Saknar artikeln numret läggs det till — artikelns andra ritningsnummer ligger kvar, importen tar aldrig bort något. Varje rad ger ett ritningsnummer, och ett artikelnummer får bara förekomma en gång per fil — har en artikel flera ritningar importeras de övriga i en ny körning. Tom cell lämnar ritningarna orörda. | R-63010 |
| **Ritningsrevision** | Nej | Den aktiva revisionen för ritningsnumret på samma rad, max 20 tecken — kräver Ritningsnummer på raden. Saknas revisionen läggs den till; den blir aktiv och den tidigare aktiva ligger kvar som inaktiv. Tom cell lämnar ritningens revisioner orörda. | C |
| **Antal per förpackning** | Nej | Hur många av artikelns grundenhet som ryms i en förpackning (Inköp-fliken). Decimalkomma eller punkt, högst 4 decimaler — fler avrundas med en varning. 0 tömmer fältet. Tom cell lämnar fältet orört på en befintlig post. | 25 |
| **Leverantörsnummer** | Nej | Artikelns förvalda leverantör på Inköp-fliken. Leverantören måste finnas i leverantörsregistret — importera leverantörerna först. Har artikeln ingen rad för leverantören läggs en till utan pris (priserna kommer med inköpsprislistan); den tidigare förvalda leverantören blir kvar men inte förvald. Tom cell lämnar leverantörerna orörda. | 20015 |
| **Huvudplats: lager** | Nej | Lagret som huvudplatsen ligger i, max 100 tecken. Behövs bara när platsnamnet finns i flera lager; kräver Huvudplats. Ett lager som saknas skapas. När Flera lager är avstängt (System → Inställningar) kan kolumnen lämnas tom — ett annat lagernamn än det enda lagret är ett radfel. | Huvudlager |
| **Huvudplats** | Nej | Artikelns huvudplats (Lagerplats på Lager-fliken): lagerplatsens namn, max 100 tecken. En plats som saknas skapas som en fast lagerplats; utan Huvudplats: lager måste namnet finnas och vara unikt — när Flera lager är avstängt skapas en plats som saknas i det enda lagret. En plats som är inaktiv eller spärrad kan inte bli huvudplats, men den som redan är artikelns huvudplats får stå kvar. *** betyder ingen huvudplats. Tom cell lämnar huvudplatsen orörd; en ny artikel får då ingen. Även rubriken Lagerplats läses hit. | A1-03 |

## Alternativa enheter

[Ladda ned mallen](/importmallar/importmall-enheter.xlsx) — filtypen **Alternativa enheter**. Reglerna beskrivs i [Artiklar](/hjalp/artiklar#importera-alternativa-enheter).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Artikelnummer** | Ja | Numret på en artikel som redan finns i artikelregistret. | RS-12 |
| **Enhet** | Ja | Den alternativa enhetens kod, max 20 tecken. En okänd kod skapas i enhetsregistret. Samma enhet och artikel får bara förekomma en gång i filen. | m |
| **Omräkningsfaktor** | Ja | Antal grundenheter per en alternativ enhet, större än 0, decimalkomma eller punkt — med grundenhet kg betyder 0,89 på raden m att en meter väger 0,89 kg. Lagras inverterat som alternativa enheter per grundenhet med sex decimaler. Faktor 1 markerar grundenhetsraden, som hoppas över (ska ha artikelns grundenhet, annars en varning). | 0,89 |
| **Inköpsenhet** | Nej | Ja/Nej, 1/0, X eller true/false; tom cell betyder Nej. Ja gör enheten till artikelns inköpsenhet (förvalet på inköpsorderrader) — högst en per artikel i filen. | Ja |
| **Försäljningsenhet** | Nej | Ja/Nej, 1/0, X eller true/false; tom cell betyder Nej. Ja gör enheten till artikelns försäljningsenhet (förvalet på kundorderrader) — högst en per artikel i filen. | Nej |

## Operationer

[Ladda ned mallen](/importmallar/importmall-operationer.xlsx) — filtypen **Operationer**. Reglerna beskrivs i [Artiklar](/hjalp/artiklar#importera-operationer).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Artikelnummer** | Ja | Numret på en artikel som redan finns i artikelregistret. En artikel som inte är tillverkad importeras med en varning — operationen används inte vid tillverkning. | SB-1200 |
| **Sekvensnr** | Ja | Operationens ordningsnummer på artikeln, heltal större än 0 (t.ex. 10, 20, 30). Artikel + sekvensnr är nyckeln: finns operationen redan blir raden ett fel, hoppas över med Hoppa över rader som redan finns, eller skrivs över med Uppdatera befintliga operationer. | 10 |
| **Resurs** | Ja | Resursens tresiffriga nummer i resursregistret (Tillverkning → Resurser) — resursen måste finnas. 1–2 siffror fylls ut med nollor (7 blir 007). En legoresurs ger en lego-operation med tiderna 0. | 110 |
| **Ställtid** | Nej | Omställningstid per order i den enhet Tidsenhet anger — minuter när den kolumnen saknas eller är tom, timmar vid antal/timme. Decimalkomma eller punkt, aldrig negativ. Skriv 0 när momentet saknar ställtid — en rad på en vanlig resurs utan ställtid blir ett radfel. På en legoresurs sparas alltid 0, och kolumnen behövs inte. | 15 |
| **Stycktid** | Nej | Tid per styck i den enhet Tidsenhet anger — minuter per styck när den kolumnen saknas; vid antal/timme är värdet i stället antal styck per timme (360 blir 0,1667 min/st). Decimalkomma eller punkt, aldrig negativ. Skriv 0 när momentet saknar stycktid — en rad på en vanlig resurs utan stycktid blir ett radfel. På en legoresurs sparas alltid 0, och kolumnen behövs inte. | 2,5 |
| **Tidsenhet** | Nej | Enheten för Ställtid och Stycktid på raden: minuter/enhet (även min), antal/timme (även st/h — ställtiden då i timmar), timmar/enhet (även tim eller h) eller sekunder/enhet (även sek eller s). Tom cell betyder minuter — även med Uppdatera befintliga operationer, där en befintlig operation då får tidsenheten minuter. Ett okänt ord ger ett fel. Lagringen är alltid minuter; antal/timme sparas med visningsenheten st/h och sekunder/enhet med sek/st. | minuter/enhet |
| **Kalkyl** | Nej | Ja/Nej, 1/0, X eller true/false; tom cell betyder Nej — även med Uppdatera befintliga operationer, där en befintlig kalkyloperation då blir en vanlig operation. Ja gör operationen till en kalkyloperation som bara räknas i förkalkylen och aldrig frisläpps eller rapporteras. | Nej |
| **Kommentar** | Nej | Operationens instruktionstext, max 1 000 tecken. Kryssrutan Skriv ut kommentaren på arbetskortet under Val för filen avgör om den skrivs ut på TO-utskriften. Tom cell lämnar en befintlig kommentar orörd vid uppdatering, och en kommentar som är densamma som den sparade behåller sin utskriftsinställning. | Kontrollera måtten mot ritningen före kantpressning |
| **Beskrivning** | Nej | Operationens namn, max 255 tecken (t.ex. Kantpressning). Tom cell lämnar ett befintligt namn orört vid uppdatering. | Laserskärning |
| **Packinstruktion** | Nej | Packinstruktion för operationen, max 1 000 tecken. Tom cell lämnar en befintlig orörd vid uppdatering. | Mellanlägg av papp mellan varje enhet |
| **Leverantör** | Nej | Bara för operationer på en legoresurs: leverantören som utför arbetet. Måste finnas i leverantörsregistret. Tom cell ger legoresursens egen leverantör på en ny operation och lämnar en befintlig orörd. På en vanlig resurs ignoreras kolumnen med en varning. | 20015 |
| **Ställpris** | Nej | Bara för legooperationer: engångskostnaden per order i kronor. Decimalkomma eller punkt, aldrig negativ, högst 2 decimaler — fler avrundas med en varning. Tom cell lämnar fältet orört på en befintlig post. | 150 |
| **Styckpris** | Nej | Bara för legooperationer: kostnaden per styck i kronor. Decimalkomma eller punkt, aldrig negativ, högst 4 decimaler — fler avrundas med en varning. Tom cell lämnar fältet orört på en befintlig post. | 4,50 |
| **Transportkostnad** | Nej | Bara för legooperationer: frakten till och från leverantören i kronor, en gång per order. Decimalkomma eller punkt, aldrig negativ, högst 2 decimaler. Läggs ihop med ställpriset på legoinköpsordern och i kalkylen. Tom cell lämnar fältet orört på en befintlig post. | 300 |
| **Cykeltid** | Nej | Operationens produktiva tid per styck, i samma enhet som Stycktid (Tidsenhet). Decimalkomma eller punkt, aldrig negativ; 0 betyder ingen cykeltid. Ignoreras på legoresurser. Tom cell lämnar fältet orört på en befintlig post. | 1,5 |

## Artikelstruktur

[Ladda ned mallen](/importmallar/importmall-struktur.xlsx) — filtypen **Struktur**. Reglerna beskrivs i [Artiklar](/hjalp/artiklar#importera-artikelstruktur).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Artikelnummer** | Ja | Den överordnade (tillverkade) artikeln — måste redan finnas i artikelregistret; importera artiklarna först. En artikel som inte är tillverkad ger en varning. | SB-1200 |
| **Komponentnummer** | Ja | Den ingående artikeln. Måste finnas i artikelregistret om inte Skapa saknade artiklar är ikryssat — då skapas den ur radens egna kolumner. Samma komponent får förekomma på flera rader för en artikel (t.ex. olika Pos. eller operationer) och ger då en varning. Finns komponenten redan i strukturen blir raden ett fel, eller hoppas över med Hoppa över rader som redan finns — filens rader paras ihop med de befintliga på Pos. först, sedan i tur och ordning. En artikel kan inte ingå i sin egen struktur, inte heller via flera led. | PL-2-1500 |
| **Antal** | Ja | Antal av komponenten per en enhet av den överordnade artikeln, större än 0, decimalkomma eller punkt. Anges i kolumnen Enhet (annars komponentens grundenhet) och lagras alltid i grundenheten. | 2 |
| **Enhet** | Nej | En av komponentens enheter: grundenheten eller en upplagd alternativ enhet (annars ett fel). Tom cell betyder grundenheten. För en komponent som skapas av importen blir det i stället den nya artikelns grundenhet (tom = st; en okänd kod skapas). | st |
| **Operation** | Nej | Sekvensnumret (heltal större än 0) på en av den överordnade artikelns operationer, som materialet dras vid. Tom cell, eller en operation som inte finns, ger ingen koppling — materialet dras då i takt med inleveransen av färdiga varor (en operation som inte finns ger en varning). En kalkyloperation ger ett fel, utom på en kalkylrad (Kalkyl = Ja) där kopplingen ändå inte har någon verkan. | 10 |
| **Pos.** | Nej | Radens position på ritningen, max 20 tecken (siffror eller text). Visas i strukturen på artikelkortets Beredning-flik. Med Uppdatera befintliga strukturrader lämnar en tom cell det sparade värdet orört. | 3 |
| **Kalkyl** | Nej | Ja/Nej, 1/0, X eller true/false; tom cell betyder Nej på en ny rad och lämnar värdet orört med Uppdatera befintliga strukturrader. Ja gör raden till en kalkylrad (kolumnen End. kal. i en materiallista): materialet räknas med i förkalkylen men hamnar aldrig på en tillverkningsorder — det dras inte ur lagret, ger ingen materialbrist och inget behov i inköps- och tillverkningsförslagen. En fantomartikel på en kalkylrad räknas med hela sin struktur i kalkylen men ger inget behov. | Nej |
| **Komponentbenämning** | Nej | Läses bara för komponenter som saknas i registret när Skapa saknade artiklar är ikryssat — då obligatorisk, max 255 tecken. Befintliga artiklar ändras aldrig av strukturimporten. | Plåt 2 mm 1500×3000 |
| **Komponenttyp** | Nej | Artikeltyp för en komponent som skapas: Tillverkad (även M), Köpt (även P eller K), Tjänst (även Lego) eller Fiktiv (även F) — Fiktiv ger en tillverkad fantomartikel. Tom cell ger valet Standardtyp, annars Köpt. Läses bara med Skapa saknade artiklar. | Köpt |
| **Komponentens standardpris** | Nej | Standardkostnad per grundenhet för en komponent som skapas, decimalkomma eller punkt, aldrig negativ. Läses bara med Skapa saknade artiklar. | 890 |

## Inköpspriser

[Ladda ned mallen](/importmallar/importmall-inkopspriser.xlsx) — filtypen **Inköpspriser**. Reglerna beskrivs i [Inköp](/hjalp/inkop#importera-inkopspriser).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Artikelnummer** | Ja | Numret på en artikel som redan finns i artikelregistret. | PL-2-1500 |
| **Leverantörsnummer** | Ja | Numret på en leverantör som redan finns i leverantörsregistret. Alla rader med samma artikel och leverantör bildar en katalograd: den första raden ger pris och övriga uppgifter, varje rad kan bära ett staffelsteg. | 2001 |
| **Leverantörens artikelnummer** | Nej | Leverantörens eget nummer på artikeln, max 100 tecken. Tom cell lämnar fältet orört på en befintlig post. | LEV-4471 |
| **Pris** | Nej | Pris per grundenhet (antal 1) i katalogradens valuta — en ny katalograd får leverantörens valuta, en befintlig behåller sin. Decimalkomma eller punkt, aldrig negativt; fyra decimaler sparas. Tom cell lämnar priset orört på en befintlig katalograd. | 245,00 |
| **Rabatt (%)** | Nej | Procentavdrag från 0 upp till (men inte med) 100 som bakas in i radens pris och staffelpris — Pris × (1 − Rabatt/100) — med en varning, eftersom katalogen saknar rabattfält. Skriv bara talet — 10 betyder 10 %; skriv inte procenttecken. Tom cell betyder ingen rabatt. | 10 |
| **Huvudleverantör** | Nej | Ja/Nej, 1/0, X eller true/false; tom cell betyder Nej. Ja gör leverantören till artikelns huvudleverantör och tar bort markeringen från en tidigare — högst en per artikel i filen. Tom cell tar bort markeringen från en befintlig katalograd — ta bort kolumnen för att lämna den orörd. | Ja |
| **Ledtid (dagar)** | Nej | Leverantörens ledtid i hela dagar, aldrig negativt — inköps- och tillverkningsförslagen läser huvudleverantörens. Står i den stafflade filen på flera rader gäller den första ifyllda. 0 tömmer fältet. Tom cell lämnar fältet orört på en befintlig post. | 10 |
| **Staffel: från antal** | Nej | Antalet i grundenhet där staffelpriset börjar gälla, större än 1 — ett gränsvärde på 1 eller lägre ignoreras med en varning (antal 1 är grundpriset). Finns kolumnen ersätts katalogradens staffel helt av filens steg — tomma celler betyder att staffeln tas bort; ta bort kolumnen för att lämna staffeln orörd. | 100 |
| **Staffel: pris** | Nej | Priset per grundenhet från och med gränsvärdet, decimalkomma eller punkt, aldrig negativt. Krävs på varje rad som har ett gränsvärde; utan Staffel: från antal läses kolumnen inte. | 219,00 |

## Kundpriser

[Ladda ned mallen](/importmallar/importmall-kundpriser.xlsx) — filtypen **Kundpriser**. Reglerna beskrivs i [Försäljning](/hjalp/forsaljning#importera-kundpriser).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Artikelnummer** | Ja | Numret på en artikel som redan finns i artikelregistret. | SB-1200 |
| **Kundnummer** | Ja | Numret på en kund som redan finns i kundregistret. Samma kund och artikel får bara förekomma en gång i filen — utom med staffel, där varje steg är en egen rad. | 1001 |
| **Pris** | Nej | Kundens pris per grundenhet i SEK, decimalkomma eller punkt, aldrig negativt. Sparas med fyra decimaler som kundens artikelpris från antal 1 och ersätter ett tidigare pris på samma artikel. Tom cell lämnar priset orört — en rad med varken pris, staffel eller kundens artikelnummer hoppas över. Med staffel betyder 0 inget eget pris under första steget (ett pris från antal 1 tas bort), och ett steg med gränsvärde 1 gäller före Pris. | 1890,00 |
| **Rabatt (%)** | Nej | Procentavdrag från 0 upp till (men inte med) 100 som bakas in i priset — Pris × (1 − Rabatt/100) — med en varning, eftersom kundpriset lagras som nettopris. Skriv bara talet — 10 betyder 10 %; skriv inte procenttecken. Tom cell betyder ingen rabatt. | 5 |
| **Kundens artikelnummer** | Nej | Vad kunden kallar artikeln, max 50 tecken. Sparas på kundkortet och skrivs ut som "Ert art.nr" på offert, orderbekräftelse, plocklista, följesedel och faktura. Ersätter ett tidigare nummer för samma kund och artikel; tom cell lämnar det orört. | KND-4711 |
| **Ställpris** | Nej | Engångskostnad per orderrad i SEK, decimalkomma eller punkt, aldrig negativ — sparas på kundpriset och läggs som en egen Ställkostnad-rad på nya offert- och orderrader när en ställkostnadsartikel är vald under System → Inställningar. Kräver Pris eller staffel på raden och gäller även varje staffelsteg. 0 betyder inget ställpris; tom cell lämnar det orört. | 400 |
| **Staffel: från antal** | Nej | Antalet i grundenhet där staffelpriset börjar gälla — en rad per steg, med kund och artikel upprepade. Ett gränsvärde på 1 (eller lägre) är priset från antal 1 och gäller före Pris. Finns kolumnen ersätts kundens staffel på artikeln helt av filens steg — en rad utan gränsvärde betyder att staffeln tas bort; ta bort kolumnen för att lämna staffeln orörd. | 25 |
| **Staffel: pris** | Nej | Kundens pris per grundenhet från och med gränsvärdet, decimalkomma eller punkt, aldrig negativt. Krävs på varje rad som har ett gränsvärde; Rabatt räknas in som i Pris. Utan Staffel: från antal läses kolumnen inte. | 245,00 |

## Lagersaldon

[Ladda ned mallen](/importmallar/importmall-lagersaldon.xlsx) — filtypen **Lagersaldon**. Reglerna beskrivs i [Lager](/hjalp/lager#importera-lagersaldon).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Artikelnummer** | Ja | Numret på en artikel som redan finns i artikelregistret och lagerhålls — inte en tjänst eller en fantomartikel. Samma artikel får bara förekomma en gång per lagerplats i filen. | RS-12 |
| **Lager** | Nej | Lagrets namn, max 100 tecken. Ett lager som saknas skapas. Kräver Lagerplats. Lämna både Lager och Lagerplats tomma för att lägga saldot där en inleverans utan vald plats hamnar (se Lagerplats). När Flera lager är avstängt (System → Inställningar) kan kolumnen lämnas tom: gawd har då ett lager, och ett annat lagernamn än det är ett radfel. | Huvudlager |
| **Lagerplats** | Nej | Lagerplatsens namn i lagret, max 100 tecken. En plats som saknas skapas i lagret. Utan Lager måste platsnamnet finnas och vara unikt — när Flera lager är avstängt skapas en plats som saknas i det enda lagret. Tom (och Lager tomt) betyder artikelns huvudplats (en spärrad hoppas över), annars första alternativa platsen, annars reservplatsen ***. Lagerplatsen *** är alltid reservplatsen, oavsett Lager. | A1-03 |
| **Antal** | Ja | Saldot på lagerplatsen efter importen, i artikelns grundenhet, 0 eller mer, decimalkomma eller punkt. Skillnaden mot dagens saldo bokas som en lagerjustering — samma fil två gånger ändrar inget, och 0 tömmer platsen. | 120 |
| **À-pris** | Nej | Värdet per grundenhet i kronor för det som läggs till, decimalkomma eller punkt. Tom cell betyder artikelns standardkostnad. Används bara när saldot ökar. | 24,50 |
| **Batch** | Nej | Bara för batchstyrda artiklar: batchnumret, max 50 tecken — en batch som saknas skapas — eller Okänd för saldot utan batch. Antal är då batchens saldo på lagerplatsen efter importen, och samma artikel får stå på flera rader per lagerplats, en per batch. Tom cell betyder som förut hela lagerplatsens saldo, och en ökning hamnar i Okänd. Ange Batch på alla rader för en artikel och lagerplats, eller på ingen. Batcher som skapas i samma import tas ut i batchnummerordning. Batch på en artikel som inte är batchstyrd ger fel på raden. | L-2291 |
| **Serienummer** | Nej | Bara för serienummerstyrda artiklar vars nummer skapas vid inleverans: ett serienummer, max 50 tecken — ett nummer som saknas skapas. Antal är då 1 (numret står på lagerplatsen efter importen) eller 0 (det tas bort därifrån). Ett nummer får stå en gång i filen och aldrig på två lagerplatser; står det redan på en annan plats blir det fel på raden. Ange aldrig både Batch och Serienummer på samma rad. Tom cell betyder som förut hela lagerplatsens saldo, och en ökning hamnar i Okänd. | SN-000123 |
| **Batchdatum** | Nej | Bara på en rad med ett batchnummer i Batch: batchens ålder som datum (ÅÅÅÅ-MM-DD) — den äldsta batchen tas ut först. Sätts när importen skapar batchen eller batchen saknar datum; har batchen redan ett annat datum står det kvar och raden får en varning. Samma batch på flera rader ska ha samma datum. Tom cell: batchens ålder är dagen den skapades. | 2026-03-01 |
| **Utgångsdatum** | Nej | Bara på en rad med ett batchnummer i Batch: batchens sista användbara dag (ÅÅÅÅ-MM-DD). Batcher med kortast utgångsdatum tas ut först, och en utgången batch tas inte av Automatiskt. Sätts när importen skapar batchen eller batchen saknar datum; har batchen redan ett annat datum står det kvar och raden får en varning. Tom cell: inget utgångsdatum. | 2027-03-01 |

## Lagerplatser

[Ladda ned mallen](/importmallar/importmall-lagerplatser.xlsx) — filtypen **Lagerplatser**. Reglerna beskrivs i [Lager](/hjalp/lager#importera-lagerplatser).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Lager** | Nej | Lagrets namn, max 100 tecken. Ett lager som saknas skapas. Utan Lager måste lagerplatsen finnas och vara unik bland lagren. När Flera lager är avstängt (System → Inställningar) kan kolumnen lämnas tom: gawd har då ett lager, en plats som saknas skapas i det, och ett annat lagernamn är ett radfel. | Huvudlager |
| **Lagerplats** | Ja | Lagerplatsens namn i lagret, max 100 tecken. Lager och Lagerplats är nyckeln: en plats som saknas skapas, en som finns uppdateras, och samma plats får bara stå en gång i filen. En lagerplats kan inte byta namn genom filen — ett annat namn är en annan plats; byt namn under Lager → Lagerplatser. Reservplatsen *** sköts av gawd och får inte stå i filen. | K1 |
| **Fast** | Nej | Ja eller Nej (även 1/0). En fast plats finns kvar när den blir tom; en tillfällig (Nej) inaktiveras när saldot på den tar slut. En ny plats utan värde blir fast. Tom cell lämnar fältet orört på en befintlig post. | Ja |
| **Aktiv** | Nej | Ja eller Nej (även 1/0, eller Aktiv/Inaktiv som i exporten från Lager → Lagerplatser, kolumnen Status). En plats med saldo kan inte inaktiveras — flytta eller nolla saldot först. En ny plats utan värde blir aktiv. Tom cell lämnar fältet orört på en befintlig post. | Ja |
| **Spärrad** | Nej | Ja eller Nej (även 1/0). Ja spärrar platsen och Nej släpper spärren, på samma sätt som Spärra och Släpp spärr under Lager → Lagerplatser — ändringen syns i händelseloggen. En ny plats utan värde blir ospärrad. Tom cell lämnar fältet orört på en befintlig post. | Ja |
| **Spärranteckning** | Nej | Varför platsen är spärrad, max 200 tecken. Får bara stå på en plats som är eller blir spärrad — en anteckning på en ospärrad plats är ett radfel. Tom cell lämnar en befintlig anteckning orörd. | Väntar på kontroll |

## Alternativa lagerplatser

[Ladda ned mallen](/importmallar/importmall-alternativaplatser.xlsx) — filtypen **Alternativa platser**. Reglerna beskrivs i [Lager](/hjalp/lager#importera-alternativa-lagerplatser).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Artikelnummer** | Ja | Numret på en artikel som redan finns i artikelregistret. Artikelns rader i filen är hela dess uppsättning alternativa lagerplatser, i filens ordning — de platser artikeln hade förut ersätts. Artiklar som inte står i filen rörs inte. | RS-12 |
| **Alternativ plats: lager** | Nej | Lagrets namn, max 100 tecken. Ett lager som saknas skapas. Kräver Alternativ lagerplats. Utan lager måste lagerplatsen finnas och vara unik bland lagren; när Flera lager är avstängt (System → Inställningar) kan kolumnen lämnas tom. | Huvudlager |
| **Alternativ lagerplats** | Nej | Lagerplatsens namn, max 100 tecken. En plats som saknas skapas. Högst 20 per artikel, varje plats en gång, och aldrig artikelns huvudplats eller reservplatsen ***. En inaktiv eller spärrad plats får stå kvar om artikeln redan har den, men kan inte läggas till. En rad utan lagerplats (och utan lager) tömmer artikelns alternativa platser och ska då vara artikelns enda rad. | B2-01 |

## Prislistepriser

[Ladda ned mallen](/importmallar/importmall-prislistepriser.xlsx) — filtypen **Prislistepriser**. Reglerna beskrivs i [Försäljning](/hjalp/forsaljning#importera-prislistepriser).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Prislista** | Ja | Prislistans kod, max 20 tecken — hittas ingen kod prövas prislistans namn. En prislista som saknas skapas med koden. | STD |
| **Prislistans namn** | Nej | Namnet på en prislista som skapas, max 100 tecken; tomt ger koden som namn. På en prislista som redan finns ändras namnet inte — ett annat namn ger en varning. | Standardprislista |
| **Valuta** | Nej | Valutakod med tre bokstäver för en prislista som skapas; tomt ger SEK. En befintlig prislistas valuta ändras inte av importen — en annan valuta än prislistans är ett radfel. | SEK |
| **Artikelnummer** | Ja | Numret på en artikel som redan finns i artikelregistret. Artikelns rader i prislistan ersätts av filens rader för samma prislista och artikel; artiklar som inte står i filen behåller sina priser. | SB-1200 |
| **Från antal** | Nej | Antalet som priset gäller från, i artikelns grundenhet, större än 0, decimalkomma eller punkt. Tom cell betyder 1 — det vanliga priset. Flera rader med olika Från antal ger en staffel; samma prislista, artikel och Från antal får bara stå en gång. | 1 |
| **Pris** | Ja | Pris per grundenhet i prislistans valuta, 0 eller mer, decimalkomma eller punkt. Fler än fyra decimaler avrundas med en varning. | 1250 |

## Kunder

[Ladda ned mallen](/importmallar/importmall-kunder.xlsx) — filtypen **Kunder**. Reglerna beskrivs i [Försäljning](/hjalp/forsaljning#importera-kunder).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Kundnummer** | Ja | Kundens unika nummer, max 50 tecken. Finns numret redan uppdateras kunden, annars skapas en ny. Nummerserien för kunder flyttas fram förbi filens högsta rent numeriska nummer. | 1001 |
| **Namn** | Nej | Kundens namn, max 255 tecken. Krävs för nya kunder. Tom cell lämnar fältet orört på en befintlig post. | Restaurang Exempelkrogen AB |
| **Organisationsnummer** | Nej | Max 20 tecken. Tom cell lämnar fältet orört på en befintlig post. | 556123-4567 |
| **Personnummer** | Nej | För en privatperson, max 20 tecken. Sparas i fältet Organisationsnummer, som kundkortet visar som Personnummer när Privatperson är ikryssat — men bara när raden saknar organisationsnummer; har raden båda behålls organisationsnumret med en varning. Tom cell lämnar fältet orört på en befintlig post. | 121212-1212 |
| **VAT-nummer** | Nej | Momsregistreringsnummer, max 30 tecken. Tom cell lämnar fältet orört på en befintlig post. | SE556123456701 |
| **Kontaktperson** | Nej | Kontaktpersonens namn på kundkortets Allmänt-flik, max 255 tecken — kontaktregistret importeras separat som kundkontakter. | Anna Andersson |
| **E-post** | Nej | Kundens e-postadress, max 255 tecken. En ogiltig adress stoppar inte raden — fältet lämnas tomt på en ny post och orört på en befintlig, med en varning. | info@example.com |
| **Telefon** | Nej | Max 50 tecken. Tom cell lämnar fältet orört på en befintlig post. | 010-200 10 10 |
| **Adress** | Nej | Besöksadressens första rad. Adress, Adressrad 2 och Adressrad 3 slås ihop till en adress med radbrytningar; är alla tre tomma lämnas adressen orörd. | Storgatan 8 |
| **Adressrad 2** | Nej | Besöksadressens andra rad, valfri — slås ihop med Adress. | Hus B |
| **Adressrad 3** | Nej | Besöksadressens tredje rad, valfri — slås ihop med Adress. | Ingång 2 |
| **Postnummer** | Nej | Max 20 tecken. Tom cell lämnar fältet orört på en befintlig post. | 123 50 |
| **Postort** | Nej | Max 100 tecken. Tom cell lämnar fältet orört på en befintlig post. | Exempelby |
| **Land** | Nej | Landskod med två bokstäver (t.ex. SE, NO, DK, DE); små bokstäver godtas. Tom cell ger SE för nya kunder och lämnar befintliga orörda. | SE |
| **Betalningsvillkor** | Nej | Betalningsvillkorets kod eller namn i registret (skiftlägesokänsligt), max 100 tecken. Ett okänt värde skapas som nytt villkor; börjar namnet med ett antal dagar (30 dagar netto) blir dagarna villkorets kod. | 30 dagar netto |
| **Leveransvillkor** | Nej | Leveransvillkorets kod eller namn i registret (skiftlägesokänsligt), max 100 tecken. Ett okänt värde skapas som nytt villkor. | Fritt vårt lager |
| **Leveranssätt/speditör** | Nej | Speditörens kod eller namn i registret (skiftlägesokänsligt), max 100 tecken. Ett okänt värde skapas som ny speditör. | Exempelfrakt |
| **Prislista** | Nej | Prislistans kod eller namn (skiftlägesokänsligt), max 100 tecken. Ett okänt värde skapas som ny prislista. | Grossist |
| **Kundrabatt (%)** | Nej | Kundens generella rabatt i procent, 0–100, decimalkomma eller punkt. Skriv bara talet — 10 betyder 10 %; skriv inte procenttecken. Tom cell lämnar fältet orört på en befintlig post. | 5 |
| **Avvikande fakturaadress** | Nej | Ja/Nej, 1/0, X eller true/false. Nej betyder att radens fakturaadresskolumner (namn, adress, postnummer, postort, land) ignoreras — en ny kund får ingen fakturaadress och en befintlig kunds sparade fakturaadress ändras inte. Ja eller tom cell använder kolumnerna som de är. Lagras inte. | Ja |
| **Fakturanamn** | Nej | Namnet på fakturan när det skiljer sig från kundens namn, max 255 tecken. Tom cell lämnar fältet orört på en befintlig post. | Exempelkrogen AB, ekonomiavdelningen |
| **Fakturaadress** | Nej | Fakturaadressens första rad. Fakturaadress, Fakturaadressrad 2 och Fakturaadressrad 3 slås ihop med radbrytningar; är alla tre tomma lämnas fakturaadressen orörd. | Box 100 |
| **Fakturaadressrad 2** | Nej | Fakturaadressens andra rad, valfri — slås ihop med Fakturaadress. | Att: Ekonomi |
| **Fakturaadressrad 3** | Nej | Fakturaadressens tredje rad, valfri — slås ihop med Fakturaadress. | Våning 3 |
| **Fakturapostnummer** | Nej | Max 20 tecken. Tom cell lämnar fältet orört på en befintlig post. | 123 51 |
| **Fakturapostort** | Nej | Max 100 tecken. Tom cell lämnar fältet orört på en befintlig post. | Exempelby |
| **Fakturaland** | Nej | Landskod med två bokstäver (t.ex. SE); små bokstäver godtas. Tom cell lämnar fältet orört på en befintlig post. | SE |
| **E-post för faktura** | Nej | E-postadress som fakturor skickas till, max 255 tecken. En ogiltig adress stoppar inte raden — fältet lämnas tomt på en ny post och orört på en befintlig, med en varning. | faktura@example.com |
| **Vårt leverantörsnummer** | Nej | Det nummer kunden har på oss som leverantör, max 50 tecken — skrivs ut på offert, orderbekräftelse och faktura. | L-4711 |
| **Samlingsfaktura** | Nej | Ja/Nej, 1/0, X eller true/false — Ja betyder att kunden får faktureras med samlingsfaktura och kommer med i Samlingsfakturering (vanliga fakturor går också att göra); ett värde som börjar med Per (t.ex. Per kund) räknas också som Ja. Tom cell lämnar fältet orört på en befintlig post. | Nej |
| **Faktura i vänteläge** | Nej | Ja/Nej, 1/0, X eller true/false — Ja betyder att kundens fakturor granskas före utskick: samlingsfaktureringens Utfärda direkt lämnar dem som utkast. Tom cell lämnar fältet orört på en befintlig post. | Nej |
| **Privatperson** | Nej | Ja/Nej, 1/0, X eller true/false — Ja visar priser inklusive moms på kundens offerter, orderbekräftelser och fakturor. Tom cell lämnar fältet orört på en befintlig post. | Nej |
| **Webbsida** | Nej | Max 255 tecken. Tom cell lämnar fältet orört på en befintlig post. | https://www.example.com |
| **Valuta** | Nej | Valutakod med tre bokstäver (SEK, EUR, NOK …); små bokstäver godtas, annat ger ett fel. Nya offerter och kundordrar får kundens valuta och dagens kurs, och kundens kundpriser gäller i den valutan; befintliga ordrar behåller sin. Tom cell ger SEK för nya kunder och lämnar befintliga orörda. | SEK |
| **Språk** | Nej | Svenska eller Engelska (även sv/en, stora och små bokstäver går bra); annat ger ett fel. Styr språket på kundens offerter, orderbekräftelser, följesedlar och fakturor. Tom cell ger Svenska för nya kunder och lämnar befintliga orörda. | Svenska |
| **Aktiv** | Nej | Ja eller Nej (även 1/0). Nej gör kunden inaktiv: den går inte att välja på nya offerter och kundordrar, medan det som redan finns ligger kvar. En ny kund utan värde blir aktiv. Tom cell lämnar fältet orört på en befintlig post. | Ja |

## Kundkontakter

[Ladda ned mallen](/importmallar/importmall-kundkontakter.xlsx) — filtypen **Kundkontakter**. Reglerna beskrivs i [Försäljning](/hjalp/forsaljning#kontaktfilen).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Kundnummer** | Ja | Numret på en kund som redan finns i kundregistret — importera kunderna först. | 1001 |
| **Kontaktperson** | Ja | Kontaktens namn, max 255 tecken. Finns redan en kontakt med samma namn på kunden (skiftlägesokänsligt) hoppas raden över — befintliga kontakter uppdateras aldrig — och samma namn två gånger i filen importeras en gång. | Anna Andersson |
| **Förvald** | Nej | Ja/Nej, 1/0, X eller true/false; tom cell betyder Nej. Ja gör kontakten till kundens huvudkontakt; har kunden redan en importeras kontakten som vanlig kontakt med en varning. | Ja |
| **Telefon** | Nej | Max 50 tecken. | 010-200 10 11 |
| **Mobiltelefon** | Nej | Max 50 tecken. | 070-000 00 01 |
| **E-post** | Nej | Max 255 tecken. En ogiltig adress stoppar inte raden — fältet lämnas tomt på en ny post och orört på en befintlig, med en varning. | anna@example.com |
| **Anmärkning** | Nej | Fritext om kontakten. | Beställer för köket |
| **Faxnummer** | Nej | Max 50 tecken. Kontakten har inget eget faxfält — numret läggs i anmärkningen som Fax 010-200 10 19. | 010-200 10 19 |

## Kundernas leveransadresser

[Ladda ned mallen](/importmallar/importmall-kundadresser.xlsx) — filtypen **Kundernas leveransadresser**. Reglerna beskrivs i [Försäljning](/hjalp/forsaljning#leveransadressfilen).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Kundnummer** | Ja | Numret på en kund som redan finns i kundregistret — importera kunderna först. | 1001 |
| **Adressnamn** | Nej | Leveransadressens benämning på kundkortet, max 100 tecken. Tom cell ger Leveransadress. | Exempelskolan, köket |
| **Adressrad 1** | Nej | Första adressraden. Raderna 1–3 slås ihop till en adress med radbrytningar. En rad utan någon adressrad hoppas över, liksom en adress som är samma som kundens besöksadress eller en leveransadress som redan finns. Den första nya adressen blir kundens förvalda om kunden saknar en och guidens Sätt som förvald leveransadress är ikryssad. | Skolvägen 5 |
| **Adressrad 2** | Nej | Andra adressraden, valfri — slås ihop med Adressrad 1. | Varumottagningen |
| **Adressrad 3** | Nej | Tredje adressraden, valfri — slås ihop med Adressrad 1. | Port 3 |
| **Postnummer** | Nej | Max 20 tecken. | 123 42 |
| **Stad** | Nej | Max 100 tecken. | Exempelby |
| **Land** | Nej | Landskod med två bokstäver (t.ex. SE); små bokstäver godtas. Tom cell ger kundens eget land. | SE |
| **Förvald** | Nej | Ja/Nej, 1/0, X eller true/false — Ja gör adressen till kundens förvalda leveransadress. Är kolumnen med avgör den per rad i stället för kryssrutan Sätt som förvald leveransadress; har kunden redan en förvald adress blir det en varning och adressen läggs till utan att vara förvald. | Nej |

## Leverantörer

[Ladda ned mallen](/importmallar/importmall-leverantorer.xlsx) — filtypen **Leverantörer**. Reglerna beskrivs i [Inköp](/hjalp/inkop#importera-leverantorer).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Leverantörsnummer** | Ja | Leverantörens unika nummer, max 50 tecken. Finns numret redan uppdateras leverantören, annars skapas en ny. Nummerserien för leverantörer flyttas fram förbi filens högsta rent numeriska nummer. | 2001 |
| **Namn** | Nej | Leverantörens namn, max 255 tecken. Krävs för nya leverantörer. Tom cell lämnar fältet orört på en befintlig post. | Exempel Stålhandel AB |
| **Organisationsnummer** | Nej | Max 20 tecken. Tom cell lämnar fältet orört på en befintlig post. | 556987-6543 |
| **VAT-nummer** | Nej | Momsregistreringsnummer, max 30 tecken. Tom cell lämnar fältet orört på en befintlig post. | SE556987654301 |
| **Kontaktperson** | Nej | Kontaktpersonens namn på leverantörskortets Allmänt-flik, max 255 tecken — kontaktregistret importeras separat som leverantörskontakter. | Bo Bengtsson |
| **E-post** | Nej | Leverantörens e-postadress (dit förfrågningar och inköpsorder skickas), max 255 tecken. En ogiltig adress stoppar inte raden — fältet lämnas tomt på en ny post och orört på en befintlig, med en varning. | order@example.com |
| **E-post för inköpsorder** | Nej | Adressen som inköpsorder skickas till, max 255 tecken — utan den går ordern till huvudkontakten eller leverantörens E-post. En ogiltig adress stoppar inte raden — fältet lämnas tomt på en ny post och orört på en befintlig, med en varning. | inkopsorder@example.com |
| **Telefon** | Nej | Max 50 tecken. Tom cell lämnar fältet orört på en befintlig post. | 010-100 10 10 |
| **Adress** | Nej | Postadressens första rad. Adress, Adressrad 2 och Adressrad 3 slås ihop till en adress med radbrytningar; är alla tre tomma lämnas adressen orörd. | Valsverksgatan 4 |
| **Adressrad 2** | Nej | Postadressens andra rad, valfri — slås ihop med Adress. | Port C |
| **Adressrad 3** | Nej | Postadressens tredje rad, valfri — slås ihop med Adress. | Godsmottagningen |
| **Postnummer** | Nej | Max 20 tecken. Tom cell lämnar fältet orört på en befintlig post. | 123 45 |
| **Postort** | Nej | Max 100 tecken. Tom cell lämnar fältet orört på en befintlig post. | Exempelby |
| **Land** | Nej | Landskod med två bokstäver (t.ex. SE); små bokstäver godtas. Styr leverantörsfakturans förvalda momskod när leverantören saknar egen: SE ger svensk moms, ett annat EU-land omvänd moms på varor och övriga länder varor utanför EU. Tom cell ger SE på en ny leverantör. Tom cell lämnar fältet orört på en befintlig post. | SE |
| **Valuta** | Nej | Valutakod med tre bokstäver (SEK, EUR, NOK …); små bokstäver godtas, annat ger ett fel. Nya inköpsorder och nya katalograder (även de som Inköpspriser-importen skapar) får leverantörens valuta; befintliga behåller sin. Tom cell ger SEK för nya leverantörer och lämnar befintliga orörda. | SEK |
| **Språk** | Nej | Svenska eller Engelska (även sv/en, stora och små bokstäver går bra); annat ger ett fel. Styr språket på förfrågningar och inköpsorder till leverantören. Tom cell ger Svenska för nya leverantörer och lämnar befintliga orörda. | Svenska |
| **Vårt kundnummer** | Nej | Det kundnummer leverantören har på oss, max 50 tecken — skrivs ut på förfrågan och inköpsorder. Tom cell lämnar fältet orört på en befintlig post. | K-1234 |
| **Betalningsvillkor** | Nej | Betalningsvillkorets kod eller namn i registret (skiftlägesokänsligt), max 100 tecken. Ett okänt värde skapas som nytt villkor; börjar namnet med ett antal dagar (30 dagar netto) blir dagarna villkorets kod och styr förfallodatum på leverantörsfakturor. | 30 dagar netto |
| **Leveransvillkor** | Nej | Leveransvillkorets kod eller namn i registret (skiftlägesokänsligt), max 100 tecken. Ett okänt värde skapas som nytt villkor. | Fritt vårt lager |
| **Leveranssätt/speditör** | Nej | Speditörens kod eller namn i registret (skiftlägesokänsligt), max 100 tecken. Ett okänt värde skapas som ny speditör. | Exempelfrakt |
| **Kundnummer hos speditör** | Nej | Vårt kundnummer hos leverantörens speditör, max 50 tecken. Tom cell lämnar fältet orört på en befintlig post. | F-98765 |
| **Frakt på vårt konto** | Nej | Ja eller Nej (även 1/0). Ja gör att nya förfrågningar och inköpsordrar till leverantören får Frakt på vårt konto ifyllt. En ny leverantör utan värde blir Nej. Tom cell lämnar fältet orört på en befintlig post. | Ja |
| **Aktiv** | Nej | Ja eller Nej (även 1/0). Nej gör leverantören inaktiv: den går inte att välja på nya förfrågningar och inköpsordrar, medan det som redan finns ligger kvar. En ny leverantör utan värde blir aktiv. Tom cell lämnar fältet orört på en befintlig post. | Ja |

## Leverantörskontakter

[Ladda ned mallen](/importmallar/importmall-leverantorskontakter.xlsx) — filtypen **Leverantörskontakter**. Reglerna beskrivs i [Inköp](/hjalp/inkop#kontaktfilen).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Leverantörsnummer** | Ja | Numret på en leverantör som redan finns i leverantörsregistret — importera leverantörerna först. | 2001 |
| **Kontaktperson** | Ja | Kontaktens namn, max 255 tecken. Finns redan en kontakt med samma namn på leverantören (skiftlägesokänsligt) hoppas raden över — befintliga kontakter uppdateras aldrig — och samma namn två gånger i filen importeras en gång. | Bo Bengtsson |
| **Förvald** | Nej | Ja/Nej, 1/0, X eller true/false; tom cell betyder Nej. Ja gör kontakten till leverantörens huvudkontakt; har leverantören redan en importeras kontakten som vanlig kontakt med en varning. | Ja |
| **Telefon** | Nej | Max 50 tecken. | 010-100 10 11 |
| **Mobiltelefon** | Nej | Max 50 tecken. | 070-000 00 02 |
| **E-post** | Nej | Max 255 tecken. En ogiltig adress stoppar inte raden — fältet lämnas tomt på en ny post och orört på en befintlig, med en varning. | bo@example.com |
| **Anmärkning** | Nej | Fritext om kontakten. | Säljare, plåt och profiler |
| **Faxnummer** | Nej | Max 50 tecken. Kontakten har inget eget faxfält — numret läggs i anmärkningen som Fax 010-100 10 19. | 010-100 10 19 |

## Leverantörernas leveransadresser

[Ladda ned mallen](/importmallar/importmall-leverantorsadresser.xlsx) — filtypen **Leverantörernas adresser**. Reglerna beskrivs i [Inköp](/hjalp/inkop#leveransadressfilen).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Leverantörsnummer** | Ja | Numret på en leverantör som redan finns i leverantörsregistret — importera leverantörerna först. | 2001 |
| **Adressnamn** | Nej | Leveransadressens benämning på leverantörskortet, max 100 tecken. Tom cell ger Leveransadress. | Lagret i Exempelstad |
| **Adressrad 1** | Nej | Första adressraden. Raderna 1–3 slås ihop till en adress med radbrytningar. En rad utan någon adressrad hoppas över, liksom en adress som är samma som leverantörens postadress eller en leveransadress som redan finns. Den första nya adressen blir leverantörens förvalda om leverantören saknar en och guidens Sätt som förvald leveransadress är ikryssad. | Hamngatan 12 |
| **Adressrad 2** | Nej | Andra adressraden, valfri — slås ihop med Adressrad 1. | Godsmottagningen |
| **Adressrad 3** | Nej | Tredje adressraden, valfri — slås ihop med Adressrad 1. | Port 2 |
| **Postnummer** | Nej | Max 20 tecken. | 234 56 |
| **Stad** | Nej | Max 100 tecken. | Exempelstad |

## Betaluppgifter

[Ladda ned mallen](/importmallar/importmall-betaluppgifter.xlsx) — filtypen **Betaluppgifter**. Reglerna beskrivs i [Inköp](/hjalp/inkop#importera-betaluppgifter).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Leverantörsnummer** | Ja | Numret på en leverantör som redan finns i leverantörsregistret — importera leverantörerna först. En rad per leverantör. | 2001 |
| **Namn** | Nej | Läses bara som kontroll: ett annat namn än leverantörens i gawd ger en varning i granskningen. Namnet ändras aldrig härifrån. | Stålgrossisten AB |
| **Betalningssätt** | Nej | Bankgiro, Plusgiro, Bankkonto, IBAN eller Utländskt kontonummer. Har leverantören inget betalningssätt och raden anger ett enda konto väljs det kontots betalningssätt av sig självt. Tom cell lämnar fältet orört. | Bankgiro |
| **Bankgiro** | Nej | 7–8 siffror, med eller utan bindestreck. Kontrollsiffran prövas. Tom cell lämnar fältet orört. | 5050-1055 |
| **Plusgiro** | Nej | 2–8 siffror, med eller utan bindestreck. Kontrollsiffran prövas. Tom cell lämnar fältet orört. | 489216-2 |
| **Clearingnummer** | Nej | 4 siffror, eller 5 för Swedbanks 8-serie. Krävs tillsammans med Kontonummer när betalningssättet är Bankkonto. Tom cell lämnar fältet orört. | 8327-9 |
| **Kontonummer** | Nej | Svenskt kontonummer utan clearingnummer, högst 15 siffror. Tom cell lämnar fältet orört. | 123 456 789-0 |
| **IBAN** | Nej | Med eller utan mellanslag. Kontrollsiffrorna prövas. Tom cell lämnar fältet orört. | SE45 5000 0000 0583 9825 7466 |
| **BIC** | Nej | 8 eller 11 tecken. Krävs för IBAN utanför SEPA-området. Tom cell lämnar fältet orört. | ESSESESS |
| **Utländskt kontonummer** | Nej | Konto utan IBAN, för länder utanför SEPA-området. Kräver BIC eller Bank-id, och att leverantören har land, gatuadress och ort. Tom cell lämnar fältet orört. | 123456789 |
| **Bank-id (typ)** | Nej | Koden för bankens nationella nummer, t.ex. USABA för USA. Anges tillsammans med Bank-id. Tom cell lämnar fältet orört. | USABA |
| **Bank-id** | Nej | Bankens nationella nummer, t.ex. ABA routing number. Formatet prövas mot typen. Tom cell lämnar fältet orört. | 021000021 |
| **Bankens namn** | Nej | Max 70 tecken. Behövs hos vissa banker när bara Bank-id anges. Tom cell lämnar fältet orört. | First Example Bank |
| **Avgiftsfördelning** | Nej | SHA (delade avgifter, det som gäller från början) eller OUR (vi betalar alla avgifter). Gäller utlandsbetalningar utanför SEPA. Tom cell lämnar fältet orört. | SHA |
| **Betalningskod** | Nej | Skatteverkets betalningskod, tre siffror. 101 (varuexport/varuimport) gäller från början. Tom cell lämnar fältet orört. | 101 |

## Resurser

[Ladda ned mallen](/importmallar/importmall-resurser.xlsx) — filtypen **Resurser**. Reglerna beskrivs i [Tillverkning](/hjalp/tillverkning#resursfilen).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Nummer** | Ja | Resursens nummer, tre siffror. 1–2 siffror fylls ut med nollor (7 blir 007). Finns numret redan uppdateras resursen; används det av en legoresurs blir raden ett fel — den importeras med filtypen Legoresurser. | 110 |
| **Namn** | Nej | Resursens namn, max 100 tecken. Krävs för nya resurser. Tom cell lämnar fältet orört på en befintlig post. | Laserskärning |
| **Typ** | Nej | Maskin eller Personal (även Manuellt arbete). Lego, Underleverantör eller Extern hoppar över raden med hänvisning till filtypen Legoresurser. Ett okänt ord ger Maskin för nya resurser och lämnar befintliga orörda, med en varning; tom cell likaså utan varning. | Maskin |
| **Avdelning** | Nej | Koden på den produktionsgrupp resursen tillhör, max 20 tecken (skiftlägesokänsligt). En okänd kod skapas som ny produktionsgrupp, med Avdelningens namn eller koden som namn. Tom cell lämnar fältet orört. | PV |
| **Avdelningens namn** | Nej | Produktionsgruppens namn, max 100 tecken — används bara när gruppen skapas av importen; en befintlig grupp byter inte namn. | Plåtverkstad |
| **Timkostnad** | Nej | Resursens kostnad per timme i SEK, decimalkomma eller punkt, aldrig negativ — används i för- och efterkalkylen. Tom cell lämnar fältet orört på en befintlig post. | 950 |
| **Kalkylpris 1** | Nej | Alternativt timpris i SEK, decimalkomma eller punkt, aldrig negativt. Sparas på resursen men används inte av kalkylen ännu. | 900 |
| **Kalkylpris 2** | Nej | Ett andra alternativt timpris i SEK, decimalkomma eller punkt, aldrig negativt. Sparas på resursen men används inte av kalkylen ännu. | 600 |
| **Gäller ställ** | Nej | Ja/Nej, 1/0, X eller true/false — om timkostnaden gäller ställtiden. Sparas på resursen som förvalsvärde; används inte av beredningen eller kalkylen ännu. Tom cell lämnar fältet orört på en befintlig post. | Ja |
| **Gäller styck** | Nej | Ja/Nej, 1/0, X eller true/false — om timkostnaden gäller stycktiden. Sparas på resursen som förvalsvärde; används inte av beredningen eller kalkylen ännu. Tom cell lämnar fältet orört på en befintlig post. | Ja |
| **Förvald ställtid** | Nej | Ställtid i minuter, decimalkomma eller punkt, aldrig negativ. Sparas på resursen som förvalsvärde; används inte av beredningen eller kalkylen ännu. Tom cell lämnar fältet orört på en befintlig post. | 15 |
| **Förvald operationsbenämning** | Nej | Operationsnamn, max 100 tecken. Sparas på resursen som förvalsvärde; används inte av beredningen eller kalkylen ännu. Tom cell lämnar fältet orört på en befintlig post. | Laserskärning |
| **Kostnadsrad** | Nej | Styrkolumn för filer med flera kostnadsrader per resurs: bara raden vars värde börjar med Ordinarie importeras; saknar resursen en sådan tas dess första rad med en varning. Lagras inte — ta bort kolumnen när filen har en rad per resurs. | Ordinarie |

## Legoresurser

[Ladda ned mallen](/importmallar/importmall-legoresurser.xlsx) — filtypen **Legoresurser**. Reglerna beskrivs i [Tillverkning](/hjalp/tillverkning#legoresursfilen).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Nummer** | Ja | Legoresursens nummer, tre siffror. 1–2 siffror fylls ut med nollor (7 blir 007). Finns numret redan uppdateras legoresursen; används det av en maskin- eller personalresurs blir raden ett fel. | 910 |
| **Namn** | Nej | Legoresursens namn, max 100 tecken. Krävs för nya legoresurser. Tom cell lämnar fältet orört på en befintlig post. | Pulverlackering, extern |
| **Leverantörsnummer** | Nej | Numret på den leverantör som utför legoarbetet — måste finnas i leverantörsregistret, importera leverantörerna först. Tom cell lämnar fältet orört. | 2003 |
| **Ledtid (dagar)** | Nej | Arbetsdagar hos leverantören från avsändning till retur, decimalkomma eller punkt, aldrig negativ — används av planeringen och leveranstidskontrollen. Tom cell lämnar fältet orört. | 5 |
| **Kötid (dagar)** | Nej | Dagar innan arbetet påbörjas hos leverantören, decimalkomma eller punkt, aldrig negativ. Sparas som förvalsvärde; tom cell lämnar fältet orört. | 1 |
| **Ledtid beställning (dagar)** | Nej | Dagar från beställning till att leverantören kan ta emot godset, decimalkomma eller punkt, aldrig negativ. Sparas som förvalsvärde; tom cell lämnar fältet orört. | 2 |

## Produktionsgrupper

[Ladda ned mallen](/importmallar/importmall-produktionsgrupper.xlsx) — filtypen **Produktionsgrupper**. Reglerna beskrivs i [Tillverkning](/hjalp/tillverkning#produktionsgrupper-ur-filen).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Kod** | Ja | Produktionsgruppens kod, max 20 tecken (skiftlägesokänsligt). Finns koden redan uppdateras gruppen, annars skapas en ny; en kod som upprepas i filen hoppas över efter första raden. | PV |
| **Namn** | Nej | Produktionsgruppens namn, max 100 tecken. En ny grupp utan namn får koden som namn; tom cell lämnar ett befintligt namn orört. | Plåtverkstad |
| **Beskrivning** | Nej | Fritext, max 2 000 tecken. Tom cell lämnar fältet orört. | Laser, kantpress och svets |

## Enheter

[Ladda ned mallen](/importmallar/importmall-enhetsregister.xlsx) — filtypen **Enheter**. Reglerna beskrivs i [Grunddata](/hjalp/grunddata#importera-grunddata).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Enhetskod** | Ja | Enhetens kod, som den skrivs på artiklar och dokument, max 20 tecken. Finns koden redan uppdateras posten, annars skapas en ny. Koden kan inte bytas genom filen. | st |
| **Benämning** | Nej | Max 100 tecken. Två poster kan inte ha samma benämning. En ny post utan benämning får koden som benämning. Tom cell lämnar fältet orört på en befintlig post. | Styck |
| **Kod (engelska)** | Nej | Enhetens kod på engelska dokument, max 20 tecken. Saknas den används den svenska koden. Tom cell lämnar fältet orört på en befintlig post. | pcs |

## Artikelkoder

[Ladda ned mallen](/importmallar/importmall-artikelkoder.xlsx) — filtypen **Artikelkoder**. Reglerna beskrivs i [Grunddata](/hjalp/grunddata#importera-grunddata).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Artikelkod** | Ja | Artikelkodens kod, max 20 tecken. Finns koden redan uppdateras posten, annars skapas en ny. Koden kan inte bytas genom filen. | RF |
| **Benämning** | Nej | Max 100 tecken. Två poster kan inte ha samma benämning. En ny post utan benämning får koden som benämning. Tom cell lämnar fältet orört på en befintlig post. | Rostfritt |
| **Beskrivning** | Nej | Fri text, max 300 tecken. Tom cell lämnar fältet orört på en befintlig post. | Artiklar i rostfritt stål |

## Varugrupper

[Ladda ned mallen](/importmallar/importmall-varugrupper.xlsx) — filtypen **Varugrupper**. Reglerna beskrivs i [Grunddata](/hjalp/grunddata#importera-grunddata).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Varugruppskod** | Ja | Varugruppens kod, 1–4 siffror, max 4 tecken. Finns koden redan uppdateras posten, annars skapas en ny. Koden kan inte bytas genom filen. | 10 |
| **Namn** | Nej | Max 100 tecken. Två poster kan inte ha samma benämning. En ny post utan benämning får koden som benämning. Tom cell lämnar fältet orört på en befintlig post. | Diskbänkar |
| **Beskrivning** | Nej | Fri text, max 500 tecken. Tom cell lämnar fältet orört på en befintlig post. | Egna diskbänkar och tillbehör |
| **Momssats (%)** | Nej | 25, 12, 6 eller 0. Gäller alla artiklar i gruppen. En ny varugrupp utan värde får 25. Tom cell lämnar fältet orört på en befintlig post. | 25 |
| **Nummerserie** | Nej | Namnet på artikelnummerserien som nya artiklar i gruppen får sitt nummer ur. Serien måste finnas under System → Nummerserier. Tom cell lämnar fältet orört på en befintlig post. | Köpartiklar |
| **Kostnadsställe** | Nej | Koden på kostnadsstället som föreslås på fakturarader i gruppen. Kostnadsstället måste finnas och vara aktivt. Tom cell lämnar fältet orört på en befintlig post. | 100 |
| **Generellt påslag (%)** | Nej | Varugruppens generella påslag i procent, 0–1000, decimalkomma eller punkt. En ny varugrupp utan värde följer företagets påslag. Tom cell lämnar fältet orört på en befintlig post. | 15 |
| **Materialpåslag (%)** | Nej | Varugruppens materialpåslag i procent, 0–1000, decimalkomma eller punkt. En ny varugrupp utan värde följer företagets påslag. Tom cell lämnar fältet orört på en befintlig post. | 15 |

## Kollityper

[Ladda ned mallen](/importmallar/importmall-kollityper.xlsx) — filtypen **Kollityper**. Reglerna beskrivs i [Grunddata](/hjalp/grunddata#importera-grunddata).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Kollitypskod** | Ja | Kollitypens kod, max 20 tecken. Finns koden redan uppdateras posten, annars skapas en ny. Koden kan inte bytas genom filen. | EUR |
| **Benämning** | Nej | Max 100 tecken. Två poster kan inte ha samma benämning. En ny post utan benämning får koden som benämning. Tom cell lämnar fältet orört på en befintlig post. | EUR-pall |
| **Kolliart** | Nej | Paket eller Pall. En ny kollityp utan värde blir Paket. Tom cell lämnar fältet orört på en befintlig post. | Pall |
| **Längd (mm)** | Nej | Förvald längd i millimeter, 0 eller mer, decimalkomma eller punkt. Tom cell lämnar fältet orört på en befintlig post. | 1200 |
| **Bredd (mm)** | Nej | Förvald bredd i millimeter, 0 eller mer, decimalkomma eller punkt. Tom cell lämnar fältet orört på en befintlig post. | 800 |
| **Höjd (mm)** | Nej | Förvald höjd i millimeter, 0 eller mer, decimalkomma eller punkt. Tom cell lämnar fältet orört på en befintlig post. | 1000 |
| **Egenvikt (kg)** | Nej | Emballagets egen vikt i kilo, 0 eller mer, decimalkomma eller punkt. Tom cell lämnar fältet orört på en befintlig post. | 25 |
| **Flakmeter** | Nej | Flakmeter per kolli, 0 eller mer, decimalkomma eller punkt. Tom cell lämnar fältet orört på en befintlig post. | 0,4 |
| **Stapelbar** | Nej | Ja/Nej, 1/0 eller true/false. En ny kollityp utan värde är inte stapelbar. Tom cell lämnar fältet orört på en befintlig post. | Nej |

## Leveransvillkor

[Ladda ned mallen](/importmallar/importmall-leveransvillkor.xlsx) — filtypen **Leveransvillkor**. Reglerna beskrivs i [Grunddata](/hjalp/grunddata#importera-grunddata).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Leveransvillkorskod** | Ja | Leveransvillkorets kod, max 20 tecken. Finns koden redan uppdateras posten, annars skapas en ny. Koden kan inte bytas genom filen. | FCA |
| **Benämning** | Nej | Max 100 tecken. Två poster kan inte ha samma benämning. En ny post utan benämning får koden som benämning. Tom cell lämnar fältet orört på en befintlig post. | Fritt fraktföraren |
| **Benämning (engelska)** | Nej | Skrivs på engelska dokument, max 100 tecken. Saknas den används den svenska. Tom cell lämnar fältet orört på en befintlig post. | Free carrier |
| **Förklaring** | Nej | Förklarar villkoret, max 300 tecken. Tom cell lämnar fältet orört på en befintlig post. | Säljaren lämnar varan till köparens fraktförare |

## Betalningsvillkor

[Ladda ned mallen](/importmallar/importmall-betalningsvillkor.xlsx) — filtypen **Betalningsvillkor**. Reglerna beskrivs i [Grunddata](/hjalp/grunddata#importera-grunddata).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Betalningsvillkorskod** | Ja | Betalningsvillkorets kod, max 20 tecken. Finns koden redan uppdateras posten, annars skapas en ny. Koden kan inte bytas genom filen. Är koden ett antal dagar (30) räknas förfallodagen ur den. | 30 |
| **Benämning** | Nej | Max 100 tecken. Två poster kan inte ha samma benämning. En ny post utan benämning får koden som benämning. Tom cell lämnar fältet orört på en befintlig post. | 30 dagar netto |
| **Benämning (engelska)** | Nej | Skrivs på engelska dokument, max 100 tecken. Saknas den används den svenska. Tom cell lämnar fältet orört på en befintlig post. | 30 days net |

## Speditörer

[Ladda ned mallen](/importmallar/importmall-speditorer.xlsx) — filtypen **Speditörer**. Reglerna beskrivs i [Grunddata](/hjalp/grunddata#importera-grunddata).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Speditörskod** | Ja | Speditörens kod, max 20 tecken. Finns koden redan uppdateras posten, annars skapas en ny. Koden kan inte bytas genom filen. | BIL |
| **Benämning** | Nej | Max 100 tecken. Två poster kan inte ha samma benämning. En ny post utan benämning får koden som benämning. Tom cell lämnar fältet orört på en befintlig post. | Egen bil |

## Förlustorsaker

[Ladda ned mallen](/importmallar/importmall-forlustorsaker.xlsx) — filtypen **Förlustorsaker**. Reglerna beskrivs i [Grunddata](/hjalp/grunddata#importera-grunddata).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Förlustorsakskod** | Ja | Orsakens kod, bokstäverna A–Z och siffror, max 10 tecken. Finns koden redan uppdateras posten, annars skapas en ny. Koden kan inte bytas genom filen. | PRIS |
| **Benämning** | Nej | Max 100 tecken. Två poster kan inte ha samma benämning. En ny post utan benämning får koden som benämning. Tom cell lämnar fältet orört på en befintlig post. | Priset |
| **Aktiv** | Nej | Ja/Nej, 1/0 eller true/false. En inaktiv orsak går inte att välja på nya offerter. En ny post blir aktiv om cellen är tom. Tom cell lämnar fältet orört på en befintlig post. | Ja |

## Kvalitetsorsaker

[Ladda ned mallen](/importmallar/importmall-kvalitetsorsaker.xlsx) — filtypen **Kvalitetsorsaker**. Reglerna beskrivs i [Grunddata](/hjalp/grunddata#importera-grunddata).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Kvalitetsorsakskod** | Ja | Orsakens kod, bokstäverna A–Z och siffror, max 10 tecken. Finns koden redan uppdateras posten, annars skapas en ny. Koden kan inte bytas genom filen. | MATT |
| **Benämning** | Nej | Max 100 tecken. Två poster kan inte ha samma benämning. En ny post utan benämning får koden som benämning. Tom cell lämnar fältet orört på en befintlig post. | Måttfel |
| **Benämning (engelska)** | Nej | Skrivs på engelska dokument, max 100 tecken. Saknas den används den svenska. Tom cell lämnar fältet orört på en befintlig post. | Dimensional error |
| **Gäller kund** | Nej | Ja/Nej, 1/0 eller true/false. Orsaken går att välja på kundreklamationer. En orsak måste gälla minst ett av kund, leverantör, internt och kassation. Tom cell lämnar fältet orört på en befintlig post. | Ja |
| **Gäller leverantör** | Nej | Ja/Nej, 1/0 eller true/false. Orsaken går att välja på leverantörsreklamationer. En orsak måste gälla minst ett av kund, leverantör, internt och kassation. Tom cell lämnar fältet orört på en befintlig post. | Ja |
| **Gäller internt** | Nej | Ja/Nej, 1/0 eller true/false. Orsaken går att välja på interna avvikelser. En orsak måste gälla minst ett av kund, leverantör, internt och kassation. Tom cell lämnar fältet orört på en befintlig post. | Ja |
| **Gäller kassation** | Nej | Ja/Nej, 1/0 eller true/false. Orsaken går att välja när en operation rapporteras med kassation. En orsak måste gälla minst ett av kund, leverantör, internt och kassation. Tom cell lämnar fältet orört på en befintlig post. | Nej |
| **Aktiv** | Nej | Ja/Nej, 1/0 eller true/false. En inaktiv orsak går inte att välja på nya ärenden. En ny post blir aktiv om cellen är tom. Tom cell lämnar fältet orört på en befintlig post. | Ja |

## Material

[Ladda ned mallen](/importmallar/importmall-material.xlsx) — filtypen **Material**. Reglerna beskrivs i [Artiklar](/hjalp/artiklar#importera-material).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Benämning** | Ja | Materialets benämning, max 100 tecken. Finns den redan uppdateras materialet, annars skapas ett nytt. Har flera material samma benämning avgör Materialnummer vilket raden gäller. Benämningen kan inte bytas genom filen. | X5CrNi18-10 |
| **Materialnummer** | Nej | Materialets nummer (W.nr), max 20 tecken. Tom cell lämnar fältet orört på en befintlig post. | 1.4301 |
| **Standard** | Nej | Standarden som materialet beskrivs i, max 50 tecken. Tom cell lämnar fältet orört på en befintlig post. | EN 10088-2 |
| **Andra beteckningar** | Nej | Materialets namn i andra standarder, standarden först och semikolon mellan dem, högst 20. En ifylld cell ersätter alla beteckningar på materialet. Tom cell lämnar fältet orört på en befintlig post. | AISI 304; SS 2333 |
| **Kategori** | Nej | Fri gruppering i materialregistret, max 50 tecken. Tom cell lämnar fältet orört på en befintlig post. | Rostfritt stål |
| **Fysisk densitet (kg/dm³)** | Nej | Materialets verkliga densitet, större än 0, decimalkomma eller punkt. Tom cell lämnar fältet orört på en befintlig post. | 7,9 |
| **Handelsdensitet (kg/dm³)** | Nej | Densiteten som stålhandeln räknar teoretisk vikt med, större än 0, decimalkomma eller punkt. Tom cell lämnar fältet orört på en befintlig post. | 8 |
| **Aktiv** | Nej | Ja/Nej, 1/0 eller true/false. Ett inaktivt material går inte att välja på nya artiklar. En ny post blir aktiv om cellen är tom. Tom cell lämnar fältet orört på en befintlig post. | Ja |

## Anställda

[Ladda ned mallen](/importmallar/importmall-anstallda.xlsx) — filtypen **Anställda**. Reglerna beskrivs i [Personal & lön](/hjalp/lon#importera-anstallda).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Anställningsnummer** | Ja | Den anställdas unika nummer, max 50 tecken. Finns numret redan uppdateras den anställda, annars skapas en ny. Numret kan inte bytas genom filen. | 104 |
| **Namn** | Nej | Max 255 tecken. Krävs för en ny anställd. Tom cell lämnar fältet orört på en befintlig post. | Kim Exempel |
| **Aktiv** | Nej | Ja/Nej, 1/0 eller true/false. En inaktiv anställd kan inte stämpla in. En ny post blir aktiv om cellen är tom. Tom cell lämnar fältet orört på en befintlig post. | Ja |
| **Telefon** | Nej | Max 50 tecken. Tom cell lämnar fältet orört på en befintlig post. | 070-123 45 67 |
| **E-post** | Nej | En giltig e-postadress, max 255 tecken. Tom cell lämnar fältet orört på en befintlig post. | kim@example.com |
| **Adress** | Nej | Max 255 tecken. Tom cell lämnar fältet orört på en befintlig post. | Verkstadsgatan 4 |
| **Postnummer** | Nej | Max 20 tecken. Tom cell lämnar fältet orört på en befintlig post. | 123 45 |
| **Ort** | Nej | Max 100 tecken. Tom cell lämnar fältet orört på en befintlig post. | Storstad |
| **Förvalda stationer** | Nej | Resursernas nummer med komma mellan. Resurserna måste finnas. En ifylld cell ersätter alla förvalda stationer. Tom cell lämnar fältet orört på en befintlig post. | 110, 120 |
| **Personnummer** | Nej | ÅÅMMDD-XXXX eller ÅÅÅÅMMDD-XXXX, med eller utan bindestreck. Tom cell lämnar fältet orört på en befintlig post. | 19900101-0000 |
| **Anställd från** | Nej | Datum, ÅÅÅÅ-MM-DD. Tom cell lämnar fältet orört på en befintlig post. | 2024-08-01 |
| **Anställd till** | Nej | Datum, ÅÅÅÅ-MM-DD. Tom cell lämnar fältet orört på en befintlig post. | 2026-12-31 |
| **Anställningsform** | Nej | Timlön eller Månadslön. Avgör hur Lön läses. Tom cell lämnar fältet orört på en befintlig post. | Månadslön |
| **Lön (kr)** | Nej | Kronor per timme eller per månad efter Anställningsform, 0 eller mer, decimalkomma eller punkt. Tom cell lämnar fältet orört på en befintlig post. | 32000 |
| **Veckoarbetstid (timmar)** | Nej | Timmar per vecka, 0–168: 38,25 eller 38:15. Tom cell lämnar fältet orört på en befintlig post. | 40 |
| **Övertidsersättning** | Nej | Utbetalning eller Komptid. En ny anställd utan värde får Utbetalning. Tom cell lämnar fältet orört på en befintlig post. | Utbetalning |
| **Standardveckoschema** | Nej | Koden på ett veckoschema som finns under Personal & lön. Tom cell lämnar fältet orört på en befintlig post. | DAG |
| **ATF: uttagsläge** | Nej | Tidbank eller Veckouttag. En ny anställd utan värde får Tidbank. Tom cell lämnar fältet orört på en befintlig post. | Tidbank |
| **ATF per vecka (minuter)** | Nej | Hela minuter per vecka, 0–600: 72 eller 1:12. En anställd utan värde följer systemets inställning. Tom cell lämnar fältet orört på en befintlig post. | 72 |
| **ATF: intjäning från** | Nej | Datum, ÅÅÅÅ-MM-DD. Utan datum tjänas ingen ATF in. Tom cell lämnar fältet orört på en befintlig post. | 2024-08-01 |

## Mätinstrument

[Ladda ned mallen](/importmallar/importmall-matinstrument.xlsx) — filtypen **Mätinstrument**. Reglerna beskrivs i [Kvalitet](/hjalp/kvalitet#importera-matinstrument).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Nummer** | Ja | Numret som instrumentet är märkt med, max 30 tecken. Finns numret redan uppdateras instrumentet, annars skapas ett nytt. Numret kan inte bytas genom filen. | SKJ-04 |
| **Benämning** | Nej | Max 200 tecken. Krävs för ett nytt instrument. Tom cell lämnar fältet orört på en befintlig post. | Skjutmått 150 mm digitalt |
| **Typ** | Nej | Fri text, max 100 tecken. Tom cell lämnar fältet orört på en befintlig post. | Skjutmått |
| **Tillverkare** | Nej | Max 100 tecken. Tom cell lämnar fältet orört på en befintlig post. | Exempelverktyg |
| **Modell** | Nej | Max 100 tecken. Tom cell lämnar fältet orört på en befintlig post. | D-150 |
| **Serienummer** | Nej | Max 100 tecken. Tom cell lämnar fältet orört på en befintlig post. | 0012345 |
| **Mätområde** | Nej | Som det står på instrumentet, max 100 tecken. Tom cell lämnar fältet orört på en befintlig post. | 0–150 mm |
| **Upplösning** | Nej | Som det står på instrumentet, max 100 tecken. Tom cell lämnar fältet orört på en befintlig post. | 0,01 mm |
| **Förvaras** | Nej | Var instrumentet ligger när ingen har det, max 100 tecken. Tom cell lämnar fältet orört på en befintlig post. | Mätrummet, skåp 2 |
| **Kalibreringsintervall (månader)** | Nej | Hela månader, 1–120: 12, 12 mån eller 1 år. Ett nytt instrument utan intervall kalibreras inte. Tom cell lämnar fältet orört på en befintlig post. | 12 |
| **Tillåten avvikelse (±)** | Nej | Hur mycket instrumentet får visa fel, åt båda hållen. Ett tal större än 0, högst sex decimaler: 0,03 eller ±0,03 mm. Tom cell lämnar fältet orört på en befintlig post. | 0,03 |
| **Enhet för avvikelse** | Nej | Enheten för Tillåten avvikelse (±) och Avvikelse, till exempel mm, µm, Nm eller %, max 20 tecken. Tom cell lämnar fältet orört på en befintlig post. | mm |
| **Senast kalibrerad** | Nej | Datum, ÅÅÅÅ-MM-DD, inte senare än i dag. Är det senare än instrumentets senaste kalibrering läggs en kalibrering till med det datumet. Samma eller äldre datum, eller en tom cell, ändrar inget. | 2026-03-02 |
| **Resultat** | Nej | Resultatet av kalibreringen i Senast kalibrerad: Godkänd, Godkänd efter justering eller Underkänd. Tom cell = Godkänd, eller Underkänd när Avvikelse är större än Tillåten avvikelse (±). Läses bara när Senast kalibrerad ger en ny kalibrering. | Godkänd |
| **Avvikelse** | Nej | Hur mycket instrumentet visade fel vid kalibreringen i Senast kalibrerad, före en eventuell justering, till exempel 0,02 eller -0,02. Läses bara när Senast kalibrerad ger en ny kalibrering. | 0,02 |
| **Nästa kalibrering** | Nej | Datum, ÅÅÅÅ-MM-DD. Läses bara när Senast kalibrerad ger en ny kalibrering, och behövs bara när datumet är ett annat än kalibreringsintervallet ger. En underkänd kalibrering ger ingen nästa dag. | 2027-03-02 |
| **Innehavare (anställningsnummer)** | Nej | Den anställda som har instrumentet: anställningsnumret, eller namnet när bara en heter så. Den anställda måste finnas och vara aktiv. En annan än den som har det nu blir ny innehavare från i dag, och den förra står kvar i historiken. Tom cell ändrar inget — filen kan inte återlämna ett instrument. | 104 |
| **Anteckning** | Nej | Fri text, max 5000 tecken. Tom cell lämnar fältet orört på en befintlig post. | Lånas ut till montaget vid behov |

## Kostnadsställen

[Ladda ned mallen](/importmallar/importmall-kostnadsstallen.xlsx) — filtypen **Kostnadsställen**. Reglerna beskrivs i [Ekonomi](/hjalp/ekonomi#importera-kostnadsstallen-och-projekt).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Kostnadsställekod** | Ja | Kostnadsställets kod, max 20 tecken. Finns koden redan uppdateras posten, annars skapas en ny. Koden kan inte bytas genom filen. | 100 |
| **Namn** | Nej | Max 100 tecken. Ett nytt kostnadsställe utan namn får koden som namn. Tom cell lämnar fältet orört på en befintlig post. | Verkstaden |
| **Aktiv** | Nej | Ja/Nej, 1/0 eller true/false. Ett inaktivt kostnadsställe går inte att välja på nya rader. En ny post blir aktiv om cellen är tom. Tom cell lämnar fältet orört på en befintlig post. | Ja |

## Projekt

[Ladda ned mallen](/importmallar/importmall-projekt.xlsx) — filtypen **Projekt**. Reglerna beskrivs i [Ekonomi](/hjalp/ekonomi#importera-kostnadsstallen-och-projekt).

| Kolumn | Obligatorisk | Förklaring | Exempel |
| --- | --- | --- | --- |
| **Projektkod** | Ja | Projektets kod, max 20 tecken. Finns koden redan uppdateras posten, annars skapas en ny. Koden kan inte bytas genom filen. | P26-01 |
| **Namn** | Nej | Max 100 tecken. Ett nytt projekt utan namn får koden som namn. Tom cell lämnar fältet orört på en befintlig post. | Skolkök Storstad |
| **Kundnummer** | Nej | Numret på kunden som projektet drivs för. Kunden måste finnas i kundregistret. Tom cell lämnar fältet orört på en befintlig post. | 1001 |
| **Startdatum** | Nej | Datum, ÅÅÅÅ-MM-DD. Tom cell lämnar fältet orört på en befintlig post. | 2026-09-01 |
| **Slutdatum** | Nej | Datum, ÅÅÅÅ-MM-DD, tidigast startdatumet. Tom cell lämnar fältet orört på en befintlig post. | 2027-03-31 |
| **Status** | Nej | Öppet eller Stängt. Ett stängt projekt går inte att välja på nya rader. Ett nytt projekt utan värde är öppet. Tom cell lämnar fältet orört på en befintlig post. | Öppet |
| **Aktiv** | Nej | Ja/Nej, 1/0 eller true/false. Ett inaktivt projekt går inte att välja på nya rader. En ny post blir aktiv om cellen är tom. Tom cell lämnar fältet orört på en befintlig post. | Ja |
