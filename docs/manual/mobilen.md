# Mobilen

En telefon och en surfplatta visar inte hela gawd i liten skala. De får **mobildelen**, med de rutiner man behöver ute i lagret, i verkstaden och hos kunden:

- inleverans och utleverans
- inköpsorder, kundorder och tillverkningsorder
- artikel och saldo, och flytt mellan lagerplatser
- stämpling på arbeten och rapportering av tid och antal.

Allt annat görs på datorn.

Mobildelen är en del av gawd, ingen egen app. Den har samma inloggning, samma behörigheter och samma version som resten av gawd, och allt du gör där syns direkt på datorn. Den når servern på samma sätt som datorn gör, via företagets nätverk eller en VPN.

## Så öppnas mobildelen

Logga in på gawd i telefonens eller surfplattans webbläsare som vanligt.

- En telefon och en surfplatta hamnar då alltid i mobildelen.
- En länk till en order eller en artikel, till exempel i ett e-postmeddelande, öppnar samma order eller artikel i mobildelen.
- En dator visar alltid hela gawd. Det gör också en surfplatta med styrplatta eller mus.

| Enhet | Öppnar | Stämpelterminalen |
|---|---|---|
| Dator, eller surfplatta med styrplatta eller mus | hela gawd | ja |
| Surfplatta | mobildelen, i större format. Hela gawd med **Får öppna hela gawd på surfplattan** och **Öppna hela gawd**. | alltid, med närvaro |
| Telefon | mobildelen. Hela gawd med **Får öppna hela gawd på telefonen** och **Öppna hela gawd**. | bara med **Får stämpla närvaro på telefonen**. Annars [Stämpla](#stampla), som bara stämplar arbeten. |

> **Exempel:** Säljaren får ett mejl om KO-5012 och trycker på länken i telefonen. Kundordern öppnas i mobildelen, inte i hela gawd. Samma länk på kontorsdatorn öppnar ordern i hela gawd.

Lägg gärna gawd på hemskärmen, så öppnas det som en app utan adressfält:

- På iPhone och iPad väljer du **Dela** och **Lägg till på hemskärmen** i Safari.
- På Android väljer du **Installera app** eller **Lägg till på startskärmen** i webbläsarens meny.

Rutinerna visas efter din [behörighetsgrupp](/hjalp/system#behorighetsgrupper). Den som har **Inköp** ser inleveransen och inköpsordrarna, den som har **Försäljning** utleveransen och kundordrarna, och så vidare. Ger gruppen ingen rutin står det "Din behörighetsgrupp ger inga rutiner i mobildelen." på startskärmen.

## Startskärmen

Överst står dagens datum med veckonummer. Under det finns **Skanna eller sök**, rutan **I dag** och rutinerna.

**Skanna eller sök** tar emot en handskanner, telefonens kamera (**Kamera**) eller en kod du skriver. gawd slår upp koden som på [Artiklar & lager → Skanna](/hjalp/lager#skanna) och öppnar rätt skärm:

- en inköpsorder, en kundorder, en tillverkningsorder, en artikel eller en lagerplats
- ett batch- eller serienummer öppnar sin artikel
- passar koden flera saker visas de i en lista.

> **Exempel:** Godset kommer, och i kartongen ligger er utskrivna inköpsorder IO-1024. Johan trycker **Kamera** under **Skanna eller sök** och skannar ordernumret. Inköpsordern öppnas, och med **Ta emot** kommer han till inleveransen.

**I dag** har tre rader, och varje rad öppnar sin lista:

- **Inleveranser som väntas**: inköpsordrar med leveransdatum i dag eller tidigare som inte är helt mottagna.
- **Kundorder att leverera**: kundordrar med leveransdatum i dag eller tidigare och rader kvar.
- **Sena inköpsorder**.

Under **Rutiner** finns en ruta per rutin du har behörighet till. [Stämpla](#stampla) står först, som en större ruta över hela bredden. Har ditt konto **Får stämpla närvaro på telefonen** står rutan **Stämpelterminal** direkt under (se [Stämpelterminalen på telefonen](#stampelterminalen-pa-telefonen)).

Knappen med dina initialer uppe till höger har **Mina inställningar**, **Hjälp**, **Öppna hela gawd** (se [nedan](#oppna-hela-gawd-pa-telefonen-eller-surfplattan)) och **Logga ut**.

- **Mina inställningar** i mobildelen har **Tema** och **Byt lösenord** (inte för ett konto utan [Får byta sitt lösenord](/hjalp/system#far-byta-sitt-losenord)). E-postmallar och e-postsignatur ändrar du under Mina inställningar på datorn.
- **Hjälp** visar manualen i mobildelen.

## På surfplattan

På en surfplatta använder mobildelen bredden:

- Rutinerna står i fler kolumner.
- I **Inleverans**, **Utleverans**, **Inköpsorder**, **Kundorder**, **Tillverkningsorder** och **Artikel och saldo** står listan kvar till vänster medan ordern eller artikeln du valt visas till höger.
- Den öppna ordern är markerad i listan, och listan uppdateras när du har bokat eller ändrat något.
- Vänd surfplattan på högkant eller tvären, båda fungerar.

> **Exempel:** Lagret har en surfplatta vid godsmottagningen. I **Inleverans** står listan med ordrarna som väntas till vänster, och IO-1024 som Johan tar emot till höger. När han har rapporterat inleveransen uppdateras listan, och han trycker direkt på nästa order.

[Stämpelterminalen](/hjalp/terminal) går alltid att öppna på en surfplatta, med närvaro och allt. Startskärmen har rutan **Stämpelterminal** först i stället för [Stämpla](#stampla). Ett verkstadskonto som bara har stämpelterminalen hamnar direkt i terminalen när det loggar in på en surfplatta.

## Öppna hela gawd på telefonen eller surfplattan

Bara mobildelen går att öppna, om inte en administratör har kryssat i **Får öppna hela gawd på telefonen** eller **Får öppna hela gawd på surfplattan** på ditt konto under [System → Användare](/hjalp/system#anvandare).

Med rutan för enheten ikryssad:

- finns knappen **Öppna hela gawd** längst ner på startskärmen och i kontomenyn
- öppnar knappen resten av gawd tills du stänger webbläsaren eller appen
- tar **Mobilvyn** i användarmenyn dig tillbaka till mobildelen.

> **Exempel:** Ekonomiansvarig har **Får öppna hela gawd på surfplattan** men inte på telefonen. På surfplattan trycker hon **Öppna hela gawd** och arbetar i hela gawd tills hon stänger appen. På telefonen finns ingen sådan knapp, och där ser hon bara mobildelen.

### Stämpelterminalen på telefonen

[Stämpelterminalen](/hjalp/terminal) går inte att öppna på en telefon, inte heller med **Får öppna hela gawd på telefonen**. Närvaro stämplas på terminalen i verkstaden. Adressen till terminalen öppnar i stället [Stämpla](#stampla), där du stämplar in och ut på arbeten.

Undantaget är ett konto där en administratör har kryssat i **Får stämpla närvaro på telefonen** under [System → Användare](/hjalp/system#far-stampla-narvaro-pa-telefonen):

- Rutan **Stämpelterminal** finns under Stämpla på startskärmen. Den öppnar hela terminalen med närvaro och allt, utan att du behöver välja **Öppna hela gawd**.
- Terminalens länk i menyn gör detsamma när du har öppnat hela gawd.
- **Till systemet** i terminalen tar dig tillbaka till mobildelen.
- Terminalens knappar **Körplan** och **Dagplan** visas bara när kontot får öppna hela gawd på telefonen och du har valt **Öppna hela gawd**, eftersom de öppnar sidor i hela gawd.

> **Exempel:** Johan (7) monterar diskbänkar hos en kund i en annan stad och kommer inte åt verkstadens terminal. Hans konto har **Får stämpla närvaro på telefonen**. På morgonen trycker han **Stämpelterminal** på telefonens startskärm, slår 7 och trycker **Stämpla in närvaro**, precis som vid terminalen.

## Inleverans

**Inleverans** listar ordrarna som väntar under rubriken **Väntas in**: inköpsordrar som är **Skickad**, **Bekräftad** eller **Delvis mottagen**. Välj vilka som visas:

- **I dag**: leveransdatum i dag eller tidigare.
- **Veckan**: till och med söndag.
- **Alla**: även ordrar utan datum.

Varje kort visar ordernummer, status, leverantör, nästa leveransdatum med (bekräftat), (önskat) eller (delvis bekräftat), och hur många rader som är kvar. En sen order är märkt **Sen**.

Skanna en inköpsorder i fältet överst för att öppna den. Skannar du en artikel letar gawd upp ordrarna som väntar på den:

- Finns den bara på en order öppnas ordern, och skanningen räknas där.
- Annars visas ordrarna under **Ordrar som väntar på …**.

På ordern fungerar inleveransen som [Inköp → Inleverans](/hjalp/inkop#inleverans) på datorn, med samma regler:

- **Lagerplats** och **Bokför per** gäller hela inleveransen. En skannad lagerplatsetikett väljer lagerplatsen.
- Varje rad visar **Beställt**, **Mottaget** och **Rest**. Antalet i **Ta emot nu** ändrar du med **−** och **+** eller skriver in.
- En skannad artikel räknar en enhet på sin rad, och första skanningen nollställer de förifyllda restantalen. **Fyll i restantal** går tillbaka till dem.
- En batchstyrd rad har **Batch**, **Utgångsdatum (valfritt)** och **Dela på flera batcher**. En serienummerrad har **Serienummer**.
- Avsluta med **Rapportera inleverans**.

Efter rapporteringen visar kortet **Inlevererat** det som togs emot, med **Etiketter**, **Pallkort** och **Ångra**. **Nästa inleverans** går tillbaka till listan, och **Ta emot mer** visas när rader har rest kvar.

> **Exempel:** IO-1024 har 10 diskhoar kvar, men bara 6 kom. Johan skannar en diskho i listan, och eftersom bara IO-1024 väntar på dem öppnas ordern med skanningen räknad: **Ta emot nu** står på 1 i stället för restantalet 10. Han skannar de fem andra, skannar hyllans etikett LP0042 och trycker **Rapportera inleverans**.

## Utleverans

**Utleverans** listar kundordrarna att leverera under **Att leverera**: ordrar som är **Bekräftad** eller **I produktion** och har rader kvar. **I dag**, **Veckan** och **Alla** fungerar som i inleveransen. Skanna en kundorder för att öppna den.

På ordern fungerar utleveransen som [Försäljning → Utleverans](/hjalp/forsaljning#utleverans) på datorn:

- **Lagerplats** överst gäller alla rader med **Som ovan**. **Automatiskt** tar från artikelns lagerplats och sedan från andra platser med saldo.
- Varje rad visar **Beställt**, **Levererat**, **Rest** och **I lager**, och har sin egen **Lagerplats**, **Batch** och **Serienummer** när artikeln kräver det.
- Antalet i **Leverera nu** ändrar du med **−** och **+**, eller räknar genom att skanna artiklarna. **Fyll i restantal** går tillbaka till restantalen.
- Räcker inte saldot frågar gawd innan något levereras, och **Leverera ändå** levererar ändå.
- Avsluta med **Leverera**.

Efter leveransen visas följesedeln med **Följesedel … (PDF)**, **Pallkort (PDF)** och **Ångra…**. **Nästa utleverans** går tillbaka till listan, och **Leverera mer på ordern** visas när rader har rest kvar. Frakt bokas på datorn.

> **Exempel:** KO-5012 har 4 hyllplan kvar, men bara 3 är packade. Johan öppnar ordern under **Att leverera**, minskar **Leverera nu** till 3 med **−** och trycker **Leverera**. Följesedeln visas, och eftersom raden har ett hyllplan kvar finns **Leverera mer på ordern**.

## Inköpsorder

**Inköpsorder** listar ordrarna med sökning och valen **Öppna**, **Sena** och **Alla**. Varje kort visar status, leverantör, nästa leveransdatum och om leverantören har bekräftat (**Ja**, **Delvis** eller **Nej**). **Visa fler** hämtar fler ordrar.

**+ Ny inköpsorder** skapar en order:

1. Välj **Leverantör**.
2. Fyll i **Önskat leveransdatum (valfritt)**, **Er referens** och **Vår referens** om du vill.
3. Tryck **Skapa inköpsorder**.

Ordern skapas som **Utkast** med leverantörens förval, som på datorn, och öppnas så att du kan lägga till rader.

Ordern visar huvudet, **Ring** och **E-post** till leverantören, och raderna med **Beställt**, **Mottaget**, **Kvar**, leveransdatum, à-pris och belopp:

- **Ändra** uppe till höger ändrar önskat och bekräftat leveransdatum, leverantörens ordernummer, er och vår referens och anteckningen. Villkor, växelkurs, projekt, frakt och leveransadress ändras på datorn.
- **+ Ny rad** lägger till en artikel med antal, à-pris och leveransdatum. Priset fylls i från leverantörens prislista, men det du själv skriver gäller.
- **Ändra** på en rad ändrar antal, pris och datum, och **Ta bort** tar bort en rad som inget har tagits emot på.
- Knapparna längst ner följer statusen: **Skicka via e-post** och **Bekräfta** på ett utkast, **Ta emot** (öppnar inleveransen) när ordern kan tas emot, **Stäng order** och **Avbryt order** när det går.
- Som på datorn frågar gawd om ordern ska få en ny revision när raderna ändras.

> **Exempel:** Johan ser på hyllan att tätningslisten håller på att ta slut. Han trycker **+ Ny inköpsorder**, väljer leverantören och trycker **Skapa inköpsorder**. Med **+ Ny rad** lägger han till listen, och à-priset fylls i från leverantörens prislista. Till sist trycker han **Skicka via e-post**.

## Kundorder

**Kundorder** listar ordrarna med sökning och valen **Öppna** och **Alla**. Ordern visar:

- kund, status, leveransdatum och **Er referens**, med **Ring** och **E-post** till kundens kontakt
- **Leveransadress**, eller **Kundens adress** när ordern saknar leveransadress. **Kartor** öppnar adressen i telefonens kartapp.
- raderna med antal, levererat och kvar, och tillverkningsordern med dess status när raden har en
- **Tillverkningsordrar**, där du öppnar radernas tillverkningsordrar.

Priser visas inte. **Leverera** öppnar utleveransen för ordern när den kan levereras.

> **Exempel:** Johan kör ut KO-5012 till Storkök Norr. Han öppnar ordern i telefonen och trycker **Kartor** under **Leveransadress** för att hitta dit. När han är framme trycker han **Ring** och ber kundens kontakt öppna lastkajen.

## Tillverkningsorder

**Tillverkningsorder** listar ordrarna med sökning och valen **Öppna** och **Alla**. **Öppna** är det som ska tillverkas, med tidigast färdigdatum först.

Varje order i listan visar artikel, antal, färdigdatum, kundorder och status. Den har också markeringarna **Sen**, **Halvfabrikat sent**, **Material saknas** och **Material sent**, som på datorn.

Ordern visar:

- **Antal**, **Inlevererat**, **Färdigdatum**, **Planerad** (de planerade dagarna) och hur många operationer som är klara. Den visar också artikeln och kundordern.
- **Operationer**, var och en med resurs, planerad dag och **OK** och **Kasserat** av orderns antal. En operation är märkt **Klar**, **Påbörjad** eller **Väntar**. En legooperation visar leverantören och inköpsordern.
- **Material** med planerat och förbrukat antal och operationen som drar materialet. Den visar också vad som täcker materialet: lager eller en inköps- eller tillverkningsorder med datum. Täcks det inte står det **Saknas**.
- **Ritningar**, alltså ritningarna och filerna som ordern byggs efter. Har en ny revision kommit sedan ordern frisläpptes står det här. Du uppdaterar ordern till den nya revisionen på datorn.

Knapparna visas när ordern är frisläppt eller pågår och har en operation kvar som inte är lego:

- **Rapportera** öppnar Rapportera för ordern. Trycker du på en operation öppnas rapporteringen för just den operationen.
- **Stämpla** öppnar Stämpla in på arbete med orderns operationer, och **Visa alla** visar resten. På en surfplatta stämplar du på stämpelterminalen.

Priser visas inte. Status, material och färdigdatum ändrar du på datorn.

> **Exempel:** Arbetsledaren skriver TO-1042 i **Skanna eller sök**, och tillverkningsordern öppnas. Under **Operationer** är svetsen **Påbörjad**, och under **Material** står det **Saknas** vid diskhoarna. Hon ber inköp att beställa diskhoar.

## Artikel och saldo

Skanna en artikel (artikelnummer, streckkod, batch- eller serienummer) eller sök den. Artikeln visar:

- **I lager**, **Disponibelt** (i lager minus öppna behov) och **Inkommande**, som i artikelregistret på datorn.
- **Per lagerplats** med saldot på varje plats. En spärrad plats är märkt **Spärrad**.
- **På väg in och ut**: inköpsordrar och tillverkningsordrar som kommer in, och kundordrar och material som går ut.

**Flytta** flyttar artikeln mellan lagerplatser, **Ritning** öppnar artikelns ritning när den har en, och **Etikett** skriver ut artikeletiketten.

En skannad lagerplatsetikett öppnar lagerplatsen med artiklarna som står där. **Flytta härifrån** börjar en flytt från platsen.

> **Exempel:** Johan skannar en diskho. **I lager** visar 14 st och **Disponibelt** 6 st, eftersom 8 st redan behövs till öppna ordrar. Under **Per lagerplats** ser han att 10 st står på A1 och 4 st på B2.

## Flytta

**Flytta** flyttar en artikel mellan två lagerplatser, som [lagerflytten](/hjalp/lager#lagerflytt) på datorn.

1. Välj eller skanna artikeln.
2. Skanna lagerplatserna. Den första lagerplatsetiketten du skannar blir **Från** och nästa blir **Till**. Du kan också välja dem i listorna.
3. **Antal** börjar på hela saldot på platsen, och **Allt, N st** går tillbaka dit. Batch och serienummer väljs när artikeln kräver det.
4. Tryck **Flytta N st**.

> **Exempel:** Johan ska samla diskhoarna på A1. Han skannar en diskho, sedan etiketten LP0042 på B2 och sist etiketten på A1. **Antal** står på 4, hela saldot på B2, så han trycker **Flytta 4 st**.

## Stämpla

**Stämpla** är stämpelterminalens arbeten på telefonen: du stämplar in på operationer och ut från dem, med samma regler som på [stämpelterminalen](/hjalp/terminal). Närvaron stämplar du däremot alltid på terminalen i verkstaden. Rutan syns för den som får öppna stämpelterminalen.

Utskrift av arbetsorder och ritning vid instämpling, meddelanden till den anställde och ATF finns bara på terminalen.

1. Ange ditt **Anställningsnummer** och tryck **Fortsätt**. Telefonen kommer ihåg numret till nästa gång.
2. Med **Kräv kod i stämpelterminalen** påslaget anger du din kod, samma kod som på terminalen. Har du ingen kod ännu väljer du en här.
3. Är du instämplad som närvarande står **Närvarande sedan** med klockslaget, och under det dina pågående arbeten.

**Byt** uppe till höger byter anställd.

Är du inte instämplad som närvarande visas en varning i stället, och du kan inte stämpla arbeten förrän du har stämplat in närvaron på terminalen. Tryck **Uppdatera** när du har gjort det. Har du glömt att stämpla ut en tidigare dag rättar du det också på terminalen först.

Går du hem på terminalen medan telefonen står öppen vägrar gawd nästa instämpling från telefonen och visar varningen.

> **Exempel:** Lisa ska stämpla på telefonen men har inte varit vid terminalen än, så telefonen visar varningen. Hon går till terminalen och trycker **Stämpla in närvaro**. Tillbaka vid telefonen trycker hon **Uppdatera**, och nu står **Närvarande sedan** med klockslaget.

### Stämpla in på arbete

**Stämpla in på arbete** öppnar listan med operationer.

- **Resurs** väljer vilka operationer som visas: **Mina resurser** (förvalt när du har förvalda resurser på personalkortet), **Alla resurser** (förvalt annars) eller en enskild resurs.
- **Sortera** ordnar listan efter **Planerad dag** (förvalt) eller **Färdigdatum**. Det är samma ordningar som stämpelterminalens **Planerad dag** och **Brådskande** (se [Välj operationer](/hjalp/terminal#valj-operationer)).
- Kommer du från en [tillverkningsorder](#tillverkningsorder) visas bara den orderns operationer, på alla resurser, tills du trycker **Visa alla**.
- Sök, skanna TO-numret eller byt resurs, markera operationen och tryck **Starta**.
- Med **Tillåt flera samtidiga stämplingar** kan du markera flera på en gång.
- Med **Dela tid i ställ och produktion** startar du med **Starta ställ** eller **Starta produktion**.

> **Exempel:** Johan stämplade in närvaron på terminalen 07:00 och står nu vid kantpressen, långt från terminalen. Han öppnar **Stämpla** i telefonen, trycker **Stämpla in på arbete** och skannar TO-1042. Han markerar kantpressens operation och trycker **Starta**.

### Stämpla ut

Tryck på ett pågående arbete för att stämpla ut. Fyll i **Antal OK**, **Kasserat** (med orsak) och **Operationen är klar** som på terminalen och tryck **Stämpla ut**.

- Har du rapporterat antal finns **Pallkort** i beskedet efteråt.
- En ställtid avslutas med **Ställ klart — fortsätt med produktion**.

## Rapportera

**Rapportera** rapporterar tid och antal på en operation i efterhand, som [Tillverkning → Rapportera](/hjalp/tillverkning#rapportera) på datorn. Det är ingen stämpling: närvaron stämplas på [stämpelterminalen](/hjalp/terminal) och arbeten under [Stämpla](#stampla).

1. Listan visar operationerna som går att rapportera. Sök, skanna TO-numret eller välj resurs. En skannad tillverkningsorder med bara en operation öppnas direkt.
2. På operationen fyller du i **Anställd**, **Datum**, **Tid (tt:mm)**, **Antal OK**, **Kasserat** och **Operationen är klar**. Tid och antal är förifyllda som på datorn.
3. Tryck **Rapportera**.

Under **Material** ser du de ingående delarna med planerat och förbrukat antal. Först står materialet som är kopplat till operationen, med texten **Dras när operationen rapporteras**. Sedan står orderns material utan operation, med texten **Dras vid slutrapporteringen**. Material som en annan operation drar visas inte här, men det finns på [tillverkningsordern](#tillverkningsorder).

Administratörer och arbetsledare har **Ångra** i beskedet efteråt.

> **Exempel:** Anna glömde stämpla när hon svetsade på TO-1045 i går. Hon öppnar **Rapportera**, skannar TO-1045 och väljer svetsens operation. Under **Material** ser hon att diskhon och benen dras när operationen rapporteras. Hon väljer sig själv som **Anställd**, sätter **Datum** till i går, skriver 130 så att **Tid (tt:mm)** visar 1:30, fyller i 4 i **Antal OK** och trycker **Rapportera**.
