# Rapporter

Kapitlet beskriver de analyserande rapporterna. I menyn ligger varje rapport under modulen den handlar om:

- **Försäljning**, gruppen **Rapporter**: **Orderförteckning kundorder**, **Offertuppföljning** och **Försäljningsstatistik**.
- **Inköp**, gruppen **Rapporter**: **Orderförteckning inköp** och **Inköpsstatistik**.
- **Tillverkning**: **Kalkylutfall** i gruppen **Ordrar**, och **Leveransprecision** och **Kassation** i gruppen **Kvalitet**.
- **Artiklar & lager**, gruppen **Avstämning**: **Marginal**, **Projektrapport**, **Lagervärdering** och **Produkter i arbete**.

Rapporterna kräver rättigheten **Rapporter** i användarens behörighetsgrupp. **Lagervärdering** och **Produkter i arbete** visas bara för administratörer. Administratörer har rättigheten alltid. För andra syns rapporterna inte i menyn (se [Behörighetsgrupper](/hjalp/system#behorighetsgrupper)).

- Alla rapporter räknas fram ur befintliga order-, faktura- och tillverkningsdata i det ögonblick de visas. Ingenting lagras separat.
- Varje rapport har **Exportera** med valet **CSV** eller **Excel** (se [Exportera till Excel (CSV)](#exportera-till-excel-csv)).

Statistikrapporterna filtreras med ett månadsintervall, **Från månad** och **Till månad**. Utan val visas de senaste tolv månaderna inklusive innevarande. Orderförteckningarna har egna urval med datum, se nedan.

> **Exempel:** Du öppnar Försäljningsstatistik den 14 mars utan att välja några månader. Rapporten visar då april förra året till och med mars i år.

## Orderförteckning

**Försäljning → Orderförteckning kundorder** och **Inköp → Orderförteckning inköp** listar ordrarna med **Ordervärde** och **Restvärde**.

- Utan val visas en rad per order.
- Med kryssrutan **Visa rader** visas varje order med sina rader: artikel, antal, **Levererat**/**Mottaget**, rest, à-pris, belopp, restbelopp och leveransdatum.

Orderförteckningen för kundorder tar bara med kundordrar, aldrig offerter. Det gäller öppna offerter, förlorade offerter och offerter med statusen **Order**, alltså offerter som en kundorder har skapats från. Det är kundordern som bär värdet, så offerten skulle annars räknas en gång till. Offerterna följer du i [Offerter](/hjalp/forsaljning#offerter) och i [Offertuppföljning](#offertuppfoljning).

### Urvalet i orderförteckningen

- **Datum avser** — **Orderdatum** (dagen ordern skapades) eller **Leveransdatum**, med **Från** och **Till**. Tomma datum = inget datumurval.
  - Leveransdatum är radens eget datum, annars orderns.
  - På inköpsordrar går **Bekräftat leveransdatum** före **Önskat leveransdatum**, samma regel som planeringen använder.
- **Kund** / **Leverantör**, **Varugrupp**, **Artikelkod** och **Artikel**.
- **Status** — förvalt **Öppna ordrar**: Bekräftad och Under tillverkning för kundordrar, och Utkast, Skickad, Bekräftad och Delvis mottagen för inköpsordrar.
- **Bara rader med rest** — bara rader som inte är fullt levererade eller mottagna.

Urvalet gäller **orderraderna**. Leveransdatum, artikel, varugrupp, artikelkod och rest väljer rader, och en order visas med de rader som kom med. Dess ordervärde och restvärde summerar bara de raderna. Ordrar utan rader visas inte.

> **Exempel:** KO-5012 till Storkök Norr har två rader: diskbänken 3004 med leveransdatum 10 januari och hyllplanet 3008 med leveransdatum 24 januari. Väljer du **Leveransdatum** med **Från** 1 januari och **Till** 15 januari visas KO-5012 med bara diskbänksraden. Ordervärdet är då bara den radens belopp.

### Ordervärde och restvärde

Värdena räknas per rad:

- **Kundorder:** antal × à-pris med radens rabatt.
- **Inköpsorder:** antal × à-pris plus ställpriset. Ställpriset räknas som rest tills något på raden är mottaget.
- Antal och à-pris visas i radens enhet.
- Inköpsordrar i annan valuta visas i sin valuta. Summorna överst och på utskriften är omräknade till SEK med orderns växelkurs.

> **Exempel:** En rad på IO-1024 gäller 100 st à 25 kr med ställpriset 500 kr. Beloppet är 3 000 kr, och så länge inget är mottaget är hela beloppet rest. När 60 st har kommit är restbeloppet 40 × 25 = 1 000 kr, eftersom ställpriset inte längre räknas som rest.

**Skriv ut** öppnar utskriftsdialogen för förteckningen, liggande A4 med urvalet i rubriken.

**Exportera** ger samma urval som fil (**CSV** eller **Excel**). Med **Visa rader** blir det en rad per orderrad med orderns uppgifter upprepade, så att filen går att filtrera i Excel.

Ett urval med fler än 10 000 orderrader avvisas. Avgränsa då med datum, status eller kund/leverantör.

## Offertuppföljning

**Försäljning → Offertuppföljning** visar hur stor andel av offerterna som blir order.

Urvalet:

- **Från** och **Till** på dagen offerten skapades. Förval är innevarande år.
- Valfritt en **Kund**.

Alla val ligger i adressen, så att urvalet går att spara eller skicka vidare.

Rapporten har nyckeltal överst och fyra tabeller under:

- **Nyckeltalen:** **Offerter**, **Vunna**, **Förlorade**, **Öppna** (med antalet utgångna), **Makulerade**, **Hit rate (antal)** och **Hit rate (värde)**.
- **Per kund** — störst offererat värde först.
- **Per månad**.
- **Per förlustorsak** — antal, värde och andel av de förlorade. Offerter förlorade utan orsak står som *Ingen orsak angiven*.
- **Offerter** — varje offert med offertnummer (länkat till offertkortet), kund, skapad, giltig t.o.m., utfall, orsak och värde. Vunna offerter visar även det KO-nummer de fick.

**Exportera** ger offertlistan.

### Definitionerna i offertuppföljningen

| Utfall | Betyder |
|---|---|
| **Vunnen** | offerten har blivit bekräftad, under tillverkning, levererad eller fakturerad, eller har status **Order** (den har gett en kundorder) |
| **Förlorad** | offerten har status Förlorad |
| **Öppen** | offerten är fortfarande offert, varav **Utgången** när **Giltig t.o.m.** har passerat |
| **Makulerad** | en avbruten offert |

**Hit rate (antal)** = vunna / (vunna + förlorade). **Hit rate (värde)** räknas på samma sätt med vunnet och förlorat värde. Öppna och makulerade offerter räknas inte. Finns varken vunna eller förlorade visas **–**.

> **Exempel:** I år har ni skapat 20 offerter: 9 vunna, 3 förlorade, 6 öppna och 2 makulerade. **Hit rate (antal)** blir 9 / (9 + 3) = 75 %. De vunna offerterna var värda 240 000 kr och de förlorade 360 000 kr, så **Hit rate (värde)** blir 40 %. Ni vinner alltså de flesta offerterna, men förlorar de stora.

**Värde** är radernas nuvarande värde (antal × à-pris minus rabatt) exklusive moms, i SEK. En offert vars rader har ändrats efter att den vanns visar alltså det nya värdet.

Det här ingår inte:

- En order skapad med **+ Ny kundorder**. Den är ingen offert.
- Äldre ordrar. Statistiken gäller offerter som var öppna när funktionen infördes och offerter som skapats efter det. Äldre ordrar går inte att avgöra och räknas inte.

Ett urval med fler än 10 000 offerter avvisas. Korta då ned perioden eller välj en kund.

## Leveransprecision

**Tillverkning → Leveransprecision** mäter hur väl lovade leveransdatum hålls, för kundordrar och inköpsordrar var för sig.

**Kundordrar:**

- Ordern räknas när den är **Levererad** eller **Fakturerad**.
- Utlovat datum är orderns **Leveransdatum**, dagen kunden får varan. Det gäller även för kunder med [transportdagar](/hjalp/forsaljning#leveransdagar).
- Faktiskt datum är det **sista leveranstillfällets** datum.
- Leverans samma dag som utlovat räknas **i tid**.

**Inköpsordrar:**

- Ordern räknas när den är **Mottagen** eller **Stängd** och har minst en inleverans.
- Faktiskt datum är den sista inleveransens datum. Det gäller även inleveranser av lego- och tjänsterader, som inte ger någon lagerrörelse.
- Ångrade inleveranser räknas inte.

Delvis levererade ordrar syns inte förrän de är färdiglevererade. Rapporten mäter hela ordern mot dess sista leverans.

> **Exempel:** KO-5012 lovades till 10 mars. Halva ordern levererades 8 mars och resten 12 mars. Ordern kommer med i rapporten först när allt är levererat, och mäts då mot 12 mars: två dagar efter utlovat datum.

### Marginaler för sena och tidiga leveranser

Utan inställningar är en leverans sen redan dagen efter utlovat datum, och en tidig leverans räknas som i tid.

Under [System → Inställningar → Leveransprecision](/hjalp/system#leveransprecision) kan du ge kundordrar och inköpsordrar var sin marginal:

- **Sen efter** — leveransen är sen först när den kommer mer än så många dagar efter datumet.
- **För tidig före** — leveransen är för tidig när den kommer mer än så många dagar före datumet.

Raden under varje tabell visar vilka marginaler som gäller. Är marginalen för tidiga leveranser påslagen får tabellen kolumnen **För tidiga** (under **Motpart**: **Tidiga**), och den finns även i exportfilen.

### Precision och försening

- **Precision** = andelen ordrar i tid av de mätbara. En för tidig leverans sänker alltså precisionen precis som en sen.
- **Snitt försening** räknas bara över de försenade ordrarna, i dagar efter utlovat datum (inte efter marginalen).
- **Ej mätbara** redovisas separat: ordrar utan förväntat leveransdatum, och äldre kundordrar som levererades innan leveranstillfällen infördes (de saknar leveransdatum i systemet).

> **Exempel:** Inköpsordrarna har **Sen efter** 2 och **För tidig före** 3. Av 20 mottagna ordrar kom 16 inom marginalerna, 3 kom 5 dagar efter utlovat datum och 1 kom 4 dagar före. **Precision** blir 16 av 20 = 80 %. **Snitt försening** blir 5 dagar, räknat från utlovat datum och inte från marginalen.

### Gruppera per motpart

Urvalet **Gruppera** väljer mellan **Månad** (som ovan) och **Motpart**. Med **Motpart** visas en rad per kund (under **Kundordrar**) respektive leverantör (under **Inköpsordrar**).

Leveranskolumnerna är **Order**, **I tid**, **Sena**, **Precision** och **Snittförsening**, med samma marginaler som månadsvyn. Därefter kommer kvalitetskolumnerna ur [avvikelserna](/hjalp/kvalitet):

- **Avvikelser** — antal ärenden av motsvarande typ med rapporteringsdatum i perioden: kundreklamationer för kunder och leverantörsavvikelser för leverantörer. Makulerade räknas inte.
- **Order med avvikelse** och **Andel felfria** — av motpartens mätta ordrar, hur många som har ett kopplat ärende och andelen som saknar ett.
- **Reklamerat antal** — summan av ärendenas antal. Har ärendena olika enheter går de inte att summera: kolumnen visar **—**, och klickar du på den ser du antalet per artikel.
- **Avvikelsekostnad** — ärendenas nettokostnad (bara för den som får se priser).

**Exportera** följer valet.

> **Exempel:** Under **Inköpsordrar** har Exempel Stålhandel AB 10 mätta ordrar, varav 9 i tid. Två av ordrarna har en kopplad leverantörsavvikelse för repad plåt. Raden visar **Precision** 90 %, **Order med avvikelse** 2 och **Andel felfria** 80 %: leveranserna kommer i tid, men kvaliteten behöver följas upp.

## Försäljningsstatistik

**Försäljning → Försäljningsstatistik** summerar fakturerad nettoomsättning ur kundfakturorna.

- Fakturor med status **Utfärdad** eller **Betald** räknas. Utkast och makulerade räknas inte.
- Kreditfakturor dras av.
- [Räntefakturor](/hjalp/forsaljning#rantefakturering) (dröjsmålsränta och förseningsersättning) och kreditfakturor på dem räknas inte. De är ingen försäljning.

Gruppera per **Månad** (fakturadatum), **Kund** eller **Artikel**. Grupperingen per artikel visar även fakturerat antal, och fritextrader utan artikel samlas under **(Fritextrader)**.

> **Exempel:** I mars fakturerades Storkök Norr 120 000 kr. En diskbänk kom tillbaka och krediterades med 12 000 kr, och en räntefaktura på 350 kr skickades för en sen betalning. Rapporten visar 108 000 kr för Storkök Norr i mars. Räntefakturan räknas inte.

## Inköpsstatistik

**Inköp → Inköpsstatistik** summerar leverantörsfakturorna med status **Attesterad** eller **Betald**.

- Per **Månad** och **Leverantör** summeras fakturornas **nettobelopp från huvudet**. Det är fakturans facit.
- Per **Artikel** summeras i stället radbeloppen. Rader utan artikel samlas under **(Rader utan artikel)**.

Huvudbeloppet matas in från pappersfakturan, så artikeluppdelningens summa kan avvika från huvudtotalerna. Sidan påpekar det i grupperingen per artikel.

> **Exempel:** En faktura från Exempel Stålhandel AB har nettobeloppet 24 800 kr i huvudet, men raderna summerar till 24 750 kr. Per **Leverantör** räknas 24 800 kr och per **Artikel** 24 750 kr.

## Kassationsstatistik

**Tillverkning → Kassation** summerar kassationerna från tillverkningens avrapporteringar.

- Gruppera per **Månad**, **Artikel** (tillverkningsorderns artikel), **Resurs** eller **Orsak**.
- Kolumnerna visar **Antal kasserade** och **Antal rapporter**.

Orsaken är den som valts ur [Kvalitetsorsaker](/hjalp/kvalitet#kvalitetsorsaker) vid avrapporteringen, så gruppen följer orsakens namn.

Äldre kassationer som rapporterades med fritext grupperas på exakt text och märks **(fritext)**. "Materialfel (fritext)" och "materialfel (fritext)" blir alltså två rader. Installationer utan kassationsorsaker fortsätter med fritext.

> **Exempel:** Grupperat per **Orsak** visar kvartalet raden *Repad plåt* med 14 i **Antal kasserade** och 5 i **Antal rapporter**. Det har alltså kasserats 14 detaljer vid 5 avrapporteringar. Byter du till **Resurs** ser du vid vilken maskin kassationerna rapporterades.

## Kalkylutfall

**Tillverkning → Kalkylutfall** ställer kalkylen mot utfallet per tillverkningsorder. Du väljer mellan två vyer med **Vy**:

- **Mot förkalkyl** (förval) — orderns efterkalkyl mot artikelns förkalkyl, per styck.
- **Avvikelseanalys** — orderns avvikelse mot kalkylerat, uppdelad på pris, mängd och tid.

Intervallet filtrerar på efterkalkylens datum. Valen ligger i adressen (`?view=&groupBy=&from=&to=`), så vyn går att spara som bokmärke. Varje vy har egen **Exportera** med samma val.

### Mot förkalkyl

Varje order med en sparad [efterkalkyl](/hjalp/tillverkning#efterkalkyl) jämförs med sin senaste efterkalkyl.

En förkalkyl sparas däremot på artikeln, inte på ordern (se [Artiklar](/hjalp/artiklar#kalkyl)). Ordern jämförs därför med artikelns **senaste förkalkyl som sparades före efterkalkylen**, alltså den kalkyl som gällde när ordern efterkalkylerades. Det betyder:

- En förkalkyl som sparas senare ändrar inte utfallet för en order som redan är efterkalkylerad.
- Två ordrar på samma artikel kan jämföras mot olika förkalkyler.
- Tas den förkalkyl bort som en order jämfördes mot, jämförs ordern i stället med närmast tidigare förkalkyl.

Tillverkningskostnaden (TVK) jämförs **per styck**, utan TO-påslag, som ligger utanför tillverkningskostnaden. **Avvikelse %** är efterkalkylens styck-TVK mot förkalkylens, och rapportens nyckeltal är snittavvikelsen.

Kolumnerna är **Förkalkyl TVK/st**, **Kalkylerat TVK/st**, **Efterkalkyl TVK/st**, **Avvikelse/st** och **Avvikelse %**.

- **Kalkylerat TVK/st** är orderns egen kalkyl (se [Avvikelseanalys](/hjalp/tillverkning#avvikelseanalys)) per inlevererat antal. Den binder ihop vyerna: Förkalkyl → Kalkylerat → Efterkalkyl. Kolumnen är **—** på en order som inte är klar eller vars efterkalkyl sparades före avvikelseanalysen.
- **Nämnaren.** När efterkalkylens analys är slutlig räknas kostnad per styck på **inlevererat antal**, inte på orderns antal. Under **Antal** står då *inlev.* med det antalet. Är ordern **Ej klar**, eller saknar efterkalkylen analys, räknas styck-TVK på orderns antal som förut.

> **Exempel:** TO-1042 gällde 10 diskbänkar 3004 men stängdes på 8. Förkalkylen säger 2 000 kr/st i TVK. Efterkalkylens TVK blev 17 600 kr, och eftersom analysen är slutlig delas den med de 8 inlevererade: 2 200 kr/st. **Avvikelse/st** blir 200 kr och **Avvikelse %** 10 %, och under **Antal** står *inlev.* 8.

Märkningarna på raderna:

- **Ej klar** märker en order som inte är avslutad (Frisläppt eller Pågår). Dess efterkalkyl är preliminär, så avvikelsen visar pågående arbete och inte ett utfall.
- **konfiguration** märker en [beställningsvara](/hjalp/tillverkning#tillverkningsorder-for-bestallningsvara). Den jämförs mot konfigurationens kostnad från kundorderraden, inte mot mallartikelns förkalkyl. Den kostnaden är räknad i flera nivåer, så samma förbehåll som för flernivå gäller.
- **flernivå** märker en förkalkyl som gjordes med **Räkna om underliggande nivåer**. Den räknar halvfabrikaten till deras egen tillverkningskostnad, medan efterkalkylen tar det pris de levererades in till. En stor avvikelse där kan alltså bero på metoden snarare än på tillverkningen.

Under tabellen redovisas ordrar som **ej jämförbara**:

- **utan jämförbar förkalkyl** — artikeln hade ingen sparad förkalkyl när efterkalkylen sparades, eller konfigurationens kostnad går inte att räkna fram.
- **med ogiltigt antal** — förkalkylen eller efterkalkylen har antalet 0.
- **utan inlevererat antal** — efterkalkylens analys är slutlig men inget levererades (ordern stängdes på 0 eller makulerades), så det finns ingen enhet att dela kostnaden på.

En förkalkyl utan efterkalkylerad order räknas inte någonstans. Den hör till artikeln och gör ingen order ojämförbar.

TO-numret länkar till orderkortet.

### Avvikelseanalys

**Avvikelseanalys** summerar orderns [avvikelse mot kalkylerat](/hjalp/tillverkning#avvikelseanalys) över alla ordrar vars senaste efterkalkyl ligger i intervallet. Välj **Gruppera** per **Order**, **Artikel** eller **Resurs**.

Plus betyder dyrare än kalkylerat och minus billigare. Beloppen är röda respektive gröna, men tecknet står alltid i talet.

Fyra rutor överst gäller alla analyserade ordrar, oavsett gruppering:

- **Total avvikelse**, med procent mot kalkylerat
- **Pris**
- **Mängd**, med *varav kassation*
- **Tid**.

Pris + Mängd + Tid + Påslag är exakt Total avvikelse. **Påslag** (som följer av material och lego) står som en rad under rutorna när det inte är noll.

*Varav kassation* ingår i Mängd och läggs inte till en gång till. Den kan vara större än Mängd när resten av mängden ligger under plan.

> **Exempel:** **Total avvikelse** är +3 000 kr: **Pris** +1 200 kr, **Mängd** +800 kr och **Tid** +1 000 kr, och påslaget är 0. Under Mängd står *varav kassation* 1 100 kr. Kassationen kostade alltså mer än hela mängdavvikelsen, eftersom resten av materialet gick åt för 300 kr mindre än planerat.

#### Gruppera per order eller artikel

**Order** och **Artikel** visar **Inlevererat**, **Kalkylerat**, **Utfall**, **Avvikelse**, **Avvikelse %**, **Pris**, **Mängd** (med *varav kassation* under beloppet), **Ställ**, **Stycke**, **Ej uppdelad** och **Påslag**.

- Per artikel finns dessutom **Antal TO**, och Inlevererat är summan över ordrarna.
- **Timpris** visas bara när något skiljer sig. Den är skillnaden mellan timkostnaden de dagar tiden arbetades och timkostnaden när ordern skapades.
- **Ställ** och **Stycke** visas bara när någon rad har tid som registrerats uppdelad. Annars visas **Ej uppdelad**, där hela tidsavvikelsen ligger.
- Raden **Totalt** summerar tabellen.

> **Exempel:** Kantpressens timkostnad var 600 kr när TO-1042 skapades och höjdes till 650 kr innan bockningen gjordes. Bockningen tog precis de planerade 10 timmarna, men raden visar ändå **Timpris** +500 kr: 10 timmar × 50 kr.

#### Gruppera per resurs

**Resurs** visar bara operationerna, eftersom material och påslag inte hör till någon resurs. Varje resurs får en rad per slag, **Tid** eller **Lego**. En resurs som byter slag mellan två ordrar får alltså två rader.

En tidsresurs visar **Planerad ställ (h)**, **Planerad stycke (h)**, **Ej uppdelad (h)**, **Rapporterat (h)** och **Tidsavvikelse (kr)**.

- Verklig ställ- och stycktid visas när tiden är registrerad som **Ställ** och **Produktion** (se [Tidrapporter](/hjalp/tillverkning#tidrapporter)). Annars står de som **—**.
- En operation där bara en del av tiden har typ räknas med alla sina timmar under **Ej uppdelad (h)**, eftersom hela dess tidsavvikelse ligger under Ej uppdelad. Timmarna och kronorna går då att stämma av mot varandra.
- **Tidsavvikelse (kr)** är Timpris, Ställ, Stycke och Ej uppdelad tillsammans.

En legoresurs visar **Kalkylerat**, **Utfall**, **Pris** och **Mängd**, med kalkylerat och mottaget antal under beloppen.

Har en operation bytt resurs efter att tid rapporterats hamnar timmarna och deras kostnad på resursen de gjordes på. Den planerade tiden står på den resurs operationen har nu, så den gamla resursens tid syns som avvikelse där (skillnaden i timkostnad som Timpris).
#### Räknarna under tabellen

Under tabellen står räknarna **N analyserade ordrar**, **N preliminära (Ej klar)** och **N utan analys**. De två sista ingår inte i summorna:

- En preliminär order är inte färdig.
- En efterkalkyl som sparades före avvikelseanalysen har ingen bas att räknas mot. Efterkalkylera ordern och spara igen för att få den.

En order räknas i den månad då dess *senaste* efterkalkyl sparades, och aldrig i två perioder.

Rapporten har ingen PDF, eftersom tabellen är för bred för A4. Exportfilen innehåller alla kolumner, med *varav kassation* som egen kolumn.

## Marginal

**Artiklar & lager → Marginal** visar **täckningsbidraget** på fakturerad omsättning, grupperat per **Månad**, **Kund** eller **Artikel**.

Underlaget är fakturaraderna: utfärdade och betalda fakturor, utom räntefakturor. Nettoomsättningen stämmer därför med [Försäljningsstatistiken](#forsaljningsstatistik). Kreditfakturor räknas med omvänt tecken.

Kolumnerna är **Nettoomsättning**, **Självkostnad**, **TB** (täckningsbidrag), **TG** (täckningsgrad i procent, mot den omsättning som har en kalkyl) och **Utan kalkyl**. Negativ täckningsgrad tonas rött.

Självkostnaden hämtas från artikelns **senaste sparade förkalkyl**, självkostnaden per styck. Två saker följer av det, och båda syns i rapporten:

- **Det är dagens kostnadsläge tillämpat på historisk omsättning.** Rapporten säger alltså inte vad marginalen *var* då fakturan skrevs, utan vad samma affär skulle ge med den kalkyl som gäller nu.
- **Rader vars artikel saknar förkalkyl kan inte mätas.** De räknas med i **Nettoomsättning** men inte i **Självkostnad** eller **TB**, och kolumnen **Utan kalkyl** visar hur många de är. En saknad kalkyl behandlas alltså aldrig som kostnad noll — det hade överdrivit marginalen. Saknar en grupp kalkyl helt visas **—** i stället för en siffra.

> **Exempel:** Storkök Norr har fakturerats 150 000 kr. Av det är 30 000 kr två rader med en artikel som saknar förkalkyl, och övriga rader har självkostnaden 90 000 kr. Rapporten visar **Nettoomsättning** 150 000 kr, **Självkostnad** 90 000 kr, **TB** 30 000 kr och **Utan kalkyl** 2. **TG** blir 25 %, räknat på de 120 000 kr som har en kalkyl.

Fakturarader utan artikel (fritextrader) hamnar under **Utan artikel** vid gruppering på artikel.

För en beställningsvara räknas TB mot konfigurationens förkalkyl från kundorderraden, inte mot mallartikelns egen kalkyl. Går konfigurationens kostnad inte att räkna fram hamnar raden under **Utan kalkyl**.

Rapporten kan exporteras (**Exportera**), och totalraden ingår i filen.

## Produkter i arbete

**Artiklar & lager → Produkter i arbete** visar värdet av de tillverkningsordrar (TO) som är öppna ett visst datum — det som bokslutet bokför som produkter i arbete (PIA). Pågående tillverkning bokförs i årsbokslutet av steget [Produkter i arbete](/hjalp/ekonomi#produkter-i-arbete-i-bokslutet). Rapporten kräver administratörsrollen.

1. Välj **Datum** (förval i dag) och **Underlag**.
2. Klicka **Visa**.
3. **Skriv ut** ger samma rapport som PDF.

Valen ligger i adressen (`?asOf=&basis=`), så vyn går att spara som bokmärke.

Varje rad är en TO med kolumnerna **TO** (länk till orderkortet), **Artikel**, **Inlevererat** (till exempel *0 av 10*), **Upparbetat**, **Avräknat** och **PIA**. Sist står en summarad.

- **Upparbetat** är det som lagts ner på ordern per datumet.
- **Avräknat** är det som ordern redan har tagit in i lager.
- **PIA** är skillnaden.

Kryssrutan **Visa kostnadsslag** lägger till **Material**, **Lön**, **Lego** och **Påslag** (Påslag bara med Tillverkningskostnad) före **Upparbetat**. Valet ligger i adressen som `?kostnadsslag=1`.

> **Exempel:** TO-1042 ska tillverka 10 diskbänkar. Per 31 december har ordern dragit material för 18 000 kr och fått lön för 12 000 kr, alltså **Upparbetat** 30 000 kr. 4 bänkar är inlevererade till lagerpriset 5 000 kr/st, så **Inlevererat** visar *4 av 10* och **Avräknat** 20 000 kr. **PIA** blir 10 000 kr.

### Vilka ordrar som räknas

En TO räknas om den är öppen per datumet och har upparbetat något eller tagit in något i lager.

En TO som var **klar** per datumet ingår inte. Dess skillnad är en avvikelse i resultatet, inte en tillgång. Klar betyder att

- ordern hade avslutats med **Slutför** (och det inte var ångrat då), eller
- allt orderantal var inlevererat per datumet.

Ångras en inleverans senare så att ordern öppnas igen, räknas den från dagen för ångrandet. En stängd TO som avslutades med ett mindre antal innan rapporteringsloggen fanns räknas aldrig.

**Makulerad TO.** En makulerad TO räknas som andra ordrar för datum före makuleringen. Från makuleringsdagen räknas den inte: uttag och inleveranser måste ha ångrats för att ordern ska kunna makuleras, och tid som rapporterats på den är en kostnad, inte en tillgång.

Kostnaderna räknas på olika dagar:

- **Material** per uttagsdatum.
- **Lön** på **arbetsdagen** tiden gäller (inte dagen den registrerades), till resursens timkostnad den dagen.
- **Lego** på inleveransen från legoleverantören.

> **Exempel:** Lisa svetsade på TO-1042 den 30 december men rapporterade tiden först den 2 januari. Tiden gäller den 30 december, så när du tar fram PIA per 31 december efter den 2 januari är lönen med i **Upparbetat**.

### Underlag och avräknat

| Underlag | Tar med |
|---|---|
| **Tillverkningskostnad** | material, lön och lego plus **Påslag** (material- och legopåslag, samma uppbyggnad som ett standardpris) |
| **Direkta kostnader** | bara material, lön och lego. Kolumnen **Påslag** (under **Visa kostnadsslag**) döljs. |

TO-påslaget (resursens omkostnad) ingår aldrig.

Med **Direkta kostnader** avräknas de inlevererade varorna ändå till lagerpriset. Sätt då standardpriserna på samma sätt, annars blir skillnaden mellan upparbetat och avräknat missvisande.

**Avräknat** är det pris varorna hade när de kom in i lager, så en senare ändring av standardpriset flyttar inte det som redan är avräknat. En inleverans som har ångrats räknas bara för datum före ångrandet.

**PIA blir aldrig negativ per TO.** Överstiger avräknat upparbetat — oftast för att tid inte är rapporterad än — räknas PIA som 0. Raden märks ▼ och rapporten visar notisen *Avräknat överstiger upparbetat — PIA räknas som 0*.

**Inlevererat utan pris.** Saknar en inleverans pris vet rapporten inte vad som är avräknat. Raden visar **ovärderad** och ingår inte i summan, och notisen *N ordrar har inlevererat utan pris och räknas inte* visas. Pristexter från efterkalkylen (till exempel saknade priser) visas under notiserna.

### Ångrat och ändrat i efterhand

**Ångrad rapportering försvinner även bakåt.** Ångras en tidrapportering som gällde ett tidigare datum försvinner den också ur rapporten för det datumet, eftersom ångrad tid raderas. Uttag, inleveranser och legoinleveranser som ångrats räknas däremot kvar för datum före ångrandet.

**Timkostnad per dag.** Lönen räknas som i efterkalkylen: varje arbetsdags timmar till den timkostnad resursen tiden gjordes på hade den dagen (se [Resurser](/hjalp/tillverkning#resurser)). Därför:

- Byts en operations resurs senare står den tid som redan är rapporterad kvar på den gamla resursen, så bytet flyttar inte PIA per ett tidigare datum.
- En timkostnad som ändras efter datumet flyttar inte PIA per datumet, och ett bokfört bokslutssteg blir inte inaktuellt av den.
- Tid som rapporteras i efterhand för en dag före datumet ändrar däremot PIA.

> **Exempel:** Bokslutssteget för PIA per 31 december är bokfört. I februari höjs svetsens timkostnad. Det ändrar ingenting i PIA per 31 december, och bokslutssteget blir inte inaktuellt.

## Projektrapport

**Artiklar & lager → Projektrapport** visar **intäkter**, **kostnader** och **resultat** för ett projekt ur bokföringen. Rapporten kräver rättigheten **Rapporter**.

Urvalet:

- **Projekt** — öppna och stängda projekt.
- **Från** och **Till** vid behov. Lämnas de tomma gäller hela projektets bokföring. Texten under nyckeltalen visar då det första och sista bokförda datumet, eller *alla datum* om projektet inte har några bokförda rader än.

Filtren ligger i adressen, så vyn går att spara som bokmärke.

Under de tre nyckeltalen visas:

- projektet **per månad**, med **Intäkter**, **Kostnader** och **Resultat**
- projektet **per konto**
- **Kundordrar på projektet** — de kundordrar som har projektet i sitt huvud, med status och värde, klickbara till ordern. Offerter, förlorade offerter och makulerade order räknas inte.

Siffrorna är de bokförda verifikatrader som bär projektet. Hur projekt sätts på rader beskrivs under [Kostnadsställen och projekt](/hjalp/ekonomi#kostnadsstallen-och-projekt). **Exportera** ger samma rapport.

> **Exempel:** Projektet *P1 Storkök Norr, nytt diskrum* har bokförda intäkter på 400 000 kr och kostnader på 310 000 kr. Rapporten visar **Resultat** 90 000 kr, fördelat per månad och per konto. Under **Kundordrar på projektet** står KO-5012, som har projektet i huvudet.

## Lagervärde

Lagervärdesrapporten är [Lagervärdering](/hjalp/lager#lagervardering) under **Artiklar & lager**. Den visas bara för administratörer, som är de enda som kan öppna den.

## Exportera till Excel (CSV)

Alla registerlistor (artiklar, ordrar, fakturor, saldon m.fl.) har knappen **Exportera** i verktygsraden. Den exporterar **hela** listan med aktuella filter (sök, status osv.), oavsett sidindelning.

Även ekonomirapporterna (balans- och resultaträkning, huvudbok, verifikatlista), budgeten, avskrivningsplanen, löneunderlaget och rapporterna ovan har **Exportera**.

Knappen öppnar en liten meny med två format, **CSV** och **Excel**. Båda innehåller samma rader och kolumner.

- **Excel** ger en .xlsx-fil med fet, låst rubrikrad och kolumnbredder efter innehållet.
  - Tal och belopp är riktiga tal som går att summera.
  - Datum är riktiga datum, visade som åååå-mm-dd.
  - Text förblir text, till exempel artikelnummer med inledande nollor.
- **CSV** är gjord för svensk Excel: semikolon som avgränsare, decimalkomma och UTF-8 med BOM. Dubbelklicka bara på filen så hamnar kolumnerna rätt. Välj CSV när filen ska läsas av ett annat program, eller läsas in igen med **Importera CSV** på budgeten.

En export är begränsad till **10 000 rader** i båda formaten. Större uttag avvisas med ett felmeddelande. Avgränsa då med filter och exportera i delar.

> **Exempel:** Du söker på "bänk" i artikelregistret och får 240 träffar fördelade på flera sidor. **Exportera** → **Excel** ger alla 240 artiklarna, inte bara sidan du ser, och ett artikelnummer som 0042 står kvar som 0042 i filen.
