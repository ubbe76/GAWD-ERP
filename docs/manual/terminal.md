# Stämpelterminalen

**Tillverkning → Stämpelterminal** i gawd|ERP är en helskärmsvy avsedd för en delad skärm i verkstaden. Där stämplar personalen närvaro, in och ut på arbeten och tar ut ATF.

Terminalen körs under en vanlig inloggad session. Personalen identifierar sig per åtgärd med sitt anställningsnummer.

> **Exempel:** Lisa (anställningsnummer 12) kommer 06:55. Hon slår 12 på terminalen och trycker **Stämpla in närvaro**, sedan **Stämpla in på arbete**, och startar svetsningen på TO-1042. Vid lunch slår hon 12 igen och stämplar ut med antalet hon har svetsat. Klockan 16:00 trycker hon **Gå hem**.

Var terminalen går att öppna:

- **Dator och surfplatta:** terminalen fungerar på båda. Ett verkstadskonto som bara har stämpelterminalen hamnar direkt i terminalen när det loggar in på en surfplatta.
- **Telefon:** terminalen går inte att öppna, eftersom närvaro stämplas i verkstaden och inte i fickan. En telefon som öppnar terminalens adress hamnar i stället i [Stämpla](/hjalp/mobilen#stampla) i mobildelen. Där går det att stämpla in och ut på arbeten, för den som redan är instämplad som närvarande här på terminalen.
- **Undantag:** ett konto med **Får stämpla närvaro på telefonen** (under [System → Användare](/hjalp/system#far-stampla-narvaro-pa-telefonen)) kan ändå öppna terminalen på telefonen.

## Identifiera dig

Knappa in ditt **anställningsnummer** på sifferknappsatsen och tryck Enter/OK. En streckkodsläsare som "skriver" numret + Enter fungerar också.

Sedan kommer, i den här ordningen:

1. Din kod, om företaget kräver en (se [Kod efter anställningsnumret](#kod-efter-anstallningsnumret)).
2. Ett [meddelande till dig](#meddelanden-pa-terminalen), om du har fått ett.
3. Din hemvy med närvarostatus och dina pågående stämplingar.

Hemvyn visar **Närvarande sedan** med klockslaget, eller **Inte närvarostämplad**. Där finns också knapparna för att stämpla och **Ta ut ATF**.

> **Exempel:** Lisa slår 12 och trycker OK. Företaget kräver kod, så hon anger sin kod först. Kontoret har skrivit till henne, så meddelandet visas innan hemvyn. När hon har tryckt **OK, läst** ser hon **Närvarande sedan 06:55** och sin pågående svetsning.

## Kod efter anställningsnumret

Är inställningen **Kräv kod i stämpelterminalen** på (System → Inställningar, se [Inställningar](/hjalp/system#installningar)) frågar terminalen efter din egen kod på 4 siffror när du har knappat in anställningsnumret. Är inställningen av frågar terminalen bara efter numret.

Ingenting som är ditt öppnas före koden: hemvyn, stämplingarna, rapporteringen och meddelandena till dig. Den som bara kan ditt nummer kan alltså inte stämpla åt dig eller läsa dina meddelanden.

**Välj en kod.** Första gången har du ingen kod:

1. Terminalen visar **Välj en kod**. Knappa in fyra siffror och tryck **OK**.
2. Det står **Upprepa koden**. Knappa in samma siffror en gång till.
3. Det står "Koden är vald." och du kommer vidare. Var siffrorna inte lika får du börja om.

Koden väljer du själv, och ingen annan kan se den, inte heller en administratör. Alla kombinationer är tillåtna, men välj hellre något annat än 0000, 1234 eller ditt anställningsnummer.

**Ange din kod.** Därefter visar terminalen **Ange din kod** varje gång du har knappat in ditt nummer.

- Siffrorna visas som prickar.
- **⌫** raderar en siffra, **OK** bekräftar och **Avbryt** går tillbaka till startvyn.
- Ett vanligt tangentbord fungerar också.

**Fel kod.** Terminalen säger hur många försök du har kvar. Efter 5 fel i rad spärras koden i 15 minuter, och terminalen säger vilket klockslag du kan försöka igen. En rätt kod nollställer räkningen.

**Glömd kod.** Be en administratör eller arbetsledare trycka **Nollställ terminalkoden** på ditt personalkort (se [Terminalkoden](/hjalp/lon#terminalkoden)). Då tas koden och en eventuell spärr bort, och nästa gång du knappar in ditt nummer väljer du en ny kod.

> **Exempel:** Johan (7) slår fel kod en morgon, och terminalen svarar "Fel kod. 4 försök kvar." Andra gången slår han rätt, och räkningen börjar om. Hade han slagit fel fem gånger i rad klockan 07:10 hade koden varit spärrad till 07:25.

### Hur länge koden gäller

Koden gäller för ett besök vid terminalen. När terminalen går tillbaka till startvyn får nästa person ange nummer och kod på nytt. Det gör den:

- när du trycker **Klar**
- när du har gått hem, med **Gå hem** eller **Ta ut ATF**
- efter en minut utan tryck. Det gäller också kodstegen.

Efter en instämpling eller utstämpling på arbete står du kvar i din hemvy. Det gör du också efter **Stämpla in närvaro**, även när terminalen först frågade efter en anledning.

Står du kvar längre än en kvart i sträck går terminalen tillbaka till startvyn av sig själv, och du knappar in nummer och kod igen.

## Meddelanden på terminalen

Kontoret kan skriva till terminalen och till dig som anställd (se [Meddelanden](/hjalp/komma-igang#meddelanden-till-terminaler-och-anstallda)).

- Meddelanden till terminalen går inte att svara på. Prata med den som skrev.
- Meddelanden till dig själv kan du svara på.

**Till terminalen.** Ett meddelande till terminalen står överst på startvyn, ovanför sifferknappsatsen, med ämnet, vem som skrev och när. Alla ser det. Det står kvar till det datum avsändaren har valt, eller tills avsändaren tar bort det. Nya meddelanden visas inom en minut.

**Till dig.** Har du fått ett meddelande visas det direkt när du har knappat in ditt anställningsnummer, före stämplingsvalen: "du har ett nytt meddelande" med ämnet, vem som skrev, när och texten.

- Tryck **OK, läst** när du har läst. Då kommer din hemvy, och avsändaren ser att du har läst. Meddelandet visas inte igen.
- Går terminalen tillbaka till startvyn innan du har tryckt **OK, läst** visas meddelandet nästa gång du knappar in ditt nummer.

> **Exempel:** Arbetsledaren skriver till terminalen att kantpressen står på service på torsdag, och låter meddelandet stå kvar till torsdag. Hon skriver också till Lisa: "Kan du ta TO-1045 efter lunch?" Alla ser servicemeddelandet på startvyn, men Lisas meddelande visas bara när hon slår 12.

### Svara på ett meddelande

Under varje meddelande till dig finns knappen **Svara**.

1. Tryck **Svara** och skriv ditt svar.
2. Tryck **Skicka**. Svaret står i ditt namn hos dem på kontoret, och meddelandet räknas som läst.
3. Har du fler meddelanden visas de igen efteråt, annars kommer din hemvy.

**Tillbaka** går tillbaka till meddelandena utan att skicka.

Du skriver på tre sätt:

- **Snabbsvar**: **OK**, **Tack!**, **Jag kommer** och **Ring mig**. Ett tryck fyller i texten, och du kan ändra den innan du trycker **Skicka**.
- **Skärmtangentbord**: terminalens eget tangentbord med å, ä och ö, siffror, **mellanslag**, backsteg (⌫), skift (⇧) och ny rad (↵). Första bokstaven i en mening blir stor av sig själv.
- **Enhetens tangentbord**: surfplattans eller telefonens eget tangentbord. Ett fysiskt tangentbord fungerar i båda lägena.

Växla mellan **Skärmtangentbord** och **Enhetens tangentbord** under textfältet. Valet sparas på terminalen.

Så länge du skriver går terminalen inte tillbaka till startvyn. Efter en minut utan tryck gör den det, och det du har skrivit skickas inte.

## Närvaro (kom/gå)

- **Stämpla in närvaro** när du kommer. Tiden registreras och du visas som närvarande.
- **Gå hem** när du går för dagen.

Är du fortfarande instämplad på arbeten när du trycker **Gå hem** pausas de:

- Du är kvar instämplad, men tiden du är borta räknas inte in i rapporterad tid eller efterkalkyler.
- Under tiden visas arbetena som **Pausad** i terminalen.
- De återupptas automatiskt när du stämplar in närvaron nästa gång.

Stämplar du in på arbete utan att ha stämplat in närvaron stämplas närvaron in samtidigt ("Närvaron stämplades in"). Pausade arbeten återupptas då precis som vid **Stämpla in närvaro**.

Närvarostämplingarna är underlaget för framtida löneunderlag och jämförs mot ditt schema (se [Personal & tid](/hjalp/personal-tid)).

> **Exempel:** Lisa är instämplad på svetsningen av TO-1042 när hon trycker **Gå hem** 16:00. Terminalen säger "Hej då Lisa — närvaron är utstämplad och 1 pågående arbete pausades tills du stämplar in igen." Nästa morgon trycker hon **Stämpla in närvaro** 07:00, och svetsningen fortsätter. Natten räknas inte in i tiden på ordern.

### Glömt att stämpla ut

Har du glömt **Gå hem** frågar terminalen nästa gång du knappar in ditt nummer, till exempel: "Du stämplade aldrig ut tisdag 14 oktober. När gick du hem?" Tiden är förifylld med den dagens schemaslut, eller tom om du inte hade schema.

- **Spara och stämpla in** stänger den gamla närvaron vid den tiden och stämplar in dig för i dag. Arbetena räknas som pausade från den tiden och fortsätter nu. Tiden måste ligga den dagen, efter att du kom och före midnatt.
- **Gå hem nu** är för den som har jobbat över midnatt och går hem nu. Knappen visas bara när närvaron började i går. Är den äldre måste du ange när du gick hem.
- **Avbryt** går tillbaka till sifferknappsatsen.

> **Exempel:** Johan glömde trycka **Gå hem** i tisdags. När han slår 7 på onsdagsmorgonen frågar terminalen när han gick hem, med 16:00 förifyllt från schemat. Han gick 16:30, så han ändrar tiden och trycker **Spara och stämpla in**. Tisdagens närvaro slutar 16:30, och han är instämplad för onsdagen.

## Anledning och övertid

Är inställningarna **Kräv anledning vid sen ankomst och tidig hemgång** och **Fråga om övertidsersättning i terminalen** påslagna kan terminalen ställa en eller två frågor innan stämplingen sparas. Administratören ställer in dem under **Ekonomi & lön → Lön, PAXml & schema**.

Vyn visar bara det servern ber om. Terminalen räknar inget själv.

**Sen ankomst.** Stämplar du in närvaron senare än schemats start, med mer än inställningen **Marginal (tt:mm)**, visas till exempel "Du kom in 12 minuter efter schemat (07:00)".

- Samma fråga kommer när du stämplar in direkt på ett arbete utan att ha stämplat in närvaron.
- Frågan gäller bara den första instämplingen under schemats tider. Kommer du tillbaka efter en tidig hemgång behövs ingen ny anledning.
- Ett nattpass som slutade före schemats start räknas inte som en tidigare instämpling.
- Stämplar du in först efter schemats slut ställs ingen fråga.
- Dagar utan schema och röda dagar ger ingen fråga.

**Tidig hemgång.** Trycker du **Gå hem** mer än marginalen före schemats slut visas till exempel "Du går 40 minuter före schemat (16:00)". Ingen fråga ställs:

- för ett pass som slutar innan schemat har börjat
- för en närvaro som har stått öppen sedan en tidigare dag, till exempel när du arbetat över midnatt.

**Övertid.** Ger dagen övertid enligt lönens regel när du trycker **Gå hem** visas till exempel "Du har arbetat 45 minuter övertid i dag" med valen **Övertid utbetald** och **Övertid sparad**.

- Det val som gäller för dagen är förvalt, annars ditt eget förval från personalkortet.
- Valet gäller precis som när arbetsledaren ändrar **Övertid ersätts som** i Attesteringen.
- Har du inget schema räknas all arbetad tid som övertid enligt lönens regel. Då kommer frågan vid varje **Gå hem**.

### Så svarar du

1. Välj en av anledningarna (stora knappar). Skriv vid behov en **Kommentar (valfritt)**.
2. Välj övertidsval om det frågas.
3. Tryck **Spara och stämpla in** eller **Spara och gå hem**. Knappen är grå tills en anledning är vald.

**Avbryt** stämplar ingenting, utom efter ett ATF-uttag (se nedan).

> **Exempel:** Annas schema börjar 07:00, och marginalen är 0:05. Hon stämplar in 07:12 och får frågan "Du kom in 12 minuter efter schemat (07:00)". Hon väljer *Trafik/resa*, skriver "kö på E4" som kommentar och trycker **Spara och stämpla in**. Hade hon kommit 07:04 hade ingen fråga ställts.

> **Exempel:** Johan stannar kvar för att bli klar med TO-1042 och trycker **Gå hem** 16:45. Dagen ger övertid enligt lönens regel, så terminalen frågar hur den ska ersättas. Johan väljer **Övertid sparad** och trycker **Spara och gå hem**.

**Efter ett ATF-uttag.** **Ta ut ATF** kräver ingen anledning. Ett ATF-uttag samma dag förklarar att du går tidigt, även om uttaget registrerades tidigare.

Övertidsfrågan kan komma ändå. Eftersom uttaget redan är registrerat när frågan visas stämplas närvaron ut även om du trycker **Avbryt** eller lämnar terminalen. Då gäller det förvalda övertidsvalet.

En tid i en redan låst löneperiod ger ingen fråga. Anledningarna syns för arbetsledaren i Attesteringen (se [Lön](/hjalp/lon#detaljer-och-korrigeringar)).

## Stämpla på order

Du stämplar in på en eller flera operationer när du börjar, och ut med antalet du har gjort när du slutar. Utstämplingen blir en tidrapport på operationen.

### Välj operationer

Välj **Stämpla in på arbete** i hemvyn. Vyn **Välj operationer** öppnas direkt, med en rad per operation som går att stämpla in på, över alla frisläppta och pågående ordrar.

Lego-operationer visas aldrig i terminalen. De köps via inköpsorder och avrapporteras automatiskt vid inleverans (se [Tillverkning](/hjalp/tillverkning#legoresurser)).

Avgränsa listan med filtren överst.

**Station.** Knappen under **Station** visar ditt nuvarande val: **Alla stationer**, eller de valda stationerna (`100 Kap, 200 Svets`). Vid fler än två visas de två första och ett antal, till exempel `100 Kap, 200 Svets +3`.

Dina egna **förvalda stationer** (satta på personalkortet under **Förvalda stationer**) är redan valda när vyn öppnas. Har du inga visas alla.

Tryck på knappen för att öppna panelen **Station**:

- Bocka i de stationer du vill se (`resursnummer · namn`, i nummerordning). Du kan välja flera.
- **Mina stationer** väljer dina förvalda stationer. Knappen visas bara om du har några.
- **Alla stationer** tar bort urvalet.
- Finns det många stationer visas fältet **Sök station** överst i panelen. Skriv delar av nummer eller namn. Alla ord måste matcha.
- **Klar** använder valet. Esc eller ett tryck utanför panelen stänger den utan att ändra något.

> **Exempel:** Lisa har 200 Svets som förvald station, så listan visar bara svetsens operationer när den öppnas. Ska hon hjälpa till vid kapen trycker hon på knappen under **Station**, bockar i 100 Kap och trycker **Klar**. Knappen visar nu `100 Kap, 200 Svets`.

**Körplan och Dagplan.** Två knappar bredvid **Station** öppnar planeringen i en ny flik:

- **Körplan** visas när du har valt **en** station och har behörighet att öppna sidan. Den öppnar [Körplan](/hjalp/tillverkning#korplan) för stationen: de kommande arbetena på resursen dag för dag, med möjlighet att skriva ut.
- **Dagplan** visas när du har behörighet att öppna sidan, oavsett vilka stationer som är valda. Den öppnar [Dagplan](/hjalp/tillverkning#dagplan): dagens arbeten för alla resurser i körordning.

På en telefon eller surfplatta visas **Körplan** och **Dagplan** bara när kontot får öppna hela gawd på enheten och du har valt **Öppna hela gawd** (se [Mobilen](/hjalp/mobilen)). Annars går sidorna inte att öppna där.

**Material.** Välj ett material för att bara se operationer som drar det.

- Listan innehåller de material som finns bland operationerna för de valda stationerna.
- **Alla material** tar bort filtret.
- Bara material som är kopplat till en operation i beredningen räknas.

**Bara redo** döljer operationer som är **Inte redo**. Delvis redo operationer visas kvar.

**Sök** filtrerar medan du skriver, på TO-nummer, artikelnummer och benämning, resurs (nummer eller namn), operationens beskrivning och material. Skriver du flera ord måste alla matcha, till exempel `510 disk`.

**Sortering.** Välj mellan **Planerad dag**, **Brådskande** och **Material**:

| Sortering | Ordning |
|---|---|
| **Planerad dag** (förvald) | Som planeraren har lagt operationerna i [beläggningen](/hjalp/tillverkning#belaggning): tidigast planerade startdag först och operationer som inte är planerade sist. Inom samma dag gäller ordningen som planeraren satt med **Upp**/**Ned** i [Körplan](/hjalp/tillverkning#ordningen-inom-dagen), och därefter brådskande ordning. |
| **Brådskande** | Färdigdatum, tidigast först och ordrar utan datum sist. Därefter TO-nummer och operationsnummer. |
| **Material** | Operationer med samma material intill varandra, sorterat på materialets artikelnummer och med operationer utan material sist. Inom samma material gäller brådskande ordning. |

### Vad raden visar

Varje operation står på en egen rad. På en bred skärm, till exempel en dator eller en surfplatta på bredden, står uppgifterna i kolumner under rubrikerna **TO**, **Artikel**, **Operation**, **Resurs**, **Kvar**, **Status** och **Färdigdatum**. På en stor datorskärm kommer också **Planerad** och **Material** med. En text som inte ryms kortas av med *…*.

På en smalare skärm, till exempel en surfplatta på höjden eller en telefon, står samma uppgifter under varandra i ett kort för varje operation.

Raden visar:

- **TO** och **Artikel**: tillverkningsorderns nummer och artikelns nummer och benämning.
- **Operation**: sekvensnumret och **Beskrivning**. Saknas beskrivningen visas resursens namn (se [Artiklar](/hjalp/artiklar#beskrivning-pa-operationen)).
- **Resurs**: resursens nummer och namn.
- **Kvar**, till exempel *12 av 30 st*: hur många som återstår av tillverkningsorderns antal. Kvar är orderns antal minus antal OK som redan rapporterats på operationen. Har något kasserats står det efter, till exempel *· 1 kass.* Kasserade enheter minskar alltså inte Kvar, eftersom de måste göras om.
- **Status**: märket som visar om operationen är redo (se nedan), eller *Du är instämplad* när du redan är instämplad på den.
- **Färdigdatum**, rött när det har passerat.
- **Planerad** med operationens planerade dagar, till exempel *12 nov* eller *12–14 nov*. Tomt för en operation som inte är planerad.
- **Material**: de material som operationen drar.
- En 📦-symbol efter artikeln när operationen har en **Packinstruktion** (se [Artiklar](/hjalp/artiklar#packinstruktion-pa-operationen)). Instruktionen står i sin helhet på kortet i smal vy och när du stämplar ut.

> **Exempel:** Lisa står vid svetsen och ser raden *TO-1045 · 510 Diskbänk 1200 · Op 30 Svetsning · 200 Svets · 12 av 20 st · 4 av 12 redo · 2026-11-20*. Svetsen har gjort 8 av 20, kantpressen har lämnat 4 som väntar på henne, och ordern ska vara klar den 20 november.

Märket på raden visar om materialet från föregående steg finns att arbeta med:

| Märke | Betyder |
|---|---|
| **Redo** | Operationen kan göras för hela det som återstår. Orderns första operation är alltid redo. För övriga räknas föregående operations OK-antal, även när den ligger på en annan station eller är en lego-operation. |
| **8 av 20 redo** | Föregående operation har rapporterat så många att du kan göra 8 av de 20 som återstår. |
| **Inte redo** | Föregående operation har ännu inte rapporterat fler OK än den här. |

Märket är en upplysning och spärrar aldrig: du kan alltid stämpla in. Kasserade enheter räknas inte som redo.

> **Exempel:** TO-1045 ska ge 20 diskbänkar. Laserskärningen (op 10) har rapporterat 8 OK, och kantpressen (op 20) har inte börjat. Kantpressens rad visar **8 av 20 redo**, och svetsens rad (op 30) visar **Inte redo**. Märket spärrar inte, så Lisa kan ändå stämpla in på svetsen.

### Starta arbetet

1. Kryssa för en eller flera operationer genom att trycka på raden. Inget stämplas in förrän du bekräftar.
2. Tryck **Starta valda**. Knappen är inaktiv tills minst en operation är markerad.

Bra att veta när du startar:

- Du kan välja operationer från flera olika ordrar samtidigt. En anställd kan ha flera samtidiga öppna stämplingar.
- Knappen startar de markerade operationer som listan visar. Har du markerat en rad och sedan dolt den med **Sök** eller **Bara redo** står *N markerade operationer döljs av filtret och startas inte* ovanför knappen. Raden är fortfarande markerad när filtret släpps.
- Medan stämplingarna pågår går det inte att byta station eller material.
- En operation du redan är instämplad på visas med texten **Du är instämplad** och kan inte väljas. Att stämpla in på en operation du redan har en öppen stämpling på avvisas, och den visas som misslyckad vid **Starta valda** tills du har stämplat ut den.
- Inställningen **Tillåt flera samtidiga stämplingar** (System → Inställningar) styr bara om knappen **Stämpla in på arbete** visas i hemvyn när du redan har öppna stämplingar sedan tidigare. Är den avslagen måste du stämpla ut något innan du kan välja fler operationer, och hemvyn säger "Stämpla ut innan du börjar på nästa arbete."

Om något går fel:

- Går någon av stämplingarna inte att genomföra visas vilken eller vilka det gäller (`TO-nummer op N`). De som lyckades förblir instämplade, och de som misslyckades är fortfarande markerade, så att du kan försöka igen.
- Misslyckas hämtningen av listan visas felet med knappen **Försök igen**.
- Har planeraren flyttat en operation till en annan resurs efter att listan hämtades stämplas du inte in på den. Felet säger *En operation har flyttats till en annan resurs — listan är uppdaterad.*, och operationen står nu under den nya resursens station.

Tiden du stämplar räknas alltid på den resurs du stämplade in på.

> **Exempel:** Lisa markerar svetsningen på TO-1042 och på TO-1045 och trycker **Starta valda**. Båda stämplas in, och hemvyn visar två pågående stämplingar. Hade TO-1045 inte gått att starta hade TO-1042 ändå varit instämplad, och bara TO-1045 hade stått kvar markerad i listan.

### Stämpla ut

Vid **Stämpla ut** väljer du bland dina pågående stämplingar, en rad per öppen stämpling. Utstämplingen skapar automatiskt en tidrapport på operationen med den arbetade tiden.

Överst i utstämplingen står:

- operationens **Packinstruktion** i en egen ruta, om den har en, så att den syns innan du packar det du just tillverkat
- rutorna **Planerat**, **Klart**, **Kasserat** (bara när något kasserats) och **Kvar**. Det är samma räkning som i operationslistan, med det som rapporterats före det här passet, så du ser hur många som är kvar att tillverka innan du fyller i antalen.

Vid utstämplingen anger du:

- **Antal OK**: antal godkända enheter gjorda under passet. 0 går bra, till exempel vid paus. Fältet är tomt som standard.
  - Har administratören markerat **Stämpling** under **Rest som förslag i antalsfältet** i [System → Inställningar](/hjalp/system#installningar) fylls det i med **Kvar**.
  - Har någon annan en pågående stämpling på samma operation lämnas det ändå tomt, och raden "Antal OK är tomt eftersom någon annan också stämplar på operationen." säger varför. Kvar delas då mellan stämplingarna, och du fyller i det du själv gjort.
- **Kasserat**: antal kasserade enheter, med **kassationsorsak** (obligatorisk när kasserat > 0). Finns det [kvalitetsorsaker](/hjalp/kvalitet#kassation-och-orsaker) för kassation väljs en **Orsak** i en lista, och fritexten heter i stället **Kommentar (valfritt)**. Utan sådana orsaker skrivs orsaken som fritext.
- **Operationen är klar**: kryssa i när allt är rapporterat.

Det här händer när du stämplar ut:

- Antalen ackumuleras på operationen.
- Material som är kopplat till operationen i beredningen dras automatiskt från lagret för **OK + kasserat**. Kasserade enheter förbrukar alltså också komponenter.
- Är operationen orderns **sista** läggs **Antal OK** dessutom in i lager direkt som färdiga varor. När orderns antal är nått blir ordern **Klar** av sig själv (se [Tillverkning](/hjalp/tillverkning#inleverans-fran-sista-operationen)).
- Kassationerna loggas och visas på tillverkningsorderns detaljsida (se [Tillverkning](/hjalp/tillverkning)).
- Med **Antal OK** över 0 öppnas ett [pallkort](/hjalp/tillverkning#pallkort) för antalet i en ny flik.

> **Exempel:** Svetsningen är sista operationen på TO-1042, som ska ge 20 diskbänkar. När Lisa stämplar ut visar rutorna **Planerat** 20, **Klart** 12 och **Kvar** 8. Hon har svetsat 6 bänkar och kasserat 1, så hon skriver 6 i **Antal OK** och 1 i **Kasserat** med en orsak. Materialet dras för 7 bänkar, de 6 läggs in i lager, och **Kvar** blir 2.

**Materialbrist.** Räcker inte lagersaldot för det material utstämplingen skulle dra beror det på systeminställningen **Materialbrist vid rapportering** vad som händer:

- Terminalen kan fråga "Det saknas ingående delar: … Rapportera ändå?". **Rapportera ändå** stämplar ut och rapporterar. Avbryter du står du kvar på utstämplingen, och ingenting är sparat.
- Terminalen kan neka utstämplingen med "Det finns inte tillräckligt med ingående delar: …". Du är då fortfarande instämplad. Be arbetsledaren fylla på lagret.

Se [Tillverkning](/hjalp/tillverkning#materialbrist-vid-rapportering).

**Fel utstämpling.** Blev en utstämpling fel, med fel antal, fel operation eller fel order, ångrar arbetsledaren den med **Ångra** under **Rapporteringar** på tillverkningsorderns detaljsida. Antalen, materialet, inleveransen och stämplingens tid backas då i ett svep (se [Tillverkning](/hjalp/tillverkning#rapporteringar-och-angra)).

### Arbetsorder och ritning

Under varje pågående stämpling i hemvyn och i utstämplingen finns:

- knappen **Skriv ut arbetsorder**, med en skrivarikon (se [Skriv ut arbetsorder](#skriv-ut-arbetsorder))
- en knapp per ritning, till exempel **Ritning R-1002-SVETS rev A**, med en dokumentikon.

Ritningsknapparna visar operationens valda ritningar och filer. Har operationen inte valt något visas alla orderns ritningar och artikelns filer. En fil utan ritning visas med sitt filnamn, och finns ingen ritning visas ingen ritningsknapp.

Ritningen är den revision ordern byggs efter (se [Tillverkning](/hjalp/tillverkning#ritningar-och-revisioner)). Den öppnas i en ny flik, där den kan skrivas ut.

### Skriv ut arbetsorder

Arbetsordern är tillverkningsordern med filerna som är ikryssade för **Tillverkning** på artikelkortet som extra sidor, samma utskrift som **Skriv ut TO** på tillverkningsordern (se [Tillverkning](/hjalp/tillverkning#skriv-ut-to)). Knappen **Skriv ut arbetsorder** under varje pågående stämpling skriver ut den när du vill. Knappen visar **Skriver ut…** medan utskriften hämtas.

Inställningen **Skriv ut arbetsorder och ritning vid instämpling** (System → Inställningar, se [Inställningar](/hjalp/system#installningar)) avgör om terminalen också skriver ut arbetsordern av sig själv när du trycker **Starta valda** (eller **Starta ställ**/**Starta produktion**):

- **Första operationen**: när någon stämplar in på ordern första gången, oftast på orderns första operation. Arbetsordern följer sedan med godset genom verkstaden.
- **Alla operationer**: första gången någon stämplar in på varje operation.
- **Manuellt**: aldrig av sig själv, bara med knappen. Det är förvalet.

Så räknar terminalen:

- En andra instämpling på samma operation, av en kollega, en ny dag eller med **Ställ klart**, skriver aldrig ut igen.
- Startar du flera ordrar med samma **Starta valda** skrivs deras arbetsordrar ut i en enda utskrift.
- En order skrivs bara ut en gång, även om du startar flera av dess operationer.
- Utskriften görs efter instämplingen, så en instämpling som misslyckas skriver inte ut något.

> **Exempel:** Inställningen är **Första operationen**. Johan startar laserskärningen på TO-1042 och TO-1045 med samma **Starta valda**. Ingen har stämplat in på ordrarna förut, så båda arbetsordrarna kommer ut i en enda utskrift. När Lisa senare stämplar in på svetsningen av TO-1042 skrivs inget ut.

Webbläsaren visar sin vanliga utskriftsdialog, där du väljer skrivare och trycker **Skriv ut** (se [Utskrifter](/hjalp/komma-igang#utskrifter)). Ska utskriften gå direkt till skrivaren utan dialog:

- Chrome eller Edge: starta webbläsaren på terminaldatorn med kioskutskrift (flaggan `--kiosk-printing`).
- Firefox: sätt `print.always_print_silent` till `true` under `about:config`.

Då används datorns standardskrivare.

På en iPad, en iPhone, en Android-enhet och i Safari kan terminalen inte skriva ut av sig själv. Där står det *Arbetsordern skrivs inte ut av sig själv på den här enheten — tryck Skriv ut arbetsorder.*, och knappen öppnar PDF:en i en ny flik.

### Ställ och produktion

Är inställningen **Dela tid i ställ och produktion** på (System → Inställningar, se [Inställningar](/hjalp/system#installningar)) frågar terminalen om tiden är ställ eller produktion, utan något extra tryck:

- I stället för **Starta valda** står två knappar i operationslistan, **Starta ställ** och **Starta produktion**. Knappen du trycker på gäller alla markerade operationer. Välj den typ som passar hela satsen. Vill du starta ställ på en operation och produktion på en annan gör du två omgångar.
- Pågående stämplingar märks **Ställ** eller **Produktion**, i hemvyn och i **Stämpla ut**.
- En pågående ställstämpling har knappen **Ställ klart**, både i hemvyn och i vyn **Stämpla ut**. Den stämplar ut ställtiden och stämplar direkt in dig på produktion på samma operation. Ingen mängd rapporteras, inget material dras och ordern påverkas inte. Bara ställtiden blir en tidrapport.
- Misslyckas instämplingen på produktion efter **Ställ klart**, till exempel för att operationen har flyttats till en annan resurs mellan ställ och produktion, står du utstämplad och felet visas. Välj operationen igen och tryck **Starta produktion**.
- När du stämplar ut får tidrapporten samma typ som stämplingen (**Ställ** eller **Produktion**). Det gäller också när arbetsledaren stämplar ut dig från **Pågående arbete** och när systemet stämplar ut dig automatiskt.

Typen används bara för analysen: efterkalkylen och [Kalkylutfall](/hjalp/rapporter#kalkylutfall) kan visa verklig ställtid och stycktid var för sig. Terminalen kräver aldrig någon typ, och lönen läses ur närvaron, så den påverkas inte. Är inställningen av fungerar allt som förut, och tid som registrerats tidigare förblir **Ej uppdelad**.

> **Exempel:** Johan markerar kantpressen på TO-1042 och trycker **Starta ställ**. Stämplingen märks **Ställ** i hemvyn. När verktyget sitter trycker han **Ställ klart**: ställtiden blir en tidrapport, och han är direkt instämplad på **Produktion** på samma operation.

## Ta ut ATF

1. Välj **Ta ut ATF** i hemvyn.
2. **ATF-tid (tt:mm)** är förifylld med dagens schemalagda tid. Ändra vid behov, till exempel `200` för 2:00 eller `830` för 8:30. Kolonet fylls i medan du skriver, och en eller två siffror är minuter.
3. Bekräfta med **Ta ut ATF**. Uttaget registreras på dagens datum och dras från ditt ATF-saldo. Är du närvarostämplad stämplas du samtidigt ut ("Din närvarostämpling stämplas ut samtidigt").

ATF-saldot och reglerna hanteras på personalkortet (se [Personal & tid](/hjalp/personal-tid)).

> **Exempel:** Annas schema slutar 16:00, men i dag går hon två timmar tidigare och tar det som ATF. Klockan 14:00 väljer hon **Ta ut ATF**, skriver 200 så att fältet visar 2:00 och trycker **Ta ut ATF**. Två timmar dras från hennes ATF-saldo, och närvaron stämplas ut samtidigt. Hon får ingen fråga om anledning till att hon går tidigt.

## Bra att veta

- Terminalen återgår själv till sifferknappsatsen efter en stunds inaktivitet. Det händer aldrig mitt i en stämpling som sparas. En obesvarad fråga om **Rapportera ändå** försvinner då utan att något sparas.
- Det du skrivit på utstämplingen (antal, kassation, **Operationen är klar**) töms varje gång utstämplingen öppnas, så nästa person aldrig ärver ett halvifyllt formulär.
- Startvyn visar under sifferknappsatsen vilka som är närvarostämplade just nu.
