# Lager

Lagerfunktionerna i gawd|ERP visar saldon och den fullständiga transaktionsloggen, hanterar lagerplatser, lagerflytt, inventering och justeringar. De finns i menyn **Artiklar & lager**.

## Så fungerar saldot

Lagret är **append-only**: saldot ändras aldrig direkt. Varje förändring bokförs i stället som en transaktion: inleverans, utleverans, materialuttag, tillverkningsinleverans, lagerflytt eller inventeringsjustering.

Aktuellt saldo är alltid summan av transaktionerna. Därför kan varje saldo förklaras rad för rad i transaktionsloggen, och historiken kan aldrig ändras i efterhand.

> **Exempel:** Diskhon har inget saldo. IO-1024 tar emot 20 st, och TO-1042 drar 6 st. Saldot är nu 14 st, och loggen visar två rader: +20 från IO-1024 och −6 från TO-1042. Blev något fel rättas det med en ny transaktion, till exempel en justering, aldrig genom att de gamla raderna ändras.

## Saldon

**Artiklar & lager → Saldon** (`/lager/saldon`) listar saldot per artikel och lagerplats. Lagerfunktionerna står i grupperna **Saldon & rörelser**, **Lagerstruktur** och **Avstämning** i menyn **Artiklar & lager**, och saldolistan är den första av dem.

- Sökningen tar artikelnummer, benämning och leverantörernas och kundernas artikelnummer.
- Ett saldo uppstår första gången en transaktion bokförs på artikeln och platsen.
- Saldot försvinner ur listan när artikeln nettar till 0 på platsen. Historiken finns kvar i transaktionsloggen.
- Negativa saldon tillåts och lyfts fram på Översiktens bevakningslista.

Filtret **Alla lagerplatser** / **Bara spärrade** / **Utan spärrade** begränsar listan. Saldot på en [spärrad lagerplats](#sparrade-lagerplatser) märks med **Spärrad**, och kolumnen **Spärrad** finns också i exporten.

En lagerplats kan visas ensam: **Visa saldon** i [Lagerplatser](#lagerplatser) öppnar listan för just den platsen.

Varje rad har en **Flytta**-länk som öppnar [lagerflytten](#lagerflytt) med artikeln och lagerplatsen förvalda.

Saldon och transaktioner förs alltid i artikelns **grundenhet**. Även när en orderrad är skriven i en alternativ enhet räknas antalet om till grundenheten innan det bokförs (se [Artiklar](/hjalp/artiklar)).

> **Exempel:** Tätningslisten har grundenheten m och köps i rullar om 50 m. Tar ni emot 4 rullar på IO-1024 ökar saldot med 200 m, och det är 200 m som står i Saldon och i loggen.

## Skanna

**Artiklar & lager → Skanna** visar vad en kod är. Skanna en artikel, en lagerplats eller en order och se den direkt:

- en artikel med **saldo per lagerplats** och länk till artikelkortet
- en lagerplats med sitt innehåll
- en inköps-, kund- eller tillverkningsorder med länk till ordern.

Sidan fungerar i mobilen och är också ett enkelt sätt att prova en skanner.

Koden kan läsas på två sätt:

- **Handskanner** — en skanner som skriver som ett tangentbord (USB eller Bluetooth). Ställ markören i skanningsfältet och skanna. Skannern skickar koden och Enter.
- **Kamera** — knappen **Kamera** öppnar mobilens eller datorns kamera. Håll koden framför kameran. Den läses automatiskt och dialogen stängs. Webbläsaren frågar första gången om sidan får använda kameran.

Det här känns igen:

- **Artikelnummer** — det som står på pallkortens och artikeletiketternas kod.
- **Streckkod (EAN)** — tillverkarens kod på förpackningen, när den är ifylld på artikelkortet (se [Artiklar](/hjalp/artiklar#allmant)). En UPC-A-kod (12 siffror) och samma kod som EAN-13 med en inledande nolla är samma kod: artikeln hittas oavsett i vilken form den sparats eller läses.
- **Lagerplatsens etikettkod** — **LP** följt av ett nummer (till exempel **LP0042**), se [Etiketter](#etiketter).
- **Ordernummer** — inköpsorder, kundorder (även offertnumret) och tillverkningsorder, som på pallkorten.

Koder läses med Code 128, EAN-8, EAN-13, UPC, QR och DataMatrix (när webbläsaren kan läsa formatet).

> **Exempel:** Johan undrar vad som står på hyllan B2. Han skannar hyllans etikett LP0042 med mobilens kamera och ser platsens innehåll. Sedan skannar han streckkoden på en kartong och får artikelns saldo per lagerplats och en länk till artikelkortet.

**GS1-koder.** En GS1-128- eller DataMatrix-kod kan bära flera fält på en gång, och gawd tolkar:

- **GTIN** (01) — artikeln slås upp på samma sätt som en Streckkod (EAN).
- **Batch** (10) och **serienummer** (21) — numret som står i koden.
- **Utgångsdatum** (17, annars bäst före 15).
- **Antal** (30/37) visas men räknas inte om automatiskt.

Fälten skiljs åt av en **gruppseparator** (GS/FNC1, ASCII 29) efter varje fält med variabel längd. Skannern ska skicka den:

- En handskanner i tangentbordsläge skickar den som **Ctrl+]**, och skanningsfältet lägger då separatorn i koden.
- Utan separatorn går gränsen mellan fälten inte att gissa: `10ABC21123` läses som batchen *ABC21123*. Blir det sammanslagna fältet för långt förkastas hela koden.
- En kod som inte går att tolka (fel kontrollsiffra, ogiltigt datum) tolkas inte alls. Hela koden slås ändå upp som artikelnummer, EAN, plats eller order.

Skannar du ett batch- eller serienummer visar sidan:

- en rad **GS1-kod** med GTIN, batch, serienummer och utgångsdatum
- träffen *Batch* eller *Serienummer* med saldot per lagerplats och en länk till [Spårbarhet](#sparbarhet-sidan).

En skanning skapar aldrig något. Har koden en GTIN söks numret bara på just den artikeln.

> **Exempel:** Leverantörens kartong med tätningslist har en GS1-128-kod med GTIN, batch L-778 och utgångsdatum. Skannar du den på **Artiklar & lager → Skanna** visar raden **GS1-kod** fälten, och träffen *Batch* visar var batch L-778 av just den artikeln finns i lager.

Så används GS1-koderna i rutinerna: [Inleverans](/hjalp/inkop#skanna-i-inleveransen), [Utleverans](/hjalp/forsaljning#skanna-vid-plock) och [Inventering](#skanna-vid-inventering).

Skanningsfältet finns också i rutinerna:

- [Inleverans](/hjalp/inkop#skanna-i-inleveransen) och [Utleverans](/hjalp/forsaljning#skanna-vid-plock): en skannad artikel räknas mot orderns rader.
- [Inventering](#skanna-vid-inventering): lagerplatsen öppnar platsens inventering, och artikeln tar fram raden att skriva räknat antal på.

## Etiketter

Artiklar och lagerplatser kan få etiketter med en kod att skanna:

- **Skriv ut etiketter** för de markerade raderna i lagerplatsregistret och i artikelregistret
- **Skriv ut etikett** på artikelkortet.

| Etikett | Innehåll |
|---|---|
| Artikel | artikelnumret, benämningen och artikelnumret som kod (och EAN-koden som text när den finns) |
| Lagerplats | platsens namn, lagret och platsens **etikettkod** |

Koden är en streckkod (Code 128), eller en QR-kod när texten innehåller tecken som en streckkod inte kan bära, till exempel å, ä eller ö.

Välj format i dialogen:

- **A4-ark (70 × 37 mm, 24 per ark)** — vanliga etikettark i en vanlig skrivare. **Börja på etikett** anger var på arket utskriften börjar (1–24, vänster till höger, uppifrån), så att ett halvanvänt ark kan användas igen.
- **Etikettskrivare (100 × 50 mm)** — en etikett per sida för en etikettskrivare.

**Antal per etikett** skriver ut flera exemplar av varje. Formatet du väljer kommer webbläsaren ihåg till nästa utskrift.

> **Exempel:** På ditt A4-ark är de 8 första etiketterna redan använda. Markera de tre nya hyllplatserna i lagerplatsregistret, klicka **Skriv ut etiketter**, välj **A4-ark (70 × 37 mm, 24 per ark)** och skriv 9 i **Börja på etikett**. Utskriften börjar på den nionde etiketten.

Etikettkoden står i lagerplatsregistrets kolumn **Etikettkod**. Den byts inte när platsen byter namn, så en uppsatt etikett gäller så länge platsen finns.

> **Exempel:** Hyllplatsen B2 byter namn till C1. Etiketten med koden LP0042 sitter kvar på hyllan och leder fortfarande till samma plats när den skannas.

Det som tas emot från en inköpsorder kan också få en etikett med antal, inköpsorder, leverantör, mottagningsdag, lagerplats och batch eller serienummer — se [Etiketter och pallkort vid inleverans](/hjalp/inkop#etiketter-och-pallkort-vid-inleverans).

## Transaktioner

**Artiklar & lager → Transaktioner** (`/lager/transaktioner`) är hela loggen, nyast först. Från artikelkortets Lager-flik öppnar länken **Visa lagerlogg** loggen med artikeln förvald.

Kolumnerna är **Datum**, **Artikel**, **Lagerplats**, **Batch** (bara när någon rad har en batch, se [Batchnummer och spårbarhet](#batchnummer-och-sparbarhet)), **Typ**, **Mängd** (+/−), **Saldo**, **Källa**, **Vem**, **À-pris**, **Värde** och **Anteckning**.

**Datum** är dagen raden räknas på i lagervärderingen. Det är samma tidpunkt som raden registrerades, med två undantag:

- En inventering som registrerats per underlagets datum står på tidpunkten då underlaget skapades (se [Räkna och registrera](#rakna-och-registrera)).
- En justering eller inleverans som bokförts per ett tidigare datum står på det datumet (se [Bokför per ett tidigare datum](#bokfor-per-ett-tidigare-datum)).

Registrerades raden en annan dag står **Registrerad** med den dagen under datumet.

- Ordningen, datumfiltret och **Saldo** följer **Datum**.
- Exporten har båda tidpunkterna, i kolumnerna **Datum** och **Registrerad**.

> **Exempel:** Anna upptäcker 16 dec att en kassation av två diskhoar den 12 dec aldrig registrerades. Hon gör en justering med **Bokför per** 12 dec. I loggen står raden på 12 dec, och under datumet står **Registrerad** med 16 dec, dagen hon registrerade den.

### Filter

Sök på artikelnummer eller benämning, eller använd filtren:

- artikel (artikelväljaren)
- **Alla lagerplatser**
- **Alla typer**
- **In och ut** (Inflöden/Utflöden)
- datumfälten **Från** och **Till**. Datumen är kalenderdagar i svensk tid och gäller inklusive båda dagarna.

Filtren ligger i sidans URL, så sidan går att bokmärka. De följer med när du bläddrar mellan sidor och gäller även **Exportera**, där kolumnen Saldo bara tas med när en artikel är vald.

### Kolumnerna

**Källa** visar dokumentet som gav upphov till raden. Den länkar till dokumentet när du har behörighet till dokumentets sida.

| Rad | Källa |
|---|---|
| Inleverans | inköpsordern (IO-nummer) |
| Utleverans | kundordern (KO-nummer) |
| Materialuttag och inleverans TO | tillverkningsordern (TO-nummer) |
| Inventeringsjustering | inventeringen (INV-nummer) |
| Justering som gjorts för hand | **Manuell** |
| Lagerflytt | **Flytt till** (minusraden) eller **Flytt från** (plusraden) och den andra lagerplatsen i flytten ("Flytt till Huvudlager — B2") |

Kan källan inte avgöras visas ett streck.

**Saldo** är artikelns verkliga saldo direkt efter raden, räknat över hela artikelns historik — inte bara över de rader som filtret visar.

- Kolumnen visas bara när en artikel är vald.
- Är även en lagerplats vald gäller saldot just den platsen, annars artikelns totalsaldo.
- Utan andra filter än artikel (och plats) stämmer översta raden med saldot i [Saldon](#saldon) (summan av artikelns platser när ingen plats är vald).

> **Exempel:** Diskhon har 8 st på A1 och 4 st på B2. Väljer du bara artikeln visar översta raden **Saldo** 12. Väljer du också A1 visar den 8. Filtrerar du dessutom på **Utflöden** visar **Saldo** fortfarande det verkliga saldot efter varje rad, inte en summa av raderna som syns.

**Vem** är användaren som bokförde raden (ett streck när den saknas).

**À-pris** och **Värde** (mängd gånger à-pris) visas bara för administratörer och användare med behörigheten Ekonomi. Övriga ser varken kolumnerna eller beloppen, och de saknas även i exporten. À-pris sätts bara på inflöden (se [Lagervärdering](#lagervardering)), så utflöden och lagerflytt har ett streck.

Transaktionstyperna:

| Typ | Uppstår vid |
|---|---|
| Inköpsmottagning | **Ta emot** på en inköpsorderrad |
| Kundleverans | **Leverera** på en kundorderrad |
| Materialförbrukning | **Förbruka** material på en tillverkningsorder |
| Tillverkningsmottagning | **Slutför order** på en tillverkningsorder |
| Inventeringsjustering | **Registrera justering** i justeringen, eller **Registrera** i inventeringen |
| Lagerflytt | **Flytta** i lagerflytten — två rader per artikel (− på avsändarplatsen, + på mottagande) |

## Lagerplatser

**Artiklar & lager → Lagerplatser** hanterar lagerplatserna (t.ex. A1).

- Skapa nya med **Ny lagerplats**.
- Redigera befintliga med **Ändra**: namn, aktiv/inaktiv och om platsen är en **Fast lagerplats**.
- Kolumnen **Fast** i listan visar Ja eller Nej. En ny lagerplats är fast som förval (kryssrutan **Fast lagerplats** i **Ny lagerplats**). Se [Tomma lagerplatser städas bort](#tomma-lagerplatser-stadas-bort).

### Ett eller flera lager

Som förval har gawd **ett lager**, som inte visas någonstans. Nya lagerplatser hamnar i det, och platserna skrivs med bara sitt namn, till exempel *A1*, i listor, platsval, plocklistan, räknelistan och på etiketterna. Finns inget lager än skapas det som *Huvudlager* när den första lagerplatsen läggs upp.

Behöver företaget flera lager slår administratören på **Flera lager** under [System → Inställningar](/hjalp/system#installningar). Då:

- finns sektionen **Lager** överst på sidan, där lager skapas med **+**-knappen och redigeras med **Ändra** (namn, aktiv/inaktiv)
- får **Ny lagerplats** och **Ändra** på en lagerplats fältet **Lager**
- får listan kolumnen och filtret **Lager**
- skrivs platserna med sitt lager framför, till exempel *Huvudlager — A1*, även på artikelkortet, i Saldon och i rutinerna.

> **Exempel:** Färdiga diskbänkar ställs i en hyrd hall en bit bort. Med **Flera lager** på lägger ni upp lagret *Hallen* med **+** och platsen *P1* i det. Platserna skrivs då *Hallen — P1* och *Huvudlager — A1*, så att alla ser vilket lager varan står i.

**Flera lager** kan bara stängas av när högst ett lager används.

- Ett lager används när det är aktivt eller har en aktiv lagerplats.
- Inaktivera de andra lagren och deras lagerplatser först. En plats med saldo är alltid aktiv, så töm den först. En tillfällig plats inaktiveras av sig själv när den töms, men en fast plats står kvar aktiv tills du inaktiverar den med **Ändra**.
- Reservlagret `***` med reservplatsen räknas aldrig.

Medan inställningen är av går det inte att lägga till ett andra lager, återaktivera ett eller flytta en lagerplats till ett annat lager.

Exporterna (CSV och Excel) har alltid kolumnen **Lager**, så att en exporterad fil går att läsa in igen.

### Listan över lagerplatser

Listan över lagerplatser är sidindelad och har sökfältet **Sök lagerplats eller etikettkod…** (med Flera lager **Sök lagerplats, lager eller etikettkod…**). Du kan söka på platsens namn, lagrets namn eller etikettkoden, till exempel *LP0042*.

Filtren begränsar listan:

- **Alla lager** (eller ett enskilt lager) — bara med Flera lager.
- Status: **Aktiva** (förval), **Inaktiva** eller **Alla**. En plats som tömts och städats bort är inaktiv och syns bara under **Inaktiva** eller **Alla**.
- **Alla lagerplatser** / **Bara spärrade** / **Utan spärrade**, som i [Saldon](#saldon).

Kolumner och länkar på raden:

- **Artiklar** visar hur många artiklar som har saldo på platsen. Artiklar som nettar till 0 räknas inte.
- **Saldo** visar saldot per enhet, till exempel *120 st · 35,5 kg*, eftersom en summa över olika enheter inte betyder något.
- **Visa saldon** öppnar [Saldon](#saldon) bara för den platsen, och **Visa alla lagerplatser** där tar bort begränsningen.

**Exportera** (**CSV** eller **Excel**) hämtar hela urvalet, utan sidindelning, med samma sök och filter som listan. Kolumnerna är Lager, Lagerplats, Etikettkod, Fast, Spärrad, Spärrad sedan, Anteckning, Artiklar, Saldo och Status.

Markera platser i listan och klicka **Skriv ut etiketter** för att skriva ut etiketterna för dem. Det gäller de markerade raderna på sidan.

### Vilken lagerplats en transaktion får

**Lagerplats är obligatorisk på varje transaktion**, men behöver inte väljas manuellt. Väljs ingen används i tur och ordning:

1. **Artikelns huvudplats** — kortet **Lagerplatser** på artikelkortets Lager-flik (se [Artiklar](/hjalp/artiklar#lager)). En inaktiverad eller [spärrad](#sparrade-lagerplatser) plats hoppas över. Är huvudplatsen reservplatsen (`*** (standard)` på kortet, som alla artiklar får när ingen plats väljs) räknas det som att artikeln saknar huvudplats.
2. **Artikelns första användbara alternativa lagerplats** — i den ordning som står under **Alternativa lagerplatser**. Inleveranser fyller alltså inte på en alternativ plats bara för att det finns saldo där. De går till huvudplatsen.
3. **`***`** — en reservplats (lagret `***` med lagerplatsen `***`) som systemet skapar automatiskt första gången den behövs.

Om reservplatsen:

- Namnet `***` är reserverat: ingen annan lagerplats kan heta så, och reservplatsen kan inte byta namn (*Namnet \*\*\* är reserverat för reservplatsen — välj ett annat namn*).
- En lagersaldofil med lagerplatsen `***` hamnar på reservplatsen, oavsett vilket lager filen anger.

Standardvalet i formulären:

- I inleveranser och justeringar heter det **"Artikelns lagerplats"**. Välj en specifik plats i listan för att styra transaktionen dit i stället.
- Vid uttag (utleverans, materialuttag på tillverkningsorder) heter det **"Automatiskt"** och fungerar lite annorlunda, se [Uttag med Automatiskt](#uttag-med-automatiskt).

> **Exempel:** Diskhon har huvudplatsen A1 och den alternativa platsen B2. En inleverans med **"Artikelns lagerplats"** går till A1, även om det redan finns diskhoar på B2. Spärras A1 går nästa inleverans till B2. Hade diskhon varken haft huvudplats eller alternativ plats hade den hamnat på `***`.

### Spärrade lagerplatser

En lagerplats kan **spärras**, till exempel för en **Karantän** eller en **Reklamation**. Saldot där är fortfarande företagets lager och **värderas som vanligt** i [Lagervärdering](#lagervardering) och i bokslutet, men det är inte till hands:

- Det **räknas inte** i:
  - inköps- och tillverkningsförslagen
  - artikelöversiktens **Lagersaldo idag (utan spärrat)**
  - Materialbrist vid rapportering och frisläppets bristvarning
  - Leveranstidskontrollen och färdigdatumsförslaget.
- Det **tas aldrig med Automatiskt** (se [Uttag med Automatiskt](#uttag-med-automatiskt)).
- En inleverans eller ett nytt saldo utan vald plats hoppar över en spärrad huvudplats och går till nästa användbara alternativa plats, till sist reservplatsen `***`. Reservplatsen kan inte spärras.
- Ett **minussaldo** på en spärrad plats räknas däremot med, som en brist. Det uppstår till exempel när en kassation tar mer än platsen hade, eller när platsen stod på minus innan den spärrades. Varorna har då i själva verket tagits från lagret du kan använda. På artikelkortet och i artikelöversikten visar **varav spärrat** bara plussaldon.

Så här spärrar och släpper du, med behörigheten Lager:

1. Klicka **Spärra…** på lagerplatsens rad, skriv gärna en **Anteckning** (t.ex. *Karantän, väntar på kontroll*) och klicka **Spärra**. gawd säger sedan hur många artiklar som har saldo på platsen och hur många som har den som huvudplats.
2. Kolumnen **Spärrad** visar **Spärrad** med anteckningen och *sedan* vilket datum. I **Saldon**, på artikelkortet och i Skanna märks saldot på platsen med **Spärrad**.
3. **Släpp spärr** tar bort spärren efter en bekräftelse. Saldot räknas då igen.

Medan spärren gäller går inleveranserna för artiklar som har platsen som huvudplats till nästa plats. En spärrad alternativ plats hoppas också över, både vid inleverans och av Automatiskt.

Du kan också skapa platsen spärrad direkt med kryssrutan **Spärrad lagerplats** i **Ny lagerplats**.

Inköps- och tillverkningsförslagen sparar sitt resultat i en minut, så klicka **Uppdatera** där efter att du spärrat eller släppt en plats.

> **Exempel:** Lisa ser att diskhoarna på B2 har repor. Hon klickar **Spärra…** på B2 och skriver *Karantän, repor — väntar på leverantören*. Tills spärren släpps räknas hoarna inte i Inköpsförslag, och en utleverans med **Automatiskt** tar dem inte. Saldot finns ändå kvar i lagervärderingen.

#### Vad som går mot en spärrad plats

| Flöde | Spärrad plats |
|---|---|
| Inleverans, tillverkningsinleverans, Slutför, positiv **Justering**, saldoimport | Går bra när du väljer platsen. Så hamnar gods i karantän. |
| Inleverans utan vald plats (**Artikelns lagerplats**) | Hoppar över en spärrad Lagerplats. |
| Utleverans, **Leverera** och **Förbruka** på orderkortet | Platsen kan inte väljas för uttag (*"Lagerplatsen är spärrad"*), och i **Utleverans** visas den inte i platsvalet per rad. En skannad LP-kod på en spärrad plats ger en varning och väljs inte. |
| **Automatiskt** | Hoppar över platsen. Det som inte räcker blir minus på artikelns huvudplats, annars på första användbara alternativa plats, annars på `***`, aldrig på den spärrade platsen. |
| Tillverkningsorderns rapportering och **Slutför order** | En vald spärrad plats tar bara emot de färdiga varorna. Materialet tas med Automatiskt. |
| [Lagerflytt](#lagerflytt), **Justering** (även negativ), [inventering](#inventering), saldoimport | Går bra, också från platsen. En flytt ut ur karantänen är det vanliga sättet att släppa gods. |
| **Ångra** inleverans, utleverans eller rapportering | Går bra. Varorna går tillbaka där de låg, även om platsen har spärrats sedan dess. |

Artikelkortets **Huvudplats** kan inte ändras till en spärrad plats, och en spärrad plats kan inte läggas till som **Alternativ lagerplats**.

#### Karantän i praktiken

- **Vid inleverans:** välj den spärrade platsen i **Lagerplats** eller skanna dess LP-kod. Godset räknas inte förrän det flyttats med **Lagerflytt** eller spärren släppts.
- **Tillverkat gods till kontroll:** välj platsen i tillverkningsorderns **Lagerplats för materialuttag** eller i Slutför-radens **Lagerplats**. Varorna läggs där, och materialet tas med Automatiskt.
- **Reklamation:** ett reklamationsärende flyttar inget lager.
  - En returnerad vara tas in med en positiv **Justering** på den spärrade platsen, med AV-numret i anteckningen.
  - Är hela leveransraden fel kan den ångras (**Ångra…**), och varorna flyttas sedan dit.
  - Gods som redan står i lager flyttas med **Lagerflytt**.
  - Se även [Kvalitet](/hjalp/kvalitet).
- **Kasseras:** negativ **Justering** på den spärrade platsen.

> **Exempel:** IO-1024 levererar 40 diskhoar som ska kontrolleras innan de används. I **Inleverans** väljer du den spärrade platsen K1 i **Lagerplats**. Hoarna syns i saldot men räknas inte i förslagen. När kontrollen är klar flyttar du dem till A1 med **Lagerflytt**, och då är de till hands.

### Uttag med Automatiskt

När du lämnar **Lagerplats** på **Automatiskt** vid en utleverans eller ett materialuttag tar gawd varorna där de faktiskt finns, så att en plats inte går minus medan en annan har saldo kvar:

1. Först artikelns **huvudplats**, upp till dess saldo. Är huvudplatsen `*** (standard)` hoppas steget över, och `***` tas sist i steg 3.
2. Sedan artikelns **alternativa lagerplatser**, i den ordning de står på artikelkortet, upp till deras saldo.
3. Sedan övriga lagerplatser med saldo, i samma ordning som på plocklistan (lager och plats i ordning, reservplatsen `***` sist). Spärrade lagerplatser (se [Spärrade lagerplatser](#sparrade-lagerplatser)) och lagerplatser som är spärrade av en pågående inventering hoppas över.
4. Det som ändå inte räcker dras från samma plats som en inleverans utan vald plats skulle hamna på — huvudplatsen, annars första användbara alternativa plats, annars `***` — och går minus där.

Ett uttag kan alltså ge flera rader i [transaktionsloggen](#transaktioner), en per lagerplats.

- Väljer du en specifik lagerplats tas allt därifrån, även om saldot inte räcker.
- Ångrar du uttaget lägger gawd tillbaka varje del på den lagerplats den togs från.

> **Exempel:** KO-5012 ska ha 12 diskhoar. Huvudplatsen A1 har 5 st, den alternativa platsen B2 har 4 st och C3 har 10 st. Med **Automatiskt** tas 5 från A1, 4 från B2 och 3 från C3, och loggen får tre rader. Hade det bara funnits 9 st totalt hade de 3 som saknas dragits från A1, som då står på −3.

### Tomma lagerplatser städas bort

En **fast** lagerplats (kryssrutan **Fast lagerplats**, kolumnen **Fast**) ligger kvar när den blir tom. Den förblir aktiv, och artiklar som har den som huvudplats eller alternativ plats behåller den. Det är det vanliga för hyllplatser som töms och fylls på igen.

Bara en **tillfällig** lagerplats (**Fast lagerplats** avkryssad) städas bort. När en tillfällig lagerplats blir helt tom **inaktiveras den automatiskt** och försvinner ur alla lagerplatsval i systemet. Det gäller oavsett om det var en lagerflytt, en utleverans, ett materialuttag eller en negativ justering som tömde den.

- Reservplatsen `***` är fast och inaktiveras aldrig.
- Alla lagerplatser som fanns när funktionen infördes är fasta.
- Gör du en tom, fast plats tillfällig ligger den kvar aktiv tills du inaktiverar den med **Ändra** eller den töms igen.

Platsen raderas inte på riktigt. Raden finns kvar så att transaktionsloggen fortsatt kan visa var saldot en gång låg. Välj **Inaktiva** eller **Alla** i statusfiltret på Lagerplatser för att se dem (se [Listan över lagerplatser](#listan-over-lagerplatser)), och använd **Ändra** för att aktivera en plats igen.

> **Exempel:** En pall med 30 hyllplan ställs vid porten, på den tillfälliga platsen *Golv 1*. När de sista hyllplanen plockas till KO-5012 blir platsen tom och inaktiveras. Den syns inte längre i platsvalen, men loggen visar fortfarande att hyllplanen stod där.

**En lagerplats med saldo är alltid aktiv.** Det är inget du behöver hålla reda på. Systemet ser till att det stämmer åt båda hållen:

- Försöker du inaktivera en lagerplats som fortfarande har saldo via **Ändra** avvisas det: *"Lagerplatsen … har saldo kvar och kan inte inaktiveras — flytta eller nolla saldot först"*. Flytta saldot med [lagerflytten](#lagerflytt) först, så inaktiveras platsen av sig själv. (Byta namn eller lager går fortfarande bra.)
- Bokförs ändå en transaktion på en inaktiverad lagerplats, t.ex. från en integration eller när en orderrad levereras mot en plats som just tömdes, **aktiveras platsen automatiskt igen** i stället för att saldot göms undan.

Saldo kan alltså aldrig ligga på en lagerplats du inte ser i listorna.

Så här går det för artiklar som pekade på en tillfällig plats som inaktiverades:

- Pekade artikelns **Huvudplats** på platsen nollställs fältet till `*** (standard)`. Inleveranserna går då till första alternativa plats, annars till `***`.
- Var det en lagerflytt som tömde platsen följer huvudplatsen i stället med till den mottagande lagerplatsen.
- Var platsen **alternativ lagerplats** tas den bara bort ur artikelns lista, även vid en lagerflytt.

> **Exempel:** Hyllplanet har *Golv 1* som huvudplats. Flyttar du hela pallen till A1 med **Lagerflytt** blir A1 hyllplanets nya huvudplats. Plockas pallen i stället tom till en kundorder blir huvudplatsen `*** (standard)`.

## Lagerflytt

**Artiklar & lager → Lagerflytt** flyttar saldon mellan lagerplatser.

1. Välj **Från lagerplats**. Alla artiklar med saldo där listas med hela saldot förifyllt i **Flytta**-kolumnen.
2. Välj **Till lagerplats**.
3. Justera antalen — rader som lämnas på 0 hoppas över — och fyll gärna i en **Anteckning** (den hamnar på båda transaktionsraderna).
4. Klicka **Flytta**.

Hela flytten bokförs i ett svep: antingen går alla rader igenom eller ingen. Varje artikel ger två transaktioner av typen **Lagerflytt**, en negativ på avsändarplatsen och en positiv på den mottagande.

- Du kan bara flytta det som faktiskt står på platsen. Ett för stort antal avvisas med *"Otillräckligt saldo"*.
- Går det inte att flytta till en plats beror det på att den är inaktiverad.
- En [spärrad lagerplats](#sparrade-lagerplatser) fungerar både som **Från lagerplats** och **Till lagerplats**. En plats i listan märks då med *(spärrad)*.
- Tömmer flytten en tillfällig avsändarplats inaktiveras den automatiskt (se [Tomma lagerplatser städas bort](#tomma-lagerplatser-stadas-bort)), och kvittensen säger till när det händer. En fast avsändarplats inaktiveras inte, och artiklarna behåller den som Lagerplats.

> **Exempel:** 20 av de 30 hyllplanen på B2 ska till A1. Välj B2 i **Från lagerplats**, så står hyllplanen där med 30 i **Flytta**. Välj A1 i **Till lagerplats**, ändra 30 till 20 och klicka **Flytta**. Loggen får −20 på B2 och +20 på A1.

## Inventering

**Artiklar & lager → Inventering** (endast administratörer) är rutinen för att räkna av en hel lagerplats:

1. Skapa ett underlag som fryser det bokförda saldot.
2. Skriv ut en räknelista.
3. Mata in räknade antal.
4. Registrera. Differenserna bokförs då som transaktioner av typen Inventeringsjustering.

### Skapa underlag

Klicka **+ Ny inventering**, välj **Lagerplats** och eventuellt en **Anteckning**. Kryssrutan **Spärra lagertransaktioner under inventeringen** fryser lagerplatsen:

- **Med spärr** avvisas alla lagerrörelser på platsen (inleverans, utleverans, materialuttag, flytt, justering) tills inventeringen registreras eller avbryts. Felet är *"Lagerplatsen … är under inventering (INV-…) — registrera eller avbryt inventeringen först"*.
- **Utan spärr** tillåts rörelser, men rader vars artikel fått transaktioner efter frysningen varningsflaggas med **⚠ Rörelser efter frysning**. Kontrollera att räkningen gjordes efter rörelsen innan du registrerar.

**Skapa inventeringsunderlag** ger underlaget ett INV-nummer och en rad per artikel med saldo på platsen. Det bokförda saldot fryses som jämförelsetal. En lagerplats kan bara ha en pågående inventering i taget.

> **Exempel:** Anna ska räkna A1 medan verkstaden arbetar. Hon skapar underlaget utan spärr, så att materialuttagen kan fortsätta. Johan tar 2 diskhoar från A1 under tiden, och diskhons rad får **⚠ Rörelser efter frysning**. Innan Anna registrerar kontrollerar hon att hon räknade hoarna efter Johans uttag.

### Räkna och registrera

Skriv ut **räknelistan** med **Skriv ut räknelista**. Den är avsiktligt *blind*: bokfört saldo skrivs inte ut, så att räkningen inte påverkas av facit. **Räknelista med saldo** tar med kolumnen.

1. Mata in de räknade antalen i kolumnen **Räknat** (i artikelns grundenhet).
2. Klicka **Spara räknade antal**.
3. Lägg till artiklar som hittas fysiskt men saknar rad med **Lägg till artikel**.

Diffen mot bokfört visas live per rad.

**Registrera** bokför differenserna: en transaktion av typen Inventeringsjustering per räknad rad där räknat ≠ bokfört, med anteckningen "Inventering INV-…".

- Rader utan räknat antal **hoppas över**. De justeras inte och tolkas aldrig som noll.
- Rader där räknat = bokfört bokför inget.
- Registreringen kan inte ångras, men saldot kan förstås justeras igen.
- Statusen blir **Registrerad**.

> **Exempel:** Underlaget för A1 har tre rader. Diskhon står på 12 som bokfört, och Anna räknar 11. Hyllplanet stämmer med 30. Tätningslisten hann hon inte räkna. **Registrera** bokför då en enda rad, −1 diskho. Tätningslisten lämnas orörd, den nollas inte.

**Bokför differenserna per.** Skapades underlaget en tidigare dag väljer du ovanför knapparna om differenserna ska räknas per **Underlagets datum** eller per **I dag**. Underlagets datum är förvalt när det är tillåtet.

Med **Underlagets datum**:

- räknas inventeringen in i lagervärderingen och bokslutets Lagerförändring per den tidpunkt då underlaget skapades, och inte per registreringsdagen
- värderas en positiv differens till standardpriset som gällde när underlaget skapades
- ändras inte registreringstiden, och lagerloggen visar båda.

En inventering som börjar på bokslutsdagen och registreras några dagar senare kommer alltså med i bokslutet.

> **Exempel:** Ni skapar underlagen för hela lagret 31 dec och räknar samma dag. Räkningen matas in och registreras 3 jan med **Underlagets datum**. Differenserna räknas då in i lagervärdet per 31 dec och kommer med i bokslutet, fast de registrerades i januari.

Underlagets datum går bara att välja när räkningen bevisligen visar läget när underlaget skapades och dagen fortfarande är öppen i bokföringen. Annars bokförs inventeringen per i dag, och kortet säger varför:

- *Inventeringens artiklar har fått lagerrörelser på lagerplatsen efter att underlaget skapades.* Det kan bara hända utan **Spärra lagertransaktioner**, och gäller bara rader som har en differens att bokföra.
- *Bokföringsperioden för … är låst.* eller *Räkenskapsåret … är stängt.*

Skapades underlaget i dag finns inget val. En registrerad inventering som bokförts per underlagets datum en tidigare dag visar **Bokförd per …** i sidhuvudet.

**Avbryt inventering** stänger underlaget utan att boka något och släpper spärren. Statusen blir **Avbruten**.

### Skanna vid inventering

Både listan **Artiklar & lager → Inventering** och inventeringskortet har ett skanningsfält — handskanner eller knappen **Kamera**, som på [Skanna](#skanna).

**Lagerplatsens etikett** (LP-koden):

- På listan öppnar den platsens pågående inventering. Finns ingen öppnas **Ny inventering** med platsen förvald, så du väljer spärr och anteckning och klickar **Skapa inventeringsunderlag**.
- En inaktiv plats har inget saldo att inventera, och rutinen säger det.
- Räknelistan har platsens LP-kod som streckkod uppe till höger, så platsen kan också skannas från listan.
- På inventeringskortet bekräftar platsens egen etikett att du står på rätt plats. En annan plats öppnar den platsens inventering. Har du skrivit räknade antal som inte sparats frågar rutinen först (**Byt lagerplats**).

**Artikeln** — artikelnumret eller **Streckkod (EAN)** — markerar raden och ställer markören i **Räknat** med värdet markerat. Skriv det räknade antalet och tryck **Enter**. Raden sparas direkt och markören går tillbaka till skanningsfältet, redo för nästa artikel.

Vid inventering räknar en skanning alltså inte upp antalet, som den gör vid in- och utleverans. Antalet på hyllan skrivs in.

**Batch- och serienummer.** En GS1-kod (eller ett skannat nummer) räknar mot rätt rad:

- Ett **serienummer** med rad sätter **Räknat** till 1 direkt. Finns ingen rad läggs raden till med numret och 1.
- En **batch** med rad ger den radens **Räknat** markören. Finns ingen rad läggs den till med batchen.
- Skannas bara artikeln och den har flera rader filtreras underlaget till artikelns rader (**Visa alla** visar alla igen). För serienummer uppmanas du skanna numret.

En artikel som **inte finns på underlaget** läggs till, som med **Lägg till artikel**, och får markören direkt. Rutinen varnar, så en felskanning syns och kan tas bort med **Ta bort**.

Enter i **Räknat** sparar raden även när du skriver utan att skanna. **Spara räknade antal** finns kvar för flera inskrivna rader på en gång.

> **Exempel:** Anna står vid A1 med mobilen. Hon skannar platsens etikett på listan **Artiklar & lager → Inventering**, och platsens pågående inventering öppnas. Hon skannar diskhon, skriver 11 och trycker **Enter**. Raden sparas, och markören står i skanningsfältet igen för nästa artikel.

## Justering

**Artiklar & lager → Justering** registrerar en enstaka saldojustering:

1. Välj artikel (artikelväljaren) och lagerplats.
2. Ange **justeringen som +/− antal**, inte det räknade totalsaldot.
3. Skriv gärna en anteckning om orsaken.
4. Klicka **Registrera justering**.

Justeringen bokförs som transaktion och syns direkt i saldot. En tjänst kan inte justeras — [tjänster lagerförs inte](/hjalp/artiklar#artikeltyper).

> **Exempel:** En diskho tappas i golvet och kasseras. Saldot på A1 är 12. Skriv −1, inte 11, och anteckningen *Kasserad, tappad vid plock*. Efter **Registrera justering** står saldot på 11.

**Bokför per** är förifyllt med i dag. Ett tidigare datum bokför justeringen på det datumet, se nedan.

Justeringen är också det enda en integration kan boka direkt via API:t (`POST /stock/transactions`). Inleveranser, utleveranser, materialuttag och lagerflyttar görs i sina egna rutiner, som kopplar rörelsen till sitt dokument och sitt pris.

Har artikeln alternativa enheter visas en **Enhet**-dropdown vid justeringsfältet. Antalet kan då matas in i t.ex. kg och räknas om till grundenheten vid bokföringen. Omräkningen visas som hjälptext innan du sparar.

### Bokför per ett tidigare datum

En justering som glömdes kan bokföras per dagen den egentligen hände. Välj det datumet i **Bokför per**.

- **Värderingen:** justeringen räknas in i [lagervärderingen](#lagervardering) och i bokslutets **Lagerförändring** per det datumet.
- **Transaktioner:** raden står sist på den dagen, med **Registrerad** och dagen du registrerade den under datumet.
- **Priset:** en ökning får det standardpris artikeln hade det datumet.

Samma fält finns i [Inleverans](/hjalp/inkop#inleverans) och i dialogen **Ta emot leverans** på inköpsordern. Där räknas godset också som mottaget det datumet.

Ett datum vägras och inget bokförs när:

- datumet ligger efter i dag;
- datumet ligger i en låst bokföringsperiod eller ett stängt räkenskapsår;
- artikeln har inventerats på lagerplatsen samma dag eller senare, eftersom inventeringen redan räknade godset. Det gäller en pågående inventering och en registrerad där artikeln räknades, men inte en avbruten;
- lagerplatsen fick ett [importerat lagersaldo](#importera-lagersaldon) för artikeln samma dag eller senare.

Registrera då rörelsen per i dag i stället. Är bokslutets **Lagerförändring** redan bokförd för året blir steget **Inaktuell** när lagervärdet ändras. Kör om steget, se [Lagerförändring](/hjalp/ekonomi#lagerforandring).

> **Exempel:** Johan tog 3 m tätningslist från B2 till en reparation den 10 dec men glömde registrera det. Den 15 dec gör han justeringen −3 med **Bokför per** 10 dec, och lagervärderingen per 10 dec räknar med minskningen. Hade B2 inventerats den 12 dec, och listen räknats där, hade datumet vägrats. Då registrerar han justeringen per i dag i stället.

## Importera lagersaldon

Vid start med gawd|ERP läses de ingående saldona in från fil i stället för en justering per artikel: **Artiklar & lager → Importera**, fliken **Lagersaldon** (endast administratörer).

- Guiden är densamma som för artiklarna — **Fil**, **Kolumner**, **Förhandsgranska** och **Resultat** — och tar CSV eller Excel.
- Mallen laddas ned med **Ladda ned mall**. Kolumnerna förklaras i [Importmallar](/hjalp/importmallar#lagersaldon).
- **Exportera** bredvid ger det som redan finns i registret i samma kolumner, se [Exportera registren som importfiler](/hjalp/importmallar#exportera-registren-som-importfiler).
- Importera artiklarna först. Raderna måste peka på artiklar som finns.

Filen har en rad per artikel och lagerplats med kolumnerna **Artikelnummer**, **Lager**, **Lagerplats**, **Antal** och **À-pris**.

**Antal är saldot efter importen**, som vid en inventering. gawd jämför med dagens saldo på platsen och bokar **skillnaden** som en vanlig lagerjustering med anteckningen *Import av lagersaldo*. Den syns i [transaktionsloggen](#transaktioner) som alla andra lagerhändelser.

- Samma fil två gånger ändrar alltså ingenting.
- En rättad fil rättar saldot, och **0** tömmer platsen.
- En rad där saldot redan stämmer räknas som överhoppad.

> **Exempel:** Filen säger att diskhon har 50 st på A1, och gawd har 42 där. Importen bokar +8 med anteckningen *Import av lagersaldo*. Läser du in samma fil igen är skillnaden 0, och raden räknas som överhoppad.

**Lager och Lagerplats** anger platsen.

- Ett lager eller en plats som saknas **skapas**. Förhandsgranskningen visar vilka under **Skapas automatiskt**.
- Bara det som en rad faktiskt bokar ett saldo på skapas. En rad med Antal 0 på en plats som inte finns hoppas över utan att lägga upp vare sig lagret eller platsen.
- Lagerplatsen **`***`** är alltid reservplatsen, vilket lager raden än anger. Något annat lager eller en andra plats med det namnet skapas aldrig.
- Bara Lagerplats fungerar när platsnamnet finns i ett enda lager.
- Är båda tomma hamnar saldot på artikelns huvudplats (en spärrad hoppas över), annars på första alternativa platsen, annars på reservplatsen **`***`**.

**Med ett lager** (Flera lager avstängt) kan kolumnen **Lager** lämnas tom.

- En lagerplats som saknas skapas i det enda lagret.
- Ett annat lagernamn än det lagret är ett radfel. Inget andra lager skapas.
- Finns inget lager än blir det första lagret filen nämner det enda, annars *Huvudlager*. Se [Ett eller flera lager](#ett-eller-flera-lager).

**À-pris** värderar det som läggs till (kronor per grundenhet), så att [lagervärderingen](#lagervardering) stämmer från första dagen.

- Tom cell betyder artikelns standardkostnad, samma som en manuell justering.
- Saknas båda bokas ökningen utan värde, med en varning.
- En minskning värderas aldrig. Den tar det som fanns.

Raden stoppas när:

- artikeln inte finns, är en tjänst eller en fantomartikel
- samma artikel står två gånger på samma plats
- antalet är negativt
- platsen [inventeras](#inventering) med spärr.

**Hoppa över rader som redan finns** lämnar platser där artikeln redan har ett saldo orörda.

Importen är allt eller inget: har någon rad fel importeras ingenting.

## Importera lagerplatser

Fliken **Lagerplatser** på **Artiklar & lager → Importera** läser in lagerplatsregistret från fil (endast administratörer). Mallen laddas ned med **Ladda ned mall**; kolumnerna förklaras i [Importmallar](/hjalp/importmallar#lagerplatser). **Exportera** bredvid ger registret i samma kolumner.

Filen har en rad per lagerplats med kolumnerna **Lager**, **Lagerplats**, **Fast**, **Aktiv**, **Spärrad** och **Spärranteckning**.

- **Lager** och **Lagerplats** är nyckeln. En plats som saknas skapas, även lagret. En plats som finns får de celler raden fyller i.
- En tom cell lämnar fältet orört. En ny plats blir fast, aktiv och ospärrad.
- Exporten från **Lager → Lagerplatser** går att läsa in som den är: **Status** (Aktiv/Inaktiv) och **Anteckning** läses, medan **Etikettkod**, **Spärrad sedan**, **Artiklar** och **Saldo** lämnas utanför.
- **Spärrad** Ja eller Nej spärrar platsen eller släpper spärren på samma sätt som **Spärra** och **Släpp spärr** i registret, och ändringen syns i händelseloggen.
- En lagerplats kan inte byta namn genom filen. Ett annat namn är en annan plats; byt namn i registret.
- Reservplatsen **`***`** står aldrig i filen och följer inte med i exporten.

Raden stoppas när:

- en plats med saldo ska inaktiveras
- **Spärranteckning** står på en plats som inte är eller blir spärrad
- lagerplatsen är **`***`**
- samma plats står två gånger i filen
- **Flera lager** är avstängt och raden anger ett annat lager än det enda

> **Exempel:** Du exporterar registret från **Lager → Lagerplatser**, skriver Ja i **Spärrad** och *Väntar på kontroll* i **Anteckning** på raden för K1 och läser in filen här. K1 spärras, anteckningen sparas och händelseloggen visar spärren. Övriga rader räknas som överhoppade eftersom inget ändrats.

## Importera alternativa lagerplatser

Fliken **Alternativa platser** på **Artiklar & lager → Importera** läser in artiklarnas alternativa lagerplatser (artikelkortets flik **Lager**, **Lagerplatser**). Kolumnerna förklaras i [Importmallar](/hjalp/importmallar#alternativa-lagerplatser).

Filen har en rad per artikel och plats med kolumnerna **Artikelnummer**, **Alternativ plats: lager** och **Alternativ lagerplats**.

- Radernas ordning i filen blir platsernas ordning på artikeln.
- Filen **ersätter hela uppsättningen** för varje artikel den nämner. Artiklar som inte står i filen rörs inte.
- En rad utan lagerplats tömmer artikelns alternativa platser. Den ska då vara artikelns enda rad.
- En plats som saknas skapas, som i de andra filerna med lagerplatser.
- Reglerna är artikelkortets: högst 20 platser, varje plats en gång, aldrig huvudplatsen och aldrig **`***`**. En inaktiv eller spärrad plats får stå kvar om artikeln redan har den men kan inte läggas till.
- Med **Hoppa över rader som redan finns** lämnas en artikel som redan har alternativa platser orörd.
- Huvudplatsen sätts i artikelfilen, i kolumnerna **Huvudplats: lager** och **Huvudplats**.

> **Exempel:** Diskhon 1010 har de alternativa platserna B1 och B2. Filen har två rader för 1010, först B2 och sedan C4. Efter importen är ordningen B2, C4 — B1 är borta eftersom den inte stod i filen.


## Batchnummer och spårbarhet

Med batchnummer vet du vilken omgång av en artikel som kom in, användes och levererades. Då kan du svara på "var kom den här leveransen ifrån" och "vilka kunder fick den här batchen". Med serienummer får varje enskilt styck ett eget nummer och spåras på samma sätt. Serienummer, utgångsdatum och Hållbarhet beskrivs i [Serienummer](#serienummer) och [Utgångsdatum och FEFO](#utgangsdatum-och-fefo) nedan.

**Slå på funktionen.** Under **System → Inställningar** finns **Använd batch- och serienummer** (av som förval).

- På: artikelkortet får fältet **Spårning** (**Ingen**, **Batch** eller **Serienummer**), lagerrutinerna håller reda på vilken batch saldot tillhör och **Spårbarhet** syns i menyn under **Artiklar & lager**.
- Av: allt fungerar som förut.

Inställningen kan bara stängas av när ingen artikel är batchstyrd.

**Spårning.** På artikelkortets flik **Lager** (under Planering) väljer du **Spårning**:

- **Ingen**
- **Batch**: saldot hålls per batch
- **Serienummer**: saldot hålls per nummer, ett styck per nummer.

Fältet finns bara när inställningen är på, och inte för tjänster eller fantomartiklar. Spårningen kan bytas när som helst, även mellan Batch och Serienummer. Gamla batcher och nummer ligger kvar och dras i vanlig ordning.

Om Batch:

- Det saldo som redan finns när du slår på den hamnar i batchen **Okänd**. Okänd dras först, därefter äldsta batch först.
- Stänger du av den ligger batcherna kvar i loggen men visas och krävs inte längre. Slår du på den igen syns de som de var. Uttag under tiden har dragits från Okänd.
- Är en artikel batchstyrd (eller serienummerstyrd) visas kortet **Saldo per batch** på fliken Lager: batch, lagerplats och saldo, med Okänd först. Batchnumret är en länk till [spårningen](#sparbarhet-sidan).
- Artikelimporten har en kolumn **Spårning**, se [Importera artiklar](/hjalp/artiklar#importera-artiklar).

**Inleverans.** I [Inleveransen](/hjalp/inkop#inleverans) får en batchstyrd rad fältet **Batch**: skriv eller skanna leverantörens batchnummer. Lämnar du fältet tomt blir inköpsorderns nummer batch.

En rad som kommer i flera batcher delas med **Dela på flera batcher**:

- Varje del får eget **Antal** och eget batchnummer, och **Ta bort** tar bort en del.
- Varje del bokförs som en egen inleverans som kan ångras för sig. **Ångra inleverans** tar varorna ur samma batch igen.
- Batchen visas på inleveransen under Rapporteringar på inköpsordern.

> **Exempel:** IO-1024 levererar 100 m tätningslist på två rullar från olika batcher. Klicka **Dela på flera batcher** och skriv 60 med batch L-778 och 40 med batch L-781. Det blir två inleveranser, och blev den ena fel kan du ångra just den.

**Tillverkning.** Färdiga varor från en tillverkningsorder får **tillverkningsordernumret som batch**. Alla delinleveranser från samma order är samma batch, och inget behöver skrivas i terminalen.

- Materialet som dras väljs automatiskt (se nedan). I kortet **Rapportera** har en batchstyrd komponent ett val **Batch** vid **Förbruka**.
- Rapporteringarna visar *Inlevererad batch* och materialets batch när materialet kom ur en namngiven batch (Okänd visas inte där).
- **Ångra** tar varor och material tillbaka i samma batch.

**Så väljs batch vid uttag.** **Automatiskt** (förvalet) tar äldsta batch först, och Okänd före alla andra. Inom en batch gäller samma platsordning som i [Uttag med Automatiskt](#uttag-med-automatiskt). Räcker en batch inte tas resten från nästa, och det som ändå saknas dras som Okänd. Har batcherna utgångsdatum gäller ordningen i [Utgångsdatum och FEFO](#utgangsdatum-och-fefo).

Vill du styra batchen finns valet **Batch** i:

- **Förbruka** på en tillverkningsorder (terminalen väljer alltid automatiskt),
- [Utleverans](/hjalp/forsaljning#utleverans), en kolumn **Batch** per rad,
- [Lagerflytt](#lagerflytt), där batchen följer med varorna,
- [Justering](#justering) när du minskar saldot.

Valen är **Automatiskt**, **Okänd** och batcherna som har saldo (med antal).

- En vald batch gäller hela radens antal och kan **aldrig gå minus**. Räcker den inte avvisas bokningen. Vill du ta ur två batcher bokar du två rader.
- Bara Okänd kan gå minus (ett serienummer har aldrig mer än ett styck).
- **Ångra utleverans** och återlämnat material läggs tillbaka i samma batch.
- En justering som ökar saldot har fältet **Batch** med platshållaren *Okänd*: skriv batchnumret, eller lämna tomt för Okänd.

> **Exempel:** Tätningslisten har 10 m i Okänd, 60 m i batch L-778 och 40 m i den nyare L-781. När TO-1042 förbrukar 30 m med **Automatiskt** tas 10 m ur Okänd och 20 m ur L-778. Väljer du i stället batch L-781 för 50 m vid **Förbruka** avvisas bokningen, eftersom batchen bara har 40 m.

**Inventering.** En batchstyrd artikel räknas **per batch**: underlaget har en rad per batch och plats, och kolumnen **Batch** visar batchnumret eller *Okänd*. Skillnaden bokas i radens egen batch. Vid **Lägg till artikel** får en batchstyrd artikel fältet **Batch** (tomt = Okänd) för att lägga till en rad för en batch som inte fanns i underlaget.

**Lagerlogg.** [Transaktioner](#transaktioner) har kolumnen **Batch** (efter **Lagerplats**) när någon rad har en batch. Den är tom för Okänd.

- Batchnumret är en länk till Spårbarhet.
- Öppnas loggen för en batch står *Filtrerad på batch* överst, med **Visa alla batcher** för att ta bort filtret.
- Kolumnen finns också i exporten.

**Saldoimport.** [Importera lagersaldon](#importera-lagersaldon) har en sista kolumn **Batch** för batchstyrda artiklar: batchnumret, eller *Okänd* för saldot utan batch. **Antal** gäller då batchens saldo efter importen.

- Tom Batch gäller hela platsen som förut.
- Batch på en artikel som inte är batchstyrd är ett radfel.
- Batcherna i en och samma import får samma ålder, så batchnumret avgör i vilken ordning de dras.

**Utskrifter.** Batchen skrivs på dokumenten:

- **Följesedel** och **pallkort till kund**: *Batch* under raden respektive som en cell **BATCH** på kortet. En batch som täcker hela raden står bara som numret, annars med antal per batch ("A123 (10), B456 (5)").
- **Faktura**: en rad *Batch: …* under orderraden med de batcher som levererats och inte ångrats när fakturan utfärdas. Raden delas inte. Kreditfakturan skriver ingen batch.
- **Plocklista**: för en batchstyrd artikel står platserna med batch i den ordning Automatiskt tar dem, t.ex. *Huvudlager — A1 · Batch L-778: 6*.
- **Räknelista** för inventering: *Batch: …* under benämningen.
- **Interna pallkort** och **lego-pallkort**: tillverkningsordernumret som **BATCH** när artikeln är batchstyrd.

**Okänd skrivs aldrig på ett dokument till kund** — där står bara namngivna batcher, och ingenting alls när artikeln inte längre är batchstyrd. Interna dokument (plocklistan) visar Okänd.

### Spårbarhet (sidan)

**Artiklar & lager → Spårbarhet** (`/lager/sparbarhet`) följer en batch åt båda hållen. Raden syns i menyn bara när **Använd batch- och serienummer** är på.

Utan vald batch visar sidan en lista över batcherna, nyast först. Kolumnerna är **Batch**, **Artikel**, **Ursprung** (*Inleverans*, *Tillverkning*, *Manuell* eller *Import*), **Skapad** och **Saldo**.

- Sök på batch- eller serienummer, artikelnummer eller benämning.
- Filtret **Sort** (**Alla**, **Batch**, **Serienummer**) begränsar listan, och kolumnen **Sort** visar vilket det är. Ett serienummer vars utleverans ångrats märks *bränt*.
- Kolumnen **Utgångsdatum** och filtret **Alla utgångsdatum** (**Utgår**, **Utgångna**) visar utgångsdatum.
- Klicka numret för att öppna spårningen.

Samma sida öppnas från länkarna till batchnummer på artikelkortets Saldo per batch, i lagerloggen, på inleveransen och i tillverkningsorderns rapporteringar. Knapparna **Alla batcher och serienummer** och **Lagerlogg** tar dig tillbaka till listan respektive loggen för batchen.

För en vald batch visar sidan två kolumner (under varandra på en smal skärm):

- **Bakåt — varifrån batchen kommer:** **Inleverans** (inköpsordern, leverantören, datum och antal), **Tillverkningsorder** (och under *Material* batcherna som gick åt, som ett indraget träd som fortsätter ner genom halvfabrikat) samt **Justering** och **Inventering** som lagt till saldo.
- **Framåt — vart batchen har tagit vägen:** **Förbrukad i** tillverkningsordrar (med antal, och under *Tillverkad batch* batcherna de gav, som fortsätter framåt), **Utleverans** (kundorder, kund, följesedel, datum och antal), justeringar och inventeringar som minskat saldot (kassation, svinn) och **Kvar i lager** per lagerplats.

Länkarna går till inköpsorder, tillverkningsorder, kundorder, kund, leverantör och artikel — för dig som har behörighet till sidan.

- En Okänd batch är alltid slutet på en gren och visas som *Okänd batch*.
- *visas ovan* betyder att samma batch redan är uppritad längre upp (t.ex. vid omarbetning).
- *(fortsättningen visas inte)* betyder att spårningen blev för djup eller stor. Då står också en notis överst om att spårningen är avkortad.
- Ångrade inleveranser och rapporteringar räknas bort. En ångrad utleverans visas som *Utleverans (ångrad)*.

Sidan kan öppnas även när inställningen är av — batcherna ligger kvar i loggen.

> **Exempel:** Storkök Norr reklamerar en diskbänk från TO-1042 som läcker vid tätningslisten. I orderns rapporteringar klickar du listens batch L-778, och Spårbarhet öppnas. Bakåtgrenen visar att batchen kom på IO-1024 från leverantören. Framåtgrenen visar vilka andra tillverkningsordrar som förbrukade L-778, och är diskbänkarna också batchstyrda fortsätter spåret till utleveranserna och kunderna.

### Serienummer

Med **Spårning: Serienummer** har varje styck ett eget nummer.

- Antalet är alltid ett helt antal styck.
- Ett nummer finns som mest en gång i lager (saldo 0 eller 1).
- Numret är unikt per artikel (skiftlägesokänsligt).
- Befintligt saldo när du byter till Serienummer hamnar som *Okänd* och dras först.

**När numren skapas.** Fältet **Serienummer skapas** på artikelkortet väljer **Vid inleverans** (förval) eller **Vid utleverans**.

- **Serienummerserie** väljer artikelns serie ur listan (den gemensamma serien eller en egen).
- **Ny serie…** öppnar en panel på kortet med **Namn**, **Prefix** och **Antal siffror** och knappen **Skapa serie**.
- Serierna hanteras också under **System → Nummerserier** (**+ Ny serienummerserie**).

**Vid inleverans.**

- I [Inleveransen](/hjalp/inkop#inleverans) skriver eller skannar du ett nummer per styck i fältet **Skanna nummer**. Enter lägger till numret, och en inklistrad lista med ett nummer per rad läggs till på en gång.
- Inleveransen sparas inte förrän alla nummer finns (*Ange ett serienummer per styck*).
- Ett kvitto skapas per styck och visas grupperat under Rapporteringar, och **Ångra inleverans** ångrar ett nummer i taget.
- Tillverkade styck får nästa löpnummer ur serien när de **inlevereras** (rapporten), även i terminalen. Inga nummer bränns på ordrar som aldrig blir klara. *Mottagna serienummer* visas efter rapporteringen.

**Vid utleverans.**

- Lagret räknas som vanligt utan nummer (som Okänd): inleverans och tillverkning ger inga nummer, och uttag och inventering frågar inte efter nummer.
- I [Utleverans](/hjalp/forsaljning#utleverans) föreslås nästa nummer ur serien per styck (fältet **Nummer**, med knappen **Nytt förslag** om du ändrat). Du kan skriva eller skanna ett annat, t.ex. från en märkskylt.
- Ett nummer som getts **bränns**: det används aldrig igen. En **Ångra utleverans** ger heller inga nummer tillbaka, och en ny utleverans får nya nummer.

> **Exempel:** Diskbänken har **Serienummer skapas** = **Vid utleverans** och en serie med prefixet SN-. KO-5012 levererar 3 bänkar, och Utleverans föreslår SN-1001, SN-1002 och SN-1003. Ångras leveransen kommer numren inte tillbaka. De används aldrig igen, och när bänkarna levereras på nytt får de nya nummer.

**Vid uttag.** **Automatiskt** tar de äldsta numren. I **Förbruka**, [Utleverans](/hjalp/forsaljning#utleverans), [Lagerflytt](#lagerflytt) och [Justering](#justering) kan du i stället:

- skanna eller söka (fältet **Sök nummer**, Enter väljer numret)
- välja bland numren i lager (*Välj bland … i lager*).

**Leverera nu**, **Antal** i Förbruka och flytten följer antalet valda nummer. Kryssar du fler nummer än raden har kvar blir antalet fler (en överleverans kontrolleras som vanligt av servern).

Terminalen väljer alltid automatiskt. En justering som ökar saldot tar ett serienummer och ett styck per justering. Utan nummer bokas saldot som Okänd.

**Inventering.** Ett serienummer räknas per nummer: raden har en kryssruta **Hittad** (1 = finns, 0 = saknas). **Sätt oskannade till 0** sätter alla nummer som inte räknats till 0. Skillnaden bokas på numret.

**Saldoimport.** [Importera lagersaldon](#importera-lagersaldon) har kolumnen **Serienummer** (Antal 1 eller 0), **Batchdatum** och **Utgångsdatum**. Se [Importmallar](/hjalp/importmallar#lagersaldon).

**Utskrifter.** Serienumren skrivs på följesedel, faktura (fryses när fakturan utfärdas) och plocklista, komprimerat när de är många (till exempel *SN-1001–SN-1010*). *Okänd* skrivs aldrig på ett dokument till kund.

**Spårning.** [Spårbarhetssidan](#sparbarhet-sidan) följer ett serienummer som en batch.

- Många nummer med samma historia visas som en grupp (*12 serienummer: SN-1001–SN-1012*).
- Ett bränt nummer märks *Bränt (utleveransen ångrad)*.
- För ett nummer som skapades vid utleverans visar bakåtgrenen *Skapat vid utleverans* med följesedel, kundorder, kund och datum, och inget mer bakåt.

Skanning av GS1-koder (till exempel batch-, utgångsdatum- och serienummerfälten i en streckkod) beskrivs i avsnittet [Skanna](#skanna).

### Utgångsdatum och FEFO

**Utgångsdatum** anges per batch:

- i fältet **Utgångsdatum (valfritt)** vid inleverans (även per del vid **Dela på flera batcher**)
- vid en justering som ökar saldot
- i saldoimporten.

Tillverkade batcher får inleveransdagen plus artikelns **Hållbarhet (dagar)** (fält på artikelkortet för en batchstyrd artikel; tomt = inget datum).

**FEFO** — vid uttag med **Automatiskt** tas först **Okänd**, sedan batcher med utgångsdatum (kortast först) och sist batcher utan datum, äldsta först.

**Utgångna batcher tas inte av Automatiskt vid förbrukning och utleverans** (de kan väljas för hand).

- Negativ justering, lagerflytt och import tar även utgångna batcher.
- Finns bara utgånget saldo bokas bristen som Okänd minus.
- Inköps- och tillverkningsförslagen räknar utgånget som saldo tills det kasseras eller flyttas till en spärrad plats.

> **Exempel:** Tätningslisten har batch L-778 som går ut 31 jan, L-781 som går ut 30 jun och L-790 utan datum. **Automatiskt** tar först eventuell Okänd, sedan L-778, sedan L-781 och sist L-790. När L-778 har gått ut hoppar förbrukning och utleverans över den, men en negativ justering kan kassera den.

**Ändra.** Batchens sida under **Artiklar & lager → Spårbarhet** visar **Utgångsdatum** och en knapp **Ändra** (för dig med lagerbehörighet). Dialogen har **Utgångsdatum**, **Batchdatum** och **Batchnummer**. Tomt batchdatum betyder dagen batchen skapades, och tomt utgångsdatum tar bort datumet.

**Avisering.** [Aviseringen](/hjalp/aviseringar) **Utgångna batcher** visar utgångna och snart utgående batcher på ospärrade platser. Tidsgränsen sätts med **Batcher som går ut inom (dagar)** under System → Inställningar (förval 30).

## Prognos

En **prognosstyrd** artikel planeras mot ett förväntat månadsbehov, inte bara mot lagda order. Det passar **slutprodukter och reservdelar** som säljs löpande från lager.

En komponent behöver i regel ingen egen prognos, eftersom dess behov följer av förälderns förslag och order. Säljs den också som reservdel går det bra att göra den prognosstyrd. Inköps- och tillverkningsförslagen låter då förälderns förslag förbruka prognosen, så ingenting räknas två gånger.

**Prognosstyrd** är en kryssruta i sektionen **Planering** på artikelkortets [Lager-flik](/hjalp/artiklar#lager). När artikeln är sparad som Prognosstyrd visas kortet **Prognos** under Planering.

**Snitt** är förbrukningen de senaste hela månaderna före innevarande, delat med antalet månader. Förbrukningen är kundorderutleveranser och materialuttag till tillverkningsordrar, med ångrade uttag avdragna.

- Fönstrets längd ställs in under **Prognos — historik (månader)** i [System → Inställningar](/hjalp/system#installningar) (förval 12).
- En artikel som har rört sig i lagret först inne i fönstret delas bara med månaderna sedan den första rörelsen, så att en ny artikel inte får ett uppseendeväckande lågt snitt.
- Under kortet står snittet och fönstrets längd, och **Historik** listar förbrukningen per månad (**Månad**, **Förbrukat**).

> **Exempel:** Det är december, och fönstret är 12 månader. Ett nytt hyllplan rörde sig i lagret första gången i augusti och har förbrukat 80 st från augusti till och med november. Förbrukningen delas med de fyra månaderna, och snittet blir 20 st i månaden i stället för 80 / 12 ≈ 6,7.

**Eget antal** ersätter snittet för en månad, för säsonger, kampanjer och kända avbrott.

- Tomt fält betyder att snittet gäller. **0** är ett eget antal och ger ingen prognos den månaden.
- **Spara** skickar bara de månader du ändrat och är avstängd tills något ändrats.
- Du kan bara sätta eget antal inom horisonten (**Prognos — horisont (månader)**, förval 6, från och med innevarande månad).
- Ändringen loggas i händelseloggen som **Prognos ändrad**.

Kortet har en rad per månad, och kolumnerna räknas så här:

| Kolumn | Betydelse |
|---|---|
| **Prognos** | månadens eget antal, annars snittet |
| **Order och behov** | det som redan är känt för månaden: kundorderrader, materialuttag på tillverkningsordrar och material till planerade tillverkningsordrar |
| **Redan förbrukat** | bara innevarande månad: det som redan lämnat lagret i månaden |
| **Prognosbehov** | prognos − order och behov − redan förbrukat, aldrig under 0 |

Sena order med ett datum före innevarande månad räknas inte in i **Order och behov**. När de levereras syns de i stället som **Redan förbrukat**.

Känd order **förbrukar alltså prognosen**: en order på 40 mot en prognos på 100 ger ett prognosbehov på 60, inte ett behov på 140.

> **Exempel:** Hyllplanet 3008 har snittet 20 st, men inför en mässa i mars sätter ni **Eget antal** 100 för mars. KO-5012 på 40 st ska levereras i mars. **Prognosbehov** för mars blir 100 − 40 = 60. Behovet i mars blir alltså 100 st totalt, 40 från ordern och 60 från prognosen.

**Kortet och förslagen:** i [Inköpsförslag och Tillverkningsförslag](/hjalp/tillverkning#prognos-som-behov) förbrukas prognosen dessutom av behov som *härleds* ur förslag på överordnade artiklar och ur konfigurerade orderrader. Kortet **Prognos** och artikelöversikten känner inte till härlett behov och visar prognosen förbrukad bara av order och material. Inköps- och tillverkningsförslagen kan därför visa ett mindre prognosbehov än kortet.

Prognosbehovet fördelas per **arbetsdag** över månaden (för innevarande månad från och med i dag), samlat per vecka och daterat veckans första arbetsdag.

- I [Artikelöversikten](/hjalp/artiklar#artikeloversikt) syns det som rader av typen **Prognos** med numret *Prognos 2026-11 · v.47* — utan länk, eftersom det inte finns något dokument att öppna.
- I [Inköpsförslag och Tillverkningsförslag](/hjalp/tillverkning#prognos-som-behov) räknas prognosen in i **Behov** och visas som *varav prognos*.

**Prognosen är inget skarpt behov.** Den får inköps- och tillverkningsförslagen att föreslå inköp och tillverkning i tid, men:

- den flyttar aldrig ett föreslaget färdigdatum
- den påverkar inte kopplingen **Täcks av** / **Går till**
- den räknas inte av **Leveranstidskontrollen**.

## ABC-analys

**Artiklar & lager → ABC-analys** (`/lager/abc-analys`, kräver en menybehörighet — samma som [Tillverkningsförslag](/hjalp/tillverkning#tillverkningsforslag)) sorterar artiklarna efter **förbrukningsvärde** och delar in dem i klasserna **A**, **B** och **C**. Sidan hjälper dig välja vilka artiklar som är värda en **Beställningspunkt** och ett **Säkerhetslager** — oftast klass A och B — och vilka som kan beställas mot behov.

**Förbrukningsvärde** = förbrukat antal under perioden × artikelns aktuella **standardkostnad**.

- Förbrukningen är samma som i [Prognos](#prognos): kundorderutleveranser och materialuttag, ångrade uttag avdragna.
- Perioden är de senaste hela månaderna före innevarande och ställs in under **ABC — period (månader)** i [System → Inställningar](/hjalp/system#installningar) (förval 12).
- Meningen ovanför tabellen säger vilken period och vilka gränser som gäller, t.ex. *Förbrukning 2025-11-01–2026-10-31 (12 månader), A upp till 80 %, B upp till 95 %*.

**Gränserna** — **ABC — gräns A (%)** och **ABC — gräns B (%)**, förval 80 och 95 — avgör klassen på den **ackumulerade andelen**. Artiklarna räknas i fallande värde, och en artikel är:

- **A** så länge andelen *före* den ligger under gräns A
- **B** så länge den ligger under gräns B
- annars **C**.

Gränserna sparas som ett par, och A måste vara lägre än B. Artiklar utan förbrukning får värde 0 och blir alltid **C**.

> **Exempel:** Med gränserna 80 och 95 står plåt 1,5 mm för 55 % av förbrukningsvärdet och diskhoarna för 20 %. Båda blir A. Nästa artikel, stativrören med 12 %, blir också A, eftersom andelen före dem är 75 %, under 80. Artikeln efter dem börjar på 87 % och blir B.

Övrigt om listan:

- Urvalet är aktiva köpta och tillverkade artiklar. Fantomartiklar, tjänster och konfigurator-mallar ingår inte.
- Raden **A**, **B**, **C** överst visar antalet artiklar per klass — och, med behörighet att se priser, värde och andel.
- Tabellen har kolumnerna **Artikelnummer** (länk till artikelkortet), **Benämning**, **Typ** (**Köpt** eller **Tillverkad**), **ABC**, **Förbrukat**, **Förbrukningsvärde**, **Andel**, **Ackumulerat**, **Beställningspunkt**, **Säkerhetslager** och **Prognosstyrd** (**Ja** eller **–**).
- Filtren **Alla klasser** och **Alla typer** och sökfältet begränsar listan. Summeringen överst gäller alltid hela klassningen.
- En artikel med förbrukning men utan standardpris får värde 0 och märket *saknar standardpris*. Sätt priset på artikelkortet så hamnar den rätt. Standardpris 0 räknas som ett pris.
- **Priser är kontorsdata.** Utan behörighet att se priser saknas kolumnerna **Förbrukningsvärde**, **Andel** och **Ackumulerat** (och värdet i summeringen). Klassen, antalen och planeringsfälten syns som vanligt.
- **Exportera** (**CSV** eller **Excel**) hämtar hela listan med samma sökning och filter.
- Klassen visas också på artikelkortet (**ABC-klass** i Planering), i kolumnen **ABC** i [artikelregistret](/hjalp/artiklar#artikelregistret) och i artikelexporten.

## Lagervärdering

**Artiklar & lager → Lagervärdering** (endast administratörer) visar lagrets värde — saldo gånger ett värderingspris — per valfritt datum, uppdelat per varugrupp med en summarad längst ner. Saldot på [spärrade lagerplatser](#sparrade-lagerplatser) värderas som vanligt.

- Ange **Per datum**, välj **Metod** och eventuellt en **Varugrupp** eller **Artikelkod** (annars visas alla).
- Med **Gruppera** väljer du om rapporten delas upp per **Varugrupp** (förvalt, artiklar utan varugrupp hamnar under **Utan varugrupp**) eller per **Artikelkod** (artiklar utan kod under **Utan artikelkod**). Valet följer med i PDF:en.
- Rapporten hämtas direkt när du ändrar ett val, och sidans URL följer med så vyn går att bokmärka.
- Ladda ner samma rapport som PDF med **Ladda ner PDF**.

De fyra metoderna:

- **Standardpris** — artikelns historiska standardpris: priset som gällde vid det valda datumet. Om datumet ligger före den första kända prisändringen används det äldsta kända priset (historiken började byggas upp när funktionen infördes, den kan inte se bakåt förbi det).
- **Senaste inköp** — priset från den senaste inleveransen (i SEK) fram till och med valt datum. Endast inleveranser som har ett pris räknas.
- **Vägt snitt** — ett glidande medelpris, uppspelat ur lagrets transaktionslogg fram till valt datum. Transaktioner utan pris (t.ex. från innan priset började sparas på lagerraden) påverkar antalet men inte snittet.
- **FIFO** — först in, först ut. Det som finns kvar på valt datum anses vara det som kom in senast, så saldot prissätts med de senaste inflödena bakåt tills hela saldot är täckt. Kolumnen À-pris visar snittet av de inflödena.
  - Inflöden är inleveranser, tillverkningsmottagningar, positiva justeringar, inventeringar och importerade lagersaldon.
  - En ångrad inleverans eller tillverkningsmottagning räknas inte, och en lagerflytt är inget inflöde.
  - Inflöden utan pris hoppas över. Täcker inflödena med pris inte hela saldot värderas resten till deras snitt.

> **Exempel:** Diskhon har 30 st i lager per 31 dec. Den senaste inleveransen var 20 st à 120 kr och den före 20 st à 100 kr. Med **FIFO** prissätts de 30 som 20 × 120 + 10 × 100 = 3 400 kr, och À-pris visar snittet 113,33 kr. Med **Senaste inköp** blir värdet 30 × 120 = 3 600 kr.

Priset på ett inflöde sätts när det registreras:

- En inleverans från inköp får inköpsorderns pris i SEK.
- En inleverans från en tillverkningsorder, en positiv justering och en inventeringsdifferens får artikelns standardpris vid tillfället.
- En konfigurerad tillverkningsorder får sin kalkylerade tillverkningskostnad.

**Vägt snitt** och **FIFO** bygger alltså på standardpriset för tillverkade artiklar och justeringar. Ett inflöde från en tid då artikeln saknade standardpris har inget pris och hoppas över.

En artikel utan pris för vald metod visar **"—"** i kolumnen Värde och räknas inte med i summan. Antalet syns ändå. Finns en eller flera sådana artiklar visas en hjälptext under kontrollerna med hur många det gäller, t.ex. *"3 artiklar saknar pris för vald metod och ingår inte i summan."* (böjs i singular: *"1 artikel saknar…"*).

Värderingen räknar på lagerradernas **Datum** i [Transaktioner](#transaktioner), som kalenderdagar i svensk tid. Det är dagen raden registrerades, utom för:

- en inventering som registrerats per underlagets datum
- en justering eller inleverans som bokförts per ett tidigare datum (se [Bokför per ett tidigare datum](#bokfor-per-ett-tidigare-datum)).

Utleveranser, materialuttag och tillverkningsinleveranser räknas alltid på dagen de registrerades.
