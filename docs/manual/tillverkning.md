# Tillverkning

Tillverkningsmodulen i gawd|ERP driver tillverkningsordrar (TO) genom flödet frisläppt → pågår → klar → stängd, med materialförbrukning, tidrapportering och efterkalkyl. En ny tillverkningsorder frisläpps när den skapas. Status planerad finns kvar för äldre ordrar.

## Översikt

Menyvalet **Tillverkning** öppnar modulens sida. Där ligger alla tillverkningsfunktioner grupperade i ett rutnät:

- **Ordrar** — **Tillverkningsordrar**, **Efterkalkylera flera** och **Kalkylutfall**.
- **Verkstad** — **Stämpelterminal**, **Rapportera**, **Pågående arbete**, **Tidrapporter** och **Rapporteringslogg**.
- **Planering** — **Tillverkningsförslag**, **Beläggning**, **Dagplan**, **Körplan** och **Scheman**.
- **Kvalitet** — **Avvikelser**, **Mätinstrument**, **Leveransprecision**, **Kassation** och **Kvalitetsorsaker** (se kapitlet [Kvalitet](/hjalp/kvalitet)).
- **Resurser** — **Resurser** och **Produktionsgrupper**.

Personal och lön finns under **Ekonomi & lön** (se kapitlet [Personal & lön](/hjalp/lon)). Nyckeltal för pågående tillverkning finns på **Översikt**, startsidan.

## Resurser

**Tillverkning → Resurser** är registret över maskiner och personalresurser som utför operationer. Varje resurs har:

- **nummer (3 siffror)**
- namn
- typ (Maskin/Personal)
- **timkostnad**
- **TO-påslag (%)**
- en produktionsgrupp.

### Ändra en resurs

De fält som ändras oftast går att ändra direkt i listan:

1. Tryck **Ändra** längst till höger på raden. **Produktionsgrupp**, **Veckoschema** (med kapacitetsfaktorn under, efter ×), **Timkostnad** och **TO-påslag** blir inmatningsfält.
2. **Spara** (eller Enter) skriver ändringarna. **Avbryt** (eller Esc) lämnar raden som den var.

Bara en rad kan redigeras åt gången. Övriga fält — nummer, namn, typ, status och förvalsfälten — ändrar du i hela formuläret, som öppnas när du trycker på resursens namn.

### Resursens nummer

Under fältet **Nummer (3 siffror)** visas en lista över redan upptagna nummer med resursens namn. Maskiner, personal och legoresurser delar samma nummerserie, så listan visar alla tre sorterna oavsett vilket register du står i.

- Skriver du ett upptaget nummer byts listan mot en varning, t.ex. "Numret 101 används redan av Svarv (Maskin)".
- Knappen **Skapa resurs** (**Spara resurs** när du redigerar) går då inte att klicka förrän du väljer ett annat nummer.
- När du redigerar en befintlig resurs räknas dess eget nummer inte som upptaget.

> **Exempel:** Du lägger upp en ny kantpress och skriver 210 i **Nummer (3 siffror)**. Laserskärningen har redan 210, så fältet visar "Numret 210 används redan av Laserskärning (Maskin)". Du väljer 220 i stället, och **Skapa resurs** går att klicka igen.

### Timkostnad och TO-påslag

Timkostnaden ger den direkta lönekostnaden i för- och efterkalkylen. **TO-påslaget** (tillverkningsomkostnad) räknas på den lönekostnaden.

gawd sparar timkostnadens historik vid varje ändring, oavsett om den görs i listan, i formuläret eller med [resursimporten](#importera-resurser):

- Efterkalkylen och [Produkter i arbete](/hjalp/rapporter#produkter-i-arbete) räknar varje dags rapporterade tid till den timkostnad som gällde den dagen.
- En ändring gäller hela dagen den görs. En ändrad timkostnad gäller från ändringsdagen, och dagarna före behåller den gamla.
- Tid som rapporteras för en dag innan historiken började räknas till den timkostnad resursen hade då.
- Rättar du ett felaktigt värde samma dag ersätter rättelsen det för hela dagens tid. En rättelse en senare dag gäller bara från den dagen.

Historiken går inte att rätta i efterhand, så kontrollera timkostnaden när resursen läggs upp.

> **Exempel:** Svetsen har timkostnaden 600 kr. Den 1 dec höjs den till 650 kr. Tid som Lisa rapporterade på TO-1042 den 30 nov räknas till 600 kr i efterkalkylen, och tiden från den 1 dec till 650 kr.

TO-påslaget har ingen historik: dagens procent gäller. Det ingår inte i kalkylens tillverkningskostnad (TVK) eller självkostnad (SVK). Det läggs till sist, direkt på försäljningspriset efter det generella påslaget.

TO-påslaget är det enda påslaget som sätts per resurs. Övriga påslag (MO, LO, Affo, generellt påslag och materialpåslag) gäller hela systemet och ligger under **System → Kalkyler**, se [System & inställningar](/hjalp/system#kalkyler).

> **Exempel:** Kantpressen har **TO-påslag (%)** 20. En diskbänk har 500 kr lönekostnad på kantpressen. Då läggs 100 kr på försäljningspriset efter det generella påslaget, men TVK och SVK är desamma som utan påslaget.

### Kapacitet

För [beläggningen](#belaggning) och [Leveranstidskontrollen](/hjalp/forsaljning#leveranstidskontroll) har resursen en kapacitet. Den anges på ett av två sätt:

- **Veckoschema (kapacitet)** — ett veckoschema ur schemaregistret som anger resursens tillgängliga tid.
- **Kapacitet per dag (tt:mm)** — enklare: så lång tid måndag–fredag, t.ex. 7:30. En röd dag i helgdagskalendern är ledig, och en halvdag följer helgdagens dagschema.

Har resursen båda gäller veckoschemat. **Kapacitetsfaktor** multiplicerar tiden: 2 = två likadana maskiner eller två personer, 0,5 = halvtid.

Utan veckoschema och timmar per dag visar beläggningen ingen kapacitet för resursen, bara dess last. I resurslistan heter kolumnen **Kapacitet** och visar veckoschemat eller t.ex. *7,5 h/dag*.

> **Exempel:** Två svetsare arbetar 7:30 om dagen vid svetsen. Du skriver 7:30 i **Kapacitet per dag (tt:mm)** och 2 i **Kapacitetsfaktor**. Beläggningen räknar då med 15 timmar per vardag och ingen tid på en röd dag.

### Förvalsfält

Resursen kan också bära sex förvalsfält som ännu bara sparas — beredningen läser dem inte än: **Förvald ställtid (min)**, **Förvald operationsbenämning**, **Kalkylpris 1**, **Kalkylpris 2**, **Gäller ställ** och **Gäller styck**.

### Operationer i beredningen

Vill du se var en resurs används väljer du **Operationer i beredningen** i radens meny (**⋯**) i **Resurser** eller **Legoresurser**. Listan visar alla operationer i artiklarnas [beredning](/hjalp/artiklar#beredning) som ligger på resursen, sorterade på artikel och operation. Den visar också operationerna där resursen är en [alternativ resurs](/hjalp/artiklar#alternativa-resurser).

Varje rad visar:

- **Artikel**, med benämningen under och **Inaktiv** för en inaktiv artikel.
- **Op** och **Beskrivning**.
- **Roll**: **Ordinarie** eller **Alternativ 1**–**5**. För ett alternativ står operationens ordinarie resurs under.
- **Ställtid** och **Tid/enhet**: de tider resursen kör operationen med. Ett alternativ utan egna tider kör med den ordinarie resursens tider, och då står *som ordinarie* under värdet. **Tid/enhet** visas i operationens egen tidsenhet (min, sek eller st/h), med **Cykeltid** under när den är ifylld.
- **Öppna TO**: hur många operationer på frisläppta eller pågående tillverkningsordrar, gjorda från beredningens operation, som ligger på resursen och inte är klara.

En operation märkt **Kalkyl** räknas bara i förkalkylen. För en legoresurs visar listan i stället **Leverantör**, **Ställpris** (med transportkostnaden under) och **Styckpris**.

Sök på artikelnummer, benämning eller operationens beskrivning. Filtrera med **Ordinarie och alternativ** och **Bara aktiva artiklar**. **Exportera** ger listan som CSV eller Excel, med tiderna i minuter. Klicka på en rad för att öppna artikeln på fliken **Beredning**, där operationen ändras.

> **Exempel:** Kantpressen ska bytas ut. Du väljer **Operationer i beredningen** på dess rad och ser att den används i 14 operationer, varav tre som **Alternativ 1**. På raden för diskbänken 3004 står 2 i **Öppna TO**: två tillverkningsordrar har den operationen kvar att göra på kantpressen.

#### Byt resurs

Ska operationer flyttas till en annan resurs, till exempel när en maskin byts ut, gör du så här:

1. Markera raderna med kryssrutorna. Kryssrutan i rubriken markerar raderna som listan visar. Har listan fler operationer än den visar finns också **Välj alla** bredvid knappen. Den markerar alla operationer som sökningen och filtren ger, högst 1 000 åt gången.
2. Välj **Byt resurs…**.
3. Välj **Ny resurs** och klicka **Byt resurs**.

Knappen finns för den som får ändra beredningen, alltså behörigheten Artiklar eller Tillverkning.

Så fungerar bytet:

- Där resursen är **Ordinarie** får operationen den nya resursen. Där den är **Alternativ** tar den nya resursen alternativets plats, med samma nummer och samma egna tider. Operationens tider står kvar.
- En maskin eller personal byts mot en annan aktiv maskin eller personal, och en legoresurs mot en annan aktiv legoresurs. Ska en egen operation bli legoarbete, eller tvärtom, ändrar du operationen på artikelkortet.
- För en legooperation byts leverantören till den nya legoresursens leverantör om operationen hade samma leverantör som den gamla legoresursen. En leverantör som valts för just operationen står kvar. **Ställpris**, **Transportkostnad** och **Styckpris** ändras inte — se över dem efter bytet.
- Finns den nya resursen redan på operationen, som ordinarie eller alternativ, går operationen inte att byta här. Dialogen listar sådana operationer med orsaken, och **Byt de övriga** flyttar resten. De som inte byttes står kvar markerade — ändra dem på artikelkortet.

Bytet gäller beredningen. Ska arbetet som redan väntar på resursen också flyttas, slå på **Byt också på öppna tillverkningsordrar**. Valet finns bara med behörigheten Tillverkning, och bara när någon av de valda operationerna har en siffra i **Öppna TO**.

- Varje sådan operation på de frisläppta och pågående ordrarna byts precis som med **Ändra** på TO-kortet: ordern planeras om och bytet hamnar i orderns historik.
- Finns den gamla resursen bland operationens alternativ på ordern tar den nya resursen dess plats där, så alternativen står kvar.
- En operation som någon är instämplad på, eller en legooperation med inköpsorder, byts inte. Meddelandet efter bytet listar dem med orsaken.

Är **Byt också på öppna tillverkningsordrar** av behåller ordrarna sina resurser.

Bytet syns i **System → Händelselogg** som *Byt resurs i beredningen* på resursen, med de operationer som flyttades.

> **Exempel:** Den gamla kantpressen ersätts av den nya kantpressen 220. Du markerar alla 14 operationer, väljer 220 som **Ny resurs** och slår på **Byt också på öppna tillverkningsordrar**. Beredningen pekar nu på 220, och TO-1042 planeras om på den nya pressen. En operation som Johan är instämplad på står kvar på den gamla pressen och listas i meddelandet efter bytet.

## Legoresurser

**Tillverkning → Legoresurser** är registret över externa leverantörer som utför operationer — legoarbete som ytbehandling, härdning eller lackering. En legoresurs läggs till som operation i [beredningen](/hjalp/artiklar#beredning) precis som en vanlig resurs, men operationen köps i stället för att utföras i egen verkstad.

Varje legoresurs har:

- **Nummer (3 siffror)** — samma nummerserie som vanliga resurser. Fältet visar samma lista över upptagna nummer och samma varning vid krock som i [Resurser](#resurser).
- **Namn**.
- **Standardleverantör** — förifylls som operationens leverantör när resursen väljs i beredningen, och kan ändras per operation.
- **Aktiv**.
- Tre ledtidsfält som sätts en gång och används i planeringsunderlaget: **Ledtid (dagar)**, **Kötid (dagar)** och **Ledtid beställning (dagar)**.

Legoresurser har ingen produktionsgrupp, timkostnad eller veckoschema. De prissätts per operation med **Ställpris**, **Styckpris** och **Transportkostnad**, och deras kapacitet planeras inte i [beläggningen](#belaggning).

### Så hänger legoflödet ihop

- **Beredningen**: operationen får leverantör, ställ-/styckpris, transportkostnad, nettoviktsbock och ritningsval — se [Lego-operationer](/hjalp/artiklar#lego-operationer).
- **Frisläpp**: legofälten fryses på tillverkningsorderns operation, precis som tider och kommentarer.
- **Inköpsförslag** föreslår en inköpsorder för varje ofärdig lego-operation på frisläppta tillverkningsordrar och ordrar som Pågår — se [Lego-rader](/hjalp/inkop#lego-rader).
- **TO-kortet**: samma inköpsorder kan skapas direkt från operationsraden, se [Legoinköp på TO-kortet](#legoinkop-pa-to-kortet).
- **Avsändningen** av gods till leverantören rapporteras i rutinen **Inköp → Avsändning lego**. Den ger **Skickat** på inköpsorderraden och ett pallkort till leverantören, men påverkar inte lagret eller tillverkningsordern — se [Avsändning lego](/hjalp/inkop#avsandning-lego).
- **Inleveransen** av lego-inköpsordern avrapporterar operationen automatiskt, se [Inleverans](/hjalp/inkop#inleverans). Är lego-operationen inte sist bokförs inget lagersaldo. Är den orderns sista operation läggs det mottagna antalet in i lager som färdiga varor, se [Inleverans från sista operationen](#inleverans-fran-sista-operationen).
- **Stämpelterminalen** visar aldrig lego-operationer. **Slutför** på operationsraden i TO-kortets kort **Rapportera** finns kvar som manuell väg.
- **Förkalkylen** räknar in ställpris, transportkostnad och styckpris som legokostnad med LO-påslag. Efterkalkylen tar den verkliga inlevererade kostnaden från inköpsordern när en sådan finns.

> **Exempel:** Diskbänken 3004 elpoleras hos en underleverantör som sista steg efter svetsen. När TO-1042 är frisläppt föreslår Inköpsförslag en inköpsorder för elpoleringen. Bänkarna skickas iväg med **Inköp → Avsändning lego**, och när IO-1024 tas emot i inleveransen avrapporteras elpoleringen på TO-1042 av sig själv. Eftersom det är orderns sista operation läggs bänkarna samtidigt in i lager.

## Produktionsgrupper

**Tillverkning → Produktionsgrupper** grupperar resurser och personal för planering och tidrapportering. Skapa en grupp med kod och namn, och bocka i vilka resurser som ingår.

## Importera resurser

Resurserna är tre filtyper: **Produktionsgrupper**, **Resurser** och **Legoresurser**. De läses in under **System → Importera och exportera**, se [Importera och exportera](/hjalp/importera). Knappen **Importera** i resursregistret öppnar samma sida. Mallarnas kolumner förklaras i [Importmallar](/hjalp/importmallar#resurser) (legoresurser: [Legoresurser](/hjalp/importmallar#legoresurser), produktionsgrupper: [Produktionsgrupper](/hjalp/importmallar#produktionsgrupper)).

**Begreppen skiljer sig mellan exportfilerna och gawd:**

| I exportfilen | I gawd |
|---|---|
| **Produktionsgrupp** | en **resurs** (tresiffrigt nummer — en maskin eller en personalresurs) |
| **Avdelning** | en **produktionsgrupp** |

Håll isär de två när du läser rubrikerna nedan. En kolumn som heter "Prod.grupp" mappas alltså mot gawds fält **Nummer**, inte mot produktionsgrupp.

Exporten **"Produktionsgruppslista"** består av tre filer:

- **Lista** och **Kostnader** känns igen som **Resurser**. De skapar och uppdaterar maskiner och personal, och de produktionsgrupper som saknas.
- **Lego** känns igen som **Legoresurser**. Leverantörerna måste finnas, eller finnas med i en leverantörsfil i samma import (se [Importera leverantörer](/hjalp/inkop#importera-leverantorer)).

Nya produktionsgrupper får namn ur Kostnader-filens kolumn "Benämning". Ska grupper som redan finns få nya namn, läs in Kostnader-filen en gång till när importen är klar, och välj **Produktionsgrupper** i listan över vad filen innehåller.

### Produktionsgrupper ur filen

Läser exportens **Kostnader**-fil. Kolumner som känns igen automatiskt: "Avdelning" → Kod, "Benämning" → Namn.

- Filen har en rad per resurs, så samma avdelning förekommer normalt flera gånger. Bara den första raden för en given avdelning importeras. Övriga listas som överhoppade med texten "Avdelningen förekommer flera gånger i filen".
- Saknas Benämning (kolumnen omappad eller cellen tom) används koden som namn.
- Finns koden redan i produktionsgruppregistret uppdateras den (eller hoppas över med **Hoppa över rader som redan finns**).

> **Exempel:** Kostnader-filen har tre rader med avdelningen PLÅT, en för laserskärningen, en för kantpressen och en för stansen. Produktionsgruppen PLÅT skapas från den första raden, och de två andra listas som överhoppade med texten "Avdelningen förekommer flera gånger i filen".

### Resursfilen

Läser exportens **Kostnader**- och **Lista**-fil. Kolumner som känns igen automatiskt:

- "Prod.grupp" → **Nummer** — tre siffror. Ett nummer med en eller två siffror fylls ut med nollor (7 blir 007), eftersom Excel gör om 007 till talet 7 i en kolumn som inte är textformaterad.
- "Namn" → **Namn**.
- "Typ" → **Typ**: "Maskin" ger maskin, "Manuellt arbete" ger personal. Ett okänt värde ger maskin och en varning på raden. Ett värde som innehåller "lego" hoppas över med en hänvisning till **Legoresurser**.
- "Avdelning" → **produktionsgrupp**. Finns produktionsgruppen inte skapas den automatiskt — med namn från "Benämning" när den kolumnen är mappad, annars koden.
- "Aktuell, STD" → **Timkostnad**.
- "Aktuell, K.pris 1" → **Kalkylpris 1** och "Aktuell, K.pris 2" → **Kalkylpris 2**.
- "Förv. ställ" / "Förv. styck" → **Gäller ställ** / **Gäller styck**.
- "Förvald ställtid" → **Förvald ställtid**.
- "Op. benämning" → **Förvald operationsbenämning**.
- Kostnader-filens andra "Namn"-kolumn → **Kostnadsrad**. Den heter **"Namn (2)"** under **Ändra kolumner**, eftersom filen har två kolumner med samma rubrik.

Om **Kostnadsrad**: bara den rad per resurs vars Kostnadsrad börjar med **Ordinarie** importeras (även t.ex. "Ordinarie 1000"). Rader märkta **Undantag 1**/**Undantag 2** hoppas över. Saknar en resurs helt en Ordinarie-rad används dess första kostnadsrad, med en varning på raden.

Kolumner som medvetet lämnas omappade: Lagerställe, Planerare namn, Kategori, Ta med delrapporterade i Körklara, Tidshorisont, Förvald fördelningstid, Med i LTK, Mtrl i std.enhet, Auto rapp. antal, Und. autom. rapp. mtrl, samtliga Kommande-kolumner, Effekt och Öv. utsläpp.

- Ett nummer som redan används av en legoresurs stoppar raden som ett radfel.
- Tomma celler skriver aldrig över befintliga värden vid uppdatering. En ny resurs måste ha ett namn.

> **Exempel:** En rad i Lista-filen har Prod.grupp 7, Namn Laserskärning, Typ Maskin och Avdelning PLÅT. gawd lägger upp resursen 007 Laserskärning som maskin i produktionsgruppen PLÅT, och skapar gruppen om den saknas. En rad med Typ "Lego, ytbehandling" hoppas över med en hänvisning till **Legoresurser**.

### Legoresursfilen

Läser exportens **Lego**-fil. Kolumner som känns igen automatiskt:

- "Prod.grupp" → **Nummer** — tre siffror. En eller två siffror fylls ut med nollor som i resursfilen.
- "Namn" → **Namn**.
- "Leverantör" → **Leverantörsnummer**.
- "Ledtid" → **Ledtid (dagar)**, "Kötid" → **Kötid (dagar)** och "Ledtid beställning" → **Ledtid beställning (dagar)**.

Leverantörens namn-/kontaktkolumner ("Namn (2)"/"Namn (3)") samt "Skapa inte fakturaunderlag" och "Skapa I-order" saknar motsvarighet och lämnas omappade.

- Leverantören måste finnas i registret, eller finnas med i en leverantörsfil i samma import. Annars blir raden ett fel.
- Ett nummer som redan används av en maskin- eller personalresurs stoppar raden som ett radfel.

### Regler att känna till

- **Allt eller inget.** Har en rad fel läses ingenting ur filen in. Varningar stoppar aldrig importen.
- **Ingen nummerserie för resurser.** Numret kommer från filen. Importen räknar inte upp någon nummerserie, till skillnad från kund-/leverantörsimporten.
- **Ordningen** är produktionsgrupper → resurser → legoresurser, hur filerna än släpps.

## Tillverkningsorder

**Tillverkning → Ordrar** listar alla TO med sökning och statusfilter. Du kan välja flera statusar samtidigt.

- Klara, stängda och makulerade ordrar visas bara med **Visa avslutade**, se [Lista och kort](/hjalp/komma-igang#lista-och-kort).
- **Sen** i statusfiltret visar frisläppta och pågående ordrar som produktionsplaneringen markerar **Sen** — samma urval som aviseringen [Sena tillverkningsordrar](/hjalp/aviseringar). **Sen** är ingen egen status utan räknas fram när listan visas.
- **Halvfabrikat sent** i filtret visar ordrar där ett halvfabrikat som ordern behöver blir klart för sent, se [Halvfabrikat sent](#halvfabrikat-sent).

### Läsläge

Den som bara har rättigheten **Tillverkningsorder (läsläge)** (verkstadsprofilen, se [Behörighetsgrupper](/hjalp/system#behorighetsgrupper)) ser tillverkningsorder i läsläge. Rättigheten **Tillverkning** ger fullt läge.

I läsläget:

- saknar listan **+ Ny tillverkningsorder**, **Exportera**, markering och åtgärdskolumn
- har kortet inga knappar, ingen redigering av **Antal** och **Planerat färdigdatum**, ingen kalkyl och ingen **Historik** (den är bara för administratörer)
- finns **Skriv ut TO** och pallkorten kvar
- visas legooperationernas priser som **–**: priser är kontorsdata, och den som saknar menyrättigheter ser dem inte.

### Kortets grupper

TO-kortet är uppdelat i grupper: **Ritningar**, **Material**, **Går till**, **Operationer**, **Rapporterad tid**, **Kassationer**, **Rapportera**, **Rapporteringar**, **Kalkyl**, **Historik** och **Avvikelser** — de som har något att visa för ordern och din behörighet. Varje grupp står i en egen ram, och kanten överst visar gruppens läge:

| Kanten | Betyder |
|---|---|
| Grön | Klart — allt material finns eller är förbrukat, alla operationer är klara. |
| Blå | På väg — material kommer i tid, eller några operationer är klara. |
| Gul | Något kommer sent, eller **Ny revision** på **Ritningar**. |
| Röd | Material saknas. |
| Grå | Gruppen har inget läge. |

Under statusraden och orderns anteckning står en rad med gruppernas namn i samma ordning som på kortet. Klicka på ett namn för att hoppa till gruppen. **Material** och **Operationer** har sin sammanfattning med i raden och en prick i gruppens färg:

| Sammanfattning | Färg |
|---|---|
| *3 av 3 saknas* | röd — så många rader har ett antal som ingenting täcker |
| *1 av 4 kommer sent* | gul — så många rader täcks av något som kommer efter att materialet behövs |
| *2 av 4 finns · 2 kommer* | blå — resten kommer i tid |
| *Allt material finns* eller *Allt material förbrukat* | grön |
| *1 av 4 klara* (operationer) | blå när någon operation är klar, grön när alla är det, utan färg innan dess |

Samma sammanfattning står i gruppens rubrik.

**Fylld färgruta eller bara en prick:** det som saknas eller kommer sent står i en fylld ruta, röd eller gul, och är det du behöver göra något åt. Det som är som det ska (finns, kommer i tid, klar) har bara en färgad prick framför texten.

**Materialraderna** har en etikett under artikeln och en kant i samma färg till vänster:

- **I lager** (grön) — lagret täcker raden.
- **Kommer 9 nov** (blå) — inköps- eller tillverkningsordrar täcker raden i tid. Datumet är dagen den sista kommer.
- **Datum saknas** (blå) — en order som täcker raden saknar datum. Den räknas inte som sen.
- **Sent** (gul) — något som täcker raden kommer efter att materialet behövs. **Täcks av** visar vad och hur många dagar.
- **Saknas 48 st** (röd) — det antal som ingenting täcker, i radens enhet.
- **Förbrukat** (grön) — allt planerat är uttaget.

En tjänst får ingen etikett. Etiketterna räknas fram ur samma koppling som **Täcks av** och märkena **Material saknas**, **Material sent** och **Halvfabrikat sent** (se [Täcks av och Går till](#tacks-av-och-gar-till)), och de ändrar ingenting. En sen tillverkningsorder för ett halvfabrikat ger alltså **Sent** på raden och **Halvfabrikat sent** på kortet.

Tabellen **Material** har kolumnerna **Artikel**, **Operation**, **Planerat** och **Täcks av**. **Planerat** visar antalet i radens enhet och, när något är uttaget, det förbrukade under (*6 förbrukat*). **Ändra** står på raden och **Ta bort** i radens **⋯**-meny. På samma sätt har en operation etiketten **Klar** eller **Väntar** under sig, och en klar operation får en grön kant.

> **Exempel:** TO-1042 har fyra materialrader. Gruppraden visar **Material** *1 av 4 kommer sent* med gul prick. Du klickar på **Material** och ser att raden med diskhoarna har etiketten **Sent** och en gul kant, och att **Täcks av** visar *IO-1024 · 2026-12-18* med *2 dagar för sent*. De andra tre raderna har **I lager** eller **Kommer 14 dec**.

### Skapa och frisläppa

1. Klicka **+ Ny tillverkningsorder**.
2. Välj artikel i artikelväljaren och ange antal.
3. Fyll eventuellt i **Planerat färdigdatum**. När du väljer artikel föreslås datumet automatiskt, se [Föreslaget färdigdatum](#foreslaget-fardigdatum).
4. Har artikeln en struktur väljer du under **Underartiklar** vad som ska skapas för delarna, se [Underartiklar](#underartiklar).
5. Klicka **Skapa tillverkningsorder**.

Ordern får ett TO-nummer och **frisläpps direkt** (status **Frisläppt**), så den syns i [stämpelterminalen](/hjalp/terminal) och går att stämpla in på med en gång. Den **planeras också direkt**: operationerna läggs i tur och ordning på resursernas lediga tid från i dag, se [Planerade dagar](#planerade-dagar).

**Antal.** Har artikeln en **Avrundning** på Lager-fliken avrundas antalet uppåt till närmaste multipel när ordern skapas: 12 med Avrundning 10 blir 20. Detsamma gäller en TO som skapas från en kundorderrad.

**Planerat färdigdatum.**

- Datumet styr vilken vecka orderns operationstid räknas i i [beläggningen](#belaggning) så länge ordern inte är planerad. En planerad order räknas på sina [planerade dagar](#planerade-dagar).
- Planeringen ändrar aldrig färdigdatumet.
- Datumet kan sättas eller ändras på TO-kortet i efterhand, med **Spara**, så länge ordern är Planerad/Frisläppt/Pågår. Det gäller också antalet, se [Ändra antal och färdigdatum](#andra-antal-och-fardigdatum).
- Medan ett ändrat datum eller antal inte är sparat är **Flytta halvfabrikaten…**, **Order på det som saknas…**, **Strukturorder…** och legooperationens **Skapa inköpsorder** avstängda. De räknar från det sparade.

> **Exempel:** Du skapar en tillverkningsorder på 12 hyllplan 3008, som har **Avrundning** 10. Ordern blir TO-1042 på 20 st, får status **Frisläppt** och planeras från i dag. Johan kan stämpla in på laserskärningen med en gång.

#### Underartiklar

Har artikeln en struktur visar formuläret tre val. Samma val finns i **Skapa TO** på kundorderraden.

| Val | Vad som skapas |
|---|---|
| **Bara den här ordern** | Inget för underartiklarna. Det går att göra senare på tillverkningsordern. |
| **Order på det som saknas** (förvalt) | Tillverkningsordrar, inköp och lego för det som inte finns i lager eller på order. Se [Order på det som saknas](#order-pa-det-som-saknas). |
| **Strukturorder** | En tillverkningsorder på varje tillverkad artikel i strukturen, även lagerstyrda och även om det finns i lager. Se [Strukturorder](#strukturorder). |

När du klickar **Skapa tillverkningsorder** skapas först ordern själv. Sedan öppnas en lista på orderns kort, och inget mer skapas förrän du har tittat på den och klickat på knappen längst ned. **Avbryt** lämnar bara den order du skapade.

- Saknas inget öppnas ingen lista. Kortet säger i stället *Inget saknas — allt som behövs finns i lager eller på order.*
- **Strukturorder** går inte att välja när strukturen bara har köpta artiklar.
- Valet visas för den som har behörigheten Tillverkning.

> **Exempel:** Du skapar en tillverkningsorder på 10 diskbänkar 3004. Diskbänken består av ett underrede, som ni tillverkar, och diskhoar, som ni köper. Underredet är lagerstyrt och det finns 25 i lager. Med **Order på det som saknas** föreslås bara inköp av diskhoarna. Med **Strukturorder** föreslås en tillverkningsorder på 10 underreden, trots att de finns i lager.

**Konfigurerbar mall.** En konfigurerbar mall i läget Variantartiklar (se [Artiklar](/hjalp/artiklar#varianter)) visas i artikelväljaren med märkningen **Konfigurerbar**. Väljer du den öppnas dialogen **Konfigurera**: gör valen och klicka **Lägg in**. Ordern blir då en tillverkningsorder på varianten, som hämtas om den finns och skapas annars. Dialogen visar inget pris här. Mallen själv kan inte tillverkas. En mall i läget Beställningsvara tillverkas däremot med valen på ordern, se [Tillverkningsorder för beställningsvara](#tillverkningsorder-for-bestallningsvara).

#### Vad som händer vid frisläppet

**Frisläppet sker när ordern skapas** — oavsett om den skapas här, [från en kundorderrad](#skapa-fran-kundorder) eller med **Skapa ordrar** i [Tillverkningsförslag](#tillverkningsforslag).

- Artikelns struktur snapshotas till en **materiallista** och rutten till **operationer**. Senare ändringar på artikeln påverkar inte en redan frisläppt order.
- Fantomartiklar i strukturen löses upp till sina komponenter.
- Operationer som är märkta **Kalkyl** i beredningen följer inte med (se [Artiklar](/hjalp/artiklar#kalkyloperationer)). De prissätts i förkalkylen men syns aldrig på ordern, i terminalen, i beläggningen eller i efterkalkylen.
- Strukturrader märkta **Kalkyl** följer inte heller med (se [Kalkylrader i strukturen](/hjalp/artiklar#kalkylrader-i-strukturen)). De ingår i förkalkylen men hamnar aldrig på materiallistan, dras inte och ger ingen materialbrist.

Räcker inte lagersaldot (utan [spärrade lagerplatser](/hjalp/lager#sparrade-lagerplatser)) till materialet visas **Varning vid frisläpp** överst på TO-kortet när du kommer dit. Ordern skapas och frisläpps ändå. Samma ruta visar planeringens varningar för den nya ordern:

- en operation som inte rymdes inom två år
- att ordern beräknas bli sen
- en operation med [orimligt mycket tid](#planera).

> **Exempel:** TO-1042 på 10 diskbänkar behöver 10 diskhoar. Lagret har 8 på hyllan och 2 på en spärrad lagerplats. Ordern skapas och frisläpps, men överst på kortet står **Varning vid frisläpp**, eftersom de spärrade hoarna inte räknas.

Ordrar som skapades innan frisläppet blev automatiskt kan stå kvar som **Planerad**. Dem frisläpper du med **Frisläpp** på detaljsidan eller i listan.

### Tillverkningsorder för beställningsvara

En mall i läget **Beställningsvara** (se [Artiklar](/hjalp/artiklar#konfigurator)) tillverkas med valen på ordern. Ordern kan skapas på två sätt.

**Från kundorderraden.** **Skapa TO** på en konfigurerad rad tar radens val rakt av. Dialogen visar valraderna överst (t.ex. *Lås: Lås B*, *Bredd: 1 200 mm*).

- **Planerat färdigdatum (valfritt)** förifylls alltid med arbetsdagen före radens avsändningsdag, även om mallen har lager eller andra tillverkningsordrar. Utan transport- och avsändningsdagar hos kunden är avsändningsdagen leveransdatumet. Golvet är idag plus ledtiden, som räknas ur radens egna val (se [Föreslaget färdigdatum](#foreslaget-fardigdatum)). Saknar kundordern leveransdatum, eller är radens hela antal redan levererat, lämnas fältet tomt.
- Ändras raden med **Ändra konfiguration** medan tillverkningsordern skapas får du meddelandet "Raden konfigurerades om medan tillverkningsordern skapades — kontrollera raden och försök igen, eller använd Ändra konfiguration".
- Har mallen tagits bort efter att raden lades skapas ingen tillverkningsorder ("Mallen är inte i läget Beställningsvara."). En vanlig order skulle byggas på artikelns egen struktur utan radens val. Har mallen bytt till läget **Variantartiklar** stoppas den som alla mallar i det läget.

**Ny tillverkningsorder.** Väljer du mallen i artikelväljaren öppnas dialogen **Konfigurera**. Gör valen och klicka **Lägg in**.

- Valraderna visas under artikelfältet, och **Konfigurera om** öppnar dialogen igen.
- Innan valen är gjorda står "Konfigurera artikeln först" och knappen **Skapa tillverkningsorder** är inaktiv.
- **Avbryt** (eller Esc) tömmer artikelfältet.

Det här gäller oavsett hur ordern skapades:

- **Materialet och operationerna skrivs in när tillverkningsordern skapas** ur valen, inte ur mallens egen struktur och rutt. Ordern frisläpps direkt som alla nya tillverkningsordrar. Senare ändringar i mallen (nya villkorade rader, ändrade formler) påverkar inte redan skapade ordrar.
- **Tillverkningsordern visar valen.** Valraderna står under orderhuvudet. Raden **Lagervärde vid inleverans** visar förkalkylens kostnad per styck (*xxx,xx kr/st (förkalkyl)*), eller *saknas* när mallen saknar kostnad. Det är kostnaden som färdigvaran värderas till i lagret vid inleverans. Raden visas bara för den som ser priser (inte verkstadsprofilen).
- **Konfigurationen kan inte ändras efteråt.** Vill du ha andra val: makulera tillverkningsordern och skapa en ny. Orderns material och operationer går däremot att ändra som på vilken order som helst, se [Ändra material och operationer](#andra-material-och-operationer).

> **Exempel:** Storkök Norr beställer en diskbänk med *Bredd: 1 200 mm* och *Lås: Lås B* på KO-5012, med leveransdatum fredag 18 dec. **Skapa TO** på raden förifyller **Planerat färdigdatum (valfritt)** med torsdag 17 dec. Tillverkningsordern får material och operationer för just 1 200 mm, och valraderna står under orderhuvudet.

### Föreslaget färdigdatum

När en tillverkningsorder skapas föreslås **Planerat färdigdatum** utifrån artikelns **skarpa behov** — kundorderrader och materialbehov på andra tillverkningsordrar. Målet är att ordern blir klar **en arbetsdag innan** behovet.

**Vilket behov som räknas.**

- Ett behov som **redan är täckt** räknas inte. Lagersaldot plus alla öppna inköps- och tillverkningsordrar på artikeln fördelas på behoven i datumordning (samma nettning som [Tillverkningsförslag](#tillverkningsforslag)) — **oavsett ordrarnas egna datum**.
- En befintlig tillverkningsorder utan färdigdatum, eller en inköpsorder som kommer för sent, täcker alltså ändå sitt behov. Att den ligger fel i tiden är den orderns sak, inte en anledning till en ny tillverkningsorder.
- Förslaget utgår från det **första otäckta behovet** — det första behovet i datumordning som lager och befintliga ordrar inte räcker till. Du ser behoven och deras datum i [artikelöversikten](/hjalp/artiklar#artikeloversikt).
- Är lagersaldot negativt även efter alla öppna ordrar föreslås idag.
- **Kundorderns behov räknas på avsändningsdagen**, inte på leveransdatumet. Har kunden [transportdagar eller avsändningsdagar](/hjalp/forsaljning#leveransdagar) räknas leveransdatumet bakåt till den dag ordern senast måste skickas, och förslaget blir arbetsdagen före den. Utan sådana inställningar är avsändningsdagen detsamma som leveransdatumet.
- Är alla behov täckta, eller saknar det första otäckta behovet datum, lämnas fältet tomt.

**Arbetsdag** betyder måndag–fredag som inte är en ledig helgdag i [helgdagsregistret](/hjalp/personal-tid#helgdagar). En helgdag med eget dagschema (t.ex. en kortdag) räknas som arbetsdag. Ett behov på en måndag ger alltså färdigdatum fredagen innan.

> **Exempel:** Diskbänken 3004 har 2 st i lager och TO-1040 på 3 st utan färdigdatum. KO-5010 behöver 4 st den 16 dec och KO-5012 3 st måndag 21 dec. Lager och TO-1040 räcker till KO-5010 och 1 st av KO-5012, så det första otäckta behovet är KO-5012. Hinner ledtiden blir förslaget fredag 18 dec, och under fältet står *Föreslaget: arbetsdagen före första bristen 2026-12-21 (KO-5012).*

**Ledtiden är ett golv.** Förslaget blir aldrig tidigare än **idag plus artikelns ledtid** i arbetsdagar (se **Ledtid (dagar)** under [Artiklar](/hjalp/artiklar#lager)).

- Hinner ordern därmed inte före behovet föreslås ändå det tidigaste möjliga datumet och en varning visas: *Färdigdatumet hinner inte före behovet (datum) — tidigast möjliga med ledtiden.*
- Är ledtiden 0 är golvet idag.
- Ange **Antal** först: ledtiden räknas på antalet när den kommer ur rutten.
- Ledtiden följer ordningen fältet → rutten med systeminställningen **Kötid mellan operationer (dagar)** → **Standardledtid (dagar)** för en artikel utan rutt (se [Inställningar](/hjalp/system#installningar)).

> **Exempel:** I dag är det måndag 14 dec. Stativet 2008 har **Ledtid (dagar)** 3, och det första otäckta behovet är onsdag 16 dec. Arbetsdagen före behovet är 15 dec, men tidigast möjliga är 14 dec plus tre arbetsdagar, alltså torsdag 17 dec. gawd föreslår 17 dec och varnar att färdigdatumet inte hinner före behovet.

Under fältet står varifrån förslaget kommer, t.ex. *Föreslaget: arbetsdagen före första bristen 2030-03-04 (KO-1042).* — "första bristen" är det första otäckta behovet. Förslaget är bara ett förval. Skriver du ett eget datum gäller det, även om du byter artikel efteråt.

Förslaget görs:

- i **+ Ny tillverkningsorder**
- när en TO skapas [från en kundorderrad](#skapa-fran-kundorder) — där är det radens eget behov på avsändningsdagen som räknas
- när **Skapa ordrar** i [Tillverkningsförslag](#orderforslag-och-skapa-ordrar) skapar tillverkningsordrar.

### Ändra status i listan

Statusen behöver inte ändras order för order på detaljsidan. Kolumnen **Åtgärder** i listan visar de knappar som gäller för radens status:

| Status | Knappar |
|---|---|
| Planerad | **Frisläpp** och **Makulera order** |
| Frisläppt | **Makulera order** |
| Pågår | **Slutför på kortet** — slutförandet anger lagerplats och antal och bokför inleveransen, så det görs på detaljsidan |
| Klar | **Stäng order** |

**Makulera order** och **Stäng order** frågar alltid först. En makulerad order kan inte återöppnas, och den går bara att makulera så länge inget är rapporterat på den (se [Makulera order](#makulera-order)).

**Flera ordrar på en gång.** Kryssa för flera ordrar (kryssrutan i rubrikraden väljer alla på sidan som går att påverka). Då visas en rad under listan med **Frisläpp valda**, **Stäng order valda** och **Makulera order valda**. Siffran inom parentes är hur många av de valda som just den åtgärden gäller för.

- Ordrarna behandlas en och en.
- Misslyckas någon listas den i en felruta och förblir markerad, så att du kan försöka igen. De som lyckades avmarkeras.
- Lagervarningar från frisläppet visas ovanför listan, med TO-numret framför varje rad.
- På en smal skärm (mobil i stående läge) visas listan som staplade kort utan rubrikrad. Då ligger kryssrutan **Välj alla på sidan** och knapparna för valda ordrar i en rad ovanför listan, som följer med när du skrollar.

> **Exempel:** Du kryssar för tre äldre ordrar: två som är Planerade och en som är Klar. Raden under listan visar **Frisläpp valda (2)**, **Stäng order valda (1)** och **Makulera order valda (2)**. Ett klick på **Frisläpp valda (2)** frisläpper de två planerade, och den klara ordern berörs inte.

### Planerade dagar

Varje operation på en tillverkningsorder kan ha en **planerad dag**, eller flera om tiden inte ryms i en: den dag operationen beräknas börja och den dag den beräknas bli klar, utifrån resursens lediga tid. **Dagen är planens enhet.**

Operationstabellen på TO-kortet har kolumnen **Planerad**:

| Visas | Betyder |
|---|---|
| **12 nov** eller **12–14 nov** | operationens planerade dag eller dagar |
| **Ej planerad** | operationen har ingen plan än: äldre ordrar, tills du kört **Planera** första gången, eller en operation som inte rymdes inom två år |
| **Låst** | dagen är flyttad för hand i [beläggningen](#belaggning) och ligger kvar när du kör **Planera** |
| **–** | klara operationer och legooperationer |

En **ny tillverkningsorder planeras direkt när den skapas**, oavsett om den skapas från **+ Ny tillverkningsorder**, från en kundorderrad, med **Skapa ordrar** i Tillverkningsförslag eller via API:t. Operationerna läggs i tur och ordning från i dag på ledig kapacitet, mot all annan last. Räcker inte kapaciteten inom två år lämnas operationen oplanerad och ordern visar en varning vid frisläpp.

Planen ändrar aldrig **Planerat färdigdatum** — datumet är kundens behov, planen är vår.

**Reglerna för dagarna:**

- **Nästa operation börjar tidigast arbetsdagen efter att föregående blev klar**, plus **Kötid mellan operationer (dagar)** (se [Systeminställningar](/hjalp/system)) — väntan mellan operationerna. Två operationer som tar en halv dag var ligger alltså på två olika dagar.
- **En påbörjad operation planeras från i dag.**
- **En plan som passerat ligger kvar på i dag tills Planera körs.** Är en operation planerad till i fredags och inte körd har den på måndagen rullats in på i dag. All ogjord last ligger då på dagens dag, och dagvyn i [beläggningen](#belaggning) blir röd tills någon kör **Planera**, som lägger om den framåt.

> **Exempel:** TO-1042 skapas måndag 14 dec. Laserskärningen tar 3 timmar och kantpressen 2 timmar, och båda resurserna har ledig tid. Laserskärningen planeras på 14 dec, och kantpressen tidigast dagen efter, 15 dec, fast båda hade rymts samma dag. Med **Kötid mellan operationer (dagar)** 1 hade kantpressen hamnat på 16 dec.

**Sen.** Ordern märks **Sen** — på TO-kortet bredvid statusen, och i listan i kolumnen **Planerad** — när den sista operationen beräknas bli klar efter **Planerat färdigdatum**. En order utan plan är **Sen** när färdigdatumet passerat.

Listan **Tillverkning → Ordrar** har kolumnen **Planerad** med orderns planerade dagar (från första till sista väntande operation).

> **Exempel:** TO-1042 har **Planerat färdigdatum** 17 dec, men svetsen, den sista operationen, beräknas bli klar 18 dec. Ordern märks **Sen** både på kortet och i listan.

### Skapa från kundorder

En tillverkningsorder kan också skapas direkt från en kundorderrad i stället för via **+ Ny tillverkningsorder**.

1. Öppna kundorderkortet (se [Försäljning](/hjalp/forsaljning#kundorder)). En rad med en tillverkningsartikel visar knappen **Skapa TO** i kolumnen **I tillverkning** så snart ordern är **Bekräftad** eller **Under tillverkning** och raden inte redan är täckt av tillverkningsordrar eller helt levererad. På en konfigurerad beställningsvarurad finns knappen också — se [Tillverkningsorder för beställningsvara](#tillverkningsorder-for-bestallningsvara).
2. Klicka **Skapa TO**. Formuläret öppnas till höger om kundordern, eller i en dialog i ett smalt fönster. Fältet **Antal** förifylls med det som återstår av radens beställda antal. Redan skapade, ej makulerade tillverkningsordrar mot samma rad räknas av. Antalet går att ändra.
3. Kontrollera **Planerat färdigdatum (valfritt)**.
4. Välj under **Underartiklar** vad som ska skapas för delarna, se [Underartiklar](#underartiklar).
5. Klicka **Skapa tillverkningsorder**.

**Planerat färdigdatum (valfritt)** förifylls så här:

- Med arbetsdagen före kundorderradens avsändningsdag, så länge raden inte redan är täckt av lager eller befintliga inköps-/tillverkningsordrar. Har kunden varken transport- eller avsändningsdagar är avsändningsdagen leveransdatumet (se [Föreslaget färdigdatum](#foreslaget-fardigdatum)).
- Är raden redan täckt — eller saknar kundordern leveransdatum — används artikelns första otäckta behov i stället (se [Föreslaget färdigdatum](#foreslaget-fardigdatum)).
- Undantaget är en konfigurerad beställningsvarurad. Där gäller alltid radens egen avsändningsdag (arbetsdagen före, med idag plus ledtiden som golv), eftersom mallens lager och andra raders tillverkningsordrar är andra konfigurationer och inte täcker den. Saknar kundordern leveransdatum lämnas fältet tomt.

**Efter att ordern skapats:**

- Den nya tillverkningsordern frisläpps direkt (status **Frisläppt**), precis som en manuellt skapad TO, med kundorderraden kopplad.
- TO-kortet visas till höger om kundordern, eller i en egen flik i ett smalt fönster (se [Tillverkningsordrarna bredvid kundordern](/hjalp/forsaljning#tillverkningsordrarna-bredvid-kundordern)). Kortet har raden **Kundorder:** med en länk till kundordern och kundens namn.
- Kundordern får automatiskt status **Under tillverkning**, om den inte redan har det.
- Kundorderraden visar i kolumnen **I tillverkning** det kopplade antalet och TO-numret som länk med orderns status. Knappen under dem heter sedan **Skapa TO för resten (N st)** och försvinner när raden är helt täckt.
- En kundorderrad med en kopplad tillverkningsorder kan inte tas bort — även om tillverkningsordern senare makuleras. Kopplingen är historik och blockerar borttagning ändå, men en makulerad TO räknas inte längre med i kolumnen **I tillverkning**.

> **Exempel:** KO-5012 från Storkök Norr är **Bekräftad** och har en rad på 10 diskbänkar 3004. Du skapar TO-1042 på 6 st från raden. Kundordern blir **Under tillverkning**, kolumnen **I tillverkning** visar 6 st och TO-1042, och knappen heter nu **Skapa TO för resten (4 st)**.

### Under tillverkning

All manuell avrapportering görs i kortet **Rapportera** på TO-kortet (se [Avrapportera operation](#avrapportera-operation)). Kortet har:

- en rad per operation, med dess kopplade material under
- gruppen **Vid slutrapportering** för material utan operation
- en rad **Rapportera tid**
- på en frisläppt eller pågående order en rad **Slutför order**.

**Makulera order**, **Efterkalkylera** och **Skriv ut TO** ligger i verktygsraden överst på tillverkningsordern.

Ordern får status **Pågår** automatiskt vid första instämplingen eller inleveransen — det finns ingen knapp för att starta den.

**Material.** Så tar du ut material för hand:

1. Välj lagerplats i **Lagerplats för materialuttag** högst upp i kortet **Rapportera**. Valet gäller både **Förbruka** och **Slutför**.
2. Klicka **Förbruka** på materialraden.
3. Ange antal. **Antal** är förifyllt med det som återstår av radens planerade mängd (planerat − förbrukat). Skriv över det om uttaget ska vara ett annat.

Ett materialuttag bokförs i lagret. Överuttag utöver planerat stoppas. Är strukturraden skriven i en alternativ enhet (se [Artiklar](/hjalp/artiklar)) visas och matas materialraden in i den enheten (den står efter antalet i kolumnen **Planerat**). Uttaget bokförs alltid i komponentens grundenhet.

> **Exempel:** TO-1042 har 10 diskhoar planerade och 6 redan förbrukade. **Förbruka** föreslår 4 i **Antal**. Skriver du 5 stoppas uttaget, eftersom det skulle bli mer än planerat.

**Tid.** Personalen stämplar in och ut på operationerna i [stämpelterminalen](/hjalp/terminal), eller så rapporteras tid manuellt på raden **Rapportera tid** med **Anställd**, **Operation**, **Datum**, **Tid** i tt:mm och en valfri **Anteckning**.

**Tid** är förifyllt med operationens teoretiska tid — ställtid + tid/enhet × orderns antal — minus den tid som redan är rapporterad på operationen. Fältet är tomt när allt är rapporterat eller operationen saknar tider.

Med inställningen **Dela tid i ställ och produktion** på har raden också **Typ**, förvald till **Produktion**. Förslaget följer valet:

| **Typ** | Förslaget i **Tid** |
|---|---|
| **Produktion** | stycktid × orderns antal minus den tid som rapporterats som produktion |
| **Ställ** | planerad ställtid minus den tid som redan rapporterats som ställ |
| **Ej uppdelad** | hela operationen, som utan inställningen |

En tid du själv skrivit in skrivs inte över när du byter **Typ**.

> **Exempel:** Kantpressen på TO-1042 har ställtid 30 minuter och 3 minuter per styck, och ordern gäller 20 st. Den teoretiska tiden är 30 + 3 × 20 = 90 minuter. Johan har redan rapporterat 1:00, så **Tid** föreslår 0:30.

Klicka **Slutför** på operationen när den är klar — se [Avrapportera operation](#avrapportera-operation).

**Operationsraderna** i tabellen har kolumnerna **Nr** (sekvensnumret), **Operation**, **Planerad**, **Ställtid (min)**, **Tid/enhet**, **Antal OK** och **Faktisk tid (h)**. De:

- har en etikett under operationen: **Klar** (grön, och raden får en grön kant till vänster) eller **Väntar**.
- har **Ändra** (på en väntande operation) och en **⋯**-meny med **Pallkort**, **Ta bort** och — på en väntande lego-operation — **Skapa inköpsorder** och **Skapa förfrågan** (se [Legoinköp på TO-kortet](#legoinkop-pa-to-kortet)). I läsläge och på en klar eller stängd order finns bara knappen **Pallkort**.
- visar operationens **Packinstruktion** i dämpad text under raden, när den har en (se [Artiklar](/hjalp/artiklar#packinstruktion-pa-operationen)).
- visar i kolumnen **Tid/enhet** Stycktid i den enhet operationen bereddes i (min/st, sek/st eller st/h) — se [Tidsenhet på operationen](/hjalp/artiklar#tidsenhet-pa-operationen).

**Serienummer.** Färdiga styck av en serienummerstyrd artikel (nummer vid inleverans) får löpnummer ur artikelns serie när de inlevereras, även i terminalen. En tillverkad batch får utgångsdatum av artikelns **Hållbarhet (dagar)** — se [Serienummer](/hjalp/lager#serienummer).

**Batch.** Färdiga varor av en batchstyrd artikel får tillverkningsordernumret som batch. En batchstyrd komponent har ett val **Batch** vid **Förbruka**, förvalt **Automatiskt** (äldsta batch först) — se [Batchnummer och spårbarhet](/hjalp/lager#batchnummer-och-sparbarhet).

### Legoinköp på TO-kortet

En lego-operation köps av en leverantör (se [Legoresurser](#legoresurser)). Under operationens namn i tabellen **Operationer** står vilken leverantör som gör den och vad som redan är köpt:

- en rad per inköpsorder mot operationen, t.ex. **IO-1042 (Utkast) · 1 000 st · önskat 2026-12-04**, och **mottaget …** när något har levererats in
- **skickat …** under inköpsorderraden när gods har rapporterats som skickat till leverantören
- en rad per öppen förfrågan, t.ex. **Förfrågan FO-1024 (Skickad)**
- **Ingen inköpsorder än** när inget är köpt.

Makulerade inköpsordrar och förfrågningar som redan blivit order visas inte.

Operationens **⋯**-meny har dessutom en post **Avsändning IO-…** per öppen inköpsorder (Utkast, Skickad, Bekräftad eller Delvis mottagen) som köper operationen. Den öppnar [Avsändning lego](/hjalp/inkop#avsandning-lego) med ordern förvald, och visas bara för dig som har rättigheten Inköp.

På en väntande lego-operation i en frisläppt eller pågående order har radens **⋯**-meny två val till.

**Skapa inköpsorder** gör samma sak som **Skapa ordrar** i [Inköpsförslag](/hjalp/inkop#lego-rader), men för just den här operationen. Det kräver rättigheten Tillverkning.

- Dialogen visar leverantören, styckpriset, ställpriset (med transportkostnaden) och **Redan beställt** av orderns antal.
- **Antal** är förifyllt med det som återstår att beställa. Är allt redan beställt är fältet tomt, och du kan skriva ett antal om operationen ska köpas en gång till.
- Inköpsordern skapas som **Utkast** hos operationens leverantör, med styckpriset som à-pris och ställpriset på raden. Båda räknas om från kronor med orderns kurs när leverantören har en annan valuta.
- **Önskat leveransdatum** blir när operationen måste vara tillbaka (se [Lego-rader](/hjalp/inkop#lego-rader)).
- Valet är avstängt när operationen saknar leverantör — sätt leverantören med **Ändra**.

**Skapa förfrågan** (rättigheten Inköp) öppnar samma dialog som **Skicka förfrågan** i beredningen, men raden kopplas till tillverkningsorderns operation. **Gör till inköpsorder** på förfrågan tar därför med kopplingen. Se [Legorader på förfrågan](/hjalp/inkop#legorader-pa-forfragan).

> **Exempel:** Elpoleringen på TO-1042 ska köpas för 20 bänkar. Du väljer **Skapa inköpsorder** i radens **⋯**-meny, och **Antal** står på 20 eftersom inget är beställt än. Inköpsordern IO-1024 skapas som **Utkast** hos underleverantören, och under operationens namn står nu en rad för IO-1024 med 20 st och önskat datum.

### Ändra antal och färdigdatum

Överst på TO-kortet ändrar du **Antal** och **Planerat färdigdatum** så länge ordern är öppen. Skriv det nya värdet och klicka **Spara**, eller tryck Enter i antalsfältet.

Fälten finns också när ordern visas [bredvid kundordern](/hjalp/forsaljning#tillverkningsordrarna-bredvid-kundordern). Kundorderradens eget antal ändras inte av att tillverkningsordern ändras.

**När antalet ändras:**

- Materialraderna följer med i samma proportion, även rader du själv har lagt till på ordern.
- Antalet avrundas uppåt till artikelns **Avrundning**, om den har en.
- Är en operation beställd som lego för ett annat antal står det i notisen vilken inköpsorder det gäller. Inköpsordern ändras inte av sig själv.

**När antalet höjs** planeras orderns återstående operationer om, med samma regler som [Planera](#planera). En operation som var klar för det gamla antalet öppnas igen, och notisen säger hur många som återstår.

**När antalet sänks** står de planerade dagarna kvar. Antalet kan inte bli lägre än det som redan rapporterats. Är något inlevererat måste det nya antalet vara högre än det. Vill du sluta där avslutar du ordern med **Slutför order**.

> **Exempel:** TO-1042 är på 6 diskbänkar, och laserskärningen är klar. Kunden vill ha 8. Du skriver 8 i **Antal** och klickar **Spara**. Materialet räknas upp, och notisen säger *Operation 10 var klar och är öppnad igen — 2 st återstår.*

### Ändra material och operationer

Materiallistan och operationerna är en ögonblicksbild från frisläppet, men de går att ändra på TO-kortet så länge ordern är **Frisläppt** eller **Pågår**.

- Rättigheten Tillverkning krävs. I läsläge finns inga knappar.
- Ändringarna rör **bara den här tillverkningsordern** — artikelns struktur och rutt i beredningen påverkas inte.
- Saknar artikeln struktur och operationer börjar ordern tom, och du bygger upp den här. Nästa tillverkningsorder på artikeln börjar tom igen.
- En tillverkningsorder för en [beställningsvara](#tillverkningsorder-for-bestallningsvara) ändras på samma sätt. Förkalkylen på den står kvar.
- En Planerad, Klar, Stängd eller Makulerad order kan inte ändras ("Material och operationer kan bara ändras när ordern är frisläppt eller pågår").

#### Ändra materialet

**+ Lägg till material** — fyll i:

- artikel. Orderns egen artikel, en fantomartikel (den lagerhålls aldrig — lägg till dess komponenter) och en mall i läget Variantartiklar kan inte väljas.
- **Antal** med enhet: en av komponentens enheter. Antalet räknas om till grundenhet precis som på en strukturrad.
- **Operation**: den operation som drar materialet, eller *Ingen — dras vid inleverans*. Samma komponent kan bara finnas en gång per operation.

Räcker inte lagersaldot (utan [spärrade lagerplatser](/hjalp/lager#sparrade-lagerplatser)) visas en bristvarning ("Komponent: behöver N, tillgängligt M"). Raden läggs till ändå.

**Ändra** på raden ändrar antal, enhet, operation och artikel:

- Artikeln går bara att byta så länge inget är förbrukat på raden.
- Antalet får sättas lägre än det redan förbrukade. Förbrukat material lämnas aldrig tillbaka av en ändring, och nästa rapportering drar som vanligt upp till det nya planerade antalet (planerat per enhet × rapporterat, minus redan förbrukat).
- Ett byte av operation påverkar bara kommande uttag.

**Material på en klar operation.** Kopplat material dras när operationen rapporteras, och en **Klar** operation rapporteras inte mer. Därför går en klar operation inte att välja för nytt material. Höjs antalet på en rad som redan ligger på en klar operation sparas ändringen, men notisrutan säger "Operation N är klar — materialet dras inte automatiskt, använd Förbruka." Dra det då med **Förbruka** på raden.

**Ta bort** finns i radens **⋯**-meny, bara på en rad utan förbrukning.

> **Exempel:** Svetsen på TO-1042 behöver 20 skruvar M6 som inte finns i diskbänkens struktur. Du klickar **+ Lägg till material**, väljer skruven, skriver 20 st och väljer svetsoperationen. Skruvarna dras när svetsen rapporteras, och diskbänkens struktur i beredningen är oförändrad.

#### Ändra operationerna

**+ Lägg till operation** har samma fält som i beredningen: sekvensnummer, beskrivning, resurs, ställtid, stycktid, kommentar, packinstruktion och legofälten på en legoresurs (leverantör, **Ställpris**, **Styckpris** och **Transportkostnad (kr)**). Undantagen är **Kalkyl**, **Använd artikelns ritning** och **Ritningar och filer**.

- Förvalt sekvensnummer är sista + 10, och ett sekvensnummer som redan finns på ordern avvisas.
- Operationen får status **Väntar**.

**Ändra** på en väntande operation:

- Tider och texter går att ändra även när något redan rapporterats.
- **Resursbyte** vägras när någon är instämplad på operationen, när en inköpsorderrad eller förfrågningsrad pekar på den (lego), och mellan legoresurs och egen resurs när något redan rapporterats.
- En klar operation kan inte ändras.

**Ta bort** finns bara på en operation som aldrig haft något: ingen rapportering (inte heller en ångrad), ingen tidrapport, ingen stämpling, ingen kassation och ingen inköps- eller förfrågningsrad. Material som var kopplat till operationen blir okopplat och dras vid inleveransen i stället.

**Sista operationen** är den vars Antal OK blir färdiga varor. Så snart något levererats in från den kan ingen ändring byta vilken operation som är sist: inte lägga till en efter den, inte ta bort den och inte numrera om så att en annan blir sist ("Varor har levererats in från sista operationen").

> **Exempel:** TO-1042 har operationerna 10 Laserskärning, 20 Kantpress och 30 Svets. Du lägger till en slipning efter svetsen, och sekvensnumret föreslås till 40. Har några bänkar redan levererats in från svetsen nekas tillägget med "Varor har levererats in från sista operationen".

#### Alternativa resurser på ordern

Har operationen alternativa resurser i beredningen (se [Alternativa resurser](/hjalp/artiklar#alternativa-resurser)) står de kvar på ordern sedan frisläppet. Operationsraden visar då vilken resurs ordern använder:

- märket **Alternativ** (med den ordinarie resursen som tips) när det är ett alternativ
- märket **Vald för hand** när resursen har bytts för hand.

I dialogen **Ändra** listar **Resurs** först **Operationens resurser** (*110 · Kantpress (ordinarie)*, *120 · Kantpress 2 (alternativ)*) och sedan alla andra. Väljer du en av dem fylls **Ställtid** och **Tid/enhet** i från resursens rad. En tid du själv har skrivit skrivs aldrig över av förifyllningen, och du kan ändra den innan du sparar.

**Förslag.** När ordinarie resurs är full och en alternativ resurs skulle bli klar en tidigare dag visar operationsraden:

- märket **Förslag: 120**
- texten *Kan bli klar 12 nov på 120 (i stället för 14 nov)*, eller *Kan planeras klar v.47 på 120 (saknar plan på nuvarande resurs)* när operationen inte har någon plan på nuvarande resurs
- knappen **Byt till 120** (rättigheten Tillverkning krävs, och knappen finns bara på en frisläppt eller pågående order).

**Byt till 120** byter resurs direkt, planerar om ordern och markerar operationen **Vald för hand**, så att förslaget försvinner. Se [Förslag på alternativ resurs](#forslag-pa-alternativ-resurs).

**Vald för hand.** Kryssrutan visas när operationen har alternativ och en av dess resurser är vald. Den kryssas i av sig själv när du byter resurs, och märker att bytet är ditt val. Kryssa ur den och spara för att ta bort märket, så att operationen åter kan få förslag. Byter du till en resurs som inte är en av operationens resurser tas alternativen och märket bort från ordern, och dialogen varnar innan du sparar.

**Vad ett byte påverkar.** Bytet gäller bara den här tillverkningsordern.

- Ordern planeras om, och operationen hamnar på lediga dagar på den nya resursen. Ett lås på operationen släpps, eftersom dagarna var bokade på den gamla resursen.
- Stämpelterminalen visar operationen på den nya resursens station.
- Har den gamla resursen redan arbetat på operationen planeras den nya resursens ställtid ändå, tills den nya resursen har rapporterat tid på operationen.
- Tid som redan är rapporterad står kvar på resursen den gjordes på (dialogen säger det när något redan är rapporterat). [Efterkalkylen](#efterkalkyl) och [Produkter i arbete](/hjalp/rapporter#produkter-i-arbete) räknar den med den resursens timkostnad, och ny tid räknas på den nya resursen.
- Avvikelseanalysen räknar bytet som en ny plan: Kalkylerat är den nya resursens tider och timkostnad. Förkalkylen står kvar på den ordinarie resursen.
- En instämplad operation går inte att byta ("Någon är instämplad på operationen — stämpla ut först"), och spärrarna för inköpsrader och lego gäller som förut.

> **Exempel:** Johan har kört kantpressen 110 i en timme på TO-1042 när operationen byts till 120. Timmen står kvar på 110 och räknas med 110:s timkostnad i efterkalkylen, medan den fortsatta tiden räknas på 120. Ställtiden på 120 planeras ändå, tills någon har rapporterat tid på 120.

#### Omplanering och historik

Varje operationsändring (lägg till, ta bort, ändrad tid, resurs eller sekvens) **planerar om orderns väntande operationer** med samma regler som **Planera** (se [Planera](#planera)):

- påbörjade operationer planeras från i dag
- låsta operationer ligger kvar
- all annan last räknas som upptagen.

En låst operation som byter resurs tappar låset, eftersom dagarna var bokade på den gamla resursen. En låst operation som bara får ny tid behåller låset och dagarna.

Planeringens varningar (sen order, kapaciteten räcker inte inom två år, operation i fel ordning, [orimligt mycket tid](#planera)) och materialets bristvarningar visas i en notisruta på kortet efter sparandet.

Alla ändringar loggas i orderns **Historik**: Material tillagt/ändrat/borttaget och Operation tillagd/ändrad/borttagen, med artikel respektive operation och resurs och vad som ändrades.

### Materialbrist vid rapportering

Inställningen **Materialbrist vid rapportering** (System → Inställningar, se [Inställningar](/hjalp/system#installningar)) styr vad som händer när en rapportering skulle dra mer material än vad som finns i lager.

- Det som jämförs är det material rapporteringen drar mot artikelns **saldo på alla lagerplatser som inte är spärrade** (se [Spärrade lagerplatser](/hjalp/lager#sparrade-lagerplatser)).
- Flera materialrader med samma artikel i en rapportering läggs ihop.
- Tjänsteartiklar kontrolleras aldrig.

| Val | Vad som händer |
|---|---|
| **Ingen kontroll** (standard) | Rapporteringen går alltid igenom. |
| **Varning** | Innan något sparas visas "Det saknas ingående delar: Plåt 2 mm (behöver 8 st, tillgängligt 3 st). Rapportera ändå?". Välj **Rapportera ändå** för att bokföra rapporteringen, eller avbryt — då sparas ingenting och formuläret står kvar som det var. |
| **Spärr** | Rapporteringen nekas och meddelandet "Det finns inte tillräckligt med ingående delar: …" visas. Fyll på lagret (eller korrigera saldot) och rapportera igen. |

Kontrollen gäller:

- utstämpling i [stämpelterminalen](/hjalp/terminal) och på **Pågående arbete**
- **Slutför** (operationen), **Slutför order** och **Förbruka** i kortet **Rapportera**
- inleverans av legorader (se [Inleverans](/hjalp/inkop#inleverans)).

**Ångra** påverkas inte — där läggs material tillbaka.

> **Exempel:** Laserskärningen på TO-1042 drar 8 st plåt 2 mm. Lagret har 3 st på hyllan och 6 st på en spärrad lagerplats. Med **Spärr** nekas rapporteringen, eftersom bara de 3 på hyllan räknas.

### Avrapportera operation

Kortet **Rapportera** har en rad per operation, sorterade efter sekvensnummer, och högst upp ett kort förklarande stycke. Kolumnrubrikerna (**Operation**, **Klart/Kvar**, **Antal klart**, **Kasserat**, **Faktisk tid (tt:mm)**) står en gång överst i kortet. På en mobil staplas raderna och varje fält har sin egen etikett.

Kolumnen **Klart/Kvar** på en operation som **Väntar** visar:

- **Klart** — antal OK som redan rapporterats, t.ex. från stämpelterminalen
- **Kvar** — orderns antal minus klart. Kasserade enheter måste göras om och minskar inte Kvar.
- **Kasserat** — när något kasserats.

Orderns planerade antal visas som tips när du håller muspekaren över siffrorna.

**Så rapporterar du en operation:**

1. Ange **Antal klart**. Fältet är förifyllt med vad som **återstår** av orderns antal, så delrapporter från stämpelterminalen räknas inte dubbelt.
2. Ange eventuellt **Kasserat** med **kassationsorsak**. Orsaken är obligatorisk när kasserat > 0. Finns det [kvalitetsorsaker](/hjalp/kvalitet#kassation-och-orsaker) för kassation väljs en **Orsak** i listan, och fritexten blir en valfri **Kommentar**.
3. Ange eventuellt **Faktisk tid**.
4. Klicka **Slutför**.

Fältet **Lagerplats för materialuttag** högst upp i kortet styr varifrån det kopplade materialet dras.

Är rutan **Rapportering** under **Rest som förslag i antalsfältet** i [System → Inställningar](/hjalp/system#installningar) omarkerad börjar **Antal klart** tomt. **Slutför** säger då "Fyll i Antal klart innan du slutför operationen." om du lämnar det tomt utan att ange kasserat.

- En klar operation visas bara som text ("Klart 5 av 5 · Klar").
- En lego-operation har samma **Slutför** som manuell väg och texten "Lego — avrapporteras vid inleverans".
- Operationen markeras **Klar** först när totalt **Antal OK** når orderns antal. Rapporterar du färre ligger den kvar som **Väntar** och kan rapporteras vidare här eller i [stämpelterminalen](/hjalp/terminal). Kasserade enheter räknas inte — de måste göras om.

> **Exempel:** TO-1042 gäller 10 diskbänkar. Lisa har stämplat ut 6 klara på svetsen, så raden visar Klart 6 och Kvar 4, och **Antal klart** föreslår 4. Hon rapporterar 3 OK och 1 kasserad och klickar **Slutför**. Svetsen ligger kvar som **Väntar** med Kvar 1, eftersom den kasserade bänken måste göras om.

**Materialet under operationen.** Under varje operation står dess kopplade material med artikelnummer, namn och förbrukat/planerat. Så länge något återstår finns ett fält **Antal** (förifyllt med det som återstår) och knappen **Förbruka** för ett manuellt uttag — även under en klar operation. Material utan operation ligger i gruppen **Vid slutrapportering** och dras när varorna levereras in. Ett fel visas direkt under den rad som misslyckades.

**Kopplat material dras automatiskt.** Material som är kopplat till operationen i beredningen (se [Artiklar](/hjalp/artiklar)) **dras automatiskt från lagret** för **antal OK + kasserat** — kasserade enheter förbrukar också komponenter:

- Order på 10 med 10 OK och 4 kasserade drar komponenter för 14 enheter.
- Rapporteras **fler** än orderns antal dras **mer** material — precis så mycket som det rapporterade kräver.
- Rapporteras färre dras materialet proportionellt.
- Har material redan förbrukats manuellt på raden fylls bara mellanskillnaden på — inget dubbeluttag.

> **Exempel:** Kantpressen på TO-1042 har en bänkskiva per diskbänk kopplad. Johan har redan förbrukat 5 skivor för hand och rapporterar sedan 6 OK och 1 kasserad. Rapporteringen kräver 7 skivor, så gawd drar bara de 2 som fattas.

**Löpande rapportering och kassationer.** Antalen kan också rapporteras löpande vid varje utstämpling i [stämpelterminalen](/hjalp/terminal). Allt ackumuleras på operationen.

- Operationstabellen visar **Antal OK** och, när något kasserats, det kasserade under (*1 kasserat*).
- Varje kassation loggas med tid, antal, orsak och anställd i sektionen **Kassationer** på detaljsidan. Orsaken visas med namn ur kvalitetsorsakerna, följd av kommentaren. Äldre kassationer visar sin fritext.
- Med rättigheten **Kvalitet** finns **Skapa avvikelse** på raden. Den öppnar en ny [intern avvikelse](/hjalp/kvalitet#ny-avvikelse) med tillverkningsorder, operation, artikel och antal ifyllda.
- Tillverkningsordern har också sektionen **Avvikelser** med ärendena som gäller den och knappen **Ny avvikelse**.

### Inleverans från sista operationen

Antal OK som rapporteras på orderns **sista operation** (den med högst sekvensnummer) är färdiga varor och **läggs i lager direkt**. Det sker:

- vid varje utstämpling i terminalen
- vid **Slutför operation** här
- när en lego-operation är sist och avrapporteras av inköpsorderns inleverans.

Det gäller bara mellanskillnaden mot det som redan lagts in, så ingenting bokförs två gånger.

- Varorna hamnar på artikelns lagerplats (eller reservplatsen `***`) och värderas som vid **Slutför order**. Är en plats vald i **Lagerplats för materialuttag** läggs de i stället där.
- Material som **inte** är kopplat till någon operation dras i samma takt: med 4 av 10 inlevererade är 4/10 av det materialet draget.
- Kasserade enheter ger inget saldo.
- En **Frisläppt** order blir **Pågår** vid första inleveransen.
- När inlevererat antal når orderns antal blir ordern **Klar** av sig själv, och historiken får raden **Slutförd** som vid **Slutför order**. Rapporteras fler än orderns antal läggs även de in. Operationer som inte hunnit rapporteras kan [efterrapporteras](#efterrapportera-pa-en-klar-order).
- Orderhuvudet visar **Inlevererat: 4 av 10** så snart något lagts in.

Rapporter på tidigare operationer lägger inte in något i lager.

> **Exempel:** Svetsen är sista operationen på TO-1042, som gäller 10 diskbänkar. Lisa stämplar ut med 4 OK, och 4 bänkar läggs i lager direkt. Orderhuvudet visar **Inlevererat: 4 av 10**, och 4/10 av det okopplade materialet är draget. När de sista 6 är rapporterade blir ordern **Klar** av sig själv.

**Lagerplats för materialuttag.** Standardvalet är **"Automatiskt"**:

- Varje komponent dras från sin egen artikels lagerplats och sedan från andra platser med saldo.
- Det som ändå inte räcker dras från artikelns lagerplats (eller reservplatsen `***`) och går minus där (se [Uttag med Automatiskt](/hjalp/lager#uttag-med-automatiskt)).

Välj en specifik plats för att dra allt därifrån i stället. På den sista operationen tar platsen då även emot de färdiga varorna.

En **spärrad** lagerplats visas i listan med *(spärrad)* och tar bara emot de färdiga varorna. Materialet tas då med Automatiskt (se [Spärrade lagerplatser](/hjalp/lager#sparrade-lagerplatser)).

En komponent som tas från flera platser ger en materialrad per plats i [Rapporteringar](#rapporteringar-och-angra). Materialtabellen visar i kolumnen **Operation** vilken operation som drar varje rad, eller **Vid slutrapportering** för okopplat material.

### Avsluta

**Slutför order** stänger ordern. Raden **Slutför order** i kortet **Rapportera** finns så snart ordern är **Frisläppt**.

- Ange antal och lagerplats. Standard är artikelns: utan val läggs de färdiga varorna på artikelns lagerplats och okopplat material tas enligt **Automatiskt**. Väljer du en plats gäller den för båda.
- **Antal** är det som läggs i lager **nu**, utöver det som redan inlevererats från sista operationen. Det förifylls med det som återstår av orderns antal.
- Material som **inte** är kopplat till någon operation dras upp till det totalt inlevererade antalet, och ordern blir **Klar**.
- Skulle ordern stängas innan hela antalet är inlevererat frågar gawd först ("Ordern stängs med 0 av 5 st inlevererade … Stäng ordern ändå?").
- Har kassationer gjort att sista operationen aldrig nådde orderns antal anger du **0** för att stänga ordern utan mer inleverans.
- En order vars sista operation nått orderns antal är redan **Klar** och behöver inte slutföras.
- En order som stängts av misstag öppnas igen med **Ångra** på raden **Slutför order** under [Rapporteringar](#rapporteringar-och-angra).

> **Exempel:** TO-1042 gäller 10 diskbänkar. Två kasserades på svetsen och görs inte om, så 8 har levererats in och ordern blev aldrig **Klar**. Du skriver 0 i **Antal** på **Slutför order**. gawd frågar först (*Ordern stängs med 8 av 10 st inlevererade …*), och ordern blir **Klar** utan mer inleverans.

**Stäng order** avslutar en Klar order. Därefter går ingenting att ångra eller [efterrapportera](#efterrapportera-pa-en-klar-order), så gawd frågar först.

### Efterrapportera på en klar order

En order blir **Klar** så snart hela antalet är inlevererat — även om tidigare operationer aldrig rapporterades. Fram till **Stäng order** går det att efterrapportera på den, så att efterkalkylen får med operationernas antal, tid och material.

- Kortet **Rapportera** finns kvar, med **Slutför** på de operationer som fortfarande **Väntar**. Texten överst säger att ordern är klar.
- Antal OK, kasserat och materialet som är kopplat till operationen bokförs som vanligt, men inga fler färdiga varor läggs in i lager — inte heller från sista operationen. Ska fler varor in ångrar du först den rapportering som gjorde ordern klar (se [Rapporteringar och Ångra](#rapporteringar-och-angra)).
- **Förbruka** och **Rapportera tid** fungerar som på en order som pågår. Raden **Slutför order** visas inte.
- En lego-operation som inlevereras på inköpsordern efter att tillverkningsordern blivit klar avrapporteras på samma sätt.
- Ordern förblir **Klar**, och efterrapporteringen syns under [Rapporteringar](#rapporteringar-och-angra) och kan ångras som vilken rad som helst.
- [Stämpelterminalen](/hjalp/terminal) visar inte en klar order — efterrapporteringen görs på TO-kortet.

> **Exempel:** Svetsaren stämplade ut alla 10 bänkar på TO-1042, så ordern blev **Klar**, men kantpressen rapporterades aldrig. Johan klickar **Slutför** på kantpressen med 10 OK och rapporterar sin tid. Efterkalkylen får med kantpressens tid och material, och inga fler bänkar läggs i lager.

### Rapporteringar och Ångra

Sektionen **Rapporteringar** på detaljsidan listar allt som rapporterats på ordern, senaste först:

| Rad | Vad det är |
|---|---|
| **Utstämpling** | varje utstämpling i terminalen, även en utan antal |
| **Slutför operation** | **Slutför** på en operation i kortet **Rapportera** |
| **Inleverans IO-…** | en lego-operation som avrapporterats av inköpsorderns inleverans |
| **Materialuttag** | **Förbruka** för hand |
| **Slutför order** | ordern slutförd med **Slutför order** |
| **Automatisk utstämpling** | tiden för någon som stämplades ut när operationen eller ordern blev klar (se [Pågående arbete](#pagaende-arbete)). Den kan ångras som en vanlig utstämpling. |
| **Rättad stämpling** | en stämpling som rättats eller lagts till i efterhand under [Ekonomi & lön → Stämplingar](/hjalp/lon#stamplingar) |
| **Manuell rapport** | tid och antal som rapporterats under [Tillverkning → Rapportera](#rapportera) |

Varje rad visar operation, **OK**, **Kasserat**, **Inlevererat**, stämplingens **Timmar**, vem som rapporterade och vilket material som drogs, med lagerplats.

En **tjänst** i strukturen bokas som förbrukad utan lagerplats och utan att något dras från lagret — [tjänster lagerförs inte](/hjalp/artiklar#artikeltyper). Den räknas ändå i efterkalkylen och i produkter i arbete som annat material.

**Ångra direkt i notisen.** Direkt efter **Slutför** på en operation i kortet **Rapportera** visar gawd en notis nere till höger, t.ex. *Rapporterat 5 OK på 10 — Laserskärning.* För administratörer och arbetsledare har den **Ångra**, som backar just den rapporteringen utan någon extra fråga. Samma sak gäller de andra raderna i kortet:

- **Förbruka** — *Förbrukat 2 st 1002.* **Ångra** lägger tillbaka materialet där det togs (och i samma batch om komponenten är batchstyrd).
- **Slutför order** — *Ordern är slutförd — 5 st inlevererade.* **Ångra** tar ut det som lades in, lägger tillbaka materialet och öppnar ordern igen.
- **Rapportera tid** — *Rapporterat 1,5 h för Anna på 10 — Laserskärning.* **Ångra** tar bort tidrapporten (inte i en låst löneperiod — då står det i notisen).

**Vad Ångra gör.** **Ångra** backar exakt det den raden bokförde, i ett svep. gawd visar först vad som kommer att hända:

- Antal OK och kasserat dras av från operationen och kassationsraden tas bort. Operationen blir **Väntar** igen om den inte längre täcker orderns antal.
- Materialet som drogs läggs tillbaka på den lagerplats det togs från. Drogs en komponent från flera platser läggs varje del tillbaka där den togs.
- Färdiga varor som lades i lager tas ut från samma lagerplats. Finns de inte kvar där — de har t.ex. redan levererats — går raden inte att ångra.
- Utstämplingens tid tas bort. Ligger tiden i en låst löneperiod går raden inte att ångra.
- En **Klar** order öppnas igen (**Pågår**, eller **Frisläppt** om inget längre är rapporterat).

En ångrad rad ligger kvar i listan, överstruken och märkt **Ångrad** med tid och vem som ångrade. **Ångra** kräver rollen admin eller arbetsledare.

En **Inleverans IO-…** ångras inte här utan hör till inköpsordern (**Ångras på IO**). Ångra inleveransen på inköpsorderkortet, så backas rapporteringen samtidigt (se [Ångra inleverans](/hjalp/inkop#angra-inleverans)).

Det som rapporterades innan loggen fanns (oktober 2026) visas som en samlad rad per operation, **Rapporterat före loggen**, och kan ångras på samma sätt.

> **Exempel:** Lisa stämplar ut med 5 OK på laserskärningen, men det var bara 4. Arbetsledaren Anna klickar **Ångra** på utstämplingen under **Rapporteringar**. De 5 tas bort från operationen, plåten som drogs läggs tillbaka på sin lagerplats och tiden tas bort, och Lisa kan rapportera 4 på nytt.

### Rapporteringslogg

**Tillverkning → Rapporteringslogg** visar allt som har rapporterats på tillverkningsordrarna i en lista, senaste först. Det är samma rader som sektionen [Rapporteringar](#rapporteringar-och-angra) på varje orderkort, men för alla ordrar på en gång.

Varje rad visar **Tid**, **Tillverkningsorder**, **Rapportering**, **Artikel**, **Operation**, **Resurs**, **OK**, **Kasserat**, **Inlevererat**, **Timmar** och **Av**. Under raden står materialet som drogs, med lagerplats, och var inlevererade varor lades.

**Rapportering** är någon av **Utstämpling**, **Slutför operation**, **Manuell rapport**, **Rättad stämpling**, **Automatisk utstämpling**, **Inleverans IO-…**, **Materialuttag**, **Slutför order** och **Rapporterat före loggen**.

**Resurs** är resursen som rapporteringen gjordes på. För en stämpling är det resursen som tiden rapporterades på, även om operationen har bytt resurs efteråt. Annars är det operationens resurs. **Slutför order** och **Materialuttag** hör inte till någon operation och har ingen resurs.

Filtrera listan med:

- **Sök** — ordernummer, artikelnummer, benämning, anställd, användare eller inköpsorderns nummer.
- **Alla rapporteringar** — en sorts rapportering.
- **Alla resurser** och **Alla anställda**.
- **Från** och **Till** — datum, båda dagarna inräknade.
- **Dölj ångrade** — utan den ligger en ångrad rapportering kvar överstruken, med när den ångrades och av vem.

Klicka på en rad för att öppna tillverkningsordern. Det är där en rapportering ångras.

Kolumnerna går att sortera, och markerar du rader med Skift-klick summerar statusraden **OK**, **Kasserat**, **Inlevererat** och **Timmar**. **Exportera** ger den filtrerade listan som CSV eller Excel, med materialet som en text per rad.

Den som får läsa tillverkningsordrar kan öppna rapporteringsloggen, även verkstadsprofilen med **Tillverkningsorder (läsläge)**. Resursfiltret och **Exportera** kräver en menyrättighet.

> **Exempel:** Du vill veta hur mycket kantpressen kördes förra veckan. Välj kantpressen i **Alla resurser**, sätt **Från** 7 dec och **Till** 11 dec och slå på **Dölj ångrade**. Markera raderna med Skift-klick, så visar statusraden summan av **Timmar** och **OK**.

### Makulera order

**Makulera order** finns på detaljsidan och i listan så länge ordern är Planerad, Frisläppt eller Pågår. Den går bara att makulera när inget är bokfört på den:

- Finns det rapporteringar med antal, material eller inleverans ångrar du dem först under [Rapporteringar](#rapporteringar-och-angra).
- Är någon instämplad måste den stämplas ut.
- Utstämplingar utan antal hindrar inte — tiden har ju lagts ned.

En makulerad order kan inte återöppnas.

> **Exempel:** TO-1042 skapades av misstag, och Johan har hunnit stämpla ut 2 OK på laserskärningen. Först ångrar arbetsledaren utstämplingen under **Rapporteringar**, så att plåten kommer tillbaka till lagret. Sedan går **Makulera order** att använda.

**Ordrar till en kundorderrad.** En tillverkningsorder som gjordes för en kundorderrad följer med när raden tas bort eller antalet sänks. Kundorderkortet föreslår att makulera den eller minska antalet (**Antal minskat** i historiken). En tillverkningsorder som behålls när raden tas bort tillverkas till lager (**Kopplingen till kundordern borttagen**). Se [När kundordern ändras](/hjalp/forsaljning#nar-kundordern-andras).

| Status | Betydelse |
|---|---|
| Planerad | Skapad men inte frisläppt; material/operationer ännu inte snapshotade. Nya ordrar frisläpps när de skapas, så statusen gäller bara äldre ordrar |
| Frisläppt | Materiallista och operationer fastställda |
| Pågår | Arbete pågår |
| Klar | Färdigrapporterad — inlevererad till lager; operationer, material och tid kan [efterrapporteras](#efterrapportera-pa-en-klar-order) |
| Stängd | Avslutad — inget mer kan rapporteras |
| Makulerad | Makulerad — inget tillverkas på ordern |

### Efterkalkyl

**Efterkalkylera** på orderns detaljsida räknar fram vad ordern faktiskt kostade:

- **Material**: verklig materialförbrukning gånger komponenternas pris.
- **Tid**: den tid som verkligen rapporterats på varje operation gånger timkostnaden den dag tiden arbetades (tidrapportens **Datum**), för resursen tiden gjordes på.

**Tiden.**

- Rapporteras tid på flera dagar med olika timkostnad räknas varje dag för sig, och specifikationen visar **Timkostnad** som snittet för operationen.
- Har operationen [bytt resurs](#andra-material-och-operationer) efter att tid rapporterats får den en rad per resurs. Tiden som gjordes på den gamla resursen står kvar där, med dess timkostnad och TO-påslag.
- Tid som rapporterades innan gawd började spara resursen på tidrapporten räknas på operationens nuvarande resurs.
- En ändrad timkostnad gäller hela dagen den ändrades och framåt, så tid som redan arbetats behåller sin timkostnad även om du efterkalkylerar om senare (se [Resurser](#resurser)).
- Har en operation ingen rapporterad tid visas en varning. Kalkylen räknar då den operationen som 0 kronor.

> **Exempel:** Svetsen på TO-1042 rapporterades 4 timmar den 30 nov, när timkostnaden var 600 kr, och 2 timmar den 1 dec, efter höjningen till 650 kr. Efterkalkylen räknar 4 × 600 + 2 × 650 = 3 700 kr, och specifikationen visar **Timkostnad** 616,67 kr, snittet för operationen.

**Materialet.** Efterkalkylen använder samma påslag som förkalkylen men en egen materialkälla, **Materialkostnad i efterkalkylen**. Båda ställs in under **System → Kalkyler**, se [System & inställningar](/hjalp/system#kalkyler). Med standardpris eller leverantörspris räknas materialet till priset (och valutakursen) som gällde när det togs ut på ordern, så efterkalkylen ger samma svar om den görs om senare.

**Spara efterkalkylen.** **Efterkalkylera** sparar ingenting av sig själv:

1. Beräkningen visas i panelen **Efterkalkyl** under verktygsraden, som hela kedjan från direkt material till försäljningspris, tillsammans med eventuella varningar.
2. Klicka **Spara kalkyl** för att lägga den som en ny rad under **Kalkyl** på kortet, med antal, material, lego, lön, självkostnad och försäljningspris. Då öppnas **Kalkylspecifikation** automatiskt.
3. **Stäng** tar i stället bort panelen utan att spara.

Klicka på **Efterkalkyl** i typkolumnen för att öppna specifikationen igen. Se avsnittet med samma namn under [Artiklar](/hjalp/artiklar#kalkyl) för vad den innehåller. Kolumnen **Per st** i panelen är delad med det inlevererade antalet och visas först när ordern är klar.

En sparad efterkalkyl kan **inte** tas bort — den är orderns facit. Förkalkyler går att ta bort, se [Artiklar](/hjalp/artiklar#kalkyl).

**Verklig kostnad.** Står materialkällan på **Verklig kostnad** värderas materialet till vad det faktiskt kostade — glidande medelpris vid förbrukningstillfället, härlett ur lagerloggen i stället för läst ur artikelns standardpris. Då mäter [Kalkylutfall](/hjalp/rapporter#kalkylutfall) hela skillnaden mot förkalkylen i både pris, mängd och tid. I [Avvikelseanalys](#avvikelseanalys) nedan prissätts kalkylerat med förkalkylens materialkälla och utfallet med efterkalkylens, så **Pris** visar också skillnaden mellan de två sätten att värdera materialet. Se [System & inställningar](/hjalp/system#kalkyler).

#### Avvikelseanalys

Under kedjan i panelen visas **Avvikelse mot kalkylerat**: vad ordern kostade jämfört med vad den borde ha kostat, delat i orsaker. Samma analys står sparad med efterkalkylen och visas som avsnittet **Avvikelseanalys** i **Kalkylspecifikation** (se [Artiklar](/hjalp/artiklar#kalkyl)).

**Kalkylerat** är orderns egna rader — materiallistan och operationerna som de ser ut när du efterkalkylerar — för det antal som faktiskt **inlevererats**.

- Materialet prissätts som förkalkylen gör det, med förkalkylens materialkälla, per den dag ordern skapades. Den dagen kallas T₀ och står i specifikationen.
- En senare prisändring på en artikel ger därför ingen avvikelse mot kalkylerat, och en sparad efterkalkyl ändras aldrig i efterhand.
- Har du ändrat material eller operationer på ordern (se [Ändra material och operationer](#andra-material-och-operationer)) är ändringen den nya planen: kalkylerat räknas på raderna som de är nu.
- Hur ordern avviker från artikelns förkalkyl visas i [Kalkylutfall](/hjalp/rapporter#kalkylutfall).

**Utfall** är efterkalkylens rader. **Avvikelse** är Utfall minus Kalkylerat: ett positivt belopp betyder att ordern blev **dyrare** än kalkylerat, ett negativt att den blev billigare. Beloppen visas med tecken och färg, och tecknet säger detsamma som färgen.

Avvikelsen delas i orsaker:

- **Pris** är skillnaden i à-pris gånger den förbrukade mängden — för material, tjänsteartiklar och lego (à-pris, ställ- och transportpris och kurs).
- **Mängd** är skillnaden i förbrukad mängd gånger kalkylerat à-pris, kassation inräknad.
- **varav kassation** visar den del av Mängd som de kasserade enheterna drog. Den ingår i Mängd och läggs inte till en gång till. varav kassation kan vara större än Mängd: förbrukades resten av materialet under det kalkylerade, drar den delen ned Mängd medan kassationen står kvar.

> **Exempel:** TO-1042 var kalkylerad med 30 kg plåt à 50 kr. Utfallet blev 33 kg à 52 kr. **Pris** blir (52 − 50) × 33 = 66 kr och **Mängd** (33 − 30) × 50 = 150 kr, tillsammans de 216 kr som materialet blev dyrare.

- **Timpris** är skillnaden i timkostnad: lönen till timkostnaden de dagar tiden arbetades, mot samma timmar till timkostnaden vid T₀. Den visas bara när någon operation har en sådan skillnad, till exempel när resursens timkostnad har höjts efter att ordern skapades, eller när tid gjordes på en annan resurs än den operationen har nu. Kalkylerat bygger då på den nuvarande resursen (bytet är en ny plan), och raden för den gamla resursen har ingen planerad tid. Skillnaden mellan resursernas timkostnad hamnar i Timpris, och resten av den tiden i tidsavvikelsen.
- **Ej uppdelad** är tidsavvikelsen: rapporterad tid mot planerad ställ- och stycktid, värderad till timkostnaden vid T₀.
- **Ställ** och **Stycke** ersätter Ej uppdelad när tiden registrerats som **Ställ** och **Produktion** (se [Tidrapporter](#tidrapporter)). Ställavvikelsen är verklig ställtid mot planerad, och resten av tidsavvikelsen är stycke. Är någon tid på operationen utan typ delas inte operationens tidsavvikelse alls: hela den hamnar under **Ej uppdelad**, och **Ej uppdelad (h)** är då alla timmar på operationen.

Specifikationen visar planerad och verklig ställtid och stycktid per operation. Rapporterade timmar är bara **Verklig tid** — fältet **Faktisk tid** på operationen läses inte.

> **Exempel:** Kantpressen på TO-1042 var planerad till 1,5 h, men Johan rapporterade 2 h. Timkostnaden var 600 kr vid T₀, så tidsavvikelsen blir 0,5 × 600 = 300 kr under **Ej uppdelad**. Höjdes timkostnaden till 650 kr innan han körde visas dessutom **Timpris** 2 × 50 = 100 kr.

- **Påslag** är skillnaden i MO- och LO-påslag, som följer av materialet och legot. Samma procent gäller på båda sidor, så påslaget har ingen egen orsak och delas inte upp. TO-påslaget ingår inte, eftersom det ligger utanför tillverkningskostnaden.

**Delarna summerar alltid till avvikelsen:** **Pris + Mängd + Timpris + Ställ + Stycke + Ej uppdelad + Påslag = Avvikelse**. Tidsavvikelsen ligger antingen under Ställ och Stycke eller under Ej uppdelad, per operation.

- **Utfall** är exakt tillverkningskostnaden (TVK) i kedjan, och **Kalkylerat** räknas fram på samma sätt ur de kalkylerade raderna.
- Varje rad avrundas till öre för sig, och öresresten mellan radernas summa och tillverkningskostnaden räknas in i **Påslag** på båda sidor. En order som gick exakt som kalkylerat har därför Påslag 0, men när raderna avviker kan Påslag visa några öre även utan MO- och LO-påslag.

**Särskilda fall:**

- Är ordern inte **Klar**, **Stängd** eller **Makulerad** står *Ordern är inte klar — kalkylerat räknas på klart antal per operation.* Då räknas varje operations tid, lego och kopplade material på antalet som operationen rapporterats klart, så pågående arbete inte syns som avvikelse. Kalkylerat är då inte slutgiltigt.
- En **Makulerad** order räknas som slutlig på det inlevererade antalet, normalt 0. Tid som rapporterats på den finns kvar efter makuleringen, och den syns då som avvikelse: ställtiden räknas som kalkylerad när operationen har arbetats, resten är Ej uppdelad (eller Ställ och Stycke när tiden har typ).
- En legooperation utan inlevererad inköpsorder räknas i efterkalkylen på styckpris gånger klart antal, plus ställ- och transportpris när operationen har arbetats eller ordern är klar med något inlevererat. Kalkylerat tar ställ- och transportpriset efter samma regel. En legooperation som inte har arbetats kostar alltså ingenting och ger ingen avvikelse, inte heller på en makulerad order eller en order som stängts med 0 inlevererade.
- Material som saknas (planerat men aldrig draget) ger en negativ Mängd. En kortstängd order värderas på det som inlevererats, så ett kasserat eller aldrig tillverkat antal blir avvikelse.
- En efterkalkyl som sparades innan analysen fanns saknar den: specifikationen säger *Sparad före avvikelseanalysen — efterkalkylera och spara igen för att få den.* Det går bra, för alla efterkalkyler sparas som nya rader.

**Underliggande nivåer.** Efterkalkylen räknar aldrig om underliggande nivåer. **Räkna om underliggande nivåer** hör till förkalkylen (se [Artiklar](/hjalp/artiklar#kalkyl)): ett halvfabrikat som ordern faktiskt förbrukat är en riktig lagerförd artikel som tagits in till ett pris, och det priset är vad efterkalkylen ska visa.

Kalkylen räknas aldrig om i efterhand. Ändrar du inställningar gäller det från nästa beräkning, och gamla kalkyler står kvar med de påslag de kördes med. En ändrad timkostnad gäller från den dag den ändrades, så den påverkar bara tid som arbetas från och med den dagen.

### Efterkalkylera flera

**Tillverkning → Efterkalkylera flera** (`/tillverkning/efterkalkylera`) efterkalkylerar många tillverkningsordrar i ett svep:

1. Välj ett urval.
2. Titta på hur varje order avviker mot kalkylerat.
3. Spara de efterkalkyler du vill behålla.

Varje order räknas exakt som med **Efterkalkylera** på TO-kortet (se [Efterkalkyl](#efterkalkyl)). Sidan kräver behörigheten **Tillverkning**. Ett läskonto kan titta på urvalet men inte spara.

#### Urval

- **Senaste inleverans från** och **till** — datumen (inklusive) då ordern senast togs in till lager, räknat som svenska dagar. En ångrad inleverans räknas inte. Ordrar som aldrig fått något inlevererat, till exempel en makulerad, faller utanför ett datumurval.
- **Artikel** — en enskild artikel, eller **Artikelnummer från/till** för ett intervall (båda inklusive, tecken för tecken som i artikelregistret). Välj ett av dem: har du valt en artikel används inte intervallet.
- **Varugrupp**.
- **Status** — kryssrutor för **Planerad**, **Frisläppt**, **Pågår**, **Klar**, **Stängd** och **Makulerad**. Förvalt är **Klar** och **Stängd**, och minst en status måste vara vald. En order som inte är klar får en preliminär efterkalkyl: **Kalkylerat/st** och **Efterkalkyl/st** visas som *Ej klar*, men raden kan sparas.

Högst 500 ordrar kan efterkalkyleras åt gången. Blir urvalet större visas ett felmeddelande och ingenting beräknas — snäva in det med datum, artikel eller varugrupp.

**Visa urval** listar ordrarna som urvalet träffar, utan att räkna något: **TO-nummer** (länk till ordern), **Artikel**, **Status**, **Senaste inleverans** och om ordern redan har en sparad **Efterkalkyl**. Överst står hur många ordrar urvalet har (*Urvalet har 12 ordrar*). Ändrar du urvalet försvinner listan. **Dölj** stänger den.

#### Tabellen

Klicka **Efterkalkylera** (knappen visar **Beräknar…** medan det pågår). Inget sparas ännu. Tabellen har en rad per order:

- **TO-nummer** (länk till TO-kortet), **Artikel**, **Status** och **Senaste inleverans**.
- **Inlevererat** — det antal som per styck-siffrorna delas med.
- **Kalkylerat/st** — ordens kalkylerade kostnad per styck: samma **Kalkylerat** som [Avvikelseanalys](#avvikelseanalys) på TO-kortet visar, alltså ordens egna rader prissatta den dag ordern skapades. Det är alltså inte artikelns senaste förkalkyl.
- **Efterkalkyl/st** — vad ordern faktiskt kostade per styck (tillverkningskostnaden).
- **Avvikelse/st** — Efterkalkyl minus Kalkylerat, i kronor och procent av Kalkylerat. Positivt betyder att ordern blev dyrare än kalkylerat. Saknas någon sida, eller är Kalkylerat 0, står *—* eller bara beloppet.
- **Senaste efterkalkyl** — datum och tid för orderns senaste sparade efterkalkyl, om det finns någon.

En order som inte går att räkna visar felet på raden och kan inte markeras. Varningar från efterkalkylen står under artikeln.

Alla ordrar är markerade när tabellen visas, utom de som redan har en sparad efterkalkyl — vill du spara en ny för dem markerar du dem själv. Kryssrutan i rubriken markerar eller avmarkerar alla.

#### Spara markerade

**Spara markerade (N)** sparar en ny efterkalkyl för varje markerad order, precis som **Spara kalkyl** på TO-kortet — den räknas om vid sparandet.

- Resultatet visar hur många som sparades och, för de ordrar som inte gick, vilket fel det blev. Övriga sparas ändå.
- Därefter räknas tabellen om så att **Senaste efterkalkyl** visar det som just sparades, och inget är markerat, så ett andra klick inte sparar samma kalkyler igen.
- Sparade efterkalkyler kan inte tas bort, se [Efterkalkyl](#efterkalkyl).

**Inga priser sätts.** Spara markerade sparar bara efterkalkylerna under **Kalkyl** på respektive artikel. Standardpris och försäljningspris sätts fortfarande från en enskild kalkyl på artikelkortet.

> **Exempel:** Vid månadsskiftet vill du efterkalkylera allt som blev klart i november. Du sätter **Senaste inleverans från** 1 nov och **till** 30 nov och behåller statusarna **Klar** och **Stängd**. **Visa urval** säger *Urvalet har 37 ordrar*, och tre av dem har redan en efterkalkyl. Efter **Efterkalkylera** är de 34 andra markerade, och **Spara markerade (34)** sparar dem.

### Täcks av och Går till

I tabellen **Material** på TO-kortet visar kolumnen **Täcks av** vad som täcker varje materialrad, en rad per källa:

- *Lager*
- *IO-123 · 2026-11-20* — en inköpsorder. En inköpsorder i utkast står som *(utkast)*.
- *TO-456 · 2026-11-18* — en tillverkningsorder.
- *Inget* — varken lager eller någon order täcker raden.

Ordernumren är länkar till kortet. Täcks raden av flera källor, eller delvis, visas antalet på varje rad. Hur mycket som saknas står i radens etikett, *Saknas 12 st*. Kommer en källa efter att materialet behövs står *N dagar för sent* i varningsfärg, och saknar den datum står *saknar datum*. Lagret är aldrig sent.

Raden får också en etikett under artikeln — **I lager**, **Kommer …**, **Datum saknas**, **Sent**, **Saknas …** eller **Förbrukat** — se [Kortets grupper](#kortets-grupper).

> **Exempel:** TO-1042 behöver 10 diskhoar och ska starta onsdag 16 dec. **Täcks av** visar *Lager* med 6 st och *IO-1024 · 2026-12-18* med 4 st. Inköpsordern kommer två arbetsdagar efter att hoarna behövs, så den raden får *2 dagar för sent*.

Sektionen **Går till** visar åt andra hållet vilka behov ordern själv täcker: kundorder eller tillverkningsorder, **Behovsdatum**, **Antal** och *N dagar för sent* när ordern inte hinner. Det som blir över står som *Till lager 10 st*, och ett negativt lagersaldo visas som *Negativt lagersaldo*. Sektionen visas så länge ordern har något kvar att tillverka.

Kopplingen är härledd — den räknas fram varje gång kortet visas och ingenting är reserverat. Den kan därför ändras när ett tidigare behov kommer in: lager och ordrar fördelas på behoven i datumordning, det tidigaste behovet först.

**Hör till.** En tillverkningsorder som skapats för en annan med [Strukturorder](#strukturorder) eller [Order på det som saknas](#order-pa-det-som-saknas) hör till den. Den täcker alltid den orderns material först, även om en annan order behöver artikeln tidigare. Bara det som blir över fördelas i datumordning. Kortet har raden **Hör till:** med en länk, och i listan **Tillverkning → Ordrar** står *Hör till TO-…* under artikeln.

- När ordern är färdigrapporterad ligger antalet i lagret som vanligt, och lagret fördelas i datumordning.
- Stängs eller makuleras ordern som den hör till fördelas den som alla andra. Raden **Hör till:** står kvar med statusen inom parentes.
- Makulerar du en order makuleras inte de som hör till den. Det gör du på var och en.

> **Exempel:** TO-1042 tillverkar 10 diskbänkar. **Går till** visar KO-5012 med 6 st och *Till lager 4 st*. Finns inget i lager och kommer en ny kundorder på 3 st med ett tidigare behovsdatum än KO-5012, tar den sina 3 st av TO-1042 först. Nästa gång kortet visas står den nya ordern med 3 st, KO-5012 med 6 st och *Till lager 1 st*.

Länken **Visa strukturen** vid rubriken **Material** öppnar [Struktur](#struktur): hela trädet under ordern — halvfabrikatens tillverkningsordrar med sitt eget material, nivå för nivå — med de planerade dagarna på en dagaxel.

### Halvfabrikat sent

Märket **Halvfabrikat sent** visas när en tillverkningsorder för ett halvfabrikat som ordern behöver blir klar efter att behovet uppstår. Det syns:

- på TO-kortet, bredvid **Sen**
- i listan **Tillverkning → Ordrar** — filtrera med statusvalet **Halvfabrikat sent**
- i Beläggningen.

Det gäller frisläppta och pågående ordrar — samma ordrar som kan bli **Sen**. Halvfabrikatets klardatum är planens slutdatum, annars **Planerat färdigdatum** — samma datum som avgör **Sen**. Lager är aldrig sent. En sen inköpsorder eller saknat material ger i stället **Material sent** respektive **Material saknas** (nedan).

> **Exempel:** Diskbänken på TO-1042 behöver ett underrede, som tillverkas på TO-1043. Planen säger att TO-1043 blir klar efter att TO-1042 behöver underredet, så TO-1042 får märket **Halvfabrikat sent**.

### Material sent och Material saknas

Bredvid **Halvfabrikat sent** visar TO-kortet, listan **Tillverkning → Ordrar** och Beläggningen ytterligare två märken för orderns eget material:

- **Material saknas** — en materialrad har ett antal som varken lagret eller någon inköps- eller tillverkningsorder täcker. Det gäller också ett halvfabrikat som saknar tillverkningsorder. **Order på det som saknas…** på kortet skapar det som fattas, se [Order på det som saknas](#order-pa-det-som-saknas).
- **Material sent** — materialet är beställt, men inköpsordern kommer efter att ordern ska starta (bekräftat leveransdatum, annars önskat).

Märkena räknas fram ur samma koppling som **Täcks av** och ändrar ingenting: **Planera** väntar inte på materialet.

På kundordern räknas samma märken för hela kedjan under raden och gör ordern till **Leverans i fara**, se [Leveransläge](/hjalp/forsaljning#leveranslage). Inköpsordern visar samma sak från andra hållet i raden **Till**, se [Till — vad raden täcker](/hjalp/inkop#till-vad-raden-tacker).

> **Exempel:** I exemplet ovan, där IO-1024 med 4 diskhoar kommer 18 dec, får TO-1042 märket **Material sent**. Hade de 4 hoarna inte varit beställda alls hade märket varit **Material saknas**.

### Flytta halvfabrikaten

Knappen **Flytta halvfabrikaten…** (behörighet Tillverkning, bara på en öppen order) finns när något halvfabrikat bör få nytt färdigdatum.

Dialogen **Flytta halvfabrikaten** listar tillverkningsordrarna med indrag per nivå — halvfabrikatets egna halvfabrikat står under det. Varje rad har **Nuvarande färdigdatum**, **Föreslaget färdigdatum** och en kort orsak:

- *Sen för ordern*
- *Behövs tidigare*
- *Kan bli klar senare*
- *Saknar färdigdatum*.

**Förslaget** är arbetsdagen före det tidigaste behovet bland alla behov ordern täcker, så en flytt gör aldrig ordern sen för ett annat behov.

- Går en order också till andra behov står *går också till andra behov*, och den är inte förvald.
- *hinner inte* betyder att förslaget är första möjliga dag med ledtiden och ändå ligger efter behovet.
- En sen order vars färdigdatum redan ligger före behovet får inget förslag — då är det planen eller kapaciteten som gör den sen.

**Så flyttar du:**

1. Avmarkera de rader som inte ska flyttas. Avmarkerar du en rad avmarkeras och inaktiveras de ordrar som hör under den.
2. Tryck **Flytta** (avstängd utan markerade rader) och bekräfta.
3. Bara **färdigdatum** ändras. Kör **Planera** i Beläggningen för att lägga om dagarna, som dialogen påminner om.

Har något datum ändrats under tiden visas ett felmeddelande och raderna läses in på nytt.

> **Exempel:** Storkök Norr vill ha KO-5012 tidigare, och du flyttar fram TO-1042:s **Planerat färdigdatum** och sparar. Dialogen visar underredet TO-1043 med ett tidigare **Föreslaget färdigdatum** och orsaken, till exempel *Behövs tidigare*. Du trycker **Flytta**, bekräftar och kör sedan **Planera** i Beläggningen.

Ska även **dagarna** läggas om — halvfabrikaten först och ordern när dess material är klart — använder du **Planera om strukturen…** på TO-kortet (frisläppt eller pågående order, behörighet Tillverkning; är ett ändrat **Planerat färdigdatum** inte sparat är knappen avstängd). På en bred skärm kan knappen ligga i kortets meny **⋯**. Se [Planera om strukturen](#planera-om-strukturen).

### Order på det som saknas

**Order på det som saknas…** på TO-kortet tillverkar och köper det tillverkningsordern fortfarande saknar, i ett svep:

- tillverkningsordrar för halvfabrikaten hela strukturen ned
- inköpen av materialet per leverantör
- legooperationerna — orderns egna som inte är beställda och de nya halvfabrikatens.

Knappen finns på en order i **Frisläppt** eller **Pågår**, med behörighet Tillverkning eller Inköp. Saknas något står det också under rubriken **Material**: *Saknar order: 1 tillverkningsorder och 4 inköpsrader hos 2 leverantörer*, med samma knapp. Är ett ändrat **Planerat färdigdatum** inte sparat är knappen avstängd — allt räknas från det sparade datumet. Samma dialog öppnas från orderns meny i [Struktur](#struktur).

#### Förhandsvisningen

Dialogen **Order på det som saknas** visar först vad som kommer att hända, och inget skapas förrän du klickar på knappen längst ned.

- **Tillverkas** visar halvfabrikatens tillverkningsordrar med indrag per nivå: artikelnummer och benämning, **Antal** och **Färdigdatum** (*hinner inte* när datumet inte räcker, *saknar datum* när behovet saknar datum). Färdigdatumet är arbetsdagen före dagen ordern ovanför startar.
- **Köps** visar materialet grupperat per leverantör (artikelns huvudleverantör) med **Antal**, **Behövs** (dagen tillverkningsordern som materialet går till startar) och **Önskat leveransdatum** på inköpsraden — arbetsdagen före, eller det tidigaste leverantören hinner (*hinner inte före behovet*). Både tillverkningsorderns eget material och de nya halvfabrikatens köps. Har leverantören en inköpsorder i **Utkast** läggs raderna på den äldsta (*läggs till på utkastet IO-…*), annars blir det en ny inköpsorder.
- **Lego** visar legooperationerna per legoleverantör med dagen godset är **Tillbaka**: tillverkningsorderns egna (*Op 20 på TO-…*, det antal som inte redan är beställt) och de nya halvfabrikatens (*Op 20 på den nya tillverkningsordern*). Datumet räknas som när legot beställs från operationsraden: bakåt från färdigdatumet genom operationerna efter legot, men aldrig tidigare än legoleverantören hinner (*hinner inte*).
- **Lagerstyrt** visar lagerstyrda artiklar som ordern saknar (se **Styrning** i [Artiklar](/hjalp/artiklar#lager)), köpta eller tillverkade. De köps eller tillverkas inte per order, och inget under en lagerstyrd artikel skapas heller. Se **Fyll på nu** nedan.
- **Saknar leverantör** listar det som skulle köpas men saknar huvudleverantör (eller en legooperation utan leverantör) — det köps inte här.
- Nedanför står noteringar, till exempel inaktiva artiklar (*… är inaktiv — ingen tillverkningsorder* / *… är inaktiv — inget inköp*), variantmallar, beställningsvaror och artiklar utan struktur och rutt.

Antalen nettas som i Tillverkningsförslag: lager och öppna ordrar som tidigare behov inte redan tar räknas av, ordermultipel och **Avrundning** tillämpas, och ett avrundningsöverskott räcker till ett senare behov av samma artikel. [Prognos](/hjalp/lager#prognos) räknas inte som behov här. Knappen säger vad som skapas, till exempel **Skapa 1 TO och 2 IO**.

> **Exempel:** TO-1042 på 10 diskbänkar saknar underredet, som ingen tillverkningsorder finns för, och 4 diskhoar. Under **Tillverkas** står underredet med 10 st och under **Köps** diskhoarna hos sin huvudleverantör. Har leverantören redan ett utkast står raden som *läggs till på utkastet IO-1024*. Ingenting skapas förrän du klickar på knappen längst ned.

**Fyll på nu.** Under varje lagerstyrd artikel står kryssrutan **Fyll på nu** (urkryssad från början) och det som Inköpsförslag eller Tillverkningsförslag föreslår för artikeln just nu (*Förslag nu: köp 20 (behov, senast …)*). Kryssar du i **Fyll på nu** skapas artikelns påfyllnad direkt efter resten.

- Det du kryssar i är artikeln, inte de visade förslagen. Antal och datum räknas om när de nya tillverkningsordrarna har skapats, så påfyllnaden följer deras verkliga start.
- Det som skapas är det som behövs **fram till orderns behov**: artikelns förslag till och med veckan då tillverkningsordern och de nya tillverkningsordrarna behöver artikeln, plus påfyllnaden av säkerhetslagret och beställningspunkten.
- Senare behov — andra ordrars senare veckor, prognosveckor längre fram och behov utan datum — skapas inte här utan står kvar i Inköpsförslag och Tillverkningsförslag. Förslagsrader som väntas stå kvar är märkta *· väntas stå kvar i Inköpsförslag* (eller *Tillverkningsförslag*). Det är en uppskattning, eftersom veckan räknas om när ordrarna har skapats.

#### När ordrarna skapas

Allt skapas i ett svep och allt eller inget. Har läget ändrats sedan dialogen öppnades — någon annan skapade en order, ett utkast tillkom — skapas ingenting, och dialogen visar den nya förhandsvisningen med texten *Läget har ändrats sedan förhandsvisningen*.

Efteråt visar dialogen inköpsordrarna med **Ladda ner PDF**, **Skriv ut** och **Maila**, och tillverkningsordrarna med länkar. Inköpsordrarna är **Utkast** — granska och skicka dem som vanligt (se [Inköp](/hjalp/inkop#inkopsorder)). Tillverkningsorderns historik får raden **Order på det som saknas**.

Påfyllnaden skapas efter det andra, och dess ordrar står i samma lista.

- Hinner en påfyllnad inte fram till behovet står det bland varningarna under listan, med ordernummer och artikel.
- Behöver en ikryssad artikel ingen påfyllnad längre när ordrarna är skapade — någon annan hann beställa, eller bara senare behov återstår — säger dialogen det, till exempel *100134-1 behöver inte fyllas på längre.* Det är inget fel, och ingenting skapas för artikeln.
- Gick en påfyllnad inte att skapa står orsaken i rött: *Påfyllnaden kunde inte skapas för … (…). Skapa den i Inköpsförslag eller Tillverkningsförslag.* Det andra är då redan skapat.

**Behörighet:** tillverkningsordrar kräver Tillverkning och inköp Inköp eller Tillverkning — dialogen säger till när du saknar något av det.

### Strukturorder

**Strukturorder…** på TO-kortet skapar en tillverkningsorder på varje tillverkad artikel i orderns struktur, alla nivåer ned. Den tar med det som [Order på det som saknas](#order-pa-det-som-saknas) hoppar över: lagerstyrda artiklar och det som redan finns i lager eller på en annan order.

Knappen finns på en order i **Frisläppt** eller **Pågår**, med behörigheten Tillverkning. Samma lista öppnas av sig själv när du väljer **Strukturorder** när ordern skapas, se [Underartiklar](#underartiklar).

**I listan** står en rad per tillverkningsorder, med indrag per nivå:

- **Antal** är hela behovet. Lagersaldot dras inte av, men artikelns **Avrundning** gäller. **Orderkvantitet** används inte.
- **Färdigdatum** är arbetsdagen före dagen ordern ovanför startar. Det står *hinner inte* när datumet inte räcker.
- *25 ST i lager* visar saldot, så att du kan välja bort en rad som inte behöver tillverkas. *Täcks redan av TO-…* betyder att en annan tillverkningsorder är på väg och räcker till behovet.
- *Finns redan: TO-…* är en order som redan hör till den här. Den skapas inte en gång till, så du kan öppna listan igen när något har tillkommit i strukturen.

**Så gör du:**

1. Bocka ur de rader som inte ska tillverkas. Raderna under en urbockad rad följer med.
2. Ändra **Antal** om det behövs. Raderna under räknas om efter det nya antalet.
3. Klicka på knappen längst ned, till exempel **Skapa 4 tillverkningsordrar**.

Alla ordrar skapas eller ingen. Har något ändrats sedan listan räknades fram skapas inget, och du får se den nya listan. De nya ordrarna frisläpps och planeras direkt och **hör till** ordern ovanför sig i strukturen, se [Täcks av och Går till](#tacks-av-och-gar-till).

**Materialet köps inte här.** Det som saknas finns i [Inköpsförslag](/hjalp/inkop#inkopsforslag), eller under **Order på det som saknas…** på varje tillverkningsorder.

- En artikel som sitter på två ställen i strukturen får en tillverkningsorder för varje ställe.
- En fantomartikel får ingen egen order. Det som ingår i den räknas till ordern ovanför.
- En inaktiv artikel, en konfigurerbar mall och en artikel utan struktur och rutt hoppas över och står som en notering under listan.

> **Exempel:** TO-1042 gäller 10 diskbänkar. Diskbänken har ett underrede, och underredet har fyra ben. Listan visar underredet med 10 st och benen, ett steg in, med 40 st. Det finns redan 100 ben i lager, så du bockar ur dem och klickar **Skapa 1 tillverkningsorder**. TO-1043 på 10 underreden skapas och hör till TO-1042.

### Ritningar och revisioner

När ordern frisläpps sparas vilka revisioner den byggs efter: artikelns aktiva revision och varje ritnings aktiva revision med dess fil (se [Revisioner](/hjalp/artiklar#revisioner)).

Kortet **Ritningar** på tillverkningsordern visar dem:

- **Artikelrevision**
- en rad per ritning med **Revision** och **Fil** (länken öppnar filen)
- artikelns **Övriga filer**.

Utskriften, legoinköpets mejl och terminalen använder samma revisioner, även om en nyare aktiveras sedan.

- **Ny revision sedan frisläpp.** Har en ny revision aktiverats, en ritning tillkommit eller tagits bort efter frisläppet får gruppen en gul kant och **Ny revision** i rubriken, det står ovanför tabellen, och kolumnen **Gällande nu** visar den nya revisionen med länk till dess fil (*samma* när inget ändrats).
- **Uppdatera till gällande revisioner** (frisläppt eller pågående order) låter ordern ta de gällande revisionerna efter en bekräftelse. Ändringen loggas i orderns historik som **Revisioner uppdaterade** med raden före och efter.
- En äldre order som redan var klar eller stängd när revisionerna började sparas har inga sparade revisioner och visar de gällande.
- Kortet visas inte när artikeln saknar både revisioner, ritningar och filer.

> **Exempel:** TO-1042 frisläpptes med ritningen R-3004 i revision 2. Dagen efter aktiverar konstruktören revision 3 med ett ändrat hålmönster. Kortet visar **Ny revision sedan frisläpp**, och **Gällande nu** visar revision 3, men verkstaden fortsätter skriva ut revision 2 tills du väljer **Uppdatera till gällande revisioner**.

### Skriv ut TO

**Skriv ut TO** överst på tillverkningsorderns detaljsida öppnar utskriftsdialogen för underlaget som lämnas till operatören (se [Utskrifter](/hjalp/komma-igang#utskrifter)). **Ladda ner PDF** bredvid sparar samma underlag som fil.

Underlaget innehåller:

- Företagsuppgifter och logotyp, ordernummer, status, artikel och antal att tillverka samt eventuell anteckning.
- Raden **Kundorder:** med kundorderns ordernummer och kundens namn, när ordern är skapad från en kundorderrad (se [Skapa från kundorder](#skapa-fran-kundorder) ovan).
- Raden med revisionerna ordern byggs efter under artikeln, t.ex. *Revision B · Ritningar: R-1001 rev 2, R-1002-SVETS rev A* (se [Ritningar och revisioner](#ritningar-och-revisioner)), och under en operation med valda ritningar eller filer raden *Ritning: R-1002-SVETS rev A · Fil: monteringsanvisning.pdf*.
- **Operationer** och **Material**, se nedan.
- **Filerna** sist i dokumentet, PDF:er som extra sidor och JPEG/PNG som en sida var: ritningarna och de andra filerna som är ikryssade för **Tillverkning** på artikelkortet (se [Filer som följer med på dokument](/hjalp/artiklar#filer-som-foljer-med-pa-dokument)), i den revision ordern byggs efter. En DXF skrivs inte ut. Går en fil inte att läsa står det *Filen kunde inte skrivas ut* på en egen sida.

**Välj andra filer för en utskrift.** I gruppen **Ritningar** på kortet står hur många filer som följer med, till exempel *2 filer följer med utskriften · Ändra*. Klicka på den, kryssa i eller ur och välj **Skriv ut** eller **Ladda ner PDF**. Valet gäller bara den utskriften. Nästa gång följer filerna från artikelkortet med igen.

> **Exempel:** Lisa ska montera om TO-1042 och behöver även provningsprotokollet, som inte är ikryssat för **Tillverkning**. Du klickar på **Ändra**, kryssar i protokollet och skriver ut. Artikelns val är oförändrat.

**Operationer** med ställtid, stycktid, beräknad tid och en signaturkolumn att bocka av i:

- Kolumnen **Operation** visar resursens tresiffriga kod följd av operationens **Beskrivning**. Saknas beskrivning står resursens namn där i stället (se [Artiklar](/hjalp/artiklar#beskrivning-pa-operationen)).
- Har operationen en **Kommentar** som är märkt **Skriv ut på arbetskortet** skrivs texten under sin operationsrad (se [Artiklar](/hjalp/artiklar#kommentar-pa-operationen)).
- Har operationen en **Packinstruktion** skrivs den **alltid** ut under operationsraden med prefixet "Packning: ", oavsett om **Skriv ut på arbetskortet** är ikryssad (se [Artiklar](/hjalp/artiklar#packinstruktion-pa-operationen)).
- Beskrivningen, kommentaren och packinstruktionen är de som gällde när ordern frisläpptes.
- Stycktid visas i den enhet operationen bereddes i — "7 st/h" i stället för "8,5714 min" när beredningen är växlad till **st/h**, och "45 sek" i stället för "0,75 min" när den är växlad till **sek/st** (se [Tidsenhet på operationen](/hjalp/artiklar#tidsenhet-pa-operationen)).
- Beräknad tid är alltid i minuter, eftersom den är en totalsumma, inte en hastighet.
- Tiderna skrivs med högst två decimaler och utan onödiga nollor — "10 min", "6 min" och "8,57 min".

**Material** med enhet, planerat och uttaget antal (i radens enhet) plus signaturkolumn, samt en rad för "Utförd av / Datum":

- Kolumnen **Op** visar sekvensnumret för operationen som drar materialet (motsvarande materialtabellens kolumn **Operation**, se [Avrapportera operation](#avrapportera-operation) ovan). Ett streck ("—") betyder att materialet dras vid slutrapportering i stället.
- Materialraderna är sorterade efter denna operation, sedan artikelnummer.

I stämpelterminalen heter samma utskrift **Skriv ut arbetsorder**, och terminalen kan skriva ut den av sig själv när någon stämplar in, se [Skriv ut arbetsorder](/hjalp/terminal#skriv-ut-arbetsorder).

Ordern kan skrivas ut i alla statusar. En äldre order som står kvar som **Planerad** har ännu inte fått någon materiallista eller några operationer, och då står det i dokumentet att operationer respektive material saknas (*Inga operationer — ordern är inte frisläppt än.* och *Inget material — ordern är inte frisläppt än.*). En order för en beställningsvara får däremot sina operationer och sitt material redan när den skapas (se [Tillverkningsorder för beställningsvara](#tillverkningsorder-for-bestallningsvara)), så den skrivs ut med dem i alla statusar.

### Pallkort

Ett **pallkort** är lappen som läggs på pallen när en operation rapporterats. Det skrivs ut på **övre halvan** av ett stående A4, så att arket kan vikas på mitten (en streckad viklinje visar var) och hela kortet syns på pallen. Överst står företagets logotyp, och under den ett inramat kort med ett svart rubrikband: **PALLKORT** till vänster och till höger **TILL KUND** eller **INTERNT**, beroende på var pallen är på väg.

| Kort | När | Kortet visar |
|---|---|---|
| **TILL KUND** | **Sista operationen** på en order som är skapad från en kundorderrad (se [Skapa från kundorder](#skapa-fran-kundorder) ovan): pallen är klar för kund | **Artikelnummer**, **Benämning**, **Kund**, **Leveransadress** (när kundordern har en vald leveransadress), **Kundens ordernummer** (ett streck när kundordern saknar sådant), **Vårt kundordernummer** och **Antal** |
| **INTERNT** | **Övriga operationer** (och sista operationen på en order utan kundorderkoppling): pallen går vidare internt | **Artikelnummer**, **Benämning**, **Tillverkningsorder**, **Nästa operation** (sekvensnummer och beskrivning; ett streck när ingen operation följer) och **Antal** |

Längst ner i ramen står **Datum** (när rapporteringen gjordes), **Rapporterad av** (utelämnas när rapportören är okänd) och **Referens** (tillverkningsordern och operationen).

Beroende på inställningen **Kod på pallkort** (se [Inställningar](/hjalp/system#installningar) och kundkortets fält **Kod på pallkort**) får artikelnumret och ordernumret även en **Streckkod** (Code 128) eller en **QR-kod**. Med **Ingen** trycks inga koder. En streckkod ritas inte för ett nummer med å, ä eller ö.

**Automatiskt pallkort.** Pallkortet öppnas **automatiskt i en ny flik**:

- efter en lyckad **Slutför** på en operationsrad i kortet **Rapportera** på orderns detaljsida, med det antal som just rapporterades
- på samma sätt efter en utstämpling **med antal** (**Antal OK** > 0) i [stämpelterminalen](/hjalp/terminal). En utstämpling utan antal öppnar inget kort.

Det automatiska kortet är rapporteringens eget och bär därför rapporteringens tid och rapportör.

**Skriva ut igen.** Blockerar webbläsaren fliken, eller behöver du fler kort eller ett annat antal, finns det två vägar för omutskrift:

- **Pallkort** i operationsradens **⋯**-meny i operationstabellen (i läsläge och på en klar order knappen **Pallkort** på raden) öppnar dialogen **Pallkort**.
- Knappen **Pallkort** på en rad i sektionen **Rapporteringar** skriver ut kortet för just den rapporteringen, med rapporteringens antal, tid och rapportör. Samma dialog med kolli gäller. Knappen finns på operationsrapporter med **OK** större än 0 som inte är ångrade.

**Dialogen Pallkort:**

1. **Totalt antal** är förifyllt med operationens **ackumulerade** antal OK (orderns antal när inget är rapporterat än).
2. Ange **Antal kolli** (1–50). Totalen fördelas jämnt på en lista **Kolli 1**, **Kolli 2** …, där du kan skriva eget antal per kolli.
3. Klicka **Skriv ut** för att öppna PDF:en i en ny flik, eller **Avbryt**.

- Varje kolli blir ett kort, och kortet visar alltid vilket kolli det är, t.ex. "Kolli 2 av 3" — även "Kolli 1 av 1" när bara ett kort skrivs ut, också vid den automatiska utskriften.
- En rad under listan visar om kollina stämmer med totalen, hur många som är **kvar att fördela** eller hur många som är **för mycket**, och om något kolli saknar antal (*Varje kolli måste ha ett antal*).
- **Skriv ut** är avstängd när något kolli saknar antal, och även när kollina inte stämmer med totalen — om inte systeminställningen **Tillåt utskrift av pallkort även om kollina inte stämmer med totalt antal** är på (se [Inställningar](/hjalp/system#installningar)).

> **Exempel:** TO-1042 är gjord från KO-5012 åt Storkök Norr. Lisa stämplar ut med 20 hyllplan på den sista operationen, och ett pallkort **TILL KUND** med Kolli 1 av 1 öppnas automatiskt. Hyllplanen ska delas på två pallar, så hon väljer **Pallkort** i radens **⋯**-meny, skriver 2 i **Antal kolli** och får två kort med 10 st var, "Kolli 1 av 2" och "Kolli 2 av 2".

Ordern måste ha operationer: en äldre, ännu inte frisläppt order som står kvar som **Planerad** har inga att skriva kort för (en order för en beställningsvara har sina operationer redan när den skapas). Du kan skriva ut pallkort även med en användare som bara har läsrättighet.

Även utleveransen skriver pallkort — se [Utleverans](/hjalp/forsaljning#utleverans).

### Orderns historik

Sektionen **Historik** längst ner på orderkortet visar orderns egna händelser (statusövergångar och ändringar av leveransdatum/produktionsgrupp) — se [Händelselogg](/hjalp/system#handelselogg).

- Första raden är **Skapad**, med artikelnummer, antal, planerat färdigdatum och kundordern ordern skapades för.
- Den följs direkt av **Frisläppt**, eftersom en ny tillverkningsorder frisläpps när den skapas.
- Det gäller alla sätt att skapa en order: **Ny tillverkningsorder**, **Skapa TO** på kundorderraden, **Skapa ordrar** i Inköpsförslag och Tillverkningsförslag, Leveranstidskontrollens reservation och **Order på det som saknas** (på kundorder och tillverkningsorder).
- Ordrar som skapades före 2026-11-08 har bara raden **Frisläppt**.

## Tillverkningsförslag

**Tillverkning → Tillverkningsförslag** visar vad som behöver tillverkas och när — tillverkade artiklar och [konfigurerade kundorderrader](#konfigurerade-kundorderrader) — och skapar tillverkningsordrarna.

- Det som ska köpas, köpta artiklar och lego, visar [Inköpsförslag](/hjalp/inkop#inkopsforslag) under **Inköp**.
- Båda bygger på samma beräkning av nettobehovet per artikel, och reglerna i det här avsnittet gäller båda.
- Allt beräknas ur order- och lagerdata — inget behov lagras i databasen.

**Skapa tillverkningsordrarna först och inköpen sedan.** Materialet till ett tillverkningsförslag som inte är skapat än finns redan med bland inköpsförslagen (se [Härlett behov i flera nivåer](#harlett-behov-i-flera-nivaer)), och Inköpsförslag säger hur många tillverkningsförslag som väntar. Strukturrader märkta **Kalkyl** ger inget behov (se [Kalkylrader i strukturen](/hjalp/artiklar#kalkylrader-i-strukturen)).

**Uppdatera.** Beräkningen omfattar alla artiklar på en gång, så resultatet **återanvänds i upp till en minut**: att bläddra, söka eller filtrera i listan räknar inte om allt. Längst till höger i verktygsraden står när resultatet beräknades (**Beräknad 08:12:03**).

- Har något ändrats — t.ex. en kundorder eller inleverans som just registrerats — klickar du **Uppdatera** för att räkna om direkt.
- **Uppdatera** börjar också om rutinen, som om du öppnat den på nytt: korten **Skapade ordrar** och **Skapade förfrågningar** försvinner, medan dina val och antal står kvar enligt nedan.
- Efter **Skapa ordrar** och **Skapa förfrågan** räknas listan alltid om automatiskt, och korten står då kvar.
- Efter **Order på det som saknas**, **Flytta halvfabrikaten** och Leveranstidskontrollens **Använd datumet** räknas den om nästa gång den öppnas.

### Vad som räknas

För varje artikel ställs behov mot saldo och inkommande.

**Behov** är summan av:

- kundorderrader i status **Bekräftad** eller **Under tillverkning** (beställt minus levererat)
- materialrader på frisläppta tillverkningsordrar och ordrar som Pågår (planerat minus uttaget)
- material till **Planerad** tillverkningsorder (beräknat ur strukturen, eftersom materialet snapshotas först vid frisläpp).

**Offerter räknas inte som behov.**

**Inkommande** är summan av:

- inköpsorderrader i status **Skickad**/**Bekräftad**/**Delvis mottagen** (beställt minus mottaget)
- inköpsorder i status **Utkast** — de särredovisas som IO-utkast, så att redan skapade orderförslag inte föreslås igen
- tillverkningsordrar i status **Planerad**/**Frisläppt**/**Pågår** (orderns antal minus det som redan inlevererats från sista operationen — det ligger redan i saldot).

**Netto** = saldo − behov + inkommande.

- **Saldo** räknar inte lagerplatser som är [spärrade](/hjalp/lager#sparrade-lagerplatser).
- Fantomartiklar och tjänsteartiklar ingår aldrig.
- Inaktiva artiklar visas med märket **Inaktiv** men får inga förslag.

> **Exempel:** Diskbänken 3004 har saldo 5. KO-5012 behöver 8 st, och TO-1040 på 4 st pågår med 1 st redan inlevererad. Inkommande är då 3, och netto blir 5 − 8 + 3 = 0. Utan beställningspunkt eller säkerhetslager blir det inget förslag.

### Prognos som behov

För en **Prognosstyrd** artikel (se [Prognos](/hjalp/lager#prognos)) räknar inköps- och tillverkningsförslagen in prognosbehovet per månad som en egen typ av **Behov**, vid sidan av kundorder och material. I kolumnen **Behov** står då *varav prognos N* under summan, och tipset på siffran listar fördelningen.

- Prognosen **förbrukas** av kända order och material i månaden och — här i förslagen — även av härlett behov från förslag på överordnade artiklar. Den läggs alltså bara på det som ännu inte är känt.
- Prognosbehovet är daterat per vecka (veckans första arbetsdag) och ger tidsfasade förslag som övrigt behov.
- Ett förslag som bara består av prognos har behovsdatumet *Prognos 2026-11-16*, märks aldrig **Passerat** och ger ingen varning i **Skapa ordrar** — som beställningspunktens förslag.
- Har veckan också en riktig order är det ett vanligt förslag, daterat och bedömt efter ordern.
- En tillverkad prognosstyrd artikels förslag ger härlett behov hos komponenterna som vanligt.
- Prognosen är inget skarpt behov: den flyttar aldrig ett föreslaget färdigdatum eller en leveranstidskontroll.

> **Exempel:** Hyllplanet 3008 är prognosstyrt med 20 st per månad. I januari finns redan kundordrar på 12 st, och de förbrukar lika mycket av januaris prognos, så bara 8 st prognos läggs på januari. De 8 st ingår i **Behov**, och *varav prognos N* under summan visar hur mycket av behovet som är prognos.

### Beställningspunkt, säkerhetslager, orderkvantitet och avrundning

På artikelkortets **Lager**-flik finns fälten **Styrning**, **Beställningspunkt**, **Säkerhetslager**, **Orderkvantitet** och **Avrundning** (sektionen **Planering**).

**Styrning** avgör om beställningspunkten och säkerhetslagret används:

| Styrning | Förslag |
|---|---|
| **Orderstyrd** | bara mot skarpa behov: kundorderrader, material på tillverkningsordrar och härlett behov från förslag högre upp. Beställningspunkt och säkerhetslager räknas inte. |
| **Lagerstyrd** | fylls på mot beställningspunkten och säkerhetslagret |

För en lagerstyrd artikel jämförs beställningspunkten och säkerhetslagret mot **Netto** (det projicerade saldot, inte råsaldot):

- Det **större** av de två är golvet. Faller netto under det föreslås ett antal som fyller upp till just den nivån.
- Utan någon av dem — och alltid för en orderstyrd artikel — föreslås bara när netto blir negativt.
- Kolumnen **BP / SL** visar de nivåer beräkningen använder, beställningspunkten överst och säkerhetslagret under (**—** för en orderstyrd artikel, även när fälten är ifyllda).

**Orderkvantitet och Avrundning:**

- Är **Orderkvantitet** satt avrundas förslaget alltid uppåt till närmaste multipel. Den fungerar därmed också som minsta orderkvantitet.
- **Avrundning** tillämpas **sist**, efter orderkvantiteten, och avrundar förslaget uppåt till närmaste multipel av steget (100 kg med orderkvantitet 100 och avrundning 7,38 blir 103,32 kg = 14 stänger).
- Det härledda komponentbehovet räknas på det avrundade förslaget.
- Samma avrundning görs på orderraderna när **Skapa ordrar** skapar inköps- och tillverkningsordrarna. Ett förslag du ändrat för hand i kolumnen **Förslag** avrundas alltså igen — se [Artiklar](/hjalp/artiklar#lager).

> **Exempel:** Stativet 2008 är **Lagerstyrd** med beställningspunkt 20 och säkerhetslager 10. Netto blir 14, under golvet 20, så gawd föreslår 6 st för att fylla upp till 20. Med **Orderkvantitet** 25 avrundas förslaget uppåt till 25.

### Tidsfasade förslag

Förslagen är **tidsfasade**: behoven dateras och en artikel får ett förslag per behovsvecka i stället för ett enda summerat antal.

**Behovsdatum.** Kolumnen **Behov / senast** visar två datum per förslag. Överst står **behovsdatumet** — när behovet infaller:

- för en kundorder: avsändningsdagen
- för material till en tillverkningsorder: orderns startdatum
- för härlett behov: förälderförslagets senaste start.

Behov före innevarande vecka räknas till innevarande vecka.

**Ett förslag per behovsvecka.** Det som lager och inkommande (alla öppna inköps- och tillverkningsordrar, oavsett deras datum) inte täcker grupperas per vecka.

- Ett förslag avrundas efter **Orderkvantitet** och **Avrundning**, och det som blev över i ett förslag bärs vidare och minskar nästa veckas förslag.
- Utan avrundning är summan av förslagen detsamma som det samlade förslaget förut. Med avrundning kan summan bli något större.
- Behov utan datum ger ett eget förslag sist, märkt **Saknar datum**.

**Säkerhetslager och beställningspunkt** ger egna förslag:

- **Säkerhetslagret** ger ett eget förslag med **Säkerhetslager** i kolumnen **Behov / senast** när saldot redan ligger under det. Förslaget fyller upp till säkerhetslagret, är daterat idag och märks aldrig **Passerat** — det är en nivå att återställa, inte ett behov som missats — och **Skapa ordrar** varnar inte för det. Har artikeln ett riktigt behov samma vecka ingår påfyllningen i det förslaget i stället, som då dateras och bedöms efter behovet. Materialet till ett säkerhetslagerförslag på en tillverkad artikel märks hos komponenten som beställningspunktens material (**Beställningspunkt**, idag, aldrig **Passerat**).
- **Beställningspunkten** ger ett eget förslag med **Beställningspunkt** i kolumnen **Behov / senast**, daterat idag och aldrig **Passerat**. Materialet till ett sådant förslag på en tillverkad artikel märks likadant hos komponenten (**Beställningspunkt**, idag, aldrig **Passerat**) när det inte ligger i samma vecka som ett vanligt behov, och **Skapa ordrar** varnar aldrig för att ett beställningspunktsförslag blir sent.

**Senaste datum.** Under behovsdatumet står **senaste datum** att agera, och cellen säger vad:

- **beställ** för inköp och lego, så att leveransen hinner före behovet enligt leverantörens [leveransdagar](/hjalp/inkop#leveransdagar), ledtid och transportdagar. För lego gäller legoresursens **Ledtid beställning (dagar)** före operationens behovsdatum, se [Lego-rader](/hjalp/inkop#lego-rader) i Inköpsförslag.
- **starta** för tillverkning och konfigurerade rader: arbetsdagen före behovet minus tillverkningens ledtid. Ledtiden är artikelns **Ledtid (dagar)**, annars rutten med systeminställningen **Kötid mellan operationer (dagar)** mellan operationerna, annars **Standardledtid (dagar)** — se **Ledtid (dagar)** under [Artiklar](/hjalp/artiklar#lager) och [Inställningar](/hjalp/system#installningar).

Har senaste datum redan passerat markeras raden **Passerat**. Ger inköpet ingen möjlig ankomst visas **—**.

> **Exempel:** I dag är det måndag 14 dec. Underredet 2010 har **Ledtid (dagar)** 3 och behövs till TO-1042, som startar onsdag 16 dec. Arbetsdagen före behovet är 15 dec, och tre arbetsdagar före den är torsdag 10 dec. Senaste datum **starta** har alltså passerat, och förslaget märks **Passerat**.

**Flera förslag för en artikel** visas som artikelns egen rad (saldo, behov och inkommande) med en rad per förslag under sig, märkt med artikelnumret och behovsveckan (t.ex. *↳ 1002 · Förslag vecka 49*).

- Artikelns typ (**Inköp**, **Tillverkad** eller **Lego**) står under artikelnamnet.
- Varje förslag har en egen kryssruta och ett eget redigerbart **Förslag**. En artikel med ett enda förslag visar allt på en rad.
- Val och ändrade antal hör till förslaget och följer med när du byter sida.

**Filter, sortering och export.**

- Filtret i verktygsraden (**Senast: Alla**, **Senast: Passerat**, **Senast: Denna vecka**, **Senast: Nästa vecka**, **Senast: Fyra veckor**) visar bara förslag vars senaste datum ligger t.o.m. söndagen i den veckan (respektive fyra veckor framåt). Passerade förslag ingår alltid. Artiklar utan förslag kvar döljs.
- Sorteringen **Sortering: Artikelnummer** (förval) eller **Sortering: Senaste datum** (tidigaste först, förslag utan datum sist) ändras i samma rad. Ett inköpsförslag som inte längre hinner fram alls — märkt **Passerat** men utan senaste datum — står först.
- **Exportera** (**CSV** eller **Excel**) följer filtret och sorteringen och ger en rad per förslag med kolumnerna **Behovsdatum**, **Senaste datum** och **Passerat**.

**Datum på de skapade ordrarna.** **Skapa ordrar** arbetar per förslag och skickar förslagets behovsdatum.

- Tillverkningsorderns **Planerat färdigdatum** blir arbetsdagen före behovsdatumet, men aldrig tidigare än idag plus ledtiden. Hinner det inte före behovet skapas ordern ändå och en varning listas i resultatet, t.ex. *Färdigdatumet (2026-11-20) hinner inte före behovet (2026-11-18)*.
- Inköpsorderns **Önskat leveransdatum** räknas på samma sätt ur förslagets behovsdatum.
- **Varje leverantör får en inköpsorder** — också när flera veckors förslag för samma artikel är markerade. Varje förslag blir en egen orderrad med sitt eget **Önskat leveransdatum**, och ordern får det tidigaste av raddatumen.
- **Skapa ordrar** visar **Varning vid frisläpp** i resultatet, med TO-numret före varje rad, när en ny tillverkningsorder saknar material i lager. Samma varning står överst på TO-kortet när du öppnar ordern.

> **Exempel:** Skapar du ordern för underredet i exemplet ovan blir **Planerat färdigdatum** inte 15 dec utan 17 dec, idag plus tre arbetsdagar. Ordern skapas ändå, och resultatet varnar *Färdigdatumet (2026-12-17) hinner inte före behovet (2026-12-16)*.

### Härlett behov i flera nivåer

När en tillverkad artikel får ett förslag räknas förslaget direkt om till komponentbehov (**Härlett** i kolumnen Behov), nivå för nivå genom hela strukturen med fantomartiklar upplösta. En brist på en färdigvara syns alltså som förslag även på komponenterna i samma körning — du behöver inte skapa tillverkningsordern först och köra om.

> **Exempel:** Diskbänken 3004 får ett förslag på 10 st. I samma körning får underredet 2010 och diskhon 1015 vardera 10 st i **Härlett**, och plåten som underredet görs av får sitt härledda behov i nivån under.

### Orderförslag och Skapa ordrar

Som standard visar listan bara rader med förslag. Kryssa i **Visa alla artiklar** för att se alla artiklar med behov, inkommande, saldo eller beställningspunkt.

- Kolumnen **Förslag** är redigerbar — justera antalet innan ordrarna skapas.
- Kolumnen **Ledtid** visar för inköpta artiklar huvudleverantörens ledtid ur artikelns leverantörskatalog, och för tillverkade artiklar tillverkningens ledtid (**Ledtid (dagar)**, annars rutten med kötiden mellan operationerna, annars **Standardledtid (dagar)** — den som förslagens datum räknas med). Leverantören är huvudleverantören.
- Förslagen är [tidsfasade](#tidsfasade-forslag), och **Skapa ordrar** daterar ordrarna med samma ledtider, se nedan.

#### Artikelöversikten bredvid listan

Vill du se **när** behoven infaller finns ikonknappen **Artikelöversikt** efter artikelnumret på varje rad. Den öppnar artikelns planeringsbild i en flyttbar panel — alla öppna behov och inkommande i datumordning med löpande disponibelt antal, se [Artikelöversikt](/hjalp/artiklar#artikeloversikt).

- Panelen ligger kvar medan du arbetar vidare i listan och **följer raden du arbetar i**: klicka var som helst på en rad, eller ställ markören i radens fält **Förslag** (**Antal** för de konfigurerade kundorderraderna), så visar panelen den radens artikel.
- Det gäller bara medan panelen är öppen. En stängd panel öppnas inte av sig själv, utan med ikonknappen.
- Gör panelen mindre i hörnet nere till höger och flytta den så att raderna syns bredvid den.
- Här visar panelen också förslagen (**Visa förslag**): **Material till förslag** är behovet från förslagen på artiklar högre upp i strukturen, och **Orderförslag** är artikelns egna förslag. Antalen du skriver i **Förslag** och **Antal** räknas in direkt, så att du ser om antalet räcker hela vägen. Klicka på artikeln i kolumnen **Kund/Leverantör** för att följa behovet uppåt till kundordern. Se [Visa förslag](/hjalp/artiklar#visa-forslag).
- Med knappen **Översiktsfönster** i verktygsraden visas artikelöversikten för raden du står i i ett eget fönster som följer dig — se [Översiktsfönstret](/hjalp/komma-igang#oversiktsfonstret).

#### Välja rader

Med rader markerade finns knappen **Kopiera artiklar (N)** bredvid **Skapa ordrar**. Den lägger artiklarna på de markerade raderna, en gång var, i din personliga lista **Kopierat** — se [Kopierat](/hjalp/artiklar#kopierat).

I tabellhuvudet finns en kryssruta som markerar **alla valbara rader på den sida som visas**. Rader märkta **Saknar huvudleverantör**/**Saknar leverantör** eller utan förslag går fortfarande inte att välja.

- Kryssrutan visar ett mellanläge när bara några rader på sidan är valda, och avmarkerar allt vid nästa klick.
- Val på andra sidor påverkas inte — statusraden under tabellen fortsätter räkna dem ("varav X på annan sida").
- När listan räknas om (**Uppdatera**, eller när resultatet är äldre än en minut) stäms alla val av mot det nya resultatet: ett förslag som flyttat till en annan vecka eller blivit täckt försvinner ur valen, och ett ändrat behovsdatum följer med — även för rader på andra sidor. Ett antal du själv skrivit står kvar.
- På en smal skärm (mobil i stående läge) visas listan som staplade kort utan rubrikrad. Då ligger kryssrutan **Välj alla på sidan** samt **Skapa ordrar** (i Inköpsförslag även **Skapa förfrågan**) i en rad ovanför listan, som följer med när du skrollar.

#### Skapa ordrar

Markera raderna och klicka **Skapa ordrar**:

- **Ett förslag som redan täckts skapas inte igen.** Innan ordrarna skapas räknas förslagen om. Ett markerat förslag som inte längre finns — för att någon just skapat ordrar för det, i en annan flik eller med ett klick till efter ett avbrutet anrop — skapas inte utan listas bland felen: *Förslaget finns inte längre — uppdatera förslagen*. För förslag som finns kvar gäller antalet du har skrivit.
- Klickar två personer **Skapa ordrar** samtidigt skapas ordrarna efter varandra, så den andra ser den förstas ordrar. Det kan ta några sekunder längre när listan är stor.
- Tillverkningsförslag blir en tillverkningsorder per artikel, frisläppt direkt (status **Frisläppt**), med **Planerat färdigdatum** satt till arbetsdagen före artikelns första otäckta behov (se [Föreslaget färdigdatum](#foreslaget-fardigdatum)). Utan otäckt behov med datum, t.ex. ett förslag som bara fyller upp till beställningspunkten, lämnas datumet tomt.
- Föräldrar skapas före sina komponenter, så en komponents tillverkningsorder blir klar arbetsdagen före förälderns.
- Inköp och lego skapas i [Inköpsförslag](/hjalp/inkop#inkopsforslag).
- **Konfigurerade kundorderrader** (sektionen under artikellistan) blir en frisläppt tillverkningsorder per rad, med radens val, se [Konfigurerade kundorderrader](#konfigurerade-kundorderrader).

Ordrarna skapas i basenhet och utan valutaomräkning (växelkurs 1) — justera på orderkortet vid behov. Efter skapandet är förslagen täckta av de nya ordrarna och försvinner ur listan.

Tillverkningsförslag och dess **Skapa ordrar** kräver rättigheten **Tillverkning**.

**Skapade ordrar.** Efter **Skapa ordrar** listas de skapade ordrarna i kortet **Skapade ordrar**.

- Varje rad har, förutom länken till ordern, knapparna **Ladda ner PDF** och **Skriv ut** (öppnar utskriftsdialogen). Det finns ingen e-postfunktion för tillverkningsordrar. I [Inköpsförslag](/hjalp/inkop#inkopsforslag) har inköpsorderraderna dessutom **Maila**.
- Kortet står kvar tills du klickar **Uppdatera**, som börjar om rutinen.
- Skapades fler än en order visas dessutom raden **Alla tillverkningsorder (n st)** (i Inköpsförslag **Alla inköpsorder (n st)**) under listan, med egna **Ladda ner PDF** och **Skriv ut**. De ger ett enda dokument med alla ordrarna efter varandra i samma ordning som listan — tillverkningsordrarna med sina ritningar precis som vid enskild utskrift — så hela körningen kan skrivas ut på en gång.

### Konfigurerade kundorderrader

En kundorderrad på en mall i läget Beställningsvara (se [Artiklar](/hjalp/artiklar#konfigurator)) har inget lagersaldo att nettas mot — varje rad är en egen konfiguration. Mallen själv får därför aldrig något förslag: på artikelraden står **Beställningsvara** i kolumnen Förslag.

I stället listas raderna i sektionen **Konfigurerade kundorderrader** under artikeltabellen, med kolumnerna **Kundorder** (länk till ordern), **Kund**, **Artikel**, **Val** (t.ex. *Lås: Lås B · Avlopp: Ja · Bredd: 1 200 mm*), **Leveransdatum** och **Antal**. Sökrutan matchar även kundordernumret och valen.

- **Antalet** är det otäckta: beställt minus öppna tillverkningsordrar (Planerad/Frisläppt/Pågår) mot raden, minus det största av levererat antal och färdiga tillverkningsordrar (Klar/Stängd). Makulerade ordrar räknas inte. Antalet kan ändras för hand innan **Skapa ordrar**.
- **En fritt byggd enhet i lager minskar inte förslaget.** Lagret nettas aldrig mot en konfigurerad rad. Levererar du raden från en enhet som byggts utanför en tillverkningsorder räknas bara det levererade antalet, och ingen ny tillverkningsorder föreslås för det.
- **Materialet räknas in innan tillverkningsordern finns.** Komponenterna i radens konfiguration visas som härlett behov på artikelraderna (och kaskaden går nivå för nivå), så inköpsförslagen för materialet kommer med redan nu.
- **Skapa ordrar** skapar en tillverkningsorder per vald rad med radens val, och sätter **Planerat färdigdatum** till arbetsdagen före radens avsändningsdag (utan transportdagar är det leveransdatumet). Tillverkningsordrarna skapas före inköpsordrarna.
- **Ogiltig konfiguration.** Är radens val inte längre giltiga (mallen har ändrats efter ordern) står felet i rött under valen och raden går inte att markera. Rätta raden med **Ändra konfiguration** på kundorderkortet.
- **Inaktiv mall.** Är mallen inaktiv får raden, precis som en inaktiv artikel, inget förslag och inget material räknas in för den. Med **Visa alla artiklar** syns den med märket **Inaktiv** och Antal 0 och går inte att markera. Aktivera mallen igen (och klicka **Uppdatera**) så kommer förslaget tillbaka.

> **Exempel:** En rad på KO-5012 gäller 5 konfigurerade diskbänkar. En tillverkningsorder på 2 st är frisläppt mot raden, en på 1 st är klar och 1 st är levererad. Antalet blir 5 − 2 − 1 = 2 st, eftersom det största av levererat (1) och färdigt (1) är 1.

## Beläggning

**Tillverkning → Beläggning** visar operationstid per resurs och vecka eller dag från släppta tillverkningsordrar, ställd mot resursens tillgängliga tid. Lasten beräknas i stunden. Själva planen — vilka dagar varje operation ligger på — sparas på operationerna (se [Planera](#planera)).

### Vad som räknas i lasten

**Lasten** kommer från tillverkningsordrar i status **Frisläppt** eller **Pågår**. Nya ordrar frisläpps när de skapas, och en äldre order som står kvar som **Planerad** räknas inte förrän den frisläppts.

- Per operation räknas den återstående tiden: stycktid × kvarvarande antal, plus ställtiden så länge inget antal avrapporterats. En slutförd operation belastar inte.
- En **planerad** operation lägger sin tid på sina planerade dagar. Har den delvis rapporterats räknas det som är gjort på de tidigaste dagarna, så det som återstår ligger på de senare.
- En operation som **inte är planerad** räknas i färdigdatumets vecka (i dagvyn under **Senare**/**Odaterat** om den inte ryms i kolumnerna).
- Ställtid och stycktid är i **minuter**. Beläggningen visar timmar.

> **Exempel:** Kantpressen på TO-1042 har ställtid 30 minuter och 3 minuter per styck, och ordern gäller 20 st. Innan något är rapporterat är lasten 30 + 3 × 20 = 90 minuter, alltså 1,5 h. När 8 st är rapporterade är lasten 3 × 12 = 36 minuter, eftersom ställtiden inte räknas när något antal har avrapporterats.

**Tillgänglig tid** per resurs och dag kommer från resursens **Veckoschema (kapacitet)** — eller, utan schema, **Kapacitet per dag (tt:mm)** måndag–fredag — × **Kapacitetsfaktor** (se [Resurser](#resurser)). Den är upplöst mot den faktiska kalendern: **röda dagar och halvdagar i helgdagskalendern minskar kapaciteten** den dagen. En resurs utan veckoschema och timmar per dag visar **—** som kapacitet, men lasten syns ändå.

### Matrisen

Verktygsraden har en växel **Vecka** / **Dag**. **Vecka** är förvald.

**Vecka:**

- Kolumnerna är innevarande vecka och framåt (välj horisont med **Veckor**: 4/8/13/26), följt av **Senare** (färdigdatum bortom horisonten) och **Odaterat** (ordrar utan **Planerat färdigdatum**).
- Planerade operationer ligger i sina planerade dagar, och en operation som sträcker sig över flera veckor finns i en cell per vecka, med sin andel av tiden.
- En cell där någon dag i veckan är överbelagd märks med *1 dag överbelagd* eller *N dagar överbelagda* — veckan som helhet kan ändå ha plats.

**Dag:**

- En kolumn per dag från i dag, med rubriken *mån 16 nov* och veckonumret (*v.47*) vid måndagar och i första kolumnen.
- Välj hur många dagar som visas med **Dagar**: 7/14/28 (förval 14).
- Dagvyn visar var i veckan lasten ligger. En plan som passerat har rullats in på i dag (se [Planerade dagar](#planerade-dagar)) och gör dagens kolumn röd tills **Planera** körts.

Oplanerade operationer ligger i färdigdatumets vecka. Ett passerat färdigdatum rullas in i innevarande vecka, och ordern märks **Försenad**.

Raderna grupperas per produktionsgrupp med en **Summa**-rad per grupp. Resurser utan grupp hamnar under **Ogrupperade resurser**. Filtrera med produktionsgruppsvalet.

**Cellerna.** Varje cell visar last / tillgänglig tid och beläggningsgrad:

| Beläggning | Färg |
|---|---|
| till och med 85 % | neutral |
| över 85 % | gul |
| över 100 % | röd |
| last men 0 timmar tillgänglig tid (t.ex. en stängd vecka eller en röd dag) | röd, räknas som överbelagd. I stället för procent står **Ingen kapacitet**. |

> **Exempel:** Laserskärningen har 40 h tillgänglig tid en vecka. Med 34 h last står cellen på 85 % och är neutral, med 36 h (90 %) är den gul och med 42 h (105 %) röd.

Cellerna markerar dessutom med små symboler när de innehåller **sena ordrar** (klocka), **låsta operationer** (hänglås) eller operationer med **förslag på alternativ resurs** (dubbelpil). Matrisen scrollar i sidled i sin egen ruta; resten av sidan flyttar sig inte.

**Fäll ut en cell.** Klicka på en cell för att se vilka ordrar och operationer som utgör lasten, med länk till TO-kortet. Per operation visas:

- **timmar i veckan** (i dagvyn **timmar i dagen**) och hur många timmar som är kvar totalt
- de planerade dagarna (**12–14 nov**, eller **Ej planerad**) och färdigdatum
- märkena **Försenad**, **Sen**, **Halvfabrikat sent** (ett halvfabrikat som ordern behöver blir klart för sent, se [Halvfabrikat sent](#halvfabrikat-sent)) och **Låst**
- knappen **Flytta…**.

I utfällningen märks en operation som ligger på en alternativ resurs med **Alternativ (för 110)**, och en operation vars resurs bytts för hand med **Vald för hand**. En operation med förslag får raden **Förslag: 120** med texten *Kan bli klar 12 nov på 120 (i stället för 14 nov)* och knappen **Byt till 120** (utan rättigheten Tillverkning syns förslaget men inte knappen). Efter ett byte läses matrisen om.

### Förslag på alternativ resurs

Har en operation alternativa resurser i beredningen (se [Alternativa resurser](/hjalp/artiklar#alternativa-resurser)) och ordinarie resurs är full, föreslår beläggningen ett alternativ.

- Förslaget **räknas fram vid varje läsning och sparas aldrig**.
- Det **byter aldrig resurs av sig självt** — inte heller **Planera**.
- Lasten ligger kvar på resursen operationen har, så dagen blir röd tills någon byter.

**När ett förslag ges.** Bara när lasten skjuter operationens klar-dag på nuvarande resurs, eller operationen inte ryms där inom två år.

- Det är lasten som den ser ut nu som räknas, inte hur gammal planen är. Har resursen blivit ledig sedan senaste **Planera** (en föregående operation blev klar tidigare, en annan order makulerades) ges inget förslag.
- Alternativen prövas med sina egna tider, och förslaget ges om något av dem blir klart en **tidigare dag**. Blir flera klara samma dag vinner den som står först i beredningens ordning. Blir alternativet inte tidigare behåller operationen sin resurs.
- Har en tidigare operation på ordern ingen plan får operationerna efter den inget förslag, precis som **Planera** inte planerar dem.
- Förslaget räknar från där **Planera** skulle lägga de tidigare operationerna nu, inklusive kötiden mellan operationerna. Ligger en tidigare operation på en dag som har blivit överbelagd räknas den på den dag den faktiskt hinner bli klar, så att ett byte ger den dag förslaget visar.

**Vilka operationer.** Bara väntande operationer på en frisläppt eller pågående order som är **orörda** (ingen rapportering, tidrapport, stämpling eller kassation), **inte låsta** och **inte Vald för hand**. Inaktiva resurser, legoresurser och resurser utan kapacitet föreslås aldrig.

**Förslagen ser inte varandra.** Två operationer kan föreslås samma lediga dag på 120. Byter du den ena läses förslagen om, och det andra kan ha försvunnit.

**Byt till 120** byter operationens resurs, planerar om ordern och märker operationen **Vald för hand**. Förslaget försvinner och operationen hamnar på den föreslagna dagen. Samma byte går att göra med **Ändra** på TO-kortet. Har operationen bytt resurs eller flyttats sedan förslaget visades byts ingenting, och sidan säger det — ladda om sidan för att se det nya läget.

Ovanför matrisen står räknaren *N förslag på alternativ resurs* (bara när det finns några). Klicka på den för att fälla ut listan: ordernummer (länk till TO-kortet), operation, *110 → 120, 14 nov → 12 nov* och **Byt till 120** på varje rad.

> **Exempel:** Kantpressen 110 är fullbokad i veckan, så op 20 på TO-1042 blir klar först 17 dec. Kantpress 2 (120) är ett alternativ i beredningen och har ledigt, så räknaren visar *1 förslag på alternativ resurs* med raden *110 → 120, 17 dec → 15 dec*. Du klickar **Byt till 120**, och operationen hamnar på 15 dec på 120.

### Planera

Knappen **Planera** (kräver rättigheten Tillverkning) planerar om alla öppna tillverkningsordrar på ledig kapacitet. Du får först frågan "Planera om alla öppna tillverkningsordrar på ledig kapacitet? Operationer som flyttats för hand ligger kvar." — bekräfta med **Planera**.

**Så lägger Planera dagarna:**

- Ordrarna tas i ordning efter **Planerat färdigdatum**, tidigast först (ordrar utan datum sist, sedan ordernummer).
- Varje orders operationer läggs i tur och ordning från i dag: nästa operation börjar tidigast arbetsdagen efter att föregående blev klar plus **Kötid mellan operationer (dagar)**.
- En operation som redan är påbörjad (rapporterad eller instämplad) planeras från i dag.
- **Låsta** operationer (se [Flytta och Lås upp](#flytta-och-las-upp)) rörs inte — deras tid räknas som upptagen innan något annat planeras.
- Klara operationer får sin plan borttagen.
- **Äldre ordrar är oplanerade** och räknas i färdigdatumets vecka tills du kört **Planera** första gången.
- Planen ändrar aldrig något färdigdatum, bara operationernas dagar. Inget mejl eller meddelande skickas.
- **Ordningen inom dagen** som satts på [Körplan](#korplan) ändrar aldrig vilken dag en operation ligger på. En operation som hamnar på samma startdag igen behåller sin plats; byter den dag tappar den den.

> **Exempel:** TO-1045 har **Planerat färdigdatum** 15 dec och TO-1042 17 dec, och båda behöver laserskärningen. **Planera** lägger TO-1045 först på laserns lediga tid, och TO-1042 får det som blir kvar. En operation som du tidigare har flyttat till torsdag, och som därför är låst, ligger kvar där, och dess tid räknas som upptagen.

**Planera byter aldrig resurs.** Har en operation alternativa resurser planeras den på den resurs den har, även när den är full. I stället visar resultatet *3 operationer kan bli klara tidigare på en alternativ resurs* med en rad per förslag (*TO-123 op 20: 110 → 120, 14 nov → 12 nov*, ordernumret länkar till TO-kortet) och knappen **Byt till 120** (kräver Tillverkning). Förslaget är samma som i [Förslag på alternativ resurs](#forslag-pa-alternativ-resurs). Ett byte tar bort raden ur resultatet.

**Resultatet.** Efter körningen visas hur många operationer och ordrar som planerats, och eventuella varningar:

- en order som beräknas bli **sen**
- en operation som inte rymdes inom två år ("Kapaciteten räcker inte inom två år")
- en operation som kommit före föregående operation
- en resurs utan kapacitet
- en operation med **orimligt mycket tid**.

Matrisen läses om.

#### Orimligt mycket tid

En operation har orimligt mycket tid när dess återstående tid ensam skulle fylla resursen i mer än gränsen, normalt fyra vanliga veckor. En vanlig vecka är den största veckokapaciteten bland de kommande veckorna, så en helgdagsvecka sänker inte gränsen. För en resurs utan kapacitet räknas 40 timmar per vecka.

Det beror oftast på fel i underlaget — tider i fel enhet i beredningen eller ett felskrivet antal på ordern. Rätta operationens tider direkt på TO-kortet med **Ändra** (se [Ändra material och operationer](#andra-material-och-operationer)), så planeras ordern om.

Varningen visar tillverkningsordern, operationen, resursen och artikeln, hur många timmar som är kvar och hur många veckors kapacitet det motsvarar, samt operationens ställtid, stycktid och orderns antal, till exempel "Op 20 på 110 (1001 Diskbänk) har orimligt mycket tid: 625,5 h kvar, motsvarar 15,6 veckors kapacitet på resursen (40 h/vecka); ställtid 30 min, stycktid 75 min/st, antal 500 st — kontrollera operationens tider och orderns antal".

- Operationen planeras ändå.
- Legooperationer kontrolleras inte.
- Samma varning visas när du flyttar en sådan operation och när en ny tillverkningsorder skapas (i **Varning vid frisläpp** på TO-kortet).

Gränsen — fyra veckor om inget annat valts — ställs in under **System → Inställningar** med **Orimligt mycket tid på en operation (veckor)**. Decimaler går bra; 0 stänger av varningen.

### Flytta och Lås upp

**Så flyttar du en operation:**

1. Klicka på en cell och sedan **Flytta…** vid operationen.
2. I dialogen **Flytta operation** väljer du **Dag** — ett datumfält där tidigaste dag är i dag (Stockholmsdagen; en dag som passerat kan inte väljas).
3. Låt **Flytta även efterföljande operationer** vara ikryssad (förval) om orderns senare, olåsta operationer ska planeras om från den nya dagen.
4. Läs förhandsvisningen och klicka **Flytta**.

Under datumfältet står den lediga tiden den dagen, till exempel *ledigt 3 h av 8*, eller *ingen kapacitet den dagen* på en helg eller röd dag. Det visas bara när dagen finns i den inlästa matrisen och resursen har ett schema eller timmar per dag. Öka **Veckor** eller **Dagar** för att nå längre fram — flyttar du ändå går det bra.

**Dialogen visar vad flytten gör innan du flyttar.** Under kryssrutan står:

- operationens nya dagar (*Planeras 2–3 dec*)
- vilka operationer som följer med och deras dagar (*Följer med: op 30 (4 dec)*)
- dagens last på resursen före och efter flytten (*Dagens last 4,2 h → 9,8 h av 8 h (överbelagd)*)
- under **Observera:** de varningar flytten skulle ge — till exempel att ordern blir klar efter färdigdatumet.

Raderna räknas om när du byter dag eller kryssar ur rutan (*Räknar…*). Ingenting är flyttat förrän du klickar **Flytta**, och knappen går inte att klicka förrän förhandsvisningen är klar. Har någon annan flyttat operationen sedan sidan lästes säger dialogen *Operationen har flyttats sedan vyn lästes — den har lästs om. Försök igen.* — stäng dialogen och öppna den igen från den omlästa sidan.

Har resursen ingen kapacitet alls den valda dagen — en röd dag, ett veckoschema utan timmar den veckodagen eller en helg — flyttas ingenting. Dialogen säger till exempel *110 har ingen kapacitet 12 nov — välj en annan dag* redan i förhandsvisningen, så **Flytta** går inte att klicka. Väljer du en dag som passerat flyttas ingenting heller.

**Efter flytten:**

- Operationen **börjar på den valda dagen även om dagen är full** — dagen blir då röd, så överlasten syns. Resten av tiden fortsätter på ledig kapacitet dagarna efter.
- En flyttad operation blir **Låst**: **Planera** låter den ligga kvar. Varningarna (sen order, operationer i fel ordning) står i dialogen redan före flytten och visas igen efter den, innan du stänger dialogen.
- **Lås upp** (i samma dialog, för en låst operation) släpper låset. Dagen ligger kvar tills nästa **Planera**, som då planerar om operationen. Låset försvinner också när operationen blir klar.
- En klar operation, en legooperation, en operation utan tid och en operation på en order som inte är frisläppt eller pågående går inte att flytta.

> **Exempel:** Storkök Norr behöver diskbänkarna på TO-1042 tidigare, och svetsen ska köras redan onsdag 16 dec. Du väljer 16 dec i **Flytta operation**. Förhandsvisningen visar *Dagens last 4,2 h → 9,8 h av 8 h (överbelagd)*, och du klickar **Flytta** ändå. Svetsen blir **Låst** på 16 dec, dagen blir röd, och nästa **Planera** låter den ligga kvar.

Länken **Visa strukturen** vid operationen i den utfällda cellen öppnar [Struktur](#struktur) för tillverkningsordern: hela trädet under den, med halvfabrikatens planerade dagar.

### Dra en operation till en annan dag

I vyn **Dag** kan du, med rättigheten Tillverkning och en mus, dra en operation till en annan dag i stället för att öppna dialogen.

1. Klicka på en cell så att operationerna fälls ut under resursen.
2. Ta tag i greppet (⠿) längst till vänster på operationen.
3. Dra till en annan dag **på samma resursrad** och släpp.
4. Bekräfta med **Flytta**.

**Medan du drar:**

- Resursens dagar är inramade. En dag utan kapacitet — helg, röd dag eller en ledig dag i schemat — är nedtonad och märkt *ingen kapacitet*. Den tar inte emot operationen, och ingenting händer om du släpper där.
- Kolumnerna **Senare** och **Odaterat** och raden **Summa** tar inte heller emot något. Släpper du på operationens egen startdag händer ingenting.
- **Det går inte att dra till en annan resurs.** Släpper du på en annan resurs rad flyttas ingenting och sidan säger *Byt resurs görs på TO-kortet*.

**När du släpper** frågar sidan först: *Flytta op 20 på TO-1050 till ons 2 dec? Efterföljande operationer följer med och operationen låses.* Under frågan står samma förhandsvisning som i dialogen — de nya dagarna, operationerna som följer med, *Dagens last 4,2 h → 9,8 h av 8 h (överbelagd)* och varningarna under **Observera:**. **Flytta** genomför flytten, **Avbryt** lämnar allt som det var.

- Flytten är samma som i dialogen **Flytta operation**: operationen börjar på den valda dagen även om dagen är full, efterföljande operationer följer alltid med, och operationen blir **Låst**.
- Vill du flytta utan de efterföljande, eller till en dag som inte syns i matrisen, använder du **Flytta…**.
- Har någon annan flyttat operationen sedan sidan lästes flyttas ingenting. Sidan säger till och läser om matrisen.

**Med tangentbordet:** greppet är en knapp.

1. Tabba till greppet och tryck **Enter** eller mellanslag för att lyfta operationen.
2. Välj dag med **←** och **→**. Dagar utan kapacitet hoppas över, och raden ovanför operationerna säger till exempel *ons 2 dec — ledigt 3 h av 8*.
3. Tryck **Enter** igen för att släppa — samma fråga som med musen. **Esc** avbryter.

**På telefon och pekskärm** finns inget grepp. Använd **Flytta…** vid operationen — dialogen gör samma sak och visar samma förhandsvisning. I vyn **Vecka** flyttar du också med **Flytta…**.

### Sammanfattningen

Ovanför matrisen står **Senast planerad** (tidpunkten för senaste **Planera**, eller "Inte planerad ännu") och en sammanfattning, till exempel "3 överbelagda celler · 2 sena ordrar · 4 ej planerade".

- I veckovyn läggs *N överbelagda dagar* till (resurs × dag över hela perioden, även när veckan som helhet ryms).
- Finns förslag på alternativ resurs läggs räknaren *N förslag på alternativ resurs* till sist i raden, och listan har **Byt till 120** per rad.
- Finns operationer som flyttats för hand står också *N låsta operationer* i raden. **Planera** låter dem ligga kvar. Släpp dem med **Lås upp**, eller en hel order eller struktur på en gång i [Struktur](#planera-om-fran-strukturen).

Klicka på ett tal för att fälla ut listan: de överbelagda cellerna (resurs, vecka eller dag, belastning), de **sena** ordrarna (färdigdatum och planerat klar) och de **ej planerade** ordrarna. Ordernumren länkar till TO-kortet. En order är **Sen** när den sista operationen beräknas bli klar efter färdigdatumet.

[Leveranstidskontrollen](/hjalp/forsaljning#leveranstidskontroll) i Försäljning använder samma beläggning och samma planeringsregel: den lägger en ny orders operationer på resursernas lediga tid per dag, det vill säga tillgänglig tid minus lasten som visas här — inklusive de planerade dagarna och kötiden mellan operationerna.

Observera att en grupps **Summa**-procent bara ställs mot de medlemmar som har kapacitet (veckoschema eller timmar per dag). Lasten summeras över alla medlemmar, så procenttalet kan överdrivas när någon resurs i gruppen saknar kapacitet.

## Struktur

Sidan **Struktur** visar **en orders hela träd** med planerade dagar:

- överst en tillverkningsorder eller en kundorders rader
- under varje tillverkningsorder dess material
- under varje material det som täcker det — en tillverkningsorder för halvfabrikatet (med sitt eget material under sig), lager, en inköpsorder eller ingenting.

Du ser på en gång var i kedjan en försening uppstår och kan flytta det som behöver flyttas, även långt ned i strukturen.

Sidan öppnas från korten, inte från menyn:

- **Visa strukturen** vid rubriken **Material** på TO-kortet,
- **Visa strukturen** på raden **Leveransläge** på kundorderkortet (hela kundordern, en gren per rad),
- **Visa strukturen** vid en operation i [Beläggningens](#belaggning) utfällda cell.

Öppnas sidan utan order finns ett sökfält för **TO- eller KO-nummer**. Strukturen kan läsas av alla som kan öppna en tillverkningsorder. Åtgärderna kräver behörigheten Tillverkning. Inga priser visas.

### Vad strukturen visar

Till vänster står trädet, indraget per nivå, och till höger en **dagaxel** med veckonummer och dagar.

- Lördagar, söndagar och röda dagar är tonade, och i dag är markerad.
- Axeln börjar i dag och går till det senaste datumet i trädet (minst två veckor, högst tolv). Den rullar i sin egen ruta, och trädets spalt står kvar.
- Datum som ligger senare än axeln står som text på raden.

**Raderna i trädet:**

- **Tillverkningsorder** — ordernummer (länk till kortet), artikel, *antal*, *färdigt 9 dec* och på axeln en tunn linje från första till sista planerade dag, en **romb** på **Planerat färdigdatum** och ett **streck** på dagen då det behövs av nivån ovanför. Under ordern står **operationerna** med en **stapel** på varje planerad dag (*op 10 Montering · 110*, planerade dagar och timmar kvar). Operationerna är utfällda på trädets två översta nivåer. Längre ned fäller du ut dem med **Visa operationer (N)**, eller alla på en gång med **Visa alla operationer**.
- **Legooperationer** har ingen stapel utan texten *Lego · N dagar* (resursens ledtid och kötid). Orderns klardag räknar in dem — står legot sist visas *klar 3 dec* på orderns rad.
- **Material** — artikel, *behov* och ett streck på dagen då materialet behövs (tillverkningsorderns start).
- **Lager** och **inköpsorder** (*IO-1017 · 8 st · Plåtgrossisten AB · Bekräftad · inleverans 5 dec*, en ring på axeln) är trädets löv — inköpsordern med leverantören och sin status. Det som ingenting täcker står i rött som **Saknas** med antalet.
- **Kundorderrad** (när en kundorder ligger överst) — artikel, *rest*, en romb på avsändningsdagen och radens märke ur [Leveransläget](/hjalp/forsaljning#leveranslage).

Antalen står i artikelns basenhet. Pilen till vänster om en rad fäller ihop och ut grenen under den.

**Material som täcks helt av lager är dolt** för att trädet ska gå att överblicka. Kryssa i **Visa material i lager (N)** för att se även de raderna.

**Samma tillverkningsorder på två ställen.** Täcker en tillverkningsorder två behov i trädet ritas den en gång, på det första stället. På nästa ställe står bara ordernumret, antalet och länken **visas ovan**, som hoppar till det första stället och markerar raden.

> **Exempel:** Du öppnar strukturen för KO-5012. Överst står raden med diskbänken 3004, under den TO-1042 med sina operationer och under materialet underredet med sin egen TO-1043. Diskhon täcks av en inköpsorder, som står som ett löv med leverantör och inleveransdag. Plåten som finns i lager syns inte förrän du kryssar i **Visa material i lager (N)**.

**Ovanför trädet:**

- När en kundorder ligger överst står rutan **Att göra** — samma lista som fliken [Försörjning](/hjalp/forsaljning#forsorjning) på kundorderkortet.
- En summering, till exempel *3 tillverkningsordrar · 1 sen · 1 med halvfabrikat sent · 2 låsta operationer · 1 saknas*.
- När en tillverkningsorder ligger överst: rutan **Går till** med de behov ordern själv täcker, och länken **Öppna strukturen för KO-1234** (eller för tillverkningsordern ovanför).

Strukturen visas alltid nedåt från den order du öppnat. Uppåt går du en nivå i taget med länken, eftersom ett halvfabrikat kan gå till flera ordrar.

Ett mycket stort träd kortas av: *Trädet är avkortat (fler än 10 nivåer / fler än 600 rader)*. Innehåller strukturen sig själv visas *Strukturen går runt på artikel …* och grenen ritas inte vidare.

### Märkena i strukturen

- **Sen** — orderns plan blir klar efter **Planerat färdigdatum**. Linjen, staplarna och romben får varningsfärg.
- **Halvfabrikat sent** — en tillverkningsorder som ordern behöver blir klar efter att den behövs, se [Halvfabrikat sent](#halvfabrikat-sent).
- *N dagar för sent* (röd text på en tillverkningsorder eller inköpsorder) — den blir klar eller kommer in så många arbetsdagar efter att nivån ovanför behöver den. Strecket för behovet är då rött.
- **N låsta** på ordern och **Låst** på operationen — operationer som flyttats för hand. **Planera** låter dem ligga. En låst operations stapel har en mörk ram.
- **Saknas** — ingenting täcker behovet.

Märkena är samma som på TO-kortet, i listan och i Leveransläget — strukturen har inga egna regler. Kopplingen mellan behov och tillgång är härledd: den räknas fram varje gång sidan visas, ingenting är reserverat, och den kan ändras när ett tidigare behov kommer in.

> **Exempel:** TO-1042 behöver underredet onsdag 16 dec, men TO-1043 blir klar fredag 18 dec. TO-1043 får den röda texten *2 dagar för sent* och ett rött behovsstreck, och TO-1042 får märket **Halvfabrikat sent**.

### Planera om från strukturen

Med behörigheten Tillverkning kan du rätta till planen direkt i trädet. Sidan läses om efter varje ändring.

| Åtgärd | Var | Vad den gör |
|---|---|---|
| **Flytta…** | klicka på en operations stapel, eller operationens meny **⋯** | samma dialog som i Beläggning, se [Flytta och Lås upp](#flytta-och-las-upp): operationen börjar på den valda dagen och blir **Låst** |
| **Lås upp** | operationens meny | släpper låset på en operation |
| **Lås upp hela ordern** | orderns meny **⋯** | släpper alla låsta operationer på tillverkningsordern, efter en fråga |
| **Lås upp strukturen** | ovanför trädet | släpper alla låsta operationer på alla tillverkningsordrar i trädet, efter frågan *Lås upp N operationer på M tillverkningsordrar?* |
| **Flytta halvfabrikaten…** | orderns meny, när ordern har halvfabrikat under sig | samma dialog som på TO-kortet, se [Flytta halvfabrikaten](#flytta-halvfabrikaten) |
| **Order på det som saknas…** | orderns meny, när ett material saknar täckning | samma dialog som på TO-kortet, se [Order på det som saknas](#order-pa-det-som-saknas) |
| **Planera om strukturen…** | ovanför trädet när en tillverkningsorder ligger överst, och i varje öppen tillverkningsorders meny **⋯** | planerar om ordern och halvfabrikaten under den i ett svep, se [Planera om strukturen](#planera-om-strukturen) |

När ett lås släpps står dagarna kvar tills nästa **Planera** i Beläggning, som då planerar om operationerna.

### Planera om strukturen

**Planera om strukturen…** planerar om **en tillverkningsorder och halvfabrikatens tillverkningsordrar under den** i rätt ordning:

- **halvfabrikaten först**
- varje order får börja **den dag dess material är klart** — samma dag som halvfabrikatet blir klart eller inköpsordern kommer in
- de planerade dagarna **låses**.

Åtgärden finns på sidan Struktur (ovanför trädet och i orderns meny **⋯**) och på TO-kortet, för den som har behörigheten Tillverkning och bara på en frisläppt eller pågående order. Ordern du öppnar dialogen på är toppen. Det som ligger ovanför den rörs inte.

Dialogen **Planera om strukturen** är en förhandsvisning — ingenting ändras förrän du trycker **Planera om**. Den räknas om en kort stund efter varje ändring du gör (*Räknar…*).

**Fälten i dialogen:**

- **Färdigdatum** — toppens **Planerat färdigdatum**. Fältet visar det nuvarande. Lämnar du det (eller tömmer fältet) ändras datumet inte. **Sätt till klar-dagen** fyller i den dag förhandsvisningen säger att ordern blir klar. Datumet styr inte vilka dagar operationerna hamnar på — placeringen är alltid framåt från i dag — utan bara om ordern räknas som **Sen**.
- **Flytta även halvfabrikatens färdigdatum** (förvald) — varje **valt** halvfabrikat får sin nya klar-dag som färdigdatum. Utan krysset behåller halvfabrikaten sina datum.
- **Tillverkningsordrar** — trädet med indrag per nivå och en kryssruta per halvfabrikat. Toppen är alltid med.

Om valen i **Tillverkningsordrar**:

- Ett halvfabrikat som bara går till ordern ovanför är förvalt.
- Ett halvfabrikat som **också täcker andra behov** är inte förvalt och står som *delas med TO-1077 — planeras inte om* tills du kryssar i det.
- Avmarkerar du en order avmarkeras ordrarna under den, och de kan inte väljas förrän den är vald igen (*välj TO-1050 först*).
- En order som inte är vald ligger kvar som den är, och ordern ovanför räknar med dess nuvarande klar-dag.

**Förhandsvisningen.** För varje order visas:

- **Planerad:** dagarna före → efter (*1–3 dec → 4–8 dec*) och *klar 8 dec*, med märket **Sen** när klar-dagen ligger efter (det nya) färdigdatumet,
- **Färdigdatum:** före → efter (*2 dec → 8 dec*),
- varför ordern inte kan börja tidigare: *börjar tidigast 9 dec — när TO-1050 är klar* eller *— när IO-88 har kommit*,
- operationerna (fäll ut *3 operationer*) med sina dagar före → efter. Operationer som redan var låsta **planeras också om** och pekas ut: *2 var låsta och planeras om*.

Därunder står **Överbelagda dagar** (resurs och dag där lasten efter omplaneringen överstiger kapaciteten) och **Observera** med varningar och noteringar, till exempel:

- *material saknar täckning (…) — räknas inte i när materialet är klart* — saknat material stoppar inte omplaneringen, men ordern får inte vänta på det. Lös bristen med [Order på det som saknas](#order-pa-det-som-saknas) eller i Inköpsförslag och Tillverkningsförslag.
- *… saknar datum — räknas inte i när materialet är klart* — en inköpsorder eller tillverkningsorder utan datum.
- *op 10 är påbörjad och ligger före att TO-1050 är klar* — en påbörjad operation ligger alltid kvar i dag, även om halvfabrikatet inte är klart.
- **Lego först i rutten:** börjar en vald order med en legooperation räknas legot här från dagen materialet är klart. Listorna och strukturen räknar ett lego från i dag, så de kan visa en tidigare klar-dag för just den ordern efteråt; noteringen säger vilken. Ordern ovanför ligger ändå rätt, eftersom dess dagar är låsta.

Ryms en vald order inte inom planeringshorisonten (två år) står det i rött och **Planera om** är avstängd — välj bort ordern eller frigör kapacitet.

**Planera om** skriver det förhandsvisningen visar: de nya dagarna, låsen och färdigdatumen. Dialogen står kvar med resultatet och knappen **Stäng**, och sidan läses om. Har planen eller ett färdigdatum i trädet ändrats sedan förhandsvisningen skrivs ingenting. Dialogen visar då *Planen har ändrats — förhandsvisningen är uppdaterad. Kontrollera och planera om igen.* med den nya förhandsvisningen.

> **Exempel:** TO-1042 är planerad att börja 15 dec, men underredet på TO-1043 blir klart först 17 dec. Du öppnar **Planera om strukturen…** på TO-1042. Förhandsvisningen visar att TO-1043 planeras först och att TO-1042 *börjar tidigast 17 dec — när TO-1043 är klar*. Du klickar **Planera om**, och båda ordrarnas dagar låses.

**Att känna till:**

- **Resursen byts aldrig**, och **Planera** i Beläggning är oförändrad — den väntar inte på halvfabrikat. Efter en omplanering rör **Planera** inte trädet, eftersom allt är låst. Släpp låsen med **Lås upp hela ordern** eller **Lås upp strukturen** när dagarna ska få flyttas igen.
- Kör du **Planera om strukturen** en gång till planeras de låsta operationerna om på nytt — annars hade en andra körning inte gjort något.
- Direkt efter en omplanering kan **Flytta halvfabrikaten…** på TO-kortet föreslå ett tidigare datum (*Behövs tidigare*) för ett halvfabrikat som blir klart samma dag som ordern ovanför börjar. Det är väntat: det förslaget är alltid arbetsdagen före behovet, medan omplaneringen låter ordern börja samma dag.

### Strukturen på telefonen

På en smal skärm visas ingen dagaxel. Trädet är en indragen lista där varje rad har sina datum som text — *planerad 26 nov–2 dec · färdigt 9 dec · behövs 12 dec* — följt av märkena, och operationerna står som underrader (*op 20 Slipning · 120 · 1–2 dec · Låst*). Djupare än fyra nivåer ökar inte indraget; nivån står då som en siffra före raden. Menyn **⋯** har samma åtgärder.

## Dagplan

**Tillverkning → Dagplan** visar **en dag** för **alla resurser**: vad som ska köras på varje maskin eller arbetsplats, i körordning, med last mot kapacitet, om materialet finns och vem som arbetar på vad just nu. Sidan är gjord för avstämningen med verkstaden på morgonen — gå igenom den resurs för resurs, ändra ordningen eller flytta det som inte hinns med.

**Välj dag och grupp.**

- Välj dag med pilarna (**Föregående arbetsdag** och **Nästa arbetsdag** — helger och röda dagar hoppas över) och **I dag**.
- Rubriken visar dagen och veckan, till exempel *tors 26 nov · v.48*.
- Dagplanen visar i dag och sex veckor framåt, aldrig en dag som passerat.
- Med **Grupp** visar du bara resurserna i en [produktionsgrupp](#produktionsgrupper). **Alla resurser** tar bort urvalet.
- Legoresurser finns inte med.

Raden under visar dagens summa, till exempel *18 operationer · 9,42 h*, och när det finns något att se upp med *2 material saknas* och *9 operationer saknar kopplat material*.

Dagplanen räknas fram varje gång den öppnas ur samma plan som [Beläggning](#belaggning) och [Körplan](#korplan) — den sparar ingenting eget. Kör **Planera** i Beläggning när planen behöver läggas om.

**Översiktsfönster** i verktygsraden öppnar ett separat fönster som följer det du klickar på. Ett klick på ett tillverkningsorder-nummer, eller var som helst på raden, visar ordern där (operationer och material som träd) utan att Dagplan byts ut. Samma gäller IO/TO-numren i materialkolumnen och KO/IO-numren i **Utleveranser** och **Inleveranser**. Utan öppet fönster öppnar numren korten som vanligt. Se [Översiktsfönstret](/hjalp/komma-igang#oversiktsfonstret).

### Vad som visas

Varje resurs med arbete den dagen har en egen ruta. Resurser utan arbete räknas upp sist: *Utan arbete den dagen: 130, 140*.

**Rubriken** visar resursens nummer och namn och:

- **Lasten mot kapaciteten**, till exempel *6,5 h av 8 h*, med en stapel. Är dagen överbelagd står *9 h av 8 h · överbelagd* i rött. *3 h · ingen kapacitet* betyder att resursen inte har någon tid den dagen, och en resurs utan veckoschema eller timmar per dag visar bara lasten. Det är samma tal som dagvyn i [Beläggning](#belaggning).
- **På plats:** de anställda som har resursen som förvald station och är instämplade i närvaron just nu. Visas bara för i dag.
- ***N* ej planerade** — operationer på resursen som varken har plan eller färdigdatum. Länken öppnar [Körplan](#korplan) för resursen.

**Raderna** under rubriken:

- **Kvar från tidigare** — det som borde varit klart: i dag körplanens **Försenad**, en senare dag de operationer som börjat en tidigare dag och fortfarande ligger på dagen. Raderna har ett streck i stället för nummer och texten *Planerad 24 nov* (eller *Ej planerad*).
- Dagens operationer, numrerade **1, 2, 3 …** i körordning — samma ordning som i [Körplan](#korplan). När det finns rader kvar från tidigare står rubriken **I dag** (eller **Dagens operationer** för en senare dag) före dem.

**På varje rad** står:

- **Nr**, **TO** (en länk till TO-kortet), **Operation** och **Artikel**
- **Antal kvar**, **Tid kvar (h)** och **Färdigdatum**
- **Status** — **Redo**, **Väntar på op N** eller *N redo · väntar på op M*, som i [Körplan](#kolumnerna), och märket **Låst** för en operation som är flyttad för hand
- under raden **Material** och, när någon är instämplad på operationen, **Pågår** med namnen (*Anna (paus)* för den som har paus).

På en telefon och i ett smalt fönster visas varje operation som ett kort i stället för en tabellrad.

> **Exempel:** Kantpressen 110 visar *6,5 h av 8 h* och **På plats:** Johan. Rad 1 är TO-1042 op 20 med status **Redo** och materialet *finns*. Rad 2 är TO-1045 op 20 med *Väntar på op 10*, eftersom laserskärningen inte är klar än.

### Material

**Material** visar det **köpta** material som är **kopplat till operationen i beredningen** och som det finns något kvar att ta ut av:

| Visas | Betyder |
|---|---|
| *finns* | det användbara lagersaldot räcker till radens behov. Saldo på en spärrad lagerplats räknas inte. |
| *saknas 4 st* | saldot räcker inte och inget är på väg |
| *kommer 2 dec · IO-88* | saldot räcker inte, men materialet väntas på den inköpsordern (eller tillverkningsordern) det datumet. Numret är en länk till ordern. *kommer, utan datum* betyder att ordern saknar leveransdatum, och *(utkast)* att inköpsordern inte är skickad än. |
| *kommer 2 dec · IO-88 · saknas 8 st* | ordern täcker inte hela radens behov: 8 st finns varken på lagret eller på någon order |
| *försenad sedan 25 nov · IO-88* | materialet skulle ha kommit den dagen men är inte inlevererat. Raden står i rött tills ordern är inlevererad eller har fått ett nytt datum. |
| *—* | operationen saknar kopplat material. Koppla materialet till operationen i artikelns beredning om det ska synas här. |
| *uttaget* | allt kopplat material är redan uttaget |

- Saldot räknas mot **varje rad för sig**: två operationer som behöver samma plåt kan båda visa *finns* fast saldot bara räcker till den ena.
- Ligger samma artikel på flera operationer i ordern gäller *kommer* och *saknas* den operationens egen materialrad, inte orderns hela behov av artikeln.
- Halvfabrikat och material som inte är kopplat till en operation visas inte här — se **Täcks av** på TO-kortet.

> **Exempel:** Två operationer på laserskärningen behöver 10 st plåt 1,5 mm var, och saldot är 15 st. Båda raderna visar *finns*, eftersom varje rad jämförs för sig. Att plåten inte räcker till båda ser du i läget **Material**, där gruppens summa *behov 20 st · användbart saldo 15 st* får märket **räcker inte**.

### Planera efter material

Med **Visa** överst väljer du **Körordning**, **Material**, **Utleveranser** eller **Inleveranser** (de två sista beskrivs i [Utleveranser och Inleveranser](#utleveranser-och-inleveranser)). I läget **Material** grupperas varje resurs operationer efter **ingående material**, så att du lätt ser vilka jobb som tar samma plåt eller profil och kan köra dem ihop.

Som material räknas samma sak som i kolumnen [Material](#material): **köpt** material som är **kopplat till operationen i beredningen** och som det finns något kvar att ta ut av.

- Varje material är en grupp med rubriken artikelnummer och benämning, *behov 14,5 st · användbart saldo 22 st* och antalet operationer. **Behov** är summan av gruppens rader. Räcker inte saldot till gruppen tillsammans står raden i rött med märket **räcker inte**. Klicka på rubriken för att fälla ihop eller fälla ut gruppen.
- Under rubriken står gruppens operationer med **Dag**, **TO**, **Operation** och **Artikel**, **Antal kvar**, **Tid kvar (h)**, **Färdigdatum**, **Status** och **Behov** — radens eget behov av materialet och *finns*, *saknas 4 st*, *kommer 2 dec · IO-88* eller *försenad sedan 25 nov · IO-88* (se [Material](#material)).
- **Saldot räknas per rad, summan visar konkurrensen:** varje rad jämförs för sig mot hela det användbara saldot, så två rader kan båda visa *finns* fast saldot bara räcker till den ena. Det är gruppens summa — *behov* mot *användbart saldo* och märket **räcker inte** — som visar om materialet räcker till alla.
- En operation som tar två material står i båda grupperna.
- Sist kommer **Utan kopplat material (N)** — operationer som saknar kopplat köpt material. Gruppen är hopfälld och har texten *Koppla materialet till operationen i beredningen för att kunna samköra.* Därefter **Materialet uttaget (N)** för operationer där allt kopplat material redan är uttaget. Ingen av de två grupperna går att välja ur.

Mötesläget har samma växel, men utan kryssrutor och **Samkör valda…**.

### Samkör

Med rättigheten Tillverkning har varje rad i en materialgrupp en kryssruta.

1. Kryssa i de operationer som ska köras ihop — minst två, på samma resurs. Bredvid knappen står hur många som är valda.
2. Välj **Samkör valda…** under gruppen.
3. Kontrollera förhandsvisningen i dialogen **Samkör** och klicka **Samkör**.

En operation som står i två grupper är samma val i båda. En operation utan tid kvar går inte att välja.

**Dialogen Samkör** visar vad som händer **innan** något ändras:

- **Dag** — dagen operationerna ska köras. Förvalet är dagen som dagplanen visar; i [Körplan](#korplan) är det den tidigaste planerade dagen bland de valda, tidigast i dag. Det går inte att välja en dag som passerat. Varje gång du byter dag räknas förhandsvisningen om.
- **Operationer** — de valda, med var de ligger och vart de flyttas: *tors 26 nov → ons 2 dec*, *ligger redan på dagen* eller *ryms inte inom två år*.
- **Dagens last** — resursens last den dagen före och efter, till exempel *4,2 h → 9,8 h av 8 h · överbelagd*. En samkörning får ta dagens hela kapacitet, så dagen kan bli överbelagd.
- **Flyttas också** — efterföljande operationer i samma ordrar som följer med.
- **Blir sena** — ordrar som blir klara efter sitt färdigdatum.
- **Observera** — övriga varningar från planeringen.
- **Material** — de valda operationernas material tillsammans: *behov* mot *användbart saldo*, och *räcker inte* när saldot inte täcker dem. Är material på väg står det också, till exempel *kommer 2 dec · IO-88 · saknas 8 st* — det sista är det som ingen order täcker av de valda operationernas behov.
- **Körordning** — dagens ordning efteråt, med de valda märkta *samkörs*. De läggs **intill varandra**, efter de operationer som redan är ordnade för hand den dagen, i den ordning listan visade dem.

Har resursen ingen kapacitet den dagen (helg, röd dag eller ledig dag i schemat) står det i dialogen och **Samkör** är avstängd — välj en annan dag.

**Samkör** flyttar operationerna till dagen, lägger dem intill varandra i körordningen och **låser** dem. Dialogen visar resultatet och du stänger den med **Stäng**.

- Operationerna får märket **Låst**: **Planera** flyttar dem inte. Vill du släppa en operation igen väljer du **Lås upp** i radens meny **⋯** (läget **Körordning**) eller i **Flytta…** i [Beläggning](#flytta-och-las-upp).
- **Ställtiden räknas per operation** även när jobben körs ihop — planen och kalkylen ändras inte av en samkörning.
- Ingenting sparas om själva gruppen: en samkörning är de flyttade dagarna, låsen och platserna i körordningen. Ordningen ändrar du som vanligt med **Upp** och **Ned**.

Har någon annan ändrat planen sedan listan lästes får du meddelandet *Planen har ändrats sedan listan lästes — den har lästs om. Välj operationerna igen.* Då är inget ändrat. Det gäller också när dialogen öppnas eller du byter dag: dialogen stängs och listan läses om.

> **Exempel:** I [Körplan](#korplan) för laserskärningen har tre jobb plåt 1,5 mm: ett på torsdag och två nästa vecka. I läget **Material** kryssar du i alla tre och väljer **Samkör valda…**. **Dag** är förvald till torsdag, den tidigaste planerade dagen bland de valda, och förhandsvisningen visar att de två senare flyttas dit och läggs intill det första i körordningen. Efter **Samkör** är alla tre **Låst**, och plåten kan skäras i ett svep.

### Ordna dagen

Med rättigheten Tillverkning ändrar du körordningen på två sätt:

- **Upp** och **Ned** (pilarna på raden, med hjälptexterna *Flytta upp* och *Flytta ned*) byter plats med grannen.
- **Dra** raden i greppet framför pilarna och släpp den där den ska ligga. Det går bara inom samma resurs, och bara med mus — på en pekskärm används pilarna.

Ordningen sparas direkt och är densamma som i [Körplan](#ordningen-inom-dagen). Den styr körplanen, utskrifterna och stämpelterminalens sortering **Planerad dag**, aldrig vilka datum operationerna ligger på. Har någon annan ändrat dagen under tiden får du ett meddelande om att körplanen har ändrats och listan läses om.

Raderna under **Kvar från tidigare** och en operation som inte är planerad (den står på färdigdatumets dag) går inte att ordna.

> **Exempel:** På morgonmötet bestämmer ni att Storkök Norrs diskbänkar ska svetsas först. Du trycker **Upp** på raden för TO-1042 tills den står som nummer 1 under svetsen. Lisa ser samma ordning i stämpelterminalen när hon sorterar på **Planerad dag**.

### Flytta till en annan dag

Menyn **⋯** längst till höger på raden (med rättigheten Tillverkning) har:

- **Flytta…** — öppnar dialogen **Flytta operation**, samma som i [Beläggning](#flytta-och-las-upp): välj **Dag** och om efterföljande operationer ska följa med.
- **I morgon** — flyttar operationen till nästa arbetsdag efter en bekräftelse som nämner dagen: *Flytta op 10 på TO-1050 till fre 27 nov? Efterföljande operationer följer med och operationen låses.* Visar du en annan dag än i dag heter valet **Nästa arbetsdag**.
- **Lägg på i dag** — för en rad under **Kvar från tidigare** när du visar i dag: operationen planeras om med start i dag.
- **Lås upp** — för en operation som är **Låst**: nästa **Planera** får flytta den igen.

En flyttad operation blir **Låst** och får ta dagens hela kapacitet, så dagen kan bli överbelagd. Varningar från flytten — till exempel att ordern blir sen — visas överst på sidan.

### Utleveranser och Inleveranser

Med **Visa** → **Utleveranser** eller **Inleveranser** visar dagplanen dagens kundorder- och inköpsorderrader i stället för resurserna: det som ska skickas och det som ska komma.

- Valen finns för den som har någon meny (kunder och leverantörer är kontorsuppgifter), inte för ett verkstadskonto som bara läser tillverkningsordrar.
- **Grupp** och **Skriv ut** finns inte i de två lägena.

**Utleveranser** listar raderna med något kvar att leverera på bekräftade kundordrar och ordrar under tillverkning.

- Raden står på sin **avsändningsdag**. Det är leveransdatumet bakåt med kundens transportdagar och anpassat till kundens fasta leveransdagar, samma dag som [Leveransläge](/hjalp/forsaljning#leveranslage) räknar med. När avsändningen är en annan dag än leveransdatumet står leveransdatumet under, till exempel *lev. 10 dec*.
- Varje rad visar **Kundorder** (en länk till ordern), **Kund**, **Artikel**, **Antal kvar** (i artikelns enhet), **Avsändning**, **Leveransläge** och **Täcks av**.
- **Leveransläge** och **Täcks av** är desamma som på kundorderkortet. Läget är *I tid*, *Sen 2 dagar*, *Saknar täckning* eller *Tillgång utan datum*, och **Täcks av** visar det som täcker raden, till exempel *Lager 4 st*, *IO-1015 · 6 st · 2 dec* och *Saknas 5 st*.
- Tjänster, fraktrader och ställkostnadsrader listas inte.

**Inleveranser** listar raderna med något kvar att ta emot på öppna inköpsordrar, även utkast.

- Raden står på sitt **ankomstdatum**: bekräftat leveransdatum före önskat, och radens eget datum före orderns.
- Varje rad visar **Inköpsorder** (en länk till ordern), **Leverantör**, **Artikel**, **Antal kvar**, **Ankomst**, **Status** och **Bekräftelse**.
- **Status** är orderns: *Utkast*, *Skickad*, *Bekräftad* eller *Delvis mottagen*.
- **Bekräftelse** säger *Leverantören har bekräftat* när raden eller ordern har ett bekräftat leveransdatum, annars *Leverantören har inte bekräftat*.
- En legorad visar vilken operation godset kommer tillbaka till, till exempel *Lego · TO-1050 op 20*.
- Tjänster listas inte.

**För båda listorna gäller:**

- **I dag** visar också det som borde ha skickats eller kommit en tidigare dag, under **Försenade** och med datumet i rött. En senare dag visar bara den dagens rader.
- Inför en helg eller röd dag tar listan med raderna fram till nästa arbetsdag. En fredag visar alltså även lördagens och söndagens rader, och rubriken säger då till exempel *fre 4 dec–sön 6 dec*.
- Raderna står i datumordning och sedan efter ordernummer.
- Rubriken räknar raderna och ordrarna, till exempel *4 rader på 3 ordrar*, och hur många som är försenade.

> **Exempel:** IO-1024 har önskat leveransdatum 16 dec, men leverantören har bekräftat 18 dec. Raden står därför under **Inleveranser** fredag 18 dec med *Leverantören har bekräftat*. Fredagens lista tar också med det som ska komma på lördagen och söndagen, och rubriken säger *fre 18 dec–sön 20 dec*.

### Mötesläge

**Mötesläge** öppnar dagplanen för skärmen på väggen: större text, ingen meny och resurserna bredvid varandra (under varandra på en smal skärm).

- Läget visar samma dag, grupp och visning som sidan.
- Det läser om sig självt varje minut medan fliken syns.
- Det har inga knappar som ändrar något.

Länkarna fungerar som på sidan: ett ordernummer, en inköpsorder eller tillverkningsorder under materialet och *N ej planerade* öppnar kortet eller körplanen i samma flik. Webbläsarens bakåtknapp går tillbaka till mötesläget på samma dag och visning.

- Pilarna och **I dag** byter dag.
- **Grupp** visar en produktionsgrupps resurser, eller **Alla resurser**.
- **Visa** växlar mellan **Körordning**, **Material**, **Utleveranser** och **Inleveranser**. I Material-läget går det inte att välja operationer eller samköra.
- **Helskärm** fyller hela skärmen (knappen finns där webbläsaren stöder det; **Lämna helskärm** eller Esc går tillbaka).
- **Stäng** går tillbaka till dagplanen.

Går det inte att läsa om — nätverket är nere — står *Kunde inte läsa om* uppe till höger och den senaste bilden ligger kvar.

Står läget öppet över midnatt på en vald dag går det över till **i dag** när dagen har passerat. En kommande dag ligger kvar.

> **Exempel:** Skärmen vid kaffeautomaten visar **Mötesläge** med produktionsgruppen för plåtbearbetningen. Vid morgonmötet går ni igenom resurserna en i taget. Efter mötet står skärmen kvar och läser om sig varje minut, så en flytt som arbetsledaren gör på kontoret syns där.

### Skriv ut dagplanen

**Skriv ut** (i lägena **Körordning** och **Material**) öppnar utskriftsdialogen för dagen och gruppen som visas. Utskriften har en grupp per resurs med last och kapacitet i rubriken, först raderna kvar från tidigare och sedan dagens operationer numrerade i körordning. Materialet står som text (*finns*, *saknas 4 st*, *kommer 2026-12-02 IO-88*, *kommer 2026-12-02 IO-88, saknas 8 st*, *försenad 2026-11-25 IO-88*).

## Körplan

**Tillverkning → Körplan** visar de kommande arbetena på en resurs, dag för dag — det som körs på maskinen eller arbetsplatsen härnäst. Sidan går att skriva ut som underlag till verkstaden. Vill du se **alla** resurser en och samma dag — för morgonmötet — använd [Dagplan](#dagplan).

**Välj resurs och period:**

- **Resurs** — produktionsresurserna. Legoresurser finns inte med, eftersom de inte körs hos er.
- **T.o.m.** — ett datum. Förvalet är sista dagen i nästa vecka, och listan tar med allt som ligger till och med det datumet.

Utan vald resurs står *Välj en resurs*, och finns inget att köra står *Inga kommande arbeten på resursen t.o.m. 21 nov*.

Med **Visa** väljer du mellan **Körordning** och **Material**. Läget **Material** grupperar resursens kommande operationer efter ingående material och har **Samkör valda…** — det fungerar som i dagplanen, se [Planera efter material](#planera-efter-material) och [Samkör](#samkor). Här spänner listan över flera dagar, så det är i Körplan du samlar jobb från olika dagar till en. Rader för en planerad TO, som saknar operationer än, står sist under **Planerad TO (N)** och går inte att välja.

### Vad som tas med

- Väntande operationer i tillverkningsordrar som är **Frisläppt**, **Pågår** eller **Planerad**. Klara och stängda ordrar, makulerade ordrar, klara operationer och legooperationer tas inte med.
- Ordningen är den **planerade dagen** (operationens startdag, se [Planerade dagar](#planerade-dagar)), sedan den ordning du satt med **Upp**/**Ned** (nedan) och därefter färdigdatum.
- En operation som inte är planerad hör till färdigdatumets dag. Har den varken plan eller färdigdatum hamnar den under **Ej planerad**.

**Grupperna**, uppifrån:

1. **Försenad** — operationer som borde varit klara, där dagen har passerat.
2. En grupp per dag (*mån 16 nov · v.47*).
3. **Ej planerad**.

Varje grupp visar sin summa i timmar, och längst ner står **Totalt**.

> **Exempel:** Du väljer kantpressen 110 och låter **T.o.m.** stå på söndag nästa vecka. Överst ligger **Försenad** med en operation som skulle ha körts i fredags. Sedan kommer dagarna i tur och ordning, var och en med sin summa i timmar, och sist en operation under **Ej planerad** på en order som saknar både plan och färdigdatum.

### Ordningen inom dagen

Med rättigheten Tillverkning har varje **planerad** operation i en dagsgrupp knapparna **Upp** och **Ned**. På skärmen är de pilar, med hjälptexterna *Flytta upp* och *Flytta ned*. **Upp** är avstängd för den översta av dagens planerade operationer och **Ned** för den understa.

- Ett klick byter plats med grannen, sparas direkt och listan läses om. Ingen bekräftelse behövs — det går att göra om.
- Har någon annan ändrat dagen under tiden får du ett meddelande om att körplanen har ändrats, och listan läses om.

**Vad ordningen påverkar:**

- Ordningen styr **bara** körplanen, utskriften och stämpelterminalens sortering **Planerad dag** — aldrig vilka datum operationerna ligger på. Beläggning, resursförslagen, Leveranstidskontrollen, Inköpsförslag och Tillverkningsförslag ser den inte.
- Ordningen **nollas** när operationen flyttas till en annan dag eller byter resurs. En operation som hamnar på samma startdag igen behåller sin plats. Nya operationer på dagen hamnar efter de ordnade.
- En operation som sträcker sig över flera dagar ordnas på sin **startdag**.
- Bara operationer som är planerade på dagen går att ordna. En operation som inte är planerad — den står på färdigdatumets dag — saknar knapparna, och likaså en rad för en planerad TO (som saknar operationer än). De raderna står kvar på sin plats i standardordningen, efter de ordnade.
- **Försenad** och **Ej planerad** går inte att ordna.

> **Exempel:** På torsdag ska kantpressen köra TO-1045 före TO-1042, eftersom samma verktyg redan sitter i från onsdagen. Du trycker **Upp** på TO-1045. Dagarna ändras inte, men Johan ser TO-1045 först i stämpelterminalen när han sorterar på **Planerad dag**. Kör någon **Planera** och båda ligger kvar på torsdag behåller de den ordningen.

### Kolumnerna

- **Dag** — operationens planerade startdag (eller färdigdatumets dag för en operation som inte är planerad).
- **TO** — tillverkningsordernumret, en länk till TO-kortet.
- **Artikel** — artikelnummer och namn.
- **Operation** — operationens nummer och beskrivning.
- **Antal kvar** — det som återstår att tillverka i operationen.
- **Tid kvar (h)** — återstående tid i timmar med två decimaler: stycktid × kvarvarande antal plus ställtiden så länge den inte är gjord. Det är samma tal som [Beläggning](#belaggning) räknar med för operationen.
- **Färdigdatum** — tillverkningsorderns färdigdatum.
- **Status** — hur långt operationen kan göras just nu (se nedan).
- **Material** — det köpta material som är kopplat till operationen och om det finns, som kolumnen [Material](#material) i dagplanen.

**Status** kan vara:

| Status | Betyder |
|---|---|
| **Redo** | hela det som återstår kan göras |
| **Väntar på op N** | föregående operation har inte levererat något ännu |
| *N redo · väntar på op M* | delvis redo |
| **Planerad TO** | en order som inte är frisläppt än |

Beredskapen räknas som i [stämpelterminalen](/hjalp/terminal). Märket **Låst** betyder att dagen är flyttad för hand i Beläggning och ligger kvar när du kör **Planera**.

> **Exempel:** TO-1042 gäller 20 diskbänkar, och laserskärningen (op 10) har rapporterat 12 OK. Kantpressens rad (op 20) visar *12 redo · väntar på op 10*: tolv bänkskivor kan bockas nu, resten när lasern är klar.

### Skriv ut

**Skriv ut** öppnar utskriftsdialogen för körplanen, med samma resurs och samma **T.o.m.** som på sidan. Knappen visas när en resurs är vald.

Från [stämpelterminalen](/hjalp/terminal) finns en länk **Körplan** för den valda stationen.

## Rapportera

**Tillverkning → Rapportera** är till för att rapportera tillverkning för hand, en operation i taget, t.ex. från en arbetslapp. Tiden och antalen rapporteras tillsammans, utan att någon stämplar.

**Listan.** Sidan listar de operationer som går att rapportera: väntande operationer på frisläppta och pågående tillverkningsordrar, samma operationer som i stämpelterminalen. Legooperationer är inte med, eftersom de rapporteras på sin inköpsorder.

- Listan visar **TO**, **Artikel**, **Operation**, **Resurs**, **Planerad** (planerad startdag), **Klart / Kvar** och **Redo**.
- Den sorteras på planerad dag eller på färdigdatum.
- Välj en resurs i listan **Alla resurser** för att bara se dess operationer.

**Sök och skanna.** Sök på TO-nummer, artikel, resurs eller material i sökfältet. Fältet tar också emot en handskanner: skanna TO-numret på pallkortet eller utskriften, och om sökningen bara lämnar en operation öppnas den direkt (samma sak när du trycker Enter). På en telefon skannar du med **Kamera**.

**Dialogen.** **Rapportera** på raden öppnar en dialog med artikel, resurs och Planerat / Klart / Kvar:

- **Material** visar de ingående delarna med planerat och förbrukat antal i radens enhet. Först står materialet som är kopplat till operationen, under **Dras när operationen rapporteras**. Sedan står orderns material utan operation, under **Dras vid slutrapporteringen**. Material som en annan operation drar visas inte här, men det finns på [tillverkningsordern](#tillverkningsorder).
- **Anställd** och **Datum** (förvalt i dag) står kvar till nästa rapport, så att en hel dags lappar för samma person går fort.
- **Tid (tt:mm)** är den anställdes tid på operationen och krävs. Fältet är förifyllt med det som återstår av operationens planerade tid: ställtid plus stycktid gånger orderns antal, minus den tid som redan rapporterats på operationen. Det är samma förslag som i **Rapportera tid** på tillverkningsordern. Är allt planerat redan rapporterat är fältet tomt.
- Med **Dela tid i ställ och produktion** på finns också **Typ**, förvalt **Produktion**, och förslaget gäller då bara den typen (ställtiden för **Ställ**, stycktiden för **Produktion**).
- **Antal OK** är förifyllt med det som återstår (**Kvar**) när rutan **Rapportering** under **Rest som förslag i antalsfältet** i [System → Inställningar](/hjalp/system#installningar) är markerad, vilket den är från början. Annars är fältet tomt.
- **Kasserat** kräver en orsak, som i kortet Rapportera på tillverkningsordern.
- **Operationen är klar** kryssas i av sig själv när antalet OK når orderns antal. Kryssa i den för att klarmarkera med färre (resten görs inte), eller ta bort krysset för att låta operationen vara öppen.
- **Anteckning** följer med tidrapporten.

**Rapportera** i dialogen skapar tidrapporten och rapporterar antalen i ett svep:

- Material som är kopplat till operationen dras automatiskt för antal OK + kasserat.
- Antal OK på den sista operationen levereras in i lager, precis som när [en operation avrapporteras](#avrapportera-operation).
- Saknas material gäller inställningen för [materialbrist](#materialbrist-vid-rapportering).
- Tiden kan inte rapporteras på en dag i en låst löneperiod.

**Efter rapporten** visar sidan vad som rapporterades, t.ex. *Rapporterat på TO-1001 op 10: 1:30 för Anna Exempel, 5 st OK.*, och sökfältet är markerat för nästa lapp.

- Administratörer och arbetsledare har **Ångra** i notisen.
- Rapporten syns som **Manuell rapport** under [Rapporteringar](#rapporteringar-och-angra) på tillverkningsordern och kan ångras där också. Ångra tar bort både tiden och antalen.
- Tiden syns under [Tidrapporter](#tidrapporter) med källan **Manuell**.

> **Exempel:** Arbetsledaren har en bunt lappar från gårdagen. Hon skannar TO-numret på Lisas första lapp, och operationen öppnas direkt. Under **Material** ser hon vilka delar operationen drar. Hon väljer Lisa och gårdagens datum, skriver 2:15 i **Tid (tt:mm)** och 8 i **Antal OK** och klickar **Rapportera**. På nästa lapp står Lisa och datumet redan kvar.

## Pågående arbete

**Tillverkning → Pågående arbete** visar i realtid vem som jobbar med vad. Sidan uppdateras automatiskt var 30:e sekund, och tiderna räknar sekund för sekund. Rubriken visar antalet, t.ex. "3 instämplade · 1 på plats utan arbete".

**Instämplade på arbete** listar varje öppen stämpling, äldst överst:

- **Anställd**
- **TO** (länk till tillverkningsordern)
- **Operation**, med märket **Ställ** eller **Produktion** när tiden är uppdelad
- **Artikel**
- **Sedan** — starttid, med datum om det inte är idag
- **Tid** — arbetad tid, utan pauser
- **Antal** — planerat / klart / kvar.

Har den anställde gått hem och lämnat arbetet öppet märks raden **Pausad** och tiden räknar inte vidare. Har den anställde frånvaro registrerad idag märks raden även **Frånvarande** (bara för administratörer och arbetsledare). Arbetet får ligga kvar pausat; det återupptas när personen stämplar in närvaron igen.

**På plats utan arbete** listar de som är närvaroregistrerade men inte instämplade på någon operation, med **Sedan** och **Tid** på plats.

**Automatisk utstämpling.** När en operation blir klar stämplas alla andra som är instämplade på operationen ut automatiskt, med antal 0. En operation blir klar när:

- någon kryssar **Operationen är klar** vid utstämplingen
- någon klickar **Slutför** på operationen i tillverkningsordern
- en legorad levereras in.

Blir hela ordern klar (inleveransen från sista operationen eller **Slutför order**) gäller det alla operationer på ordern. En pausad stämpling stämplas ut vid tiden då pausen började, övriga vid klarmarkeringen. Det gör att den som kommer tillbaka efter frånvaro inte kan rapportera på en operation som redan är klar.

> **Exempel:** Lisa och Anna svetsar båda på TO-1042. Lisa stämplar ut med de sista bänkarna och kryssar **Operationen är klar**. Annas stämpling stämplas då ut automatiskt med antal 0, och hennes tid hamnar på ordern som **Automatisk utstämpling**.

### Stämpla ut

Administratörer och arbetsledare har en knapp **Stämpla ut** på varje rad, för att stämpla ut någon som glömt det.

**Sluttid** är förifylld med när arbetet pausades (om den anställde har gått hem) eller med nu. Ändra den till när arbetet faktiskt slutade.

- Rör du inte fältet stämplas arbetet ut exakt vid pausen respektive i det ögonblick du sparar (fältet visar bara hela minuter).
- Tiden som rapporteras visas under fältet, och tidrapporten dateras på sluttidens dag.
- Ett pausat arbete som stämplas ut utan ändrad sluttid dateras på pausens dag, som vid den automatiska utstämplingen — i dag om den dagen ligger i en låst löneperiod, så att en gammal pausad stämpling alltid går att stämpla ut.
- En sluttid du själv ändrar till en dag i en låst löneperiod går inte att spara.

**Fälten i dialogen.** Dialogen visar Planerat / Klart / Kvar och frågar efter:

- **Antal OK** — förifyllt med **Kvar** när rutan **Stämpling** under **Rest som förslag i antalsfältet** är markerad. Har någon annan en pågående stämpling på samma operation är fältet i stället tomt, med raden "Antal OK är tomt eftersom någon annan också stämplar på operationen."
- **Kasserat**
- **Kassationsorsak** — krävs när kasserat är större än 0. Med kvalitetsorsaker för kassation väljs en **Orsak**, och fritexten blir **Kommentar**.
- **Operationen är klar**
- **Notering**.

Tidrapporten får stämplingens typ (**Ställ** eller **Produktion**), om den har någon. Effekten är densamma som när den anställde stämplar ut i [stämpelterminalen](/hjalp/terminal): en tidrapport skapas, material som är kopplat till operationen förbrukas och kassationer loggas.

> **Exempel:** Johan gick hem i går utan att stämpla ut från kantpressen, och raden står som **Pausad** sedan 16:05. Arbetsledaren klickar **Stämpla ut** på hans rad i dag. **Sluttid** står på gårdagens 16:05, så hon låter den vara, fyller i **Antal OK** och sparar. Tidrapporten dateras på gårdagen.

## Tidrapporter

**Tillverkning → Tidrapporter** listar all rapporterad tid (sök på anställd eller ordernummer) med källa **Stämpling** (från terminalen) eller **Manuell**.

**+ Ny tidrapport** registrerar tid manuellt: anställd, order, operation, datum och **Tid (tt:mm)**, förifylld med 1:00. Tid kan rapporteras på en order som är frisläppt, pågår eller är klar (efterrapportering), men inte på en planerad, stängd eller makulerad order.

**Resursen på tidrapporten.** Varje tidrapport sparar resursen tiden gjordes på, och listan visar den.

- En stämpling får resursen operationen hade när du stämplade in. Den kan inte bytas medan någon är instämplad.
- En manuell tidrapport får operationens resurs när den registreras — även när den gäller en dag före ett byte.
- Resursen går inte att ändra i efterhand.
- Tid som rapporterades innan resursen sparades visar operationens nuvarande resurs.

**Ställ och produktion.** Är inställningen **Dela tid i ställ och produktion** på (se [Inställningar](/hjalp/system#installningar)):

- har formuläret också fältet **Typ** (**Ej uppdelad**, **Ställ** eller **Produktion**, förvalt **Produktion**)
- har listan kolumnen **Typ** efter **Timmar** (tom när tiden inte är uppdelad), och exportfilen har samma kolumn, **Typ**, efter **Timmar**
- får tid som stämplas i terminalen typen från stämplingen (se [Ställ och produktion](/hjalp/terminal#stall-och-produktion)).

Tid som registrerades innan inställningen infördes förblir **Ej uppdelad**.

**Rätta tid.** En stämplings tid, operation och antal rättas under [Ekonomi & lön → Stämplingar](/hjalp/lon#stamplingar), där också manuella tidrapporter kan ändras och tas bort. Servern kräver aldrig någon typ. Bara typen går att rätta även i en låst löneperiod, eftersom lönen läses ur närvaron och inte ur tidrapporterna.

> **Exempel:** Lisa glömde stämpla på slipningen av TO-1042 i går. Arbetsledaren väljer **+ Ny tidrapport**, Lisa, TO-1042, operationen för slipningen och gårdagens datum, och ändrar **Tid (tt:mm)** från 1:00 till 0:45. Med ställ och produktion uppdelat låter hon **Typ** stå kvar på **Produktion**. Rapporten syns sedan i listan med källan **Manuell**.
