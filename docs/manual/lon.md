# Personal & lön

Personalregistret och lönen finns i menyn **Ekonomi & lön**, i grupperna **Personal**, **Löneperiod** och **Löneinställningar**. De kräver rättigheten **Personal & lön** i behörighetsgruppen (se [Behörighetsgrupper](/hjalp/system#behorighetsgrupper)).

Utöver rättigheten kräver varje val en viss roll:

| Grupp | Menyval | Roll |
|---|---|---|
| **Personal** | **Anställda** | administratör eller arbetsledare |
| **Löneperiod** | **Stämplingar**, **Attestering** och **Löneunderlag** | administratör eller arbetsledare |
| **Löneinställningar** | **Lönekoder** | administratör |
| **Löneinställningar** | **Lön, PAXml & schema**, se [Lön, PAXml & schema](#lon-paxml-schema) | administratör (menyvalet visas bara för dem) |

Lönen i gawd|ERP följer flödet frånvaro → attestering → låsning → export:

1. Frånvaro och OB registreras löpande.
2. Varje anställds underlag attesteras för en löneperiod.
3. Perioden låses.
4. Löneunderlaget exporteras till lönesystemet (PAXml).

Kapitlet beskriver personalregistret (**Anställda**), grundregistren som löneunderlaget bygger på (**Lönekoder**), frånvaroregistreringen och mätinstrumenten på personalkortet, **Stämplingar**, arbetsledarens månadsvy **Attestering** och rapportsidan **Löneunderlag** med export till PAXml.

> **Exempel:** I början av juli granskar arbetsledaren juni under **Attestering**, rättar en glömd utstämpling och attesterar alla anställda. Administratören låser juni och exporterar PAXml-filen, som lönekonsulten läser in i lönesystemet.

## Anställda

**Ekonomi & lön → Anställda** listar de anställda. Klicka på ett namn för att öppna **personalkortet**.

Sidan kräver rollen administratör, eller rollen arbetsledare tillsammans med en behörighetsgrupp som har **Personal & lön**. Menyvalet syns inte för andra (se [Behörighetsgrupper](/hjalp/system#behorighetsgrupper)). Skälet är att personalkortet bland annat visar frånvaro, som räknas som hälsodata.

Personalkortet har sex flikar:

- **Allmänt** — anställningsnummer (används i stämpelterminalen), namn, aktiv, telefon, e-post och adress med postnummer/postort. Här finns också:
  - **Förvalda stationer** — de resurser den anställde brukar arbeta vid. Stämpelterminalen väljer dem när personen identifierar sig, se [Stämpelterminalen](/hjalp/terminal).
  - sektionen **Terminalkod**, se [Terminalkoden](#terminalkoden).
- **Anställning** — personnummer, anställd från/till, anställningsform (timlön/månadslön), lön, **Veckoarbetstid (tt:mm)** och **Övertidsersättning**.
- **Schema** — standardschema och kalenderöverstyrningar, se [Personal & tid](/hjalp/personal-tid#schema-per-anstalld).
- **Frånvaro** — registrering av frånvaro (sjukfrånvaro, semester m.m.), se [Frånvaro på personalkortet](#franvaro-pa-personalkortet) nedan.
- **ATF** — arbetstidsförkortning, se [Personal & tid](/hjalp/personal-tid#atf-arbetstidsforkortning).
- **Mätinstrument** — skjutmått och andra mätinstrument som den anställde har, se [Mätinstrument](#matinstrument) nedan.

**Övertidsersättning** anger hur den anställdas övertid ersätts som standard: **Utbetalning** (förvalt) eller **Komptid**. Valet styr vilka tidkoder övertiden får i löneunderlaget och PAXml-exporten. Det kan frångås för enskilda dagar i Attesteringens dagdetalj, se [Utbetalning eller komptid](#utbetalning-eller-komptid).

> **Exempel:** Anna har anställningsnummer 14, timlön och **Förvalda stationer** Svets 1. När hon öppnar operationslistan i terminalen är Svets 1 redan vald. Hon vill hellre spara sin övertid till ledighet, så hennes **Övertidsersättning** är **Komptid**.

### Terminalkoden

Är inställningen **Kräv kod i stämpelterminalen** på (se [Inställningar](/hjalp/system#installningar)) väljer varje anställd själv en kod på 4 siffror i stämpelterminalen, se [Kod efter anställningsnumret](/hjalp/terminal#kod-efter-anstallningsnumret).

Sektionen **Terminalkod** på personalkortets flik **Allmänt** visar:

- **Kod vald** eller **Ingen kod** — aldrig själva koden
- om koden är spärrad efter för många felaktiga försök.

Har någon glömt sin kod, eller är den spärrad:

1. Tryck **Nollställ terminalkoden** och bekräfta.
2. Koden tas bort och spärren hävs.
3. Nästa gång den anställde knappar in sitt anställningsnummer i terminalen står det **Välj en kod**.

Knappen visas när en kod är vald, för den som får ändra i **Personal & lön**.

Nollställningen loggas i händelseloggen, liksom när en kod väljs eller spärras. Loggen visar anställningsnumret, aldrig koden. Raderas eller anonymiseras den anställde tas koden bort.

> **Exempel:** Johan, nummer 7, har slagit fel kod fem gånger i rad, och terminalen har spärrat hans kod. Arbetsledaren öppnar hans personalkort, ser att koden är spärrad och trycker **Nollställ terminalkoden**. När Johan slår 7 i terminalen står det **Välj en kod**, och han väljer en ny.

### Radera eller anonymisera en anställd

När en anställd har slutat och personuppgifterna inte längre behövs kan en **administratör** ta bort dem. Det görs i sektionen **Personuppgifter (GDPR)** längst ned på personalkortets flik **Allmänt**.

gawd väljer åtgärd utifrån vad som finns om den anställde:

- **Radera anställd** — för en anställd som aldrig har stämplat, haft frånvaro, ATF eller fått lön i gawd.
  - Den anställde tas bort helt.
  - Rapporter på tillverkningsordrar där personen var vald finns kvar utan namn. På mätinstrument som personen har haft står det **Raderad anställd**.
- **Anonymisera anställd** — för en anställd med tid eller lön.
  - Namn, personnummer, kontaktuppgifter, anställningsdatum, lön och alla kommentarer tas bort. Kommentarerna gäller närvaro, tidrapporter, frånvaro och ATF, även i händelseloggen.
  - Namnet blir **Anonymiserad anställd**, också i låsta löneunderlag.
  - Tiderna, frånvaron och de låsta löneunderlagen finns kvar under **anställningsnumret**. Numret behålls så att underlagen går att stämma av mot lönesystemet, och det kan inte användas för en ny anställd.
  - PAXml för en låst period skickas därefter med anställningsnummer men utan personnummer.

Knappen är avstängd, med skälet listat, så länge något fortfarande pågår:

- den anställde är **aktiv** — stäng av **Aktiv** och spara först
- den anställde har en **öppen närvaro eller stämpling**
- **löneperioden är inte låst** för en månad med den anställdes tid, frånvaro, ATF eller övertidsval — attestera och lås den under [Attestering](#lasa-perioden)
- den anställde **har mätinstrument** — numren står i texten. Återlämna dem på fliken [Mätinstrument](#matinstrument) först.

Båda åtgärderna bekräftas och går inte att ångra. De loggas i händelseloggen med anställningsnumret, aldrig namnet.

En anonymiserad anställd:

- visas som **Anonymiserad anställd** i listan
- har ett personalkort som bara visar datumet och inte kan ändras
- kan inte få någon ny tid, frånvaro, ATF eller schemaändring.

> **Exempel:** Erik, nummer 21, slutade i augusti efter två år. När augusti är attesterad och låst stänger administratören av **Aktiv** på hans kort och sparar. Erik har stämplat och fått lön, så gawd erbjuder **Anonymisera anställd**. Efteråt står hans tider kvar under nummer 21 med namnet **Anonymiserad anställd**. En sommarvikarie som lades upp men aldrig började har däremot ingen tid, och där erbjuder gawd **Radera anställd**.

## Importera anställda

De anställda kan läsas in från Excel eller CSV, till exempel när ni börjar med gawd. Klicka **Importera** i **Anställda**, eller öppna **System → Importera och exportera**. Det kräver en administratör. Mallen och exporten har samma kolumner, se [Importmallar](/hjalp/importmallar).

**Anställningsnumret** avgör vem raden gäller:

- Finns numret redan uppdateras de celler som är ifyllda. En tom cell ändrar ingenting.
- Finns det inte läggs den anställde upp. Då krävs ett namn.
- **Förvalda stationer** skrivs som resursnummer med kommatecken emellan: `110, 120`. En ifylld cell ersätter alla stationerna.
- Resurserna och veckoschemat måste finnas. Resurser kan finnas med i en resursfil som du släpper samtidigt. Veckoscheman läggs upp under [Scheman](/hjalp/personal-tid) först, de har ingen importfil.
- **Veckoarbetstid (timmar)** skrivs `38,25` eller `38:15`.

En anonymiserad anställd kan inte ändras och följer inte med i exporten. Terminalkod, inloggning, kalenderöverstyrningar, frånvaro och saldon finns inte i filen.

**Filen innehåller personuppgifter**: personnummer, adress och lön. Ta bort den när du är klar. Kontrollen visar vad som ändras, men importens [logg](/hjalp/importera#logg) sparar bara att en adress eller lön ändrades, inte vad som stod där.

> **Exempel:** Elva anställda ska få en ny lön från april. Exportera **Anställda** med **Bara aktiva**, ändra kolumnen **Lön (kr)** i Excel, ta bort de andra kolumnerna utom **Anställningsnummer** och **Namn**, och släpp filen under **Importera**. Kontrollen visar elva ändringar och inget annat.

## Lönekoder

**Ekonomi & lön → Lönekoder** har tre flikar: **Frånvarokoder**, **OB-tillägg** och **Avvikelseorsaker**.

### Frånvarokoder

Frånvarokoderna är de typer av frånvaro som kan registreras, till exempel sjukfrånvaro eller semester, och vilken PAXml-tidkod varje typ exporteras med. Varje kod har **Kod**, **Namn**, **PAXml-kod** och **Aktiv**. Klicka på en rad för att öppna den för redigering.

**Förifyll standardkoder** lägger in vanliga svenska frånvarokoder med en förslags-PAXml-kod var: sjukfrånvaro, semester, vård av barn, föräldraledighet, tjänstledighet, permission, utbildning och kompledighet. Knappen är säker att köra flera gånger. Koder vars kod eller namn redan finns hoppas över, och resultatet visas som "X skapade, Y fanns redan".

> PAXml-koden måste finnas i lönesystemets löneartstabell — en felaktig kod ger en ogiltig exportfil.

> **Exempel:** **Förifyll standardkoder** ger bland annat koden SJK, Sjukfrånvaro, med PAXml-koden SJK. Använder ert lönesystem en annan löneart för sjukfrånvaro öppnar du raden och ändrar **PAXml-kod** innan den första exporten.

**Tjänar in ATF** finns på koden när **Tillåt ATF-uttag via schemat** är på (under [Lön, PAXml & schema](#lon-paxml-schema)):

- Är den av tjänar en arbetsdag med den frånvaron inte in sin ATF-andel. Veckans sista arbetsdag i ett veckoschema med utjämning blir då så mycket längre (se [ATF och inarbetning i veckoschemat](/hjalp/personal-tid#atf-och-inarbetning-i-veckoschemat)).
- Som förval är den av för sjukfrånvaro, vård av barn, föräldraledighet och tjänstledighet, och på för övriga koder.

> **Exempel:** Veckoschemat har 1:22 ATF per vecka på fem arbetsdagar, alltså 16,4 minuter per dag. Lisa är sjuk hela onsdagen. Sjukfrånvaro tjänar inte in ATF, så hennes fredag blir drygt 16 minuter längre än i en vanlig vecka. Är hon i stället på utbildning på onsdagen blir fredagen som vanligt.

### OB-tillägg

OB-tillägg (ersättning för obekväm arbetstid) definierar tidsfönster som ger ett lönetillägg utöver ordinarie arbetstid. Varje regel har:

- **Kod** och **Namn**
- **Dagtyp**: Vardag, Lördag, Söndag eller Helgdag. En helgdag räknas alltid som Helgdag, oavsett veckodag.
- **Från**/**Till**: klockslag i 24-timmarsformat. Kolonet fylls i medan du skriver, så `1800` blir 18:00.
- **PAXml-kod**.

> **Exempel:** Regeln KVÄLL har **Dagtyp** Vardag och 18:00–22:00. Johan arbetar kvällsskift en tisdag och är närvarostämplad 14:00–20:30. Han får 2:30 OB med regelns PAXml-kod. Långfredagen står bland helgdagarna och räknas som Helgdag fast den är en fredag, så där gäller bara regler med **Dagtyp** Helgdag.

Tidsfönster och midnatt:

- Ett tidsfönster får inte gå över midnatt.
- **Till** 00:00 betyder midnatt (dygnets slut), och 00:00–00:00 gäller hela dygnet.
- Ett OB-tillägg som ska gälla natten mot nästa dag läggs därför upp som två rader, t.ex. 22:00–00:00 och 00:00–06:00.
- En äldre regel som slutar 23:59 ger ingen OB för den sista minuten före midnatt — ändra **Till** till 00:00.

> **Exempel:** Nattens OB ligger som två rader med **Dagtyp** Vardag: 22:00–00:00 och 00:00–06:00. Lisa arbetar natten mellan tisdag och onsdag, 20:00–02:00. Hon får 2:00 OB på tisdagen (22:00–00:00) och 2:00 på onsdagen (00:00–02:00).

### Avvikelseorsaker

Avvikelseorsakerna är registret över anledningar som stämpelterminalen kan erbjuda när någon kommer sent eller går tidigare än schemat. Terminalen frågar bara när inställningen **Kräv anledning vid sen ankomst och tidig hemgång** är på (se [System](/hjalp/system) och [Lön, PAXml & schema](#lon-paxml-schema)).

- Varje orsak har **Kod**, **Benämning** och **Aktiv**. Klicka på en rad för att öppna den för redigering.
- En anledning påverkar inte lönen och registrerar ingen frånvaro.
- Orsaker kan inte raderas, eftersom stämplingar som redan sparats pekar på dem. Avmarkera **Aktiv** för att dölja en orsak i terminalen.
- Som förval finns **Trafik/resa**, **Läkar-/tandläkarbesök**, **Sjuk**, **Privat ärende**, **Vård av barn** och **Övrigt**.

> **Exempel:** Ni vill skilja på kö och sena bussar. Lägg till orsaken BUSS, Sen buss, och fortsätt använda **Trafik/resa** för bilköer. Vill ni senare sluta använda **Privat ärende** avmarkerar du **Aktiv**. Gamla stämplingar med den anledningen visar den fortfarande.

### Viktigt om ändringar i efterhand

> Lås perioden innan du ändrar OB-tillägg eller scheman — olåsta perioder räknas alltid om med nuvarande regler.

> **Exempel:** Den 5 augusti flyttar ni starten på kvälls-OB:n från 18:00 till 17:00. Är juli inte låst räknas hela juli om, och juli får OB från 17:00 fast regeln då var 18:00. Lås juli först, så gäller den nya regeln bara de perioder som fortfarande är öppna.

## Lön, PAXml & schema

**Ekonomi & lön → Lön, PAXml & schema** (bara för administratörer) ställer in:

- tidkoderna som skrivs ut i löneunderlagsexporten (PAXml)
- den dagliga övertidströskeln
- ATF-intjäningen och ATF-uttaget via schemat
- terminalens frågor om anledning och övertid.

Valen sparas med **Spara**.

### Tidkoderna i exporten

Varje tidkod är löneartskoden som en sorts tid får i PAXml-filen:

| Fält | Tid | Standard |
|---|---|---|
| **Tidkod arbetad tid** | vanlig arbetad tid | **TID** |
| **Tidkod övertid** | övertid på schemalagd arbetsdag | **ÖT1** |
| **Tidkod övertid helg** | övertid utanför schemat, t.ex. helgarbete | **ÖT2** |
| **Tidkod ATF-uttag** | uttag ur ATF-banken | **ATF** |
| **Tidkod övertid – komptid** | övertid på schemalagd arbetsdag som ersätts som komptid i stället för utbetalning | **ÖK1** |
| **Tidkod övertid helg – komptid** | övertid utanför schemat som ersätts som komptid | **ÖK2** |

Tidkoderna måste matcha lönesystemets egen löneartstabell — stäm av dem med er lönekonsult innan första löneunderlagsexporten. Ett tomt fält sparas som systemets standardkod.

### Övertidsgräns och ATF

**Övertidströskel per dag (tt:mm)** — hur mycket arbetad tid får överstiga schemat innan det räknas som övertid en schemalagd dag, högst 10:00. 0:00 = varje minut utöver schemat räknas som övertid. Se exemplet under [Övertid](#overtid).

**ATF-intjäning per vecka (tt:mm)** — systemstandarden för arbetstidsförkortning som tjänas in per fullgjord arbetsvecka, t.ex. 1:22, högst 10:00. 0:00 = ATF används inte. Kan överstyras per anställd på personalkortets **ATF**-flik (se [ATF](/hjalp/personal-tid#atf-arbetstidsforkortning)).

**Tillåt ATF-uttag via schemat** — av som standard.

- På: veckoscheman kan få **Ordinarie arbetstid per vecka** och **ATF per vecka**, och frånvarokoderna får **Tjänar in ATF**.
- Hjälptexten säger: "På: veckoscheman kan få ordinarie arbetstid och ATF per vecka. ATF och inarbetning räknas per arbetsdag, och veckans sista arbetsdag blir kortare — är den röd blir dagen före kortare. Av: veckoscheman följer bara sina dagsscheman."
- Slås den av ligger fälten kvar men används inte, och olåsta löneperioder räknas om.

Se [ATF och inarbetning i veckoschemat](/hjalp/personal-tid#atf-och-inarbetning-i-veckoschemat).

### Terminalens frågor

**Kräv anledning vid sen ankomst och tidig hemgång** — av som förval. På: stämpelterminalen kräver en anledning ur registret **Ekonomi & lön → Lönekoder → Avvikelseorsaker** när närvaron stämplas in senare än schemats start, eller ut tidigare än schemats slut, med mer än marginalen.

**Marginal (tt:mm)** — förval 0:05, högst 2:00. Avvikelser upp till och med marginalen kräver ingen anledning.

> **Exempel:** Lisas schema börjar 07:00, och marginalen är 0:05. Stämplar hon **Kom** 07:04 frågar terminalen ingenting. Stämplar hon **Kom** 07:12 är hon 12 minuter sen, och terminalen frågar efter en anledning, till exempel **Trafik/resa**.

**Fråga om övertidsersättning i terminalen** — av som förval. På: terminalen frågar vid **Gå hem** om övertiden ska betalas ut eller sparas som komptid, när dagen ger övertid enligt lönens regel. Se [Utbetalning eller komptid](#utbetalning-eller-komptid).

## Frånvaro på personalkortet

Personalkortets flik **Frånvaro** (se [Anställda](#anstallda)) registrerar frånvaro per anställd och datum.

Kortet **Registrera frånvaro** har fälten:

- **Frånvarokod** — en av frånvarokoderna ovan
- **Datum**
- **Tid (tt:mm)** — högst 24:00
- **Anteckning** (valfri).

**Hämta ur schema** fyller i **Tid** med den schemalagda nettotiden för valt datum. En hel dag frånvaro motsvarar alltså schemats nettotid, inte alltid 8 timmar. På veckans sista arbetsdag i ett veckoschema med utjämning är det den uträknade tiden. Saknas ett schema för dagen visas ett felmeddelande i stället.

> **Exempel:** Lisa ringer in sjuk en torsdag. Hennes dagsschema är 07:00–16:15 med obetalda raster på sammanlagt en timme, så **Hämta ur schema** fyller i 8:15. Välj Sjukfrånvaro i **Frånvarokod** och registrera.

Kortet **Registrerad frånvaro** listar posterna med datum, namn och antal timmar. Listan går från tre månader bakåt till tolv månader framåt, så att även planerad frånvaro syns, t.ex. semester.

- **Ändra** fyller formuläret ovanför med posten, och rubriken blir **Ändra frånvaro**. Frånvarokod, datum, timmar och anteckning kan ändras och sparas med **Spara ändringen**. **Avbryt** lämnar posten som den var.
- **Ta bort** tar bort en post.

Har den anställde öppna arbeten visas det överst på fliken, med en länk till **Pågående arbete**.

Behörighet och låsta perioder:

- Hela personalkortet, inklusive fliken Frånvaro och listan **Registrerad frånvaro**, kräver rollen arbetsledare eller administratör. Övriga användare ser varken sidan eller listan, eftersom frånvaro räknas som hälsodata.
- Låsta löneperioder blockerar registrering, ändring och borttag av frånvaro i den perioden. En ändring prövas mot både det gamla och det nya datumet.

> **Exempel:** Juni är låst. Annas semesterdag står på den 30 juni men skulle ha stått på den 1 juli. **Ändra** vägras, eftersom den gamla dagen ligger i den låsta juni, fast den nya dagen ligger i en öppen månad.

## Mätinstrument

Personalkortets flik **Mätinstrument** (se [Anställda](#anstallda)) visar de mätinstrument som den anställde har just nu: **Nummer**, **Benämning**, **Typ**, **Status**, **Nästa kalibrering** och **Från och med**. Under **Tidigare** står de som personen har haft och lämnat tillbaka.

- **+ Tilldela mätinstrument** ger den anställde ett instrument. Sök på nummer, benämning eller serienummer. Under varje träff står om instrumentet är **Ledigt** eller vem som har det. Har någon annan det flyttas det över.
- **Återlämna** på raden används när instrumentet kommer tillbaka.

Ett instrument som är spärrat, underkänt eller förfallet kan tilldelas, men gawd frågar först. Knappen **+ Tilldela mätinstrument** finns bara för en aktiv anställd.

Det är samma uppgift som på instrumentets eget kort. Kalibreringar, statusar och resten av registret beskrivs i [Kvalitet](/hjalp/kvalitet#matinstrument).

> **Exempel:** Sofia börjar i dag och ska ha ett skjutmått och en mikrometer. Arbetsledaren öppnar hennes personalkort, fliken **Mätinstrument**, och klickar **+ Tilldela mätinstrument** en gång för varje. SKJ-07 är ledigt. Mikrometern MIK-02 står på Erik, som slutade i fredags, och flyttas över till Sofia.

## Stämplingar

**Ekonomi & lön → Stämplingar** visar en anställds dag — närvaro, frånvaro och arbete — och är platsen för att rätta stämplingar: ändra, lägga till och ta bort. Sidan är öppen för arbetsledare och administratörer, liksom attesteringen.

Välj dag så här:

- Välj **Anställd** överst och dag med **◀** och **▶**, datumfältet eller **I dag**.
- Adressen innehåller anställd och dag, så en dag går att länka till. I [Attestering](#attestering) öppnar datumet på en dag i **Detaljer** samma dag här.

Under väljarna står dagens summa ur lönen: **Schema**, **Arbetat**, **Frånvaro** och, när något fattas, **Ofördelat**. Summan räknas om efter varje ändring.

Ligger dagen i en låst löneperiod står det överst. Då går närvaro och frånvaro inte att ändra, och på arbetet går bara typen att ändra.

### Närvaro

Kortet **Närvaro** listar dagens närvaropass med klockslag och anledningarna vid ankomst och hemgång. Ett pass över midnatt visar datumet på den andra dagen.

**+ Lägg till närvaro** registrerar en närvaro som aldrig stämplades, till exempel en dag då den anställde glömde både **Kom** och **Gå hem**.

- Fälten **Kom** och **Gick** krävs. En närvaro som läggs till i efterhand är alltid avslutad.
- Sluttiden får inte ligga i framtiden.
- Passet får inte överlappa en annan närvaro för samma anställd.
- Valfritt: **Anledning vid ankomst** och **Anledning vid hemgång** med var sin **Kommentar**.

**Ändra** fungerar som i attesteringens **Detaljer**: start- och sluttid, anledningar och kommentarer. Flyttas sluttiden följer den anställdes arbeten med och pausas vid den nya sluttiden. Töms sluttiden öppnas närvaron igen.

**Ta bort** tar bort ett avslutat pass, efter en bekräftelse. Ett pass som pågår har ingen **Ta bort** — sätt en sluttid med **Ändra** först.

> **Exempel:** Johan glömde terminalen helt i tisdags, och dagen visar **Ofördelat**. Arbetsledaren väljer Johan och tisdagen, trycker **+ Lägg till närvaro** och skriver **Kom** 07:00 och **Gick** 16:15. Summan räknas om: **Arbetat** visar dagens tid och **Ofördelat** försvinner.

### Frånvaro

Kortet **Frånvaro** listar dagens frånvaroposter med kod, namn, timmar och anteckning.

- **+ Registrera frånvaro** har samma fält som personalkortet: **Frånvarokod**, **Datum**, **Tid (tt:mm)** och **Anteckning (valfritt)**.
- **Ändra** ändrar kod, datum, tid och anteckning på en post, och **Ta bort** tar bort den.
- Samma kod två gånger samma dag går inte att spara.

### Arbete

Kortet **Arbete** listar dagens arbetsstämplingar och de manuella tidrapporterna för dagen (**Manuell tidrapport**). En stämpling visar:

- tid, tillverkningsorder (länk till ordern), operation och artikel
- timmar, paus och typ (**Ställ**/**Produktion**)
- antal OK, kasserat med orsak, **Operationen klar** och anteckning.

Ett arbete som pågår eller är pausat ändras inte här. Raden länkar till [Pågående arbete](/hjalp/tillverkning#pagaende-arbete), där det stämplas ut.

#### Ändra en stämpling

**Ändra** på en avslutad stämpling har fälten **Tillverkningsorder**, **Operation**, **Start**, **Slut**, **Paus (tt:mm)**, **Typ** (med inställningen **Dela tid i ställ och produktion**), **Antal OK**, **Kasserat** med orsak, **Operationen är klar** och **Anteckning (valfritt)**.

- Under tiderna visas **Tid som rapporteras**: slut minus start minus paus.
- Tidrapporten dateras på sluttidens dag, som vid en utstämpling.

Vad som händer beror på vad du ändrar:

- **Bara tider, paus, typ eller anteckning:** stämplingen och dess tidrapport ändras. Rapporteringen på tillverkningsordern lämnas som den är.
- **Operationen eller antalet:** stämplingens rapport ångras och görs om, i ett enda steg:
  - antalet dras av på den gamla operationen och läggs på den nya
  - materialet läggs tillbaka och dras på nytt
  - på orderns sista operation tas färdiga varor ut ur lagret och läggs in igen.

  I tillverkningsorderns **Rapporteringar** står den gamla raden kvar som ångrad och den nya som **Rättad stämpling**.

Går något steg inte sparas ingenting, och felet säger varför. Det gäller till exempel när de färdiga varorna redan har levererats, ordern är stängd eller materialet saknas. Saknas material frågar gawd som vid en utstämpling om arbetet ska rapporteras ändå.

En legooperation går inte att välja; den rapporteras på sin inköpsorder.

> **Exempel:** Lisa stämplade ut från svetsningen på TO-1042 med 12 st OK, men det var 10. Arbetsledaren ändrar **Antal OK** till 10. gawd ångrar den gamla rapporten och gör en ny med 10 st, och på TO-1042 står den nya raden som **Rättad stämpling**. Hade hon i stället bara tagit en kvarts rast utan att pausa hade arbetsledaren skrivit **Paus (tt:mm)** 0:15. På stämplingen 07:00–11:30 blir **Tid som rapporteras** då 4:15, och rapporteringen på ordern rörs inte.

#### Lägga till och ta bort

- **+ Lägg till arbete** registrerar ett arbete som aldrig stämplades, med samma fält. Det blir en avslutad stämpling med tidrapport och rapport på ordern, som om den anställde stämplat in och ut vid tiderna. Ordern ska vara frisläppt, pågå eller vara klar.
- **Ta bort** ångrar stämplingens rapport och tar bort stämplingen, efter en bekräftelse: antalet dras av, materialet läggs tillbaka och tidrapporten tas bort.
- På en **Manuell tidrapport** ändrar **Ändra** datum, **Tid (tt:mm)**, typ och anteckning, och **Ta bort** tar bort tidrapporten.

Två slags stämplingar har egna regler:

- En stämpling som rapporterades innan rapporteringsloggen fanns visar *Rapporterad före rapportloggen*. Där går bara tider, typ och anteckning att ändra, och antalet rättas på tillverkningsordern.
- En stämpling vars rapport har ångrats på tillverkningsordern visar det. **Ändra** rapporterar då arbetet igen, och **Ta bort** tar bort stämplingen.

Tidrapporternas löneperiodregel gäller som vid utstämpling: ett arbete på en dag i en låst löneperiod går inte att ändra — utom typen — och inte att lägga till eller ta bort. Varje ändring står i händelseloggen.

## Attestering

**Ekonomi & lön → Attestering** är arbetsledarens månadsvy. Här gör du fyra saker:

1. Granska varje anställds underlag.
2. Korrigera det som blivit fel.
3. Attestera per anställd.
4. Lås perioden.

Sidan är öppen för arbetsledare och administratörer.

Sidan öppnas på föregående månad, den period som normalt ska attesteras. Byt period med **◀ Föregående** och **Nästa ▶**. Rubriken visar period och status, t.ex. "Juni 2026 · Öppen" eller "Juni 2026 · Låst".

### Granska underlaget

Tabellen har en rad per anställd med kolumnerna **Anställd**, **Schema**, **Arbetat**, **Frånvaro**, **Övertid** (övertid och övertid helg tillsammans), **OB**, **ATF**, **Ofördelat**, **Avvikelser** och **Status**.

**Ofördelat** är schemalagd tid som varken täcks av arbetad tid, frånvaro eller ATF-uttag. Den markeras i rött och är det som ska redas ut innan du attesterar. Två saker kan saknas:

- en stämpling — korrigera närvaron
- en frånvaropost — registrera frånvaron.

**Avvikelser** visar sen ankomst och tidig hemgång:

- antal dagar med sen ankomst eller tidig hemgång, till exempel "3 dagar"
- i varningsfärg "{n} utan anledning" för dagar över marginalen där anledning saknas (inställningen var av, eller tiden har korrigerats)
- "–" när det inte finns några avvikelser, och i låsta perioder från före funktionen.

#### Anställd från och till

Dagar före personalkortets **Anställd från** och efter **Anställd till** har inget schema:

- De ger varken schemalagd tid, **Ofördelat** eller avvikelser, och personalkortets kalender visar dem som **Ej anställd**.
- Stämplad närvaro en sådan dag räknas ändå som arbetad tid.
- En aktiv anställd som inte är anställd någon dag i perioden, och saknar närvaro, frånvaro och ATF-uttag i den, visas inte i tabellen och behöver inte attesteras.
- Är datumen tomma gäller schemat alla dagar.

> **Exempel:** Sara har **Anställd från** den 15 juni. Juni har schema för henne bara från den 15:e, så första halvan av månaden ger inget **Ofördelat**. En ny svetsare som läggs upp redan i juni med **Anställd från** den 1 juli syns inte alls i junis tabell och behöver inte attesteras där.

#### Status

| Status | Betyder |
|---|---|
| **Ej attesterad** | Underlaget är inte granskat klart. |
| **Öppen närvaro** | Den anställde har en närvarostämpling som aldrig avslutats. Underlaget är ofullständigt och kan inte attesteras förrän stämplingen är åtgärdad. |
| **Attesterad** | Underlaget är godkänt. Vem som attesterade och när visas under statusen. |

### Detaljer och korrigeringar

**Detaljer** öppnar dagvyn för en anställd, med en rad per dag: **Datum**, **Schema**, **Arbetat**, **Frånvaro**, **ÖT** och **Ofördelat**.

- Under varje dag listas dagens närvarostämplingar med klockslag och dagens frånvaroposter.
- Datumet är en länk till dagen i [Stämplingar](#stamplingar), där också arbetsstämplingarna kan rättas och en glömd närvaro läggas till.
- Under varje närvarostämpling står avvikelsen och anledningen, till exempel "Kom 07:12 (12 min sent) — Trafik/resa: kö på E4" och "Gick 15:20 (40 min tidigt) — Läkar-/tandläkarbesök". Minuterna räknas alltid om ur schemat och stämplingens tider, så en korrigerad tid ger rätt siffra direkt.

**Stäng** stänger dagvyn. Varje korrigering räknar om underlaget direkt.

#### Ändra en närvarostämpling

**Ändra** på en närvarostämpling visar start- och sluttid som redigerbara fält, och **Spara** skriver den korrigerade tiden.

- Sluttiden måste vara efter starttiden, och ingen av dem får ligga i framtiden.
- Samma formulär har en anledning och en kommentar för ankomsten respektive hemgången. Valet **— Ingen —** tar bort anledningen, och inaktiva anledningar visas bara om de redan är valda. Anledningarna ändras inte i en låst period.
- Har närvaron ändrats medan formuläret var öppet, till exempel stämplats ut med **Gå hem** i terminalen, sparas ingenting. Öppna den igen och gör om ändringen.

Sluttiden styr också den anställdes arbeten:

- Töms sluttiden öppnas stämplingen igen. Den räknas då som en pågående närvaro och visas som **Öppen närvaro**, vilket blockerar attesteringen tills den avslutas.
- Stänger du en öppen närvaro, eller flyttar sluttiden, följer den anställdes arbeten med. Öppna arbeten pausas vid sluttiden, som om personen hade tryckt **Gå hem** då. Ett arbete som fortfarande är pausat sedan den gamla sluttiden får pausen flyttad.
- Kvittensen visar hur många arbeten som berördes.

> **Exempel:** Johan glömde trycka **Gå hem**, och hans status är **Öppen närvaro**. Han gick 16:15, så du skriver in sluttiden 16:15 under **Ändra** och sparar. Hans svetsning på TO-1042, som fortfarande var instämplad, pausas samtidigt vid 16:15, och kvittensen säger att ett arbete berördes. Nu kan Johan attesteras.

#### Ta bort och registrera frånvaro

**Ta bort** raderar en felaktig närvarostämpling eller frånvaropost. Borttag av en stämpling bekräftas i en dialog. En närvaro som fortfarande pågår går inte att ta bort — sätt en sluttid med **Ändra** först, så pausas den anställdes arbeten, och ta sedan bort stämplingen.

Kortet **Registrera frånvaro** längst ned har samma fält som personalkortet: **Frånvarokod**, **Datum**, **Tid (tt:mm)** och **Anteckning**. **Datum** och **Tid** är förifyllda med den första dagen som har ofördelad tid och den ofördelade tiden. En hel dags frånvaro registreras alltså med ett klick på **Registrera**.

> **Exempel:** Lisa har **Ofördelat** 16:00 i juni. I **Detaljer** syns att den 11 och 12 juni saknar både stämpling och frånvaro, och hennes schema är 8:00 per dag. Hon var hemma med sjukt barn. **Registrera frånvaro** är förifyllt med 11 juni och 8:00, så du väljer Vård av barn och trycker **Registrera**. Formuläret fylls sedan med 12 juni, och efter den andra registreringen är **Ofördelat** 0:00.

### Attestera

**Attestera** godkänner en anställds underlag för perioden.

- Har den anställde en öppen närvarostämpling avvisas attesteringen. Åtgärda stämplingen i **Detaljer** först.
- **Ångra attest** tar bort attesteringen igen så länge perioden är öppen.

### Låsa perioden

När alla anställda är attesterade kan en administratör låsa perioden med **Lås period**.

- Låsningen bekräftas i en dialog.
- Månaden måste vara slut — en pågående månad kan inte låsas.
- Är någon anställd oattesterad visas i stället texten "Alla medarbetare måste attesteras innan perioden kan låsas."

Vid låsningen:

- fryses underlaget i en kopia som alla senare läsningar och exporter utgår från
- blockeras alla ändringar bakåt i perioden: närvarostämplingar, tidrapporter, frånvaro, ATF-transaktioner och schemaändringar för datum i perioden avvisas med att perioden är låst
- visas under tabellen när perioden låstes.

**Lås upp period** (endast administratör) öppnar perioden igen:

- Underlaget räknas om live med nuvarande regler, och ändringar släpps in på nytt.
- Attesteringarna behålls.
- Den frysta kopian försvinner inte spårlöst. Den sparas tillsammans med upplåsningen i händelseloggen och kan laddas ner under [Tidigare låsta underlag](#tidigare-lasta-underlag) på **Löneunderlag**. Så går det att se i efterhand vad som var låst, och kan ha exporterats som PAXml, innan perioden öppnades.

Arbetsledare ser status och låstidpunkt men har inte knapparna **Lås period** och **Lås upp period**.

> **Exempel:** Den 3 juli är alla attesterade för juni, och administratören trycker **Lås period**. Rubriken blir "Juni 2026 · Låst", och PAXml-filen kan exporteras. Senare visar det sig att Annas frånvaro den 26 juni hade fel kod. Administratören trycker **Lås upp period**, arbetsledaren rättar frånvaron, och perioden låses igen. Underlaget från den första låsningen finns kvar under Tidigare låsta underlag.

## Övertid

Övertid beräknas per dag genom att jämföra arbetad tid mot schemalagd tid:

- **Dag med schema:** den överskjutande tiden räknas bara som övertid när den överstiger inställningen **Övertidströskel per dag (tt:mm)** under **Ekonomi & lön → Lön, PAXml & schema**. Annars ingår den i den vanliga arbetade tiden.
- **Dag utan schema** (t.ex. arbete en helt ledig dag): all arbetad tid räknas som **övertid helg**, oavsett tröskeln.

> **Exempel:** Tröskeln är 0:30 och Johans schema 8:00 per dag. På tisdagen arbetar han 8:20. De 20 minuterna ligger inom tröskeln och räknas som vanlig arbetad tid. På onsdagen arbetar han 9:00. Det är mer än tröskeln, så hela timmen blir övertid, inte bara de 30 minuterna över tröskeln. På lördagen, som är ledig i hans schema, arbetar han 4:00, och allt blir övertid helg.

I PAXml-exporten är posten för arbetad tid den arbetade tiden minus övertidsposterna (övertid och övertid helg), som redan exporteras som egna poster. Så räknas övertidstimmarna aldrig dubbelt. Det ger två följder:

- Har dagen frånvaro eller ett ATF-uttag kan posten för arbetad tid hamna under schemalagd tid.
- Tid inom övertidströskeln räknas som vanlig arbetad tid, inte övertid, och kan på samma sätt föra posten över schemalagd tid.

> **Exempel:** Johan har timlön. Hans onsdag ovan ger posten för arbetad tid 8:00 och övertid 1:00 (med standardkoderna TID och ÖT1). Tisdagen ger arbetad tid 8:20 och ingen övertidspost. Lördagen ger bara övertid helg 4:00 (ÖT2).

### Utbetalning eller komptid

Varje anställd har en standard för hur övertid ersätts: fältet **Övertidsersättning** på personalkortets flik **Anställning**, med valen **Utbetalning** (förvalt) och **Komptid**.

Valet styr vilka tidkoder övertiden exporteras med. Vid **Komptid** används komptidskoderna (förval `ÖK1` för övertid och `ÖK2` för övertid helg) i stället för de vanliga övertidskoderna. Då sätter lönesystemet in timmarna i den anställdas kompbank i stället för att betala ut dem.

**Ett annat val för en enskild dag:**

- I Attesteringens dagdetalj visar dagar med övertid raden **Övertid ersätts som** med valen **Utbetalning**/**Komptid**.
- Ett val där sparas som en avvikelse för just den dagen. Det ligger fast även om personalkortets standard senare ändras.
- **Återställ till standard** tar bort avvikelsen igen.
- Avvikelser kan inte ändras i en låst period.

**Frågan i terminalen:** är inställningen **Fråga om övertidsersättning i terminalen** påslagen frågar terminalen vid **Gå hem** när dagen ger övertid, med valen **Övertid utbetald** och **Övertid sparad**. Svaret sparas som samma dagsavvikelse som ovan. Arbetsledaren kan ändra den i efterhand under **Övertid ersätts som**, och den senaste ändringen gäller.

> **Exempel:** Anna har **Komptid** som standard. En onsdag med 1:30 övertid trycker hon **Gå hem** och väljer **Övertid utbetald**, eftersom hon vill ha pengarna den månaden. Onsdagens övertid exporteras då med ÖT1, medan hennes andra övertidsdagar går med ÖK1 till kompbanken.

Byte av **Övertidsersättning** på personalkortet slår igenom direkt på alla olåsta månader, samma regel som för scheman och OB-regler. Låsta perioder behåller det val som gällde när perioden låstes.

Något kompsaldo förs inte i systemet — det ägs av lönesystemet. Uttag av komptid registreras som frånvaro med koden för kompledighet.

## Löneunderlag

**Ekonomi & lön → Löneunderlag** visar samma underlag som Attestering, men som en läsbar rapport med nedladdningsbara filer i stället för en granskningsvy. Sidan är öppen för arbetsledare och administratörer.

Sidan öppnas på föregående månad och byts precis som Attestering med **◀ Föregående** och **Nästa ▶**. Rubriken visar period och status.

Tabellen delas upp i grupper efter anställningsformen på personalkortet:

- **Timlön** — anställda som betalas per arbetad timme. Hela den rapporterade tiden (arbetat, övertid, OB, frånvaro) ligger till grund för lönen.
- **Månadslön** — anställda med fast månadslön. Underlaget handlar här i stället om **avvikelser** från den fasta lönen: frånvaro som ska dras av, övertid och OB som ska läggas till.
- **Ej angiven anställningsform** — anställda utan angiven anställningsform. Gruppen har en varning om att anställningsformen behöver kompletteras på personalkortet innan löneunderlaget blir korrekt.

Varje grupp har en summeringsrad längst ned med gruppens totala timmar per kolumn.

> **Exempel:** Lisa har timlön och Anna månadslön. I juni står Lisa under **Timlön**, och hela hennes arbetade tid är underlag för lönen. Anna står under **Månadslön**, där underlaget är hennes avvikelser: en dag Vård av barn som ska dras av och 1:30 övertid som ska läggas till.

**Övertiden** delas här upp i **Övertid utbet.** och **Övertid komp**. I Attesteringens tabell visas övertid och övertid helg i stället ihopslagna i en kolumn. Samma dagvisa val (se [Utbetalning eller komptid](#utbetalning-eller-komptid) ovan) avgör vilken av de två en dags övertid hamnar i.

Filerna:

- **Exportera** (**CSV** eller **Excel**) ger underlaget som en kalkylarksfil.
- **Ladda ner PDF** ger en utskriftsvänlig rapport.
- Båda delar upp övertiden på samma sätt och särredovisar dessutom övertid och övertid helg var för sig. De fungerar oavsett om perioden är låst.
- **Exportera PAXml** är inaktiv med texten "Perioden måste vara låst innan PAXml kan exporteras" tills perioden är låst, se [PAXml-export](#paxml-export).

### Tidigare låsta underlag

Har perioden låsts upp någon gång visas avsnittet **Tidigare låsta underlag** under tabellerna, med en rad per upplåsning:

- **Låst** — när och av vem underlaget låstes
- **Upplåst** — när och av vem perioden låstes upp
- **Anställda**
- **Exportera** (**CSV** eller **Excel**).

Filen har samma kolumner som periodens egen **Exportera**, men innehåller underlaget som det såg ut när det var låst, oavsett vad som har ändrats i perioden efteråt. Filen heter `loneunderlag-<period>-lasning-<datum>` (`.csv` eller `.xlsx`) efter dagen då underlaget låstes.

Upplåsningar från tiden innan funktionen fanns sparade inget underlag och visas inte.

> **Exempel:** Juni låstes och exporterades den 3 juli och låstes upp den 10 juli för en rättning. Raden under **Tidigare låsta underlag** visar låsningen 3 juli och upplåsningen 10 juli. Dess **Exportera** ger filen `loneunderlag-2026-06-lasning-2026-07-03.csv`, alltså underlaget som det var när PAXml-filen skickades till lönesystemet.

I **System → Händelselogg** visar upplåsningens rad bara att underlaget är sparat (`snapshotSaved: true`), inte själva underlaget. Anonymiseras en anställd byts namnet ut även i de sparade underlagen.

## PAXml-export

PAXml-filen är importfilen till lönesystemet. Den kan bara exporteras för en **låst period** — lås perioden på **Attestering**-sidan med **Lås period** innan export.

Vilka PAXml-tidkoder som används styrs av tre register, som läses vid olika tillfällen:

| Tidkoder | Ställs in under | Läses |
|---|---|---|
| De sex fasta: arbetad tid, övertid, övertid helg, ATF och de två komptidskoderna (övertid – komptid, övertid helg – komptid) | **Ekonomi & lön → Lön, PAXml & schema** | först vid själva exporten |
| En egen PAXml-kod per frånvarokod | registret **Lönekoder → Frånvarokoder** (se [Lönekoder](#lonekoder) ovan) | frystes i periodens underlag när den låstes |
| En egen PAXml-kod per OB-tillägg | registret **Lönekoder → OB-tillägg** | frystes i periodens underlag när den låstes |

Följden:

- Ändrar du en fast tidkod slår det igenom även på en redan låst periods nästa export.
- En ändrad frånvaro- eller OB-kod kräver att perioden låses upp och låses igen för att synas i exporten.

> **Exempel:** Juni är låst när lönekonsulten säger att övertiden ska ha koden ÖT10 och semestern SEM2. Du ändrar **Tidkod övertid** till ÖT10, och nästa export av juni har ÖT10 direkt. Semesterns kod ändrar du i **Frånvarokoder**, men juni behåller den gamla koden tills du låser upp juni och låser den igen.

**Vilka poster en anställd får** beror på anställningsformen på personalkortet:

- **Timlön** — arbetad tid inom schemat (**Tidkod arbetad tid**) och dessutom frånvaro, övertid, OB och ATF.
- **Månadslön** — bara avvikelserna: frånvaro, övertid, OB och ATF. Den fasta lönen betalas ändå, så den arbetade tiden skickas inte.
- **Ej angiven anställningsform** — som månadslön, utan arbetad tid. Komplettera anställningsformen före exporten.

Övertid räknas aldrig in i den arbetade tiden utan får sina egna tidkoder, och en post med 0 timmar skickas inte.

> **Exempel:** I juni har Lisa (timlön) en dag med 8:00 inom schemat och 1:00 övertid. Filen får TID 8,00 och ÖT1 1,00 för den dagen. Anna (månadslön) har en dag Vård av barn och en dag med 1:30 övertid. Hennes poster är bara VAB och ÖT1 — ingen TID.

> Stäm av tidkoderna mot lönesystemets löneartstabell innan första importen — en kod som inte finns i löneartstabellen ger en ogiltig import i lönesystemet.
