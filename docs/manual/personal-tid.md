# Personal & tid

Personalregistret (se [Personal & lön](/hjalp/lon)), scheman/kalendrar och ATF utgör grunden i gawd|ERP för närvarohantering och löneunderlag.

## Personal

Personalregistret och personalkortet finns i menyn **Ekonomi & lön → Anställda** och beskrivs i kapitlet [Personal & lön](/hjalp/lon#anstallda). Scheman och ATF nedan är en del av personalkortet.

## Scheman

**Tillverkning → Planering → Scheman** har tre flikar: **Dagsscheman**, **Veckoscheman** och **Helgdagar**.

### Dagsscheman

Ett dagsschema är en namngiven arbetsdag med:

- **kod** och namn
- **starttid** och **sluttid** (24-timmarsformat HH:MM)
- **avbrott** däremellan.

Kolonet i klockslagen fylls i medan du skriver: `0730` blir 07:30 och `1615` blir 16:15. En eller två siffror är hela timmar (`7` blir 07:00).

Varje avbrott har typ:

- **Rast** — obetald, räknas bort från nettotiden (t.ex. lunch).
- **Paus** — betald, ingår i nettotiden (t.ex. fikapaus).

Nettotiden beräknas och visas direkt i formuläret.

> **Exempel:** Dagsschemat DAG är 07:00–16:00 med lunch 12:00–12:45 som **Rast** och fika 09:00–09:15 som **Paus**. Nettotiden blir 8:15: lunchen dras av, men fikan ingår.

### Veckoscheman

Ett veckoschema kopplar ett dagsschema till varje veckodag (måndag–söndag). Dagar utan schema är lediga.

> **Exempel:** Veckoschemat DAGTID har DAG måndag–fredag och inget dagsschema på lördag och söndag. Den som följer DAGTID är alltså ledig på helgen.

### ATF och inarbetning i veckoschemat

När inställningen **Tillåt ATF-uttag via schemat** är på (under **Ekonomi & lön → Lön, PAXml & schema**, se [Lön, PAXml & schema](/hjalp/lon#lon-paxml-schema)) får veckoschemat två fält till:

- **Ordinarie arbetstid per vecka (tt:mm)** — till exempel 40:00. Tomt = ingen utjämning: veckan följer då bara sina dagsscheman.
- **ATF per vecka (tt:mm)** — till exempel 1:22. Med 0:00 jämnas bara inarbetningen ut.

Så räknas veckan:

- Båda delas lika på veckoschemats arbetsdagar. Med fem arbetsdagar blir det 8 h ordinarie och 16,4 minuter ATF per arbetsdag.
- ATF och inarbetning räknas alltså **per arbetsdag**, och **veckans sista arbetsdag** får det som återstår av veckan.
- Alla andra dagar följer sina dagsscheman som vanligt.
- Sista arbetsdagens sluttid räknas från dagsschemats starttid, förbi dagens raster. Blir dagen längre än dagsschemat fortsätter den efter dess sluttid.

Formuläret visar en förhandsvisning:

- raden "8:00 ordinarie och 16,4 min ATF per arbetsdag"
- två tabeller: **En hel vecka** och **Kort vecka** med helgdag på sista arbetsdagen. Sista arbetsdagen står i fetstil.

Går veckan inte ihop visas varför, och veckoschemat går inte att spara. Det gäller när sista arbetsdagen skulle bli 0 minuter eller sluta efter midnatt för någon kombination av helgdagar. Samma kontroll görs när du ändrar ett dagsschema som används i ett sådant veckoschema.

Listan visar **Ordinarie/vecka** och **ATF/vecka**.

> **Exempel:** Dagsschemat MAN-TOR är 07:00–16:15 med obetalda raster 09:00–09:20 och 12:00–12:40. Det blir 8 h 15 min, alltså 15 minuters inarbetning per dag. Dagsschemat FREDAG är 07:00–12:58 med bara rasten 09:00–09:20. Veckoschemat har MAN-TOR måndag–torsdag och FREDAG på fredag, **Ordinarie arbetstid per vecka** 40:00 och **ATF per vecka** 1:22:
>
> | Vecka | Sista arbetsdagen | Slutar |
> |---|---|---|
> | Hel vecka | fredag 5 h 38 min | 12:58 |
> | Röd onsdag (eller måndag) | fredag 6 h 09 min | 13:29 |
> | Röd fredag | torsdag 6 h 09 min | 14:09 |
> | Röd onsdag–fredag | tisdag 7 h 12 min | 15:12 |
> | Sjuk hela onsdagen | fredag 5 h 54 min | 13:14 |
>
> I veckan med röd onsdag ryms både de tre inarbetade kvartarna och fyra dagars ATF — ingen tid "bjuds" på. Fredagen behöver ett eget dagsschema, eftersom den korta dagen har en annan form (ingen lunch). Hade fredagen pekat på MAN-TOR hade en hel vecka slutat 13:38, efter lunchrasten.

#### Vilka dagar som räknas

- **Helgdagar** räknas inte som arbetsdagar — varken röda dagar eller halvdagar med eget dagsschema. En halvdag behåller helgdagens dagsschema och blir aldrig sista arbetsdag.
- **Frånvaro** (semester, utbildning och liknande) ändrar inte veckan. Frånvaron täcker dagens schemalagda tid, inklusive inarbetningen.
- **Frånvarokoder som inte tjänar in ATF** — som förval sjukfrånvaro, vård av barn, föräldraledighet och tjänstledighet (se [Lönekoder](/hjalp/lon#franvarokoder)) — gör att dagen inte tjänar in sin ATF-andel.
  - Varje sådan dag före sista arbetsdagen gör sista arbetsdagen så mycket längre. En halv dag ger halva andelen.
  - Frånvaro på själva sista arbetsdagen ändrar inte den dagens längd.
- **Dagöverstyrningar** på personalkortet gäller bara sin egen dag. En dagöverstyrning på sista arbetsdagen vinner över den uträknade tiden.
- **Veckoöverstyrning** till ett annat veckoschema använder det veckoschemats egna fält.

#### Där den uträknade dagen gäller

Lönen, attesteringens **Ofördelat** och **Avvikelser**, stämpelterminalens fråga om tidig hemgång och **Hämta ur schema** i frånvaroregistreringen räknar alla med den uträknade sista arbetsdagen. Arbete efter sista arbetsdagens sluttid är övertid som vanligt.

> **Exempel:** I en vecka med röd onsdag slutar fredagen 13:29 enligt tabellen ovan. Går någon hem 12:58 den fredagen, som en vanlig vecka, är det 31 minuter tidig hemgång och 31 minuter Ofördelat.

> Registrera sjukfrånvaro och vård av barn samma dag eller dagen efter. Då visar terminalen och personalkortet rätt sluttid redan på veckans sista arbetsdag. Registreras frånvaron i efterhand flyttas sista arbetsdagens sluttid bakåt i tiden, och den som redan gått hem får tidig hemgång och Ofördelat i attesteringen.

> **Exempel:** Lisa är sjuk hela onsdagen, men frånvaron registreras först måndagen efter. På fredagen gick hon hem 12:58 som vanligt. När sjukfrånvaron registreras blir fredagens sluttid 13:14, och attesteringen visar 16 minuter tidig hemgång och 16 minuter Ofördelat.

#### Saldot och lönesystemet

- ATF som tas ut så här dras **inte** från ATF-saldot på personalkortet och skickas inte i löneunderlaget — kontot förs i lönesystemet.
- Ställ personalens **Uttagsläge** på **Veckouttag** (eller **ATF-intjäning** till 0) så att gawd inte visar ett eget saldo för dem.
- Stäng av inställningen så följer veckoscheman bara sina dagsscheman igen. De sparade fälten ligger kvar men används inte, och olåsta löneperioder räknas om.

### Helgdagar

Helgdagar gäller alla anställda och slår igenom oavsett schema. En helgdag kan vara **helt ledig** eller peka på ett särskilt dagsschema (t.ex. halvdag).

- Välj år i listan till vänster. Nästa år går alltid att välja, så att du kan fylla i helgdagarna före nyår.
- **Förifyll svenska helgdagar** lägger in det valda årets svenska helgdagar, inklusive rörliga som midsommar och påskdagarna. Knappen är säker att köra flera gånger och skriver aldrig över egna ändringar.
- Aviseringen [Helgdagar som saknas](/hjalp/aviseringar#tillverkning) påminner när ett år inte har några helgdagar alls. Då räknas röda dagar som vanliga arbetsdagar i scheman, planering och löneunderlag.
- **Ta bort** på en helgdag frågar först, eftersom borttagningen ändrar schemat för alla anställda.

> **Exempel:** Efter **Förifyll svenska helgdagar** är bland annat långfredagen och midsommarafton helt lediga för alla. Verkstaden går hem vid lunch dagen före Kristi himmelsfärdsdag, så ni lägger in den dagen som helgdag med dagsschemat HALVDAG, 07:00–11:00.

## Schema per anställd

På personalkortets **Schema**-flik:

- **Standardveckoschema** (standardschemat) — det veckoschema som normalt gäller.
- **Veckoavvikelser** (veckoöverstyrning) — annat veckoschema för en viss ISO-vecka.
- **Dagsavvikelser** (dagöverstyrning) — annat dagsschema, eller helt ledig, för ett enskilt datum.
- **Kommande 4 veckor** visar det upplösta resultatet dag för dag. I ett veckoschema med utjämning visas veckans sista arbetsdag med sin uträknade sluttid. En not säger när veckan är kort ("kort vecka (4 arbetsdagar)") eller när frånvaro har kostat ATF ("ATF −16 min (frånvaro)").

Prioritetsordning när en dag avgörs: dagöverstyrning → helgdag → veckoöverstyrning → standardschema → ledig.

> **Exempel:** Johan har standardveckoschemat DAGTID. Vecka 33 ska han arbeta kvällsskift, så den veckan får en veckoavvikelse till veckoschemat KVÄLL. Fredagen i vecka 33 är han ledig, vilket läggs in som en dagsavvikelse med **— Ledig —**. Dagsavvikelsen vinner över veckoavvikelsen, och **Kommande 4 veckor** visar fredagen som ledig.

## ATF (arbetstidsförkortning)

ATF tjänas in med ett schablonvärde per vecka för varje fullbordad arbetsvecka.

Inställningarna:

- Systemstandarden sätts under **Ekonomi & lön → Lön, PAXml & schema** ("ATF-intjäning per vecka (tt:mm)"). På personalkortets **ATF**-flik kan den överstyras per anställd i fältet **ATF per vecka (tt:mm)**. Tomt följer systemstandarden.
- **Intjäning från** anger från vilket datum intjäningen räknas.
- **Uttagsläge**: **Tidbank** (uttag dras från saldot) eller **Veckouttag** (den anställde tar ut sin ATF varje vecka — ingen bank byggs upp). För ATF som tas ut som kortare arbetstid i veckoschemat, se [ATF och inarbetning i veckoschemat](#atf-och-inarbetning-i-veckoschemat).

Saldot och transaktionerna:

- Fliken visar saldot och alla transaktioner (Uttag/Justering). Negativt saldo tillåts men visas rött.
- Uttag registreras här eller av den anställde själv i [stämpelterminalen](/hjalp/terminal). Transaktionens **Tid (tt:mm)** är positiv för ett uttag.
- Justeringar (t.ex. 12:00 eller -1:30) används för korrigeringar. De kan bara registreras här på personalkortet, av en arbetsledare eller administratör med behörigheten **Personal & lön** — aldrig från terminalen.
- **Ta bort** på en transaktion frågar först ("Ta bort ATF-transaktionen? Den ingår i underlaget till lönesystemet."), eftersom transaktionerna går med i löneunderlaget (PAXml).

> **Exempel:** Johan har **Uttagsläge** **Tidbank**, tomt **ATF per vecka (tt:mm)** och systemstandarden 1:22. **Intjäning från** är en måndag. Efter fyra hela veckor är saldot 5:28. Han tar ut 2:00 i terminalen en fredag, och saldot blir 3:28.

> Ändras intjäningstakten räknas hela historiken om med den nya takten — korrigera i så fall med en justeringstransaktion.

> **Exempel:** Efter tio hela veckor med 1:22 har Johan tjänat in 13:40. Höjs takten till 1:30 räknas alla tio veckorna om till 15:00. Ska höjningen bara gälla framåt registrerar du en justering på -1:20.

## Tidrapporter

Se [Tillverkning](/hjalp/tillverkning) — tidrapporter skapas automatiskt vid utstämpling i terminalen eller manuellt under **Tillverkning → Tidrapporter**.
