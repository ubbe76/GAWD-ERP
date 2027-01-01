# Artiklar

Artikelregistret är grunden för allt annat i gawd|ERP — lager, inköp, försäljning, tillverkning och kalkyl utgår från artikeln.

## Artikelregistret

Menyvalet **Artiklar & lager** öppnar modulens sida med artikelregistret, lagerfunktionerna, importen och grunddata i ett rutnät. Lagret beskrivs i kapitlet [Lager](/hjalp/lager).

**Artiklar & lager → Artikelregister** (`/artiklar/register`) listar alla artiklar. Kolumnerna är nummer, benämning, typ, **ABC** (klassen i [ABC-analysen](/hjalp/lager#abc-analys), **–** utanför klassningen), varugrupp, artikelkod, standardenhet, standardkostnad och status.

### Söka och filtrera

Sök på artikelnummer eller benämning. Sökningen träffar också:

- leverantörernas artikelnummer (fliken [Inköp](#inkop))
- kundernas artikelnummer (se [Kundens artikelnummer](/hjalp/forsaljning#kundens-artikelnummer)).

När en artikel hittades på ett sådant nummer står det under benämningen vems nummer det var, till exempel *Leverantörens art.nr GR-4711 · Bultgrossisten AB*. Finns numret hos flera leverantörer visas huvudleverantörens.

> **Exempel:** Bultgrossisten AB kallar er skruv 1050 för GR-4711, och det numret står på deras följesedel. Du skriver GR-4711 i sökfältet, och 1050 kommer upp med *Leverantörens art.nr GR-4711 · Bultgrossisten AB* under benämningen.

Filtren begränsar listan:

- **artikeltyp** — du kan välja flera typer samtidigt, till exempel **Köpt** och **Tillverkad**
- **varugrupp**
- **artikelkod** (se [Artikelkoder](#artikelkoder))
- **Alla ABC-klasser** — klass A, B eller C
- **Alla styrningar** — bara **Orderstyrd** eller **Lagerstyrd**, eller **Orderstyrd med säkerhetslager/beställningspunkt**: de orderstyrda artiklar som har något av fälten ifyllt fast inköps- och tillverkningsförslagen inte använder dem (se [Lager](#lager)).

> **Exempel:** Diskhon 1020 är orderstyrd men har kvar en beställningspunkt på 10 st från förr. Filtret **Orderstyrd med säkerhetslager/beställningspunkt** visar den, så att du ser att förslagen inte bryr sig om de 10 st.

Med rader markerade kan du lägga dem i din personliga lista med **Kopiera (N)**. **Kopiera alla träffar** tar hela sökningen. Se [Kopierat](#kopierat).

Sökfältet går att använda helt från tangentbordet:

- Listan filtreras medan du skriver. **Enter** söker direkt utan att vänta, och träffarna ligger kvar i listan.
- **Pil ned** markerar första träffen, och fler tryck flyttar markeringen nedåt. **Pil upp** flyttar uppåt och tar bort markeringen från första raden. Den markerade raden får en grön ram.
- **Enter** på en markerad rad öppnar artikelkortet.
- **Esc** tar bort markeringen, och skriver du något nytt börjar du om.
- I läget **Redigera** gäller inte piltangenterna i sökfältet — där styr Enter och Esc cellerna.

### Öppna en artikel

Ett klick på en artikel i registret öppnar [artikelkortet](#artikelkortet) direkt, både i den smala listan och i tabellen. Kortet visas utan listan, eftersom flikarna Struktur och Beredning behöver bredden.

Vill du ha kvar listan när du går mellan artiklar klickar du på **nålen** överst i den smala listan, bredvid rubriken **Artikelregister**. När nålen är intryckt (ifylld) ligger listan kvar till vänster och artikelkortet öppnas till höger, som för kunder och ordrar. Klicka på nålen igen för att låsa upp listan; står du då på ett kort får kortet hela bredden direkt. Valet gäller tills du ändrar det, i den här webbläsaren.

Tillbaka till listan kommer du med **Artikelregister** i sökvägen överst på kortet, med **←** i toppremsan eller genom att klicka på fliken **Artikelregister** igen. Listan har då kvar samma sökning, filter och sortering, och artikeln du kom från är markerad. Se [Tillbaka till listan](/hjalp/komma-igang#tillbaka-till-listan).

> **Exempel:** Du söker på *diskho* och öppnar 1020 för att se lagersaldot. Sedan klickar du på **Artikelregister** i sökvägen. Listan visar fortfarande träffarna för *diskho*, och 1020 är markerad så att du ser var du var.

### Skapa en artikel

1. Klicka **+ Ny artikel**.
2. Fyll i **benämning**, **typ** och **grundenhet** (standard `st`; enheterna kommer från registret under [Grunddata](/hjalp/grunddata)), och ev. **artikelnummer** (unikt).
3. Klicka **Skapa artikel** — artikelkortet öppnas direkt för vidare beredning.

#### Artikelnummer ur en nummerserie

Lämnar du **Artikelnummer** tomt får artikeln nästa nummer i den serie som står i **Nummerserie**. Under fältet står vilket nummer det blir, t.ex. "Tomt = nästa nummer i serien Plåt: PL-043".

- Serien är förvald efter varugruppen: har gruppen en egen serie (se [Varugrupper](#varugrupper)) används den, annars standardserien **Artikelnummer**.
- Väljer du en annan serie själv ligger den kvar även om du byter grupp.
- Skriver du ett eget artikelnummer används det, och serien rörs inte.
- Nummer som redan finns — t.ex. importerade artiklar eller nummer som skrivits för hand — hoppas över, så serien ger alltid ett ledigt nummer.
- Är 10 000 nummer i rad upptagna räknas serien som full. Under fältet står "Serien … är full — skriv ett eget nummer.", och en artikel utan eget nummer kan inte skapas ur den.

Serierna ställs in under [System → Nummerserier](/hjalp/system#nummerserier).

> **Exempel:** Varugruppen Plåt har en egen serie som står på PL-043. Du väljer varugruppen och lämnar **Artikelnummer** tomt. PL-043 finns redan, eftersom en artikel importerades med det numret, så serien hoppar över det och den nya artikeln får PL-044.

#### Kopiera från befintlig artikel

En ny artikel kan ta med sig uppgifter från en befintlig artikel i stället för att allt fylls i från början.

1. Fyll i **Artikelnummer** och **Benämning** som vanligt. De tas alltid från formuläret, aldrig från förlagan.
2. Sök fram förlagan i fältet **Kopiera från** bredvid benämningen. Dialogen **Kopiera från *nummer* – *benämning*** öppnas med fyra kryssrutor, alla ikryssade från början (se nedan).
3. Klicka **Kopiera**. Under fältet visas valet, till exempel *Kopierar: Information, Beredning*, med knapparna **Ändra** (öppnar dialogen igen) och **Ta bort** (kopierar ingenting — de förifyllda värdena ligger kvar som de står).
4. Klicka **Skapa artikel** (eller **Skapa och koppla** när formuläret öppnats från beredningen för att lägga in en ny komponent i strukturen). Artikeln och allt som kopieras sparas i ett svep: går något fel skapas ingenting.

Värden du själv anger i formuläret vinner alltid över förlagans.

> **Exempel:** Ni ska börja tillverka diskbänken 3005, en längre variant av 3004. Du skriver 3005 och *Diskbänk 1800*, väljer 3004 i **Kopiera från** och låter alla rutor vara ikryssade. Den nya bänken får 3004:s typ, varugrupp, struktur, operationer och ritningar. Sedan ändrar du bara det som skiljer, till exempel byter bänkskivan i strukturen mot en längre.

Det här tar de fyra kryssrutorna med:

**Information** — **Typ**, **Grundenhet**, **Standardkostnad**, **Varugrupp**, **Artikelkod**, **Huvudplats** och **Fantomartikel** förifylls i formuläret och kan ändras innan du sparar.

- Resten av uppgifterna på fliken Allmänt kopieras när artikeln skapas: inköps- och försäljningsenhet, försäljningspris, vikt och mått, förpackning och frakt (antal per kolli, kollityp, kolliart, stapelbar, pallplatser, flakmeter), ytbehandling och färg, planeringen (beställningspunkt, orderkvantitet, avrundning) samt de alternativa enheterna.
- Alternativa enheter och inköps-/försäljningsenhet följer bara med när den nya artikeln har samma grundenhet som förlagan.
- Förlagans alternativa lagerplatser kopieras inte. En hyllplats är fysisk och hör till varan.
- Den nya artikeln är alltid aktiv.

**Beredning** — strukturens komponenter och operationerna (med en lego-operations egen fil). Material som är kopplat till en operation kopplas till motsvarande operation på den nya artikeln.

**Inköp** — leverantörerna med huvudleverantör, leverantörens artikelnummer, pris, valuta, ledtid och stafflade priser.

**Ritningar och filer** — ritningsnummer, bifogade filer och [produktbilder](#produktbilder).

- Filerna under fliken Filer och de aktiva ritningsrevisionernas filer kopieras som vanliga filer på den nya artikeln.
- Vilka dokument filerna följer med på kopieras också (se [Filer som följer med på dokument](#filer-som-foljer-med-pa-dokument)).
- Utan **Ritningsrevisioner** kopieras revisionerna inte, och inte heller äldre revisioners filer.
- Kopieras **Beredning** samtidigt följer operationernas valda ritningar med via ritningsnumret, och de valda filerna som kopian av samma fil.
- Eftersom ritningsnumren kopieras utan revisioner får en operation med en vald ritning också kopian av ritningens aktiva revisions fil som vald fil. Operationen visar då samma filer i terminalen och på tillverkningsorderns utskrift som förlagans.

**Ritningsrevisioner** — går bara att välja tillsammans med **Ritningar och filer**.

- Ritningarna kopieras med alla sina revisioner: revision, kommentar och vilken som är aktiv.
- Varje revisions fil ligger kvar på sin revision, även äldre revisioners. Fliken Revisioner på den nya artikeln ser då ut som förlagans.
- Operationernas valda ritningar ger samma filer som förut, genom ritningens aktiva revision.
- Artikelns egen revisionslista kopieras inte.

**Typen styr vad som går att kopiera.** **Beredning** kopieras bara till tillverkade artiklar och **Inköp** bara till köpta artiklar och tjänster.

- I dialogen är en kryssruta som inte gäller avstängd med en kort förklaring.
- Den bedöms efter den typ artikeln får. När **Information** väljs första gången gäller förlagans typ, som då förifylls. Annars (till exempel när du öppnar dialogen igen med **Ändra**) gäller **Typ** i formuläret.
- Byter du **Typ** i formuläret efteråt kryssas en del som inte längre gäller ur, och raden under fältet förklarar varför (till exempel "Beredning kopieras bara till tillverkade artiklar"). Byter du tillbaka till en typ där delen gäller kommer den med igen.

> **Exempel:** Du kopierar från diskbänken 3004, som är tillverkad, men ändrar **Typ** till Köpt eftersom bänken ska köpas in färdig. **Beredning** kryssas ur, och under fältet står "Beredning kopieras bara till tillverkade artiklar".

Har den nya artikeln en annan **Grundenhet** än förlagan visas en förklaring under fältet: alternativa enheter och inköps-/försäljningsenhet kopieras inte, och leverantörspriser, strukturens antal och operationstider gäller per grundenhet och kopieras som de är.

**Kopieras aldrig:** lagersaldo, historik, artikelns egen revisionslista, kundpriser, prislisterader, konfiguratormall samt leverantörsfakturor och order. Ritningsnumrens revisioner kommer bara med när **Ritningsrevisioner** är vald.

### Redigera direkt i listan

Med behörigheten **Artiklar** finns knappen **Redigera** bredvid **+ Ny artikel**. Listan är skrivskyddad tills du trycker på den. Då blir fyra kolumner redigerbara direkt i registret:

- **Benämning**
- **Typ**
- **Varugrupp** — väljs bland varugrupperna, och **— Ingen —** tar bort varugruppen
- **Standardenhet**.

Övriga kolumner är läsbara som vanligt. Artikelnummer och artikelkod ändras på artikelkortet.

Redigeringsläget gäller även när du söker eller byter sida. Det slutar när du trycker **Avsluta redigering** (med osparade ändringar frågar systemet först) eller sparar utan fel — då går listan tillbaka till visningsläget.

> **Exempel:** Tio nya hyllplan har importerats utan varugrupp. Du trycker **Redigera**, söker på *hyllplan*, väljer varugruppen i kolumnen **Varugrupp** rad för rad med **Enter** emellan och trycker **Spara ändringar** en gång för alla tio.

Så fungerar redigeringen:

- En ändrad cell markeras med en ram i accentfärgen. Ändrar du tillbaka till det sparade värdet försvinner ramen. En tömd **Benämning** sparas inte — raden får felet "Benämning måste anges".
- Längst ned visas fältet **N rader ändrade** med knapparna **Spara ändringar** och **Ångra**. **Ångra** återställer alla osparade ändringar.
- **Enter** flyttar till samma kolumn på nästa rad, **Tab** och **Skift+Tab** flyttar mellan fälten och **Esc** återställer den cell du står i.
- **Spara ändringar** sparar alla ändrade rader i ett anrop, men varje rad för sig. Lyckade rader sparas och släpper sin markering. En rad som nekas (till exempel en konfiguratormall vars typ inte tillåts, eller en artikel med alternativa enheter där standardenheten inte kan bytas) behåller sin ändring och visar felet under benämningen. Rätta raden och spara igen, eller tryck **Esc**/**Ångra**. Så länge någon rad har nekats stannar listan i redigeringsläget.
- Har du osparade ändringar och försöker söka, filtrera, byta sida, öppna en annan sida (till exempel ett artikelkort) eller stänga fliken frågar systemet **Du har osparade ändringar — lämna ändå?**. **Lämna sidan** släpper ändringarna, **Avbryt** stannar kvar.

### Artikeltyper

| Typ | Användning |
|---|---|
| **Tillverkad** | Tillverkas internt via tillverkningsorder; har struktur (BOM) och rutt |
| **Köpt** | Köps in via inköpsorder |
| **Tjänst** | Lagerförs inte — arbete, inte gods |

**Byta typ till Tjänst.** En artikel kan bara bli en tjänst när den saknar lagersaldo.

- Det gäller alla lagerplatser, även [spärrade](/hjalp/lager#sparrade-lagerplatser), och plus på en plats tar inte ut minus på en annan.
- Annars nekas ändringen med *Artikeln har lagersaldo — justera saldot till 0 innan den görs till tjänst.*, både på kortet och när du redigerar direkt i listan.
- Nolla saldot med en lagerjustering först.

> **Exempel:** Artikeln 9010 *Montage* lades upp som köpt och har fått +2 på en plats och −2 på en annan. Summan är 0, men båda platserna har saldo, så bytet till Tjänst nekas. Du nollar båda platserna med en lagerjustering och byter sedan typ.

**Tjänster lagerförs aldrig.** En tjänst kan köpas på en inköpsorder, säljas på en kundorder och stå i en struktur, men den får aldrig något lagersaldo. Allt sker utan någon lagerrörelse:

- inleveransen räknar upp inköpsorderns rad
- utleveransen räknar upp kundorderns rad
- en tillverkningsorder bokar tjänsten som förbrukad.

Lagerjustering, lagerflytt och inventering tar inte tjänster (*Artikeln … är en tjänst — tjänster lagerförs inte*).

Hade en tjänst ett saldo från tiden före regeln (november 2026) nollades det vid uppdateringen med en justering i lagerloggen (*Tjänster lagerförs inte — saldot nollat vid uppdateringen*). Rörelserna före det står kvar som historik.

**Fantomartikel:** en artikel som aldrig lagerhålls utan alltid "löses upp" till sina komponenter vid tillverkning och kalkyl — typiskt en modul/underrede i en konfigurerbar produkt. Markeras med fantomflaggan på artikeln och visas som "Fantom" i register och strukturer.

> **Exempel:** Underredet 2010 är en fantomartikel i strukturen för diskbänken 3004. När en tillverkningsorder på 3004 skapas hamnar underredets ben och stag direkt som material på ordern, och underredet självt läggs aldrig i lager.

Alla fält är redigerbara i efterhand, även artikelnummer, typ och fantomflagga (dubbletter av artikelnummer avvisas).

## Artikelkortet

Klicka på en artikel i registret för att öppna artikelkortet, som är uppdelat i flikar. Överst står sökvägen **Artiklar & lager › Artikelregister**, och ett klick på **Artikelregister** tar dig tillbaka till listan som du lämnade den.

Vilka flikar som visas beror på artikelns **typ**:

- **Tillverkad**: Allmänt, Konfigurator, Beredning, Försäljning, Lager, Kalkyl, Revisioner och Filer.
- **Köpt**: Allmänt, Inköp, Försäljning, Lager, Kalkyl, Revisioner och Filer — fliken **Inköp** ersätter Beredning, som bara gäller tillverkade artiklar.
- **Tjänst**: Allmänt, Inköp, Försäljning, Kalkyl, Revisioner och Filer — tjänster lagerhålls inte och saknar därför både Lager och Beredning.

Fliken [Försäljning](#fliken-forsaljning) finns på alla tre typerna.

Längst upp på kortet finns ett artikelhuvud som ligger kvar oavsett vilken flik du är på, med fyra fält:

- **Artikelnummer** är en sökbar väljare — skriv artikelnummer eller benämning och välj en träff för att hoppa direkt till den artikelns kort, utan att gå tillbaka till registret.
- **Benämning** — artikelns benämning.
- **Artikeltyp** — Tillverkad, Köpt eller Tjänst, alltså typen som avgör vilka flikar kortet har. Är artikeln en fantomartikel eller inaktiv visas det som en märkning här.
- **Lagersaldo** visar artikelns totala saldo (summan av alla lagerplatser, i grundenheten). Står en del av saldot på [spärrade lagerplatser](/hjalp/lager#sparrade-lagerplatser) visas **varav spärrat** under siffran (bara plussaldon där; ett minus på en spärrad plats räknas som brist). Uppdelningen per lagerplats finns på fliken [Lager](#lager), där en spärrad plats är märkt **Spärrad**.

> **Exempel:** Diskhon 1020 har 10 st på hyllan A1 och 2 st på den spärrade platsen *Reklamation*. Huvudet visar **Lagersaldo** 12 st och **varav spärrat** 2 st under siffran.

Benämning, artikeltyp och fantom-/aktivflaggan ändras på fliken [Allmänt](#allmant), inte i huvudet.

### Allmänt

Grunduppgifterna är grupperade i sektioner:

- **Identitet** — artikelnummer, typ, benämning, **Extra benämning** (flerradig fritext, max 2 000 tecken), **Varugrupp**, den skrivskyddade **Momssats** som följer varugruppen, **Artikelkod**, fantomflagga, **Ytbehandling** och **Färg** (fria textfält, max 200 tecken), **Streckkod (EAN)** och aktiv/inaktiv.
- **Enheter** — grundenhet och inköpsenhet. Försäljningsenheten ställs in på fliken [Försäljning](#fliken-forsaljning).
- **Material och form** — vilket **Material** artikeln är gjord av, dess **Form** (plåt, plåtdetalj, stång, rör eller balk) med måtten i millimeter, och **Vikt per meter (kg/m)**. gawd räknar fram artikelns teoretiska och verkliga vikt ur dem, se [Material och form på artikeln](#material-och-form-pa-artikeln).
- **Vikt & mått** — **Vikt (kg)** per grundenhet och måtten **Längd**, **Bredd** och **Höjd** i millimeter (nettovikt och yttermått, för volym och transport). På en tillverkad artikel kan vikten räknas ut ur de ingående delarna, se [Räkna ut vikten ur strukturen](#rakna-ut-vikten-ur-strukturen).
- **Förpackning** — **Antal per kolli** (i artikelns grundenhet, t.ex. 48 st per pall) och **Kollityp** som väljs ur kollityp-registret under [Grunddata](/hjalp/grunddata) (t.ex. EUR-pall). Används för kolliförslaget vid transportbokning (se **Frakt** nedan).
- **Frakt** — styr hur artikeln blir kollin på en [försändelse](/hjalp/forsaljning#frakt) (se nedan).
- **Kalkyl** — standardkostnad.
- **Alternativa enheter** — extra enheter med omräkningsfaktor (se [Enheter](#enheter)).

**Vikt per meter (kg/m)** är katalogens vikt per meter. Den är den enda vikten för balk och standardprofiler (HEA, IPE, UPE, L-profil …), och för andra former gäller den i stället för den teoretiska vikt gawd räknar ur formen.

#### Spara på fliken Allmänt

- Identitet, Enheter, Material och form, Vikt & mått, Förpackning och Frakt sparas tillsammans med knappen **Spara**.
- Kalkyl och Alternativa enheter är egna block med egna knappar. En linje skiljer blocken åt, och varje knapp sparar blocket ovanför sig.
- **Spara** skickar bara de fält du har ändrat, så ett värde som ändrats på annat håll under tiden skrivs inte tillbaka.
- Osparade ändringar visas med *Osparade ändringar* vid knappen och finns kvar om du byter flik till Lager och tillbaka. Lämnar du kortet — även via artikelväljaren i huvudet — frågar gawd först.
- Byter du **Grundenhet** utan att spara räknas alternativa enheter fortfarande mot den sparade grundenheten. Spara först.

#### Streckkod (EAN)

Streckkoden är tillverkarens kod på förpackningen (EAN/GTIN, 8, 12, 13 eller 14 siffror med rätt kontrollsiffra). Den gör att varan hittas när den skannas, se [Skanna](/hjalp/lager#skanna).

- Samma kod kan bara finnas på en artikel.
- En kod jämförs som GTIN: en UPC-A-kod med 12 siffror och samma kod som EAN-13 med en inledande nolla (och som GTIN-14 med nollor framför) är samma kod. Vid skanning hittas artikeln i vilken form koden än läses, och en annan artikel kan inte få samma kod i en annan form.
- Koden sparas som du skriver den.
- Fältet kan också fyllas i med artikelimportens kolumn **EAN**.

> **Exempel:** Kartongen med tätningslisten 1031 har UPC-A-koden 012345678905, och på artikeln står den som EAN-13: 0012345678905. Skannern läser de 12 siffrorna, och gawd hittar ändå 1031. Försöker någon ge en annan artikel koden 012345678905 nekas det.

#### Räkna ut vikten ur strukturen

En tillverkad artikel har knappen **Räkna ut ur strukturen…** bredvid **Vikt (kg)**. Den summerar vikten på delarna i artikelns [Beredning](#beredning):

1. Klicka på **Räkna ut ur strukturen…**. gawd visar en lista över de ingående delarna med antal och vikt.
2. Bocka ur det som inte ska räknas med, till exempel råmaterial som delvis blir spill. **Vikt per** grundenhet längst ned räknas om direkt.
3. Klicka på **Använd som vikt**. Summan hamnar i fältet **Vikt (kg)**.
4. Spara med **Spara**.

**Vikt (kg)** är fortfarande ett vanligt fält. Du kan ändra siffran för hand före eller efter att du har sparat, och gawd ändrar den aldrig av sig själv. Ändras strukturen eller en dels vikt räknar du ut vikten på nytt.

Delens vikt hämtas från det första av följande som finns:

| Vikten tas från | När |
|---|---|
| Antalet | raden eller delens grundenhet är i kg, g eller ton — antalet är då redan vikten |
| Delens **Vikt (kg)** | fältet är ifyllt och större än 0 |
| [Material och form](#material-och-form-pa-artikeln) | delen har en form som ger en verklig vikt. Raden visar *ur material och form* |
| Delens egen struktur | delen är själv tillverkad. Raden visar *ur sin struktur*, och dess delar visas indragna under den så att du kan bocka ur dem var för sig |

- En del som ingen av källorna ger en vikt är märkt **Saknar vikt**. En varning överst räknar upp de delarna, som inte är med i summan. Fyll i deras **Vikt (kg)**, bocka ur dem, eller använd summan ändå och justera den för hand.
- Bockar du ur en del följer dess egna delar med. Bockar du ur allt i en del som inte har en egen vikt varnar gawd för den i stället.
- Kryssrutan i rubrikraden bockar i eller ur alla delar.
- Rader märkta **Kalkyl** och tjänster är inte med i listan, eftersom de inte finns i den färdiga produkten.

> **Exempel:** Arbetsbordet 3002 består av en bänkskiva, ett underrede, ett hyllplan och 12 skruvar. Bänkskivan har ingen egen vikt, så den räknas ur sin struktur: en halv plåt 1002 à 23,7 kg, alltså 11,85 kg. Underredet väger 15,77 kg och skruvarna 0,072 kg. Hyllplanets plåt 1001 saknar vikt, så gawd visar 27,692 kg och varnar för 1001. Plåtens vikt räknas med spill. Därför fyller du i den färdiga bänkskivans vikt, 10,9 kg, på dess artikelkort och räknar ut bordet på nytt.

#### Frakt

Fraktsättet härleds och visas som text överst i sektionen:

| Fraktsätt | När |
|---|---|
| **Förpackning** | både kollityp och **Antal per kolli** är ifyllda |
| **Egna mått** | annars, när artikelns mått finns |
| **Inget fraktsätt** | annars — vikten hamnar då på en rad av typen Övrigt |

Fälten är **Kolliart (egna mått)** (Paket eller Pall), **Pallplatser**, **Flakmeter** och **Stapelbar**. **Pallplatser** ger **Flakmeter** = pallplatser × 0,4 när Flakmeter är tomt.

> **Exempel:** Stativet 2008 saknar kollityp men har längd, bredd och höjd ifyllda, så fraktsättet blir **Egna mått**. Du väljer **Kolliart (egna mått)** Pall och **Pallplatser** 2 och lämnar **Flakmeter** tomt. Då räknas flakmetern som 2 × 0,4 = 0,8.

#### Momssats och lagerplats

**Momssats** (25/12/6/0 %) är artikelns momssats vid försäljning — fakturarader ärver den som förval. Den kan inte ändras på artikeln utan följer **Varugrupp**: gruppens momssats, eller 25 % för en artikel utan varugrupp. Se [Varugrupper](#varugrupper).

Artikelns lagerplatser ställs in på fliken [Lager](#lager), under **Lagerplatser**. Vid **Ny artikel** heter fältet **Huvudplats**. Väljs ingen plats sätts reservplatsen **`***`** automatiskt, och den räknas som ingen huvudplats (se [Lager](/hjalp/lager)).

#### Texter på dokumenten

**Ytbehandling** och **Färg** skrivs ut som en rad under artikelnamnet ("Ytbehandling: … · Färg: …", bara ifyllda fält tas med):

- på förfrågan och inköpsorder, bara på lego-rader
- på offert och orderbekräftelse, alla rader.

De skrivs aldrig ut på fakturan.

> **Exempel:** Stativet 2008 har **Ytbehandling** *Pulverlackerad* och **Färg** *Svart*. På offerten och orderbekräftelsen står "Ytbehandling: Pulverlackerad · Färg: Svart" under namnet. Fakturan visar bara namnet.

**Benämning (engelska)** och **Extra benämning (engelska)** ligger direkt under sina svenska motsvarigheter på fliken **Allmänt**. De används på dokument som skrivs på engelska, när kundens eller leverantörens **Språk** är **Engelska** (se [Dokument på engelska](/hjalp/forsaljning#dokument-pa-engelska)).

- Är fältet tomt skrivs den svenska texten även på engelska dokument.
- Svenska dokument visar aldrig de engelska fälten.
- Fälten finns inte i dialogen **Ny artikel**, men kan fyllas i via artikelimportens kolumner (se [Importera artiklar](#importera-artiklar)) och kopieras med **Kopiera från**.

> **Exempel:** Diskbänken 3004 har **Benämning (engelska)** *Sink unit 1200*. En kund med **Språk** **Engelska** får *Sink unit 1200* på sin offert, och svenska kunder ser som vanligt den svenska benämningen.

**Extra benämning** är en flerradig fritext (radbrytningar behålls). Den skrivs ut under artikelnamnet, direkt efter raden med ytbehandling och färg, på de dokument som är valda under **System → Inställningar**, avsnittet **Extra benämning på dokument** (se [Inställningar](/hjalp/system#installningar)): Förfrågan, Inköpsorder, Offert, Orderbekräftelse, Plocklista, Följesedel, Faktura och Tillverkningsorder.

- Inget dokument är valt från början.
- Texten läses från artikeln när dokumentet skrivs ut, så en ändring slår igenom på nästa utskrift. En utfärdad faktura behåller dock den text den hade när den utfärdades.
- Fältet finns bara på artikelkortet, inte i dialogen **Ny artikel**, men **Kopiera från** med **Information** kopierar det till den nya artikeln.

#### Prishistorik

**Historik** under **Försäljningspris (kr)** på fliken [Försäljning](#fliken-forsaljning) och bredvid **Spara standardkostnad** visar hur priset har ändrats: en rad per ändring med **Från och med** (datum och tid) och värdet, nyast först.

- Alla ändringar kommer med, oavsett om de gjordes på kortet, med **Sätt standardpris**/**Sätt försäljningspris** från en kalkyl, med massändring eller med import.
- Ett rensat försäljningspris visas som **inget pris**.
- Historiken för försäljningspriset börjar när funktionen infördes. Standardkostnadens har förts sedan lagervärderingen per datum infördes. Tidigare värden är okända.

> **Exempel:** Du höjer försäljningspriset på diskbänken 3004 från 12 400 kr till 12 900 kr. Överst i **Historik** står nu en rad med dagens datum och tid och 12 900 kr. Höjs priset igen hamnar den nya raden överst.

#### Enheter

En artikel har alltid en **grundenhet** — allt lagersaldo och alla lagrade antal räknas i den. Utöver grundenheten kan artikeln ha **alternativa enheter** med omräkningsfaktor, i sektionen **Alternativa enheter** längst ner på fliken:

1. Välj enhet under **Lägg till enhet** (grundenheten och redan tillagda enheter kan inte väljas igen).
2. Ange faktorn i fältet **1 {grundenhet} =** — t.ex. väger en st-artikel 5 kg per styck anges `5` på kg-raden. Den omvända riktningen visas direkt som hjälptext (`1 kg = 0,2 st`).
3. Klicka **Lägg till**. Faktorn kan ändras i efterhand (**Spara** visas när den ändrats) och raden tas bort med **Ta bort**.

Fälten **Inköpsenhet** (på fliken Allmänt) och **Försäljningsenhet** (på fliken [Försäljning](#fliken-forsaljning)) väljer vilken enhet som förifylls på inköps- respektive kundorderrader för artikeln — grundenheten eller en av de alternativa enheterna. Enheten går alltid att byta per orderrad, med automatisk omräkning av antal och à-pris (se [Inköp](/hjalp/inkop) och [Försäljning](/hjalp/forsaljning)).

> **Exempel:** Plåten 1012 lagerförs i st, men leverantören säljer den per kg. Du lägger till kg med `24` i fältet **1 st =** och väljer kg som **Inköpsenhet**. En inköpsorderrad på 240 kg blir 10 st i lager när den tas emot.

Regler:

- **Grundenheten är låst** så länge artikeln har alternativa enheter — faktorernas betydelse skulle annars ändras i tysthet. Ta bort de alternativa enheterna först om grundenheten måste bytas.
- En alternativ enhet som är vald som inköps- eller försäljningsenhet kan inte tas bort förrän valet ändrats.
- Befintliga orderrader påverkas inte av senare faktorändringar — radens faktor låses när raden skrivs.

### Fliken Försäljning

Fliken **Försäljning** samlar allt som styr hur artikeln prissätts vid försäljning. Den finns på alla artikeltyper, står före **Lager** och har fyra avsnitt.

- Fliken hämtar sina uppgifter när du öppnar den och laddas om efter varje sparning.
- Den finns kvar (med eventuella osparade ändringar) när du byter flik. Lämnar du kortet med osparade ändringar frågar gawd först.

**Försäljning** har två fält:

- **Försäljningsenhet** — enheten som förifylls på offert- och kundorderrader: grundenheten eller en alternativ enhet, se [Enheter](#enheter).
- **Försäljningspris (kr)** — artikelns grundpris vid försäljning (kr per grundenhet).

Grundpriset är sista steget i priskedjan: kundens egen prisregel → kundens gruppregel → kundens prislista → grundpriset. Det förifyller à-priset på offert-/kundorderrader när inget mer specifikt pris finns — se [Kundpriser](/hjalp/forsaljning#kundpriser) i Försäljning.

- **Historik** under priset visar hur det har ändrats.
- **Spara** skickar bara de fält du har ändrat, så ett pris som satts från Kalkyl med **Sätt försäljningspris** skrivs inte tillbaka med ett gammalt värde. Efter en sådan ändring visar fältet det nya priset så länge du inte själv har ändrat det.
- Fälten och **Spara** kräver behörigheten **Artiklar**.

> **Exempel:** Diskbänken 3004 har **Försäljningspris (kr)** 12 400. Kunden Storkök Norr har ett eget pris på 11 900 kr och får det förifyllt på sin order. En kund utan eget pris, gruppregel och prislista får 12 400 kr.

**Kundpriser** — en rad per kund som har egna priser eller ett eget artikelnummer för artikeln. Kolumnerna är **Kund** (länk till kundkortet när du får öppna det), **Kundens art.nr**, **Från antal**, **Pris**, **Rabatt %** och **Ställpris**. Har kunden staffel står varje steg på en egen rad i cellerna. Priser i annan valuta än SEK får valutan efter beloppet.

**+ Ny kund** och **Ändra** öppnar dialogen **Kundpris**:

- **Kund** — den sökbara väljaren (bara vid ny kund). Väljer du en kund som redan finns i listan laddas dess värden, så du ändrar dem i stället för att skapa dubbletter.
- **Kundens artikelnummer** — valfritt, det kunden själv kallar artikeln.
- Staffeltabellen **Från antal | Pris | Rabatt % | Ställpris** med **+ Lägg till staffelsteg** och **✕** per rad. Varje rad ska ha antingen **Pris** eller **Rabatt %** (inte båda), och **Från antal** får inte upprepas.

- Priserna gäller per grundenhet i kundens valuta och bara på order i kundens valuta.
- **Spara** ersätter allt som kunden har för artikeln.
- **Ta bort** tar bort kundens alla priser och kundens artikelnummer för artikeln, efter en bekräftelse.
- Ändringarna syns direkt på kundkortets flikar **Priser** och **Kundens artikelnummer** — det är samma uppgifter.
- Knapparna kräver behörigheten **Försäljning**.

> **Exempel:** Storkök Norr kallar diskbänken 3004 för *SN-DB1200*. I dialogen **Kundpris** skriver du det i **Kundens artikelnummer** och lägger två staffelsteg: **Från antal** 1 med **Pris** 11 900 och **Från antal** 10 med **Rabatt %** 5. Ett steg har antingen pris eller rabatt, aldrig båda.

**Prislistor** — en rad per prislista som innehåller artikeln: **Prislista** (kod och namn), **Valuta**, **Från antal** och **Pris** (staffeln i cellerna). Avsnittet visas bara när det finns prislistor.

- Administratörer kan **Ändra** och **Ta bort** raden.
- De kan också lägga till artikeln i en lista med **+ Lägg till i prislista**, som visas när det finns listor som saknar artikeln.
- Dialogen **Prislistepris** har **Prislista** (låst vid **Ändra**) och staffeltabellen **Från antal | Pris**.

**Kundregler för varugruppen {kod} {namn}** — bara visning: de kunder som har en prisregel på artikelns varugrupp, med samma kolumner som Kundpriser (utan artikelnummer).

- Har kunden även egna artikelpriser står notisen *Kunden har egna artikelpriser, de går före gruppregeln från sina antal.*
- Gruppreglerna ändras på kundkortets flik **Priser**.
- Avsnittet visas inte när artikeln saknar varugrupp eller ingen kund har en regel på den.

### Konfigurator

Fliken **Konfigurator** (för tillverkade artiklar, bredvid Allmänt) gör artikeln till en **mall** som kunden kan konfigurera. Du sätter upp valgrupper, regler och priser, och kan direkt prova hur det beter sig. Behörigheten att ändra är samma som för resten av artikelkortet.

Har artikeln ingen mall visas en förklaring och knappen **Gör konfigurerbar**. Du väljer ett **Läge**:

| Läge | Vad som händer | Krav |
|---|---|---|
| **Variantartiklar** | Varje kombination av val blir en egen, lagerförd artikel (se [Varianter](#varianter)). | En tillverkad artikel (*Variantartiklar kräver en tillverkad artikel*) som inte är fantom. |
| **Beställningsvara** | Artikeln ligger kvar som den är och säljs med valen på orderraden. | En tillverkad artikel. |

> **Exempel:** Papperskorgen 63000 finns med olika lock, färger och bredder som ni håller i lager. Med **Variantartiklar** blir varje kombination en egen artikel med eget saldo, till exempel 63000-B-RD-1200. Specialbänken 3006 byggs däremot alltid efter kundens mått, och då passar **Beställningsvara**: bänken säljs med kundens val på orderraden.

**Beställningsvara** i detalj:

- Säljaren konfigurerar artikeln i dialogen **Konfigurera** på offert/kundorder. Raden får valen, etiketterna och prisuppdelningen sparade.
- Samma mall kan ligga flera gånger på en order med olika val (se [Försäljning](/hjalp/forsaljning#kundorder)).
- Raden kan tillverkas: **Skapa TO** på kundorderraden, **+ Ny tillverkningsorder** (med **Konfigurera**) och sektionen [**Konfigurerade kundorderrader**](/hjalp/tillverkning#konfigurerade-kundorderrader) i Tillverkningsförslag tar valen med sig. Tillverkningsordern visar **Lagervärde vid inleverans** ur förkalkylen — se [Tillverkningsorder för beställningsvara](/hjalp/tillverkning#tillverkningsorder-for-bestallningsvara).
- Inköp av mallen förblir spärrat: den visas inte i artikelväljaren på inköpsorder och förfrågan.
- Läget kräver en tillverkad artikel. Fliken Konfigurator finns därför bara på tillverkade artiklar.

Om mallen:

- En fantomartikel kan aldrig vara mall, och ett typbyte på en mallartikel som skulle bryta läget vägras.
- Läget ändras med **Ändra**.
- Mallen tas bort med **Ta bort konfigurator**. Valgrupper och regler försvinner, och artikeln blir en vanlig artikel.
- **Grundpris** är artikelns försäljningspris i avsnittet Försäljning på fliken [Försäljning](#fliken-forsaljning). Saknas det visas varningen *Grundpris saknas — ange försäljningspris på artikeln*.

Kryssrutan **Visa i API** (hjälptext: *Mallen syns för externa system via API:t (System → Integrationer)*) publicerar mallen för externa system. Den sparas direkt, och mallens rad **Läge** får då etiketten **API**. Bara publicerade mallar på aktiva artiklar syns för API-klienter; se [Konfigurator-API](/hjalp/system#konfigurator-api).

I **Testa konfiguration** och dialogen **Konfigurera** får en grupp du inte rört sitt förval. **— Välj —** (eller ett tömt måttfält) tömmer gruppen så att förvalet inte används — också när du öppnar en sparad rad med **Ändra konfiguration**.

#### Valgrupper

Under **Valgrupper** lägger du till grupper med **Lägg till valgrupp** och väljer först **Sort**:

- **Listval** — kunden väljer ett av flera alternativ. Fält: **Kod**, **Namn** och **Obligatorisk**. Spara gruppen och lägg sedan till **Alternativ** i samma dialog med **Kod**, **Namn** och **Tillägg** (pristillägg), och markera **Aktiv** och **Förval**. Ett inaktivt alternativ kan inte längre väljas men finns kvar i mallen och i reglerna.
- **Ja/nej** — en kryssruta. Fält: **Kod**, **Namn** och **Pristillägg** som läggs på när rutan är ikryssad.
- **Mått/tal** — ett tal inom ett intervall. Fält: **Kod**, **Namn**, **Obligatorisk**, **Enhet**, **Min**, **Max**, **Steg** (lämna tomt för fri inmatning), **Förval**, **Pris per enhet** och **Räknas över**. Högst fyra decimaler.

För **Mått/tal** måste förvalet ligga inom intervallet och, med **Steg**, exakt på ett steg räknat från **Min**. Annars vägrar dialogen med *Förvalet ska ligga på ett steg räknat från min*.

> **Exempel:** Måttgruppen BREDD har **Enhet** mm, **Min** 800, **Max** 2400 och **Steg** 200. Förvalet 1200 går bra, eftersom det är två steg från 800. Förvalet 1100 vägras med *Förvalet ska ligga på ett steg räknat från min*.

Om koderna och ordningen:

- **Kod** består av stora bokstäver A–Z och siffror 0–9, högst 20 tecken, och är unik per mall (alternativkoden unik per grupp).
- Ordningen ändras med **Upp** och **Ned**.
- En grupp eller ett alternativ som en regel använder kan inte tas bort förrän regeln har ändrats eller tagits bort.

#### Regler

Under **Regler** styr du vilka kombinationer som går. **Lägg till regel** öppnar en byggdialog med:

- **Villkor** — rader med **Grupp**, **Operator** och **Värde**, fler rader med **+ Villkor**. Alla villkor måste gälla samtidigt. Utan villkor gäller regeln alltid.
- en **Effekt**
- ett **Mål**
- ett obligatoriskt **Meddelande** som visas för användaren.

Operatorerna beror på gruppens sort. Flera alternativ i ett villkor betyder "något av dem".

| Sort | Operatorer |
|---|---|
| Listval | *är* och *är inte* |
| Ja/nej | *är vald* och *är inte vald* |
| Mått | =, ≠, <, ≤, > och ≥ |

Varje regel visas som en läsbar rad med meddelandet efter tankstrecket. **Aktiv** stänger av en regel utan att ta bort den, och **Upp**/**Ned**, **Ändra** och **Ta bort** finns per rad.

Tre effekter:

- **Utesluter** — tar bort alternativ ur en listvalsgrupp. Exempel: *Om Ytbehandling är Elpolerad → utesluter Lock: C*. Ett uteslutet alternativ går inte att välja i **Testa konfiguration**, och har du själv valt ett uteslutet alternativ får gruppen regelns meddelande som fel.
- **Kräver** — ett målvillkor måste vara uppfyllt när villkoren gäller, annars får målgruppen meddelandet som fel. Exempel: *Om Hjul är vald → kräver Underrede är vald*. Utan villkor blir det *Alltid → kräver Underrede är vald*.
- **Begränsar** — snävar in intervallet (**Min** och/eller **Max**) för en måttgrupp. Exempel: *Om Ytbehandling är Elpolerad → begränsar Bredd till högst 2400 mm* och *Om Hjul är vald → begränsar Bredd till 900–2400 mm*. Blir intervallet tomt får gruppen meddelandet som fel.

Regler ändrar aldrig kundens val. De stänger alternativ, snävar in gränser och ger fel.

- Ett förval som reglerna utesluter töms i stället för att ge fel (gruppen blir tom). Är gruppen obligatorisk kräver konfigurationen då ett nytt val.
- Ett förval som finns kvar efter regelns första genomgång ger regelns fel.
- **Målgruppen kan inte stå i regelns egna villkor** — sådana grupper är avstängda i målets gruppval.
- För ett mått med **Steg** måste värdet ligga exakt på ett steg från **Min**.

> **Exempel:** Gruppen Lock är obligatorisk och har förvalet C. Kunden väljer Ytbehandling Elpolerad, och regeln *Om Ytbehandling är Elpolerad → utesluter Lock: C* gäller. Lock C töms i stället för att ge fel, och konfigurationen ber om ett nytt lock. Väljer kunden själv lock C får gruppen regelns meddelande som fel.

#### Pris

Priset är **grundpriset** (artikelns försäljningspris) plus **tilläggen**:

- ett valt listvalsalternativs **Tillägg**
- en ikryssad ja/nej-grupps **Pristillägg**
- för ett mått: **Pris per enhet** gånger det som överstiger **Räknas över** (aldrig negativt).

Tillägg på 0 visas inte. Saknas grundpris blir priset tomt, aldrig 0. Anger du en **Kund** gäller kundens prislista eller kundpris i stället för grundpriset, och kundens rabatt gäller på hela summan (grundpris plus tillägg).

> **Exempel:** Papperskorgen 63000 har grundpriset 2 000 kr. Lock B har **Tillägg** 150 kr, och BREDD har **Pris per enhet** 2 kr och **Räknas över** 1000. Med lock B och bredd 1200 blir priset 2 000 + 150 + 200 × 2 = 2 550 kr. En kund med 10 % rabatt betalar 2 295 kr.

#### Struktur och rutt per val

Under **Struktur per val** och **Rutt per val** lägger du till komponenter och operationer som bara gäller för vissa val. Mallens vanliga struktur och rutt (fliken Beredning) ändras aldrig härifrån.

**Lägg till strukturrad:**

- **Villkor** — utan villkor gäller raden alltid.
- **Komponent** — **Artikel** eller **Från val**. Med **Från val** är komponenten den artikel som valt alternativ pekar på. På alternativen i en valgrupp kan du välja en **Artikel**; den används av strukturrader med **Från val**.
- **Antal** — **Fast** eller **Formel**.
- valfri **Operation** och en **Anteckning**.

Raderna kan flyttas med **Upp** och **Ned**; ordningen styr hur strukturen visas.

**Lägg till operation:** ange **Nr**, **Villkor**, **Resurs**, **Beskrivning** samt **Ställtid** och **Stycktid** som **Fast** eller **Formel**. Väljer du en legoresurs anger du även **Ställpris (kr)** och **Styckpris (kr/st)**.

> **Exempel:** I gruppen Lock pekar alternativet B på lockartikeln för lock B. En strukturrad med **Komponent** **Från val** för gruppen Lock och **Antal** 1 ger då lock B när kunden väljer B. En annan rad med **Villkor** *Hjul är vald* och en hjulsats som **Artikel** kommer bara med när kunden har valt hjul.

Regler för koder och kopplingar:

- En kod som en formel använder kan inte bytas, och en grupp eller ett alternativ som en strukturrad, operation eller formel använder kan inte tas bort.
- En villkorad operation som en strukturrad är kopplad till (fältet **Operation**) följer med när operationens villkor gäller. Gäller de inte, ingår operationen inte och materialet dras vid slutrapporteringen som okopplat material.
- En strukturrad kan inte kopplas till en **Kalkyl**-operation i mallens rutt — de finns inte i fältet **Operation** ("Operationen är en kalkyloperation och kan inte dra material"). Märks operationen **Kalkyl** efter att raden kopplats, visas kopplingen med tillägget *(kalkyl)* tills du byter den. Materialet dras då vid slutrapporteringen som okopplat material, och **Testa konfiguration** och förhandsgranskningen under **Skapa varianter** visar en varning.
- Mallens egen kalkyl på fliken **Kalkyl** gäller bara de delar som alltid ingår (mallens vanliga struktur och rutt). Villkorade operationer som är legoresurser prissätts från sitt eget **Ställpris (kr)** och **Styckpris (kr/st)**. Den fullständiga kalkylen för ett visst val ser du under **Testa konfiguration**.

**Varning för saknad strukturrad.** Strukturrader vars villkor bara skiljer sig i alternativet för en valgrupp hör ihop, till exempel ett lackerat lock per färg (*Typ av lock är Lock* och *Färg är Svart*, *Färg är Silver* …). Har minst två sådana rader något aktivt alternativ i gruppen som ingen av dem täcker, visas en varning ovanför **Struktur per val**, till exempel *Färg: alternativet Blå saknar strukturrad om Typ av lock är Lock — strukturrad 1, 2 och 3 täcker de övriga alternativen*.

- Det händer typiskt när ett nytt alternativ läggs till i gruppen men dess delar glöms bort.
- Varningen visas också under **Testa konfiguration** och i förhandsgranskningen under **Skapa varianter** när det valda alternativet saknar sin rad.
- Det är bara en varning — varianten skapas ändå, utan den delen.
- En ensam villkorad rad (till exempel en dekal bara för svart) ger ingen varning, och regler som gör en kombination omöjlig tas inte med i bedömningen.

#### Formler

En formel kan ge **Antal** på en strukturrad samt **Ställtid** och **Stycktid** på en operation. Den använder valgruppernas koder, till exempel `BREDD`:

- ett mått ger sitt tal
- en ja/nej-grupp ger 1 (valt) eller 0
- ett listval får bara jämföras med en citerad alternativkod, som `FARG = "EP"`.

Skiftläge spelar ingen roll i koderna.

| Syntax | Betydelse |
|---|---|
| `1,5` eller `1.5` | tal med decimalkomma eller decimalpunkt |
| `+ - * /` och parenteser | räknesätt; `*` och `/` binder hårdare än `+` och `-` |
| `min(a; b; …)`, `max(a; b; …)` | minsta respektive största av minst två värden |
| `avrunda(x)` | närmaste heltal |
| `avrunda(x; n)` | `x` avrundat till `n` decimaler (0–4) |
| `avrunda_upp(x; steg)` | uppåt till närmaste multipel av steget |
| `avrunda_ned(x; steg)` | nedåt till närmaste multipel av steget |
| `om(jämförelse; a; b)` | `a` om jämförelsen gäller, annars `b` |

`avrunda` avrundar en halva bort från noll (`avrunda(-2,5)` ger −3), och `avrunda_upp`/`avrunda_ned` behandlar negativa tal symmetriskt: uppåt är alltid mot det större talet (`avrunda_upp(-1,3; 0,25)` ger −1,25 och `avrunda_ned(-1,3; 0,25)` ger −1,5).

- Argument skiljs med semikolon, så att decimalkomma alltid är entydigt.
- Jämförelserna `=`, `<>`, `<`, `<=`, `>` och `>=` får bara stå som första argument i `om`.
- En formel får vara högst 500 tecken och högst 32 nivåer djup.
- Resultatet avrundas till 4 decimaler.

Exempel:

- `BREDD * DJUP / 1000000` — yta i kvadratmeter när måtten är i millimeter
- `avrunda_upp(BREDD / 600; 1)` — antal lister med en lista per påbörjade 600 mm
- `om(FARG = "EP"; 12; 8)` — 12 om färgen är EP, annars 8
- `max(BREDD; 800)` — aldrig mindre än 800

> **Exempel:** Kunden väljer bredden 1300 mm. Formeln `avrunda_upp(BREDD / 600; 1)` räknar 1300 / 600 = 2,1667 och avrundar uppåt till 3, så strukturraden får 3 lister. Med bredden 1200 blir det exakt 2.

De vanligaste felen, som visas under formelfältet med position:

- *Okänd kod* — koden finns inte som valgrupp i mallen.
- En valgruppskod som bara består av siffror kan inte användas i en formel — byt kod på valgruppen.
- Tal skrivs utan exponent: `1E308` läses som en (okänd) kod.
- Ett listval används i räkning, eller ett mått jämförs med en citerad kod. Ett listval jämförs bara med `=` eller `<>`.
- Fel antal argument, eller en jämförelse utanför `om`.
- Decimalerna i `avrunda` är inte ett heltal 0–4, eller steget i `avrunda_upp`/`avrunda_ned` är inte större än 0.
- Division med noll, eller ett mått som saknar värde (*BREDD saknar värde*) när konfigurationen provas.
- Ett **Antal** som blir 0 eller negativt, eller en negativ tid. Vill du att raden inte ska vara med, uttryck det med ett **Villkor**, inte med formeln.

#### Testa konfiguration

Längst ned på fliken bygger **Testa konfiguration** ett formulär av grupperna:

- listval är en rullista med **— Välj —** (alternativ som en regel stänger visas som *(ej valbart)*)
- ja/nej är en kryssruta
- mått är ett talfält där intervallet visas som hjälptext (komma eller punkt går bra).

Varje ändring utvärderas direkt. Ett halvskrivet tal som *12,* utvärderas först när det är komplett, och tills dess står föregående resultat kvar.

Du ser:

- **Giltig** eller **Ogiltig**, och felen under respektive grupp
- prisuppdelningen — **Grundpris**, ett tillägg per rad och **Totalt**, och har kunden rabatt dessutom **Rabatt** med procent och belopp samt **Att betala**
- varningar
- för en giltig konfiguration en **Nyckel** som identifierar just den kombinationen.

Fältet **Kund (valfritt)** visar kundens pris.

Under priset finns fältet **Antal** (standard 1, komma eller punkt) och knappen **Visa struktur och kalkyl**, som är aktiv först när konfigurationen är **Giltig**. Knappen härleder strukturen för just det valet och antalet och visar:

- **Material** med artikelnummer, benämning, antal med enhet och operation. Rader som kommer från listan **Struktur per val** märks **Villkorad**.
- **Operationer** med nr, resurs, beskrivning, ställtid och stycktid. En operation som bara räknas i kalkylen märks **Bara kalkyl**, och legoresurser visar sitt ställpris och styckpris.
- Fel och varningar från härledningen. Går strukturen inte att härleda står det *Konfigurationen är inte giltig*.
- **Förkalkyl** för antalet: material, operationer (lön och lego), påslag (MO och LO), **Tillverkningskostnad** totalt, **Tillverkningskostnad per st**, **TO-påslag** och **Materialpåslag** — de två sista ligger utanför tillverkningskostnaden och läggs på försäljningspriset, se [System & inställningar](/hjalp/system#kalkyler).

Ändrar du valet, kunden eller antalet efter visningen märks resultatet *Struktur och kalkyl gäller ett tidigare val — klicka Visa struktur och kalkyl igen*.

I läget **Variantartiklar** finns dessutom knappen **Skapa variant** bredvid **Visa struktur och kalkyl**, se [Skapa variant](#skapa-variant).

> I läget Beställningsvara läggs mallen på offert och kundorder med valen på raden — se [Försäljning](/hjalp/forsaljning#kundorder).

#### Varianter

I läget **Variantartiklar** visar avsnittet **Varianter** (ovanför Testa konfiguration) mallens lagerförda varianter: **Artikelnummer** (länk till variantens artikelkort), **Benämning**, **Försäljningspris**, **Standardpris**, **Saldo** och **Aktiv**. Finns inga står det *Inga varianter ännu*. Varianterna skapas med **Skapa varianter** eller **Skapa variant**.

Varje variant är en egen tillverkad artikel som du kan lägga på order, planera och tillverka som vilken annan artikel som helst.

- Väljer du mallen på en offert, kundorder eller ny tillverkningsorder öppnas **Konfigurera**, och raden får varianten.
- På inköpsorder och förfrågan är mallen dold — välj varianten direkt.

En ny variant får sitt nummer, sin benämning och sina priser så här:

- **Artikelnummer** blir mallens nummer följt av en del per valgrupp, åtskilda med `-`: alternativets kod för listval, gruppens kod för ett valt ja/nej och måttet med decimalkomma för mått (till exempel `63000-B-RD-1200`). Högst 50 tecken.
- **Benämning** blir mallens namn följt av en del per val, åtskilda med komma (till exempel *Papperskorg 50 l, Lock B, Röd, Bredd 1200 mm*). Högst 255 tecken.
- **Försäljningspris** är konfiguratorns pris för valet före eventuellt kundpris. Saknar mallen grundpris lämnas priset tomt och en varning visas.
- **Standardpris** är förkalkylens tillverkningskostnad per styck vid **Kalkylantal**. Saknas kostnad lämnas det tomt, aldrig 0.

Varianten får mallens grunduppgifter (som när du kopierar Information från en artikel), den härledda strukturen och rutten för just valet, men **inte** ritningar eller filer, revisioner, leverantörskatalog eller kundpriser.

**Variantens pris.** När en variant prissätts på en offert eller order gäller kundens avtal på **mallen**:

1. Har kunden en egen prisregel eller en prislisterad för själva varianten vinner den som vanligt.
2. Annars räknas priset som kundens pris på mallen (kundens prisregel, kundgruppsregel, prislista eller mallens försäljningspris, plus kundrabatt) med variantens tillägg.
3. Går mallen inte längre att utvärdera med variantens val — till exempel efter en regeländring — eller saknar mallen grundpris, används variantens eget **Försäljningspris** enligt den vanliga [priskedjan](/hjalp/forsaljning#priskedjan).

Staffel på mallens pris följer radens antal.

> **Exempel:** Storkök Norr har ett kundpris på 1 800 kr på papperskorgen 63000, och varianten 63000-B-RD-1200 har tilläggen 150 kr för lock B och 400 kr för bredden. Kunden har inget eget pris på själva varianten, så orderraden får 1 800 + 150 + 400 = 2 350 kr.

**Fyller artikelns fält.** I dialogen för en valgrupp av typen Listval kan du välja *—*, *Färg* eller *Ytbehandling*. Då får varianten det valda alternativets namn i fältet Färg respektive Ytbehandling på artikelns Allmänt-flik. Varje fält kan kopplas till högst en grupp per mall; saknas koppling gäller mallens eget värde.

**Kodlåset.** När en grupps eller ett alternativs kod används av en variant går den inte att ändra, eftersom koden ingår i variantens artikelnummer (*Koden används av varianter och kan inte ändras*).

- Detsamma gäller koder som används av en konfigurerad orderrad på en beställningsvara. Raden finns kvar oavsett orderns status, så koden är låst så länge raden finns.
- En använd grupp kan inte tas bort, och ett använt alternativ kan inte tas bort men kan inaktiveras.
- En grupp som är tom på varianten eller raden (inget val, eller Nej på en ja/nej-grupp) räknas inte som använd. Den kan byta kod eller tas bort, och varianten och raden fungerar som förut.
- Priser, gränser, regler, struktur, namn och nya grupper kan du ändra fritt. Variantartiklarnas egna fält (även deras sparade Försäljningspris) påverkas inte, men priset på en ny orderrad följer mallens aktuella priser via variantens priskedja (se *Variantens pris*).
- En mall som har varianter kan varken byta läge eller tas bort.

> **Exempel:** Varianten 63000-B-RD-1200 finns, så koden RD i färggruppen går inte att byta till ROD — då skulle variantens artikelnummer inte längre stämma. Vill ni sluta sälja röd inaktiverar du alternativet i stället.

#### Skapa varianter

Knappen **Skapa varianter** (kräver behörighet att ändra artiklar) skapar flera varianter på en gång:

1. För varje valgrupp väljer du vilka värden som ska ingå:
   - Listval har en kryssruta per aktivt alternativ (alla ikryssade från början).
   - Ja/nej har **Med** och **Utan**.
   - Mått skrivs som tal med decimalkomma åtskilda med semikolon, till exempel *800; 1000; 1200*.
   - En grupp där inget är valt — inga ikryssade alternativ, varken **Med** eller **Utan**, eller ett tomt mått — utelämnas, och då gäller gruppens förval.
2. Ange **Kalkylantal** — antalet som standardpriset kalkyleras för. Förvalet är artikelns orderkvantitet, annars 1.
3. Klicka **Förhandsgranska**. Alla kombinationer visas med artikelnummer, benämning, **Försäljningspris**, **Standardpris** och **Status**, och en summering som *12 nya · 3 finns redan · 2 stoppas*. Statusen är en av:
   - *Ny*
   - *Finns redan* — länk till den befintliga varianten, som visas med sitt eget artikelnummer, sin benämning och sina priser
   - *Stoppas: …* — kombinationen är ogiltig enligt reglerna
   - *Numret finns redan* — artikelnumret används av en annan artikel
   - en text om att numret eller benämningen blir för lång.
4. Klicka **Skapa N varianter**. Knappen är inaktiv tills förhandsgranskningen visar minst en ny variant, och förhandsgranskningen måste göras om efter varje ändring. Resultatet ersätter tabellen och nya varianter märks *Skapad*. Alla nya varianter skapas i en och samma körning — går något fel skapas ingen.

Högst 200 kombinationer kan skapas åt gången; blir det fler får du ett felmeddelande och minskar urvalet. Kombinationer som redan finns skapas aldrig om.

> **Exempel:** Papperskorgen 63000 har tre lock (A, B, C), två färger och bredderna *800; 1000; 1200*. Det ger 3 × 2 × 3 = 18 kombinationer. Utesluter en regel lock C för en av färgerna får de 3 kombinationerna med lock C i den färgen *Stoppas: …*, och finns inga varianter sedan tidigare blir resten, 15 st, *Ny*.

#### Skapa variant

Under Testa konfiguration finns knappen **Skapa variant** när mallen är i läget Variantartiklar och du får ändra artiklar. Den går att klicka när konfigurationen är **Giltig**.

Den öppnar en liten dialog för just det valda urvalet (grupper du inte har valt något i får gruppens förval) med förhandsgranskningsraden och fältet **Kalkylantal**. Ändrar du antalet räknas raden om. Raden har en av tre statusar:

- *Ny* — klicka **Skapa**. Raden blir *Skapad* med länk till den nya artikeln, och knappen **Öppna …** tar dig dit.
- *Finns redan* — knappen **Öppna** följt av artikelnumret (till exempel **Öppna 63000-B-RD**) tar dig till den befintliga varianten.
- *Stoppas* — meddelandet säger varför, till exempel att numret redan finns på en annan artikel.

### Beredning

Beredningsvyn visar hela **strukturträdet** (BOM) under **Artikelträd** till vänster. Klicka på en nod för att göra den till aktiv artikel.

- **Artikeltypen** syns på stilen: *Tillverkad* står i fetstil, *Köpt* i vanlig stil och grått och *Tjänst* i grått och kursivt. Förklaringen står längst ner i trädet, och håller du muspekaren över en rad visas typen.
- Linjerna visar vilken artikel en komponent sitter under, och antalet per förälder står till höger (× 4).
- En fantom har märket **Fantom** och en kalkylrad märket **Kalkyl**. Långa benämningar bryts på flera rader i stället för att kapas.

> **Exempel:** I arbetsbordet 3002 står underredet *2002* och benpaketet *2100* i fetstil eftersom de tillverkas. Fyrkantröret *1010* och skruven *1021* står i grått eftersom de köps.

Till höger visas den aktiva artikelns uppgifter och två tabeller:

- **Överst** artikelnumret och namnet. Är en annan artikel än kortets egen aktiv är numret en länk till den artikelns kort. Under dem visas:
  - **Saldo**: det användbara saldot, utan spärrade lagerplatser. En fantom visar *Lagerhålls inte*.
  - **Ritning**: artikelns ritningar med sina aktiva revisioner.
  - **Förkalkyl**: datum och självkostnad per styck för den senast sparade förkalkylen, se [Kalkyl](#kalkyl).
- **Operationer**: rutten i sekvensordning, med knappen **+ Ny operation**. Sista raden summerar ställtid och tid per enhet, se [Operationsraderna](#operationsraderna).
- **Material**: strukturraderna i den ordning de lades in, med knapparna **Kopiera komponenterna** och **+ Lägg till komponent**. Kolumnen **Till op.** visar vilken operation som drar materialet. Står det "—" är raden inte kopplad till någon operation.
- **Ritningar och filer** sist, se [Ritningar i beredningen](#ritningar-i-beredningen).

Struktur och operationer kan också läsas in från fil i stället för att matas in för hand — se [Importera artikelstruktur](#importera-artikelstruktur) och [Importera operationer](#importera-operationer).

> **Exempel:** Diskbänken 3004 har operationerna 10 Laserskärning, 20 Kantpress och 30 Svets. I **Material** står plåten 1012 med *10 Laserskärning* under **Till op.**, eftersom den är kopplad dit. Diskhon 1020 har *30 Svets*, och skruvarna, som inte är kopplade till någon operation, har "—".

#### Operationsraderna

Tabellen **Operationer** har en rad per operation med kolumnerna:

- **Op**: sekvensnumret.
- **Resurs**: resursens kod. Håll muspekaren över koden för att se resursens namn.
- **Benämning**: operationens beskrivning, eller resursnamnet om beskrivning saknas, med eventuella märken **Lego**/**Kalkyl**. Under den, på egna rader i dämpad text, står en lego-operations leverantörs- och ritningsinfo, operationens ritningar och filer, alternativa resurser, en satt kommentar och en satt **Packinstruktion**. Kommentaren har en skrivarsymbol (🖨) framför när **Skriv ut på arbetskortet** är ikryssad, och packinstruktionen en 📦-symbol. Mycket lång text klipps efter två rader (öppna **Ändra** för att läsa hela).
- **Ställtid** och **Tid/enhet**: enheten står i cellen, t.ex. "12 min". Har operationen en **Cykeltid** visas den som en liten rad under värdet i **Tid/enhet**, t.ex. "Cykeltid 8 min", i samma enhet.

**Summeringsraden.** Sista raden summerar **Ställtid** och **Tid/enhet**, alltså den tid en tillverkningsorder på artikeln får.

- Lego-operationer räknas inte, eftersom de köps och visar priser i stället för tider.
- Kalkyloperationer räknas inte heller, eftersom de aldrig hamnar på en tillverkningsorder. Finns det en kalkyloperation heter raden **Summa utan Kalkyl**, annars **Summa**.
- Tid per enhet summeras i minuter. Visar alla summerade operationer sekunder summeras den i sekunder. Antal per timme (st/h) går inte att lägga ihop och räknas därför om till minuter.

> **Exempel:** Diskbänken 3004 har laserskärningen med ställtid 15 min och 4 min/st, kantpressen med 20 min och 120 st/h (0,5 min/st) och kalkyloperationen *Hantering* med 5 min/st. Sista raden heter **Summa utan Kalkyl** och visar 35 min ställtid och 4,5 min per enhet.

**+ Ny operation** öppnar dialogen **Ny operation**, och **Ändra** på en operationsrad öppnar **Ändra operation N** (N = sekvensnummer). Båda har samma fält:

- **Sekvensnr**
- **Resurs**
- **Beskrivning (valfritt)**
- **Ställtid (min)**
- **Tid/enhet** (med enhetsväxlaren **min/st** | **sek/st** | **st/h**)
- **Cykeltid (valfritt)**
- kryssrutan **Kalkyl**
- **Kommentar (valfritt)** med kryssrutan **Skriv ut på arbetskortet**
- **Packinstruktion (valfritt)**.

Dialogen sparas med **Lägg till operation** respektive **Spara ändringar**. Se [Beskrivning på operationen](#beskrivning-pa-operationen), [Kommentar på operationen](#kommentar-pa-operationen), [Packinstruktion på operationen](#packinstruktion-pa-operationen) och [Tidsenhet på operationen](#tidsenhet-pa-operationen).

Övriga åtgärder finns i radens meny **⋯**: **Lägg till komponent** (se [Komponentraderna](#komponentraderna)), **Skicka förfrågan** på en lego-operation (se [Lego-operationer](#lego-operationer)) och **Ta bort**. **Ta bort** tar bort operationen (bekräftas först).

- Är strukturrader kopplade till operationen säger bekräftelsen hur många. De blir okopplade, och deras material dras då när färdiga varor levereras in i stället för vid operationen.
- Öppna tillverkningsordrar behåller sina operationer, men de tappar operationens valda ritningar och filer.

#### Komponentraderna

Tabellen **Material** har en rad per strukturrad med kolumnerna:

- **Pos.**: ritningspositionen, "—" när den saknas.
- **Artikel**: artikelnumret, en länk till komponentens artikelkort.
- **Benämning**: namnet, med tillägget "· Fantom" för fantomartiklar.
- **Till op.**: operationen som drar materialet, t.ex. *10 Laserskärning*. Står det "—" dras materialet när färdiga varor levereras in, se [Koppla komponent till operation](#koppla-komponent-till-operation).
- **Antal**: antal och enhet.

Rader med kryssrutan **Kalkyl** får märket **Kalkyl** efter namnet (och även i trädet till vänster), se [Kalkylrader i strukturen](#kalkylrader-i-strukturen).

**Komponentens ritningar**: har komponenten ritningsnummer visas de under namnet med den aktiva revisionen, t.ex. *R-2001 rev C*. Finns en fil öppnar länken den.

**Lägga till en komponent.** Det finns två vägar till dialogen **Lägg till komponent**:

- **Lägg till komponent** i en operationsrads meny **⋯** öppnar den med den operationen förvald i fältet **Operation (valfritt)**. Kalkyloperationer saknar valet, eftersom vanligt material inte kan kopplas till dem.
- **+ Lägg till komponent** vid rubriken **Material** öppnar samma dialog utan förvald operation.

Dialogen har:

- artikelväljaren **Komponent** — kortets egen artikel kan inte väljas, och cirkulära strukturer stoppas
- **Antal** och **Enhet**
- **Operation (valfritt)** — **— ingen —** för okopplad
- **Pos. (valfritt)** (se nedan).

**+ Ny artikel** i komponentdialogen öppnar **Ny artikel i strukturen**, som skapar en ny artikel och kopplar in den i strukturen direkt.

Antalet kan anges i en av **komponentens** enheter — t.ex. stål i kg per tillverkad styck. Lagrat antal räknas alltid om till komponentens grundenhet, och raden visas i den valda enheten.

> **Exempel:** Plåten 1012 har grundenhet st och den alternativa enheten kg, med 1 st = 24 kg. I strukturen för diskbänken 3004 anger du 6 kg per bänk. Raden lagras som 0,25 st och visas som 6 kg.

**Samma artikel flera gånger.** Samma artikel kan läggas till flera gånger, t.ex. på två ritningspositioner eller till två operationer.

- Dialogen varnar när den valda artikeln redan finns i strukturen ("Artikeln finns redan i strukturen … — den läggs till som en ny rad.").
- I tabellen **Material** får sådana rader märket **Flera rader**, och en notis ovanför tabellen räknar upp dem.

**Ändra och ta bort.** **Ändra** på en komponentrad öppnar **Ändra komponent NNN**. Artikeln ligger fast, men **Antal**, **Enhet** och **Operation (valfritt)** kan ändras, och byts operationen visar **Till op.** den nya. **Ta bort** i radens meny **⋯** tar bort komponenten (bekräftas först).

**Pos.** är en fri text på strukturraden (högst 20 tecken) som motsvarar positionsnumret på ritningen.

- Den anges i fältet **Pos. (valfritt)** i dialogerna **Lägg till komponent** och **Ändra komponent …**. Ett tomt fält betyder ingen position.
- Positionen påverkar inte materialuttaget.
- Den kan läsas in från fil, se [Importera artikelstruktur](#importera-artikelstruktur).

> **Exempel:** Stativet 2008 har samma benrör på ritningens position 3 och 4. Du lägger in röret två gånger, med **Pos. (valfritt)** 3 och 4. Andra gången varnar dialogen att artikeln redan finns, och båda raderna får märket **Flera rader**.

**Läs in från ritning** vid samma rubrik läser stycklistan på artikelns ritning och föreslår raderna, se [Läs in från ritning](#las-in-fran-ritning).

Knappen **Kopiera komponenterna** vid rubriken **Material** lägger strukturens komponentartiklar, en gång var och i strukturens ordning, i din personliga lista **Kopierat** — se [Kopierat](#kopierat). Den kräver ingen skrivbehörighet.

#### Läs in från ritning

Har artikelns ritning en stycklista (BOM) kan gawd läsa den och föreslå strukturen. Klicka på **Läs in från ritning** vid rubriken **Material**. Ritningen läses direkt, och dialogen **Läs in struktur från ritning** visar raderna som en lista. Inget sparas förrän du klickar på knappen längst ner.

**Vilken ritning som läses.** gawd börjar med de aktiva ritningsrevisionernas filer och tar sedan artikelns övriga filer, en PDF före en bild. Har artikeln flera väljer du i fältet **Ritning**. **Öppna ritningen** visar den i en ny flik, så att du kan jämföra. Saknar artikeln ritning väljer du en fil i dialogen. Den sparas på artikeln under **Ritningar och filer**.

**Listan** har en rad per rad i stycklistan:

- **Kryssrutan**: bocka ur det som inte ska in i strukturen.
- **Pos.**: positionen på ritningen.
- **På ritningen**: numret, benämningen, materialet och längden så som de står på ritningen.
- **Artikel**: artikeln som läggs in. Du kan alltid välja en annan.
- **Antal** och **Enhet**: går att ändra på varje rad.

**Märket under artikeln** säger var raden står:

- **Redan i strukturen med 2 st** (grå prick): artikeln ligger redan i strukturen, med det antal som står där. Raden är inte ikryssad. Kryssar du i den läggs artikeln in en gång till, och märket blir gult.
- **Finns i registret** (grön prick): artikeln finns i artikelregistret och kopplas till strukturen.
- **Ny artikel** (blått märke): artikeln finns inte och skapas när du lägger till raderna.
- **Välj artikel** (rött märke): du behöver välja en artikel eller skapa en ny.

Överst räknas raderna med samma märken, till exempel *8 rader lästa:* följt av *1 redan i strukturen*, *2 finns i registret*, *4 nya artiklar* och *1 att välja artikel för*. Antalen följer med när du ändrar i listan. På en rad som inte är ikryssad visas märket som en prick utan färgad ruta.

**Vilken artikel en rad får:**

- **Artikelnumret finns i artikelregistret.** Artikeln kopplas direkt. Stora och små bokstäver spelar ingen roll.
- **Något annat stämmer.** Numret kan vara skrivet med andra skiljetecken, vara artikelns ritningsnummer eller vara en leverantörs eller kunds artikelnummer. Benämningen kan också vara densamma. Då visas artikeln som ett förslag. Klicka på **Använd** följt av artikelnumret, välj en annan artikel i fältet eller klicka på **Skapa ny artikel**.
- **Numret finns inte.** Raden blir en ny artikel med ritningens nummer och benämning. Ändra dem vid behov och välj typ (**Köpt**, **Tillverkad** eller **Tjänst**). Lämnar du numret tomt får artikeln nästa nummer i serien. **Välj befintlig artikel** kopplar i stället raden till en artikel som redan finns.

**Antalet** tas från ritningen. Räknas artikeln i meter och stycklistan har en längd räknar gawd om det: 4 st à 1 250 mm blir 5 m. Så visas raden: *4 st × 1 250 mm*. Går antalet inte att räkna om till artikelns enhet står en gul text om det på raden. Kontrollera då antalet.

**Rader som inte är ikryssade från början:**

- Artikeln finns redan i strukturen.
- Raden ingår i en annan rad på listan, till exempel position 1.1 under position 1. Den hör hemma i den artikelns struktur.

En rad med röd kant saknar något, till exempel antal. Fyll i det eller bocka ur raden.

Knappen längst ner säger vad som händer, till exempel **Lägg till 6 rader och skapa 3 nya artiklar**. Alla ikryssade rader läggs till på en gång. Går en rad inte att spara, till exempel för att numret redan är upptaget, läggs ingen till och dialogen säger varför. De nya artiklarna får grundenheten på raden och kan sedan kompletteras på sina egna artikelkort.

> **Exempel:** Du har skapat arbetsbänken 3010 och laddat upp ritningen. Stycklistan har fem rader. Benstativet 3011 och röret 1040 är märkta **Finns i registret** och kopplas direkt, och röret som är 4 st à 1 250 mm får antalet 5 m. Gaveln R-3012 är ritningsnumret på artikel 3012, så du klickar på **Använd 3012**. Ställfoten 1061 är märkt **Ny artikel** och skapas. Skruvarna bockar du ur. Sedan klickar du på **Lägg till 4 rader och skapa 1 ny artikel**.

**När ritningen inte går att läsa.** gawd läser texten i PDF:en och letar efter en tabell med en kolumn för antal och en för artikelnummer eller benämning, på svenska, engelska eller tyska. En inskannad ritning, ett foto eller en PDF där texten är sparad som linjer har ingen text att läsa. Dialogen säger då det. En administratör kan slå på AI-tolkning för sådana ritningar, se [AI-tolkning](/hjalp/system#ai-tolkning). Då finns knappen **Tolka med AI**. Den skickar ritningen till AI-tjänsten, och svaret visas i samma lista. Rader som AI:n var osäker på är märkta *Osäker läsning. Jämför med ritningen.*

Knappen kräver skrivbehörighet för Artiklar.

#### Ritningar i beredningen

Under tabellerna visar panelen **Ritningar och filer** den aktiva artikelns ritningsnummer med den aktiva revisionen och dess fil (länken öppnar filen). **+ Ny ritning**, **+ Ny revision** och **Lägg till fil** (när den aktiva revisionen saknar fil) öppnar samma dialoger som under fliken [Revisioner](#revisioner), där också historiken och äldre revisioners filer finns.

Under ritningarna listas artikelns övriga filer — samma som under fliken [Filer](#filer).

- **+ Ladda upp fil** lägger till en (PDF, JPEG eller PNG, högst 20 MB).
- Filnamnet öppnar filen, och **Ta bort** tar bort den (bekräftas först).
- En sådan fil kan sedan bli en ritningsrevisions fil med **eller välj bland artikelns filer** i dialogen **Ny revision** eller **Lägg till fil**.

**Ritningar per operation.** I operationsdialogen väljer du under **Ritningar och filer (valfritt)** vilka av artikelns ritningar och filer operationen arbetar efter — till exempel svetsritningen till svetsoperationen och monteringsanvisningen till monteringen. Operationsraden visar då *Ritning R-1002-SVETS* eller *Fil monteringsanvisning.pdf*, och valet styr:

- **Stämpelterminalen**: under en pågående stämpling visas knappar för operationens ritningar och filer, se [Terminal](/hjalp/terminal#stampla-pa-order).
- **Utskriften av tillverkningsordern**: raden *Ritning: R-1002-SVETS rev A · Fil: monteringsanvisning.pdf* under operationen.
- **Legoinköpets mejl**: en legooperation med **Använd artikelns ritningar** bifogar bara det valda.

Regler för valet:

- Har operationen valt något får den precis det valda. Utan val gäller alla artikelns ritningar och filer, som förut.
- Filerna som går att välja är artikelns övriga filer (fliken Filer). En ritningsrevisions fil väljs genom sin ritning.
- Blir en vald fil senare en ritningsrevisions fil räknas den inte längre som operationens fil.

> **Exempel:** Diskbänken 3004 har ritningarna R-3004 (hela bänken) och R-3004-SVETS. Svetsoperationen väljer bara R-3004-SVETS. När Lisa stämplar in på svetsningen visar terminalen bara svetsritningen, medan laserskärningen, som inte har något val, får alla bänkens ritningar och filer.

#### Beskrivning på operationen

**Beskrivning (valfritt)** säger vad operationen *är* — *Kapning*, *Svarvning*, *Avgradning* — till skillnad från **Resurs**, som säger vilken maskin eller arbetsplats den körs på. Max 255 tecken.

> **Exempel:** Resursen 120 *Kantpress* används för flera moment. På diskbänken 3004 får operationen beskrivningen *Bockning av bänkskiva*. Terminalen och arbetsordern visar då *Bockning av bänkskiva* med koden 120 bredvid, i stället för bara *Kantpress*.

Beskrivningen visas **i stället för resursnamnet** överallt där operationen presenteras för en människa, med resursens tresiffriga kod kvar bredvid:

- artikelkortets operationslista och strukturradens **Operation**-lista,
- tillverkningsorderns operationstabell, dess kort **Rapportera** (**Slutför**, **Förbruka** och **Rapportera tid**),
- stämpelterminalens val av operation (resursen står kvar på raden under),
- utskriften **Skriv ut TO**, där kolumnen heter **Operation**.

**Lämnas fältet tomt visas resursnamnet** — ingen rad blir tom.

Precis som tiderna och kommentaren **fryses beskrivningen vid frisläppet**: tillverkningsordern får en kopia, så en senare ändring i rutten påverkar inte en order som redan är frisläppt.

Beskrivningen kan också läsas in från fil — kolumnen **Operationens benämning** i operationslistan, se [Importera operationer](#importera-operationer).

#### Kommentar på operationen

Fältet **Kommentar (valfritt)** på operationen är fritext för information och instruktioner till momentet — max 1000 tecken.

Kryssrutan **Skriv ut på arbetskortet** under fältet avgör om texten följer med ut på utskriften **Skriv ut TO**, där den skrivs under sin operationsrad (se [Tillverkning](/hjalp/tillverkning#skriv-ut-to)).

- Utan kryss sparas kommentaren men syns bara här på artikelkortet — använd det för noteringar som hör till beredningen snarare än till verkstadsgolvet.
- Kryssrutan går inte att sätta så länge kommentarsfältet är tomt, och töms texten släcks krysset.
- **Texten fryses vid frisläppet.** Tillverkningsordern får en kopia av kommentaren när den frisläpps, precis som av tiderna. Ändrar du rutten efteråt påverkas inte en order som redan är frisläppt.

Kommentaren kan också läsas in från fil — kolumnen **Instruktion** i rapporten Operationslista, se [Importera operationer](#importera-operationer).

> **Exempel:** På svetsoperationen skriver du *Kontrollera vinkeln mot mallen innan diskhon svetsas fast* och kryssar i **Skriv ut på arbetskortet**. Texten står då under svetsraden på arbetsordern. En notering som *Byt till ny fixtur när den är klar* lämnar du utan kryss, så att den bara syns för beredaren.

#### Packinstruktion på operationen

Fältet **Packinstruktion (valfritt)** på operationen är fritext för hur artiklarna packas inför nästa operation/avsändning — max 1000 tecken. Till skillnad från kommentaren är det här verkstadsgolvets information, inte beredarens.

- Texten skrivs **alltid** ut under sin operationsrad på utskriften **Skriv ut TO** (prefixet **"Packning: "**) när den är satt, oavsett om **Skriv ut på arbetskortet** är ikryssad — den kryssrutan styr bara kommentaren.
- Packinstruktionen visas också i stämpelterminalen, både i operationslistan och i utstämplingsvyn (se [Stämpelterminalen](/hjalp/terminal)).

> **Exempel:** På sista operationen för hyllplanet 3008 skriver du *Papper mellan planen, högst 20 st per pall*. Arbetsordern visar "Packning: Papper mellan planen, högst 20 st per pall" under raden, och terminalen visar texten när operatören stämplar ut.

**Texten fryses vid frisläppet**, precis som beskrivningen, tiderna och kommentaren — tillverkningsordern får en kopia när den frisläpps, och en senare ändring i rutten påverkar inte en redan frisläppt order.

Packinstruktionen kan också läsas in från fil — kolumnen **Packinstruktion**, se [Importera operationer](#importera-operationer).

#### Tidsenhet på operationen

Fältet **Tid/enhet** har en liten enhetsväxlare bredvid — **min/st** (förvalt), **sek/st** eller **st/h** — som styr hur talet i fältet och i tabellen **Operationer** visas. **sek/st** passar korta moment, där minuter skulle bli små decimaltal (45 sek i stället för 0,75 min).

**Lagringen sker alltid i minuter per styck.** Förkalkylen, beläggningen, TO-utskriften och det övriga systemet räknar oförändrat i minuter, oavsett vilken enhet operationen är inställd på — växlaren är bara en visningsinställning per operation.

> **Exempel:** Kantpressen gör 120 bockningar i timmen. Du väljer **st/h** och skriver 120. gawd sparar 0,5 min/st, och förkalkylen för 100 bänkskivor räknar 100 × 0,5 = 50 minuter. Tabellen **Operationer** visar fortfarande "120 st/h".

Detaljerna:

- Att klicka en annan enhet räknar om det redan inmatade talet direkt (t.ex. 7 st/h blir 8,57142857 min/st och 0,75 min/st blir 45 sek/st) i stället för att nollställa fältet.
- I **st/h**-läge måste talet vara **större än 0** — en operation kan inte ha 0 styck per timme. Är fältet 0 eller tomt visas felet "Antal per timme måste vara större än 0" när formuläret sparas; vill du ange 0 i stycktid växlar du tillbaka till **min/st**.
- Minuterna sparas med 8 decimaler, så även korta tider blir exakta: 0,05 sek/st sparas som 0,00083333 min/st, och 36 000 st/h som 0,00166667 min/st. En tid du skriver i **sek/st** eller **st/h** visas därför tillbaka som du skrev den. Sekunder och st/h visas med högst 2 decimaler, så en tid som är skriven i minuter kan visas avrundad i en annan enhet — 13 min/st visas som 4,62 st/h. Att du bara byter visningsenhet ändrar inte den lagrade tiden i minuter — kalkylen läser alltid de lagrade minuterna.
- Tabellen **Operationer**, tillverkningsorderns operationstabell och utskriften **Skriv ut TO** visar Stycktid i den enhet operationen sparades med (t.ex. "7 st/h" eller "45 sek"); ett värde på 0 (eller mindre) i **st/h** visas i minuter.
- **Byt enhet direkt i listan:** varje rad i tabellen **Operationer** har samma **min/st | sek/st | st/h**-växlare i kolumnen **Tid/enhet**. Ett klick sparar valet direkt utan att dialogen öppnas och ändrar bara visningen — de lagrade minuterna är desamma. **st/h** är avstängd på en rad med stycktid 0 (håll muspekaren över knappen så visas "Kräver stycktid större än 0").
- **Lego-operationer** har ingen tidsenhet — växlaren är dold tillsammans med tidsfälten, både i dialogen och i listan, se [Lego-operationer](#lego-operationer) nedan.

#### Cykeltid på operationen

Fältet **Cykeltid (valfritt)** i operationsdialogen är operationens produktiva tid per styck — den tid maskinen eller operatören faktiskt arbetar, till skillnad från **Tid/enhet** som är den tid som planeras och kalkyleras.

- Den anges i **samma enhet som Tid/enhet**. Växlaren **min/st** | **sek/st** | **st/h** gäller båda fälten, och ett klick på växlaren räknar om båda talen. Den lagras som minuter per styck.
- Lämnas fältet tomt finns ingen cykeltid ("—" i listan).
- I **st/h**-läge måste ett ifyllt tal vara större än 0, annars visas felet "Cykeltid i st/h måste vara större än 0". Vill du ta bort en cykeltid tömmer du fältet.
- Cykeltiden används inte i kalkylen eller beläggningen ännu.
- Den följer inte med när en tillverkningsorder frisläpps — **Ändra operationer** på en tillverkningsorder har inget fält för den.
- Legooperationer har ingen cykeltid (fältet är dolt tillsammans med tidsfälten).
- Cykeltiden kan också läsas in från fil, se [Importera operationer](#importera-operationer).

> **Exempel:** Svetsningen av en diskbänk har **Tid/enhet** 12 min, men själva svetsandet tar 8 min — resten är att lägga i och plocka ur detaljerna. Med **Cykeltid (valfritt)** 8 visar tabellen **Operationer** "12 min" och under det "Cykeltid 8 min". Planeringen och kalkylen räknar med 12 min.

#### Alternativa resurser

En operation kan ha **alternativa resurser**: andra maskiner eller personal som operationen också kan köras på när den ordinarie resursen är full eller står still. Alternativen är underlag för ett byte som planeraren gör för hand på tillverkningsordern, se [Ändra material och operationer](/hjalp/tillverkning#andra-material-och-operationer). Beredningen och förkalkylen räknar alltid på den ordinarie resursen.

I operationsdialogen finns avsnittet **Alternativa resurser** på en egen operation. Varje alternativ är en rad med tre fält:

- **Resurs** — en av dina egna resurser (maskin eller personal). Den ordinarie resursen och resurser som redan är alternativ finns inte i listan.
- **Ställtid (min)** och **Tid/enhet** — alternativets egna tider, i samma tidsenhet som operationen. Ett tomt fält visar *Som ordinarie* och betyder att alternativet använder operationens egen tid, även om du ändrar den senare. Skriv en tid bara när resursen verkligen går snabbare eller långsammare.

- Klicka **+ Lägg till alternativ** för en ny rad. Högst fem alternativ går att lägga till.
- **Upp** och **Ned** ändrar ordningen, som är alternativens rangordning (det första alternativet är rang 1). **Ta bort** tar bort raden.
- Alternativen sparas tillsammans med operationen när du klickar **Spara ändringar** eller **Lägg till operation**.
- Operationen visar *Alt. 120, 130* under benämningen i tabellen **Operationer**.

> **Exempel:** Laserskärningen går normalt på resurs 110. Den äldre lasern 120 kan ta samma jobb men är långsammare, så du lägger till 120 som alternativ med en egen **Tid/enhet**. Ställtiden lämnar du tom, och den visar *Som ordinarie*. Står 110 still kan planeraren flytta operationen till 120 på tillverkningsordern.

Några regler att känna till:

- En **legooperation** och en **Kalkyl**-operation kan inte ha alternativ, och en **legoresurs** kan inte vara alternativ. Gör du en operation till lego eller Kalkyl tas dess alternativ bort när du sparar, och dialogen säger det.
- Väljer du ett alternativ som operationens ordinarie resurs byter de två plats i listan, så att den gamla ordinarie resursen blir alternativ.
- En resurs som saknar kapacitet (varken veckoschema eller timmar per dag) visar *Saknar kapacitet — föreslås aldrig*. Den går att lägga till, men får aldrig något förslag.
- En inaktiv resurs kan inte läggas till som nytt alternativ, men får stå kvar där den redan finns.
- **Kopiera från** med **Beredning** och konfiguratorns varianter kopierar alternativen när den kopierade operationen ligger kvar på samma ordinarie resurs och inte är lego eller Kalkyl. Operationsimporten skriver aldrig alternativen; en uppdatering som lägger en operation med alternativ på en legoresurs eller gör den till Kalkyl avvisas.
- När en tillverkningsorder frisläpps följer operationens aktiva alternativ med, med sina tider. Ändringar i beredningen efteråt påverkar inte en redan frisläppt order.

#### Lego-operationer

Väljs en **legoresurs** i operationsdialogens **Resurs**-lista (resurserna är grupperade i **Resurser** och **Legoresurser**, se [Legoresurser](/hjalp/tillverkning#legoresurser)) byts tidsfälten ut mot legoinköpets uppgifter:

- **Leverantör** — förifylld från legoresursens standardleverantör, ändringsbar per operation. Utan leverantör kan Inköpsförslag inte skapa någon inköpsorder för operationen.
- **Ställpris**, **Styckpris** och **Transportkostnad (kr)** — se nedan.
- **Visa nettovikt på legoinköpet** — skriver ut **Nettovikt** (artikelns vikt × antal) på inköpsorderns rad. Kräver att artikeln har en vikt på Allmänt-fliken; saknas vikt skrivs ingen rad.
- **Använd artikelns ritningar** (förvald) — se nedan.

**Priserna.** Ställpriset läggs på en gång per inköpsorder, styckpriset per enhet.

- Transportkostnaden är frakten till och från leverantören, också en gång per order. Den läggs till ställpriset på legoinköpsorderns eller förfrågans rad: raden visar summan av ställpris och transportkostnad som sitt ställpris.
- Transportkostnaden är valfri; lämnas fältet tomt är den ingen.
- Alla tre räknas in i förkalkylen som legokostnad med LO-påslag: ställpris + transportkostnad + styckpris × antal (se [System → Kalkyler](/hjalp/system#kalkyler)).

> **Exempel:** Stativet 2008 pulverlackeras hos en lackerare. Operationen har **Ställpris** 500 kr, **Styckpris** 40 kr och **Transportkostnad (kr)** 300 kr. En order på 50 stativ ger legokostnaden 500 + 300 + 40 × 50 = 2 800 kr före LO-påslaget, och raden på legoinköpsordern visar ställpriset 800 kr.

**Ritningen till legoleverantören.** Legoinköpet får **alltid** ritningen till legoraderna, både på utskriften och i mejlet. I listan över filer är den ikryssad och går inte att kryssa ur. Vilken ritning det är beror på **Använd artikelns ritningar**:

- Ikryssad: operationens valda ritningar och filer (se [Ritningar i beredningen](#ritningar-i-beredningen)) i den revision tillverkningsordern byggs efter. Utan val alla artikelns gällande ritningar och filerna under fliken Filer.
- Inte ikryssad: en fil (PDF/JPEG/PNG, max 20 MB) som laddas upp här på operationen. En redan uppladdad ritning kan öppnas, ersättas med en ny uppladdning eller tas bort.

**I tabellen Operationer** bär operationen märket **Lego** och visar leverantör och ritningsval på raden. Kolumnerna visar **Ställpris** och **Styckpris** i stället för tider, och en satt transportkostnad visas som en liten rad **Transport** under ställpriset.

- Ställtid/Tid per enhet sparas som 0. En lego-operation belastar inte [beläggningen](/hjalp/tillverkning#belaggning) och visas inte i stämpelterminalen.
- Legofälten fryses vid frisläppet precis som tiderna. Ritningen läses dock alltid live från operationen/artikeln när inköpsordern skickas.
- Byts operationens resurs till en vanlig resurs rensas legofälten.

I en lego-operations meny **⋯** finns **Skicka förfrågan** — en ren prisförfrågan för kalkyl eller offert, utan att någon tillverkningsorder behöver finnas. Dialogen tar **Antal**, en valfri **Anteckning** och en lista med leverantörer att kryssa i. Är flera leverantörer ikryssade skickas en förfrågan per leverantör, för konkurrerande offerter. Se [Legorader på förfrågan](/hjalp/inkop#legorader-pa-forfragan) i Inköp-kapitlet för hur en sådan rad ser ut och drivs vidare, och [Lego-rader](/hjalp/inkop#lego-rader) i Inköpsförslag för samma flöde utgående från en tillverkningsorders operationsbehov.

#### Kalkyloperationer

Kryssrutan **Kalkyl** gör operationen till en ren kalkylrad. Dess tid räknas med i **förkalkylen** precis som vanligt — hela kedjan upp till självkostnad och försäljningspris — men operationen följer **inte** med när en tillverkningsorder frisläpps. Den finns därför inte på arbetskortet (utskriften **Skriv ut TO**), inte i stämpelterminalen, inte i beläggningen och inte i efterkalkylen.

Använd den för tid som ska prissättas men aldrig rapporteras: kringtid, hanteringspåslag eller ett moment som utförs utan att stämplas.

> **Exempel:** Varje diskbänk tar 5 minuter att skydda med folie och märka, men ingen stämplar på det. Du lägger till operationen *Hantering* med **Tid/enhet** 5 min och kryssar i **Kalkyl**. Förkalkylen tar med de 5 minuterna, men operationen syns inte på arbetskortet eller i terminalen.

Kopplingen till material:

- En operation som material är kopplat till kan inte märkas **Kalkyl** — materialet skulle då aldrig dras vid sin operation. Ta bort operationskopplingen på strukturraden först.
- Av samma skäl kan en vanlig strukturrad inte kopplas till en operation som redan är märkt **Kalkyl**. Sådana operationer visas inte i **Operation**-listan för en vanlig rad.
- En [kalkylrad i strukturen](#kalkylrader-i-strukturen) får däremot kopplas till en kalkyloperation.

#### Kalkylrader i strukturen

Kryssrutan **Kalkyl** i dialogerna **Lägg till komponent** och **Ändra komponent …** gör strukturraden till en ren kalkylrad — samma idé som [Kalkyloperationer](#kalkyloperationer), fast för material. Raden räknas med i **förkalkylen** som vilken rad som helst, men:

- den följer **inte** med när en tillverkningsorder frisläpps — den finns inte på TO:ns materiallista eller plocklista, dras aldrig ur lagret och ger ingen **Materialbrist**,
- den syns inte i efterkalkylen,
- den ger **inget behov** i [inköps- och tillverkningsförslagen](/hjalp/tillverkning#tillverkningsforslag).

En **fantomartikel** på en kalkylrad räknas helt som kalkyl: hela dess struktur ingår i förkalkylen men inget av den dras eller ger behov.

Använd den för förbrukningsmaterial som ska vara med i kostnaden men inte rapporteras per order — färg, svetstråd eller smörjmedel. Raden får märket **Kalkyl** i strukturlistan och i trädet.

> **Exempel:** Diskbänken 3004 drar ungefär 0,2 kg svetstråd per bänk. Tråden tas från en rulle vid svetsen och rapporteras aldrig per order. Du lägger in den med 0,2 kg och kryssar i **Kalkyl**: kostnaden kommer med i förkalkylen, men tråden står inte på tillverkningsorderns materiallista och ger inget inköpsförslag.

Kopplingsregeln: en kalkylrad får vara kopplad till en kalkyloperation, men en vanlig rad får inte det.

- Tar du bort kryssen på en rad som är kopplad till en kalkyloperation sparas inte ändringen ("Operationen är en kalkyloperation och kan inte dra material."). Välj en annan operation eller **— ingen —** först.
- Dialogen tömmer valet av sig själv när du släcker krysset.
- Kryssen kan också läsas in från fil, se [Importera artikelstruktur](#importera-artikelstruktur).

#### Koppla komponent till operation

Varje komponent kan kopplas till en av artikelns egna operationer i fältet **Operation** (välj **— ingen —** för att lämna den okopplad). Kopplingen styr **när materialet dras från lagret**:

- **Kopplad komponent** dras automatiskt när operationen avrapporteras klar på tillverkningsordern, i det antal som det avrapporterade antalet kräver (se [Tillverkning](/hjalp/tillverkning)).
- **Okopplad komponent** dras i takt med att färdiga varor levereras in på ordern, alltså när den sista operationen rapporteras eller ordern slutförs.

> **Exempel:** TO-1042 ska bygga 10 diskbänkar 3004. Plåten 1012 är kopplad till laserskärningen, och skruvarna är okopplade. När Johan rapporterar 4 bänkskivor klara på laserskärningen dras plåten för 4 bänkar. Skruvarna dras först när färdiga bänkar levereras in på ordern.

Mer om kopplingen:

- Kopplingen fastställs när tillverkningsordern frisläpps. Senare ändringar i beredningen påverkar inte redan frisläppta ordrar.
- Kopplingen väljs per strukturrad. Behövs samma material vid två operationer läggs det in på två rader, en per operation.
- Ligger samma material på flera rader med samma operation (eller båda okopplade) läggs de ihop till en materialrad med summerat antal när tillverkningsordern frisläpps. Kalkylen och inköps- och tillverkningsförslagen räknar också med summan.
- Komponenter under en fantomartikel ärver alltid fantomradens operation. En koppling på fantomens egna strukturrader pekar på fantomens egen rutt, som aldrig finns på en tillverkningsorder (fantomen tillverkas aldrig för sig), och används därför inte — inte heller i kalkylen eller konfiguratorn.

### Inköp

Fliken finns på **köpta artiklar och tjänster** (den ersätter Beredning) och samlar artikelns inköpsuppgifter i fem sektioner: **Leverantörer**, **Katalogprishistorik**, **Inleveranslogg**, **Prislogg** och **Leverantörsfakturor**.

**Leverantörer** — artikelns leverantörskatalog. **+ Ny leverantör** öppnar ett formulär med fälten:

- **Leverantör** — väljs ur leverantörsregistret. Valutan förifylls från den valda leverantören.
- **Leverantörens artikelnummer**
- **Pris**
- **Valuta**
- **Ledtid (dagar)** — arbetsdagar; används i förslagen för inköpsorderns datum, se [Leveransdagar](/hjalp/inkop#leveransdagar)
- reglaget **Huvudleverantör**.

Listan visar kolumnerna Leverantör, Leverantörens artikelnr, Pris, Valuta, Ledtid (dagar) och Huvudleverantör, och varje rad har **Ändra** och **Ta bort**. Högst en leverantör kan vara **Huvudleverantör** — sätts en ny huvudleverantör tas markeringen automatiskt bort från den förra.

**Stafflade priser.** **Pris** är grundpriset, det som gäller för antal 1. Under det finns sektionen **Staffel (pris från antal)**: klicka **+ Lägg till steg** och fyll i **Från antal** och **Pris** för varje steg. **Ta bort** tar bort ett steg.

- Ett steg gäller från sitt antal och uppåt tills nästa steg tar vid.
- Från antal måste vara större än 1 (antal 1 är ju grundpriset) och unikt inom raden.
- En rad kan ha högst 50 steg. Sedan visas *Staffeln kan ha högst 50 steg.* i stället för knappen.
- Priserna anges i artikelns grundenhet och radens valuta.
- I listan visas antalet steg efter priset (**· 2 staffelsteg**), och stegen syns när du håller muspekaren över texten.
- Staffeln används automatiskt när à-priset förifylls på inköpsorderns rader, när Inköpsförslag skapar inköpsorder (se [Skapa inköpsordrar](/hjalp/inkop#skapa-inkopsordrar)) och — om inställningen är vald — i kalkylen (se [System](/hjalp/system#leverantorspris-vid-staffel)).

> **Exempel:** Tätningslisten 1031 har **Pris** 25 och stegen 10 → 22 och 100 → 20. Den kostar då 25 kr upp till 9 st, 22 kr från 10 st och 20 kr från 100 st. En inköpsorderrad på 40 st förifylls med 22 kr, och listan visar **· 2 staffelsteg** efter priset.

**Katalogprishistorik** — skrivskyddad historik över leverantörskatalogen, nyast först.

- En rad varje gång en leverantörs pris, valuta, staffel eller huvudleverantörsmarkering ändras, och när en leverantör tas bort.
- Kolumner: Från och med, Leverantör, Pris, Valuta, Staffel och Status (**Huvudleverantör** eller **Borttagen**).
- Alla ändringar kommer med, även de som görs med import eller när en artikel kopieras.
- Efterkalkylen läser den här historiken när den räknar med leverantörspriset vid uttaget (se [System](/hjalp/system#kalkyler)).
- Historiken börjar när funktionen infördes.

**Inleveranslogg** — skrivskyddad lista över artikelns inleveranser (mottagningar), härledd ur lagertransaktionerna. Kolumner: Datum, IO-nummer, Leverantör, Antal, À-pris och Lagerplats.

**Prislogg** — skrivskyddad historik över inköpspriser från artikelns inköpsorderrader, nyast först (utkast och avbrutna order visas inte). Kolumner: Datum, IO-nummer, Leverantör, À-pris, Valuta och Antal.

**Leverantörsfakturor** — skrivskyddad lista över de leverantörsfakturor som rör artikeln (se [Inköp](/hjalp/inkop#leverantorsfakturor)). Kolumner: Fakturadatum, Reg.nr, Leverantörens fakturanr, Leverantör, Status och Belopp. **Reg.nr** länkar till fakturan.

### Lager

Aktuella saldon per lagerplats för artikeln — aggregerat från transaktionsloggen, aldrig direktändrat. Kolumnen **Plats** i saldotabellen visar om raden är artikelns **Huvudplats**, en **Alternativ 1**, **Alternativ 2** …, eller **–** för övriga platser.

#### Lagerplatser på artikeln

Kortet **Lagerplatser** överst på fliken styr var artikeln hamnar och tas ifrån:

- **Huvudplats** — platsen där inleveranser och andra inflöden utan vald plats bokförs, och den plats som uttag med **Automatiskt** tar från först.
  - Valet `*** (standard)` betyder att artikeln inte har någon egen huvudplats: inleveranserna går till första användbara alternativa plats, annars till reservplatsen `***`, och **Automatiskt** tar `***` sist.
  - En [spärrad lagerplats](/hjalp/lager#sparrade-lagerplatser) eller en inaktiv plats kan inte väljas som ny huvudplats. En plats som redan är vald står kvar, märkt *(spärrad)* eller *(inaktiv)*, och hoppas över så länge den är det.
- **Alternativa lagerplatser** — en ordnad lista med upp till 20 platser. Välj en plats och klicka **Lägg till plats**, ändra ordningen med ↑ och ↓ och ta bort en plats med **Ta bort**.
  - Samma plats kan inte stå två gånger, och inte både som huvudplats och alternativ.
  - Reservplatsen `***` kan inte vara alternativ plats.
- **Spara** skriver hela kortet på en gång. Behörighet att ändra har Artiklar och Lager.

Ordningen betyder:

| | Först | Sedan | Sist |
|---|---|---|---|
| **Inleverans utan vald plats** | huvudplatsen | första användbara alternativa platsen | `***` |
| **Uttag med Automatiskt** | huvudplatsen | de alternativa platserna i ordning, sedan övriga platser med saldo | `***` allra sist |

Med huvudplatsen `*** (standard)` hamnar inleveranserna alltså på första alternativa plats. Se [Uttag med Automatiskt](/hjalp/lager#uttag-med-automatiskt).

> **Exempel:** Diskhon 1020 har huvudplatsen A1 och alternativen B4 och C2. En inleverans utan vald plats hamnar på A1. Ett uttag med **Automatiskt** tar först det som finns på A1, sedan B4 och C2, därefter andra platser där hoar råkar ligga och `***` allra sist.

Tillfälliga lagerplatser:

- Blir en **tillfällig** lagerplats tom och inaktiveras tas den bort ur kortet.
- En **lagerflytt** som tömmer en tillfällig huvudplats flyttar huvudplatsen till den mottagande platsen, men en tillfällig alternativ plats försvinner bara (se [Lager](/hjalp/lager#tomma-lagerplatser-stadas-bort)).

#### Planering och styrning

Sektionen **Planering** på fliken (under **Lagerplatser**, som ligger överst) har fält som styr [inköps- och tillverkningsförslagen](/hjalp/tillverkning#tillverkningsforslag). Fältet **Styrning** (förvalt **Orderstyrd**) avgör hur artikeln försörjs, och det gäller köpta och tillverkade artiklar likadant:

- **Orderstyrd** — artikeln köps eller tillverkas mot **skarpa behov**: kundorderrader och material på tillverkningsordrar.
  - Inköps- och tillverkningsförslagen föreslår det som lager och inkommande inte täcker.
  - Reservationen ([Skapa tillverkningsordrar för det som saknas](/hjalp/forsaljning#skapa-tillverkningsordrar-for-det-som-saknas)) och **Order på det som saknas** på [kundordern](/hjalp/forsaljning#order-pa-det-som-saknas) och [tillverkningsordern](/hjalp/tillverkning#order-pa-det-som-saknas) skapar tillverknings- och inköpsordrar för ordern.
  - **Säkerhetslager** och **Beställningspunkt** används inte. Har du fyllt i något av dem säger fliken det under fälten, och filtret **Orderstyrd med säkerhetslager/beställningspunkt** i artikelregistret hittar sådana artiklar.
- **Lagerstyrd** — artikeln fylls på mot lagret: inköps- och tillverkningsförslagen föreslår påfyllning när projicerat saldo faller under säkerhetslagret eller beställningspunkten.
  - Den tillverkas eller köps aldrig per kundorder. Reservationen och Order på det som saknas skapar ingen order för den (de skriver en notering eller visar påfyllnadsförslaget i stället), och behoven drar ur lagret. Vill du ändå tillverka den till en viss order gör du en [Strukturorder](/hjalp/tillverkning#strukturorder).

> **Exempel:** Specialbänken 3006 byggs bara när en kund beställer, så den är **Orderstyrd**: en kundorder på 2 bänkar ger ett förslag på 2 när inga finns i lager eller på väg. Hyllplanet 3008 säljs hela tiden i små antal och är **Lagerstyrd**: en kundorder tar planen ur lagret, och förslaget kommer först när lagret blir för litet.

**Beställningspunkt och säkerhetslager** gäller en lagerstyrd artikel:

- **Beställningspunkt** — förslag utlöses när projicerat saldo faller under punkten.
- **Säkerhetslager** — den lägsta nivå saldot inte bör understiga.
- De arbetar ihop: det **större** av dem är golvet. Faller projicerat saldo under det föreslår inköps- och tillverkningsförslagen ett antal som fyller upp till just den nivån (därefter tillämpas Orderkvantitet och Avrundning som vanligt).
- Utan någon av dem föreslås bara när netto blir negativt.

**Orderkvantitet** (förslag avrundas uppåt till närmaste multipel, fungerar även som minsta orderkvantitet) och **Avrundning** gäller båda styrningarna.

Fälten anges i artikelns grundenhet, som står inom parentes efter fältnamnet — t.ex. **Säkerhetslager (st)** eller **Orderkvantitet (kg)**. Allt sparas med **Spara**.

> **Exempel:** Hyllplanet 3008 har **Säkerhetslager (st)** 20, **Beställningspunkt (st)** 30 och **Orderkvantitet (st)** 50. Golvet är 30, det större av de två. Faller projicerat saldo till 25 behövs 5 st för att nå 30, och orderkvantiteten avrundar förslaget uppåt till 50 st.

Kryssrutan **Prognosstyrd** gör att inköps- och tillverkningsförslagen planerar ett månadsbehov för artikeln (se [Prognos](/hjalp/lager#prognos)). Raden **ABC-klass** visar artikelns klass i [ABC-analysen](/hjalp/lager#abc-analys) (**A**, **B**, **C**, eller **—** när artikeln står utanför klassningen) och är bara information.

Är artikeln **Prognosstyrd** (sparad) visas kortet **Prognos** under Planering:

- en tabell per månad i horisonten med **Månad**, **Snitt**, **Eget antal** (tomt = snittet), **Prognos**, **Order och behov**, **Redan förbrukat** (bara innevarande månad) och **Prognosbehov**
- under den **Historik** med **Förbrukat** per månad.

**Spara** skickar de månader du ändrat; knappen finns för dig som får ändra artikeln. Så räknas det i [Prognos](/hjalp/lager#prognos).

#### Ledtid och avrundning

**Ledtid (dagar)** visas bara för tillverkade artiklar och anger hur många arbetsdagar tillverkningen tar (heltal, 0 eller mer). Ledtiden bestäms i den här ordningen:

1. **Fältet vinner** — är det ifyllt används det.
2. Är fältet tomt räknas ledtiden ur operationerna i rutten på samma sätt som planeringen lägger dem:
   - Varje operation tar sin tid för antalet, omräknad till dagar med resursens arbetstid per dag och avrundad uppåt till **minst en hel dag** (nästa operation börjar tidigast dagen efter). Det sker utan hänsyn till kapacitet och belastning.
   - Till det läggs systeminställningen **Kötid mellan operationer (dagar)** mellan varje par av operationer (inte före den första eller efter den sista).
   - En legooperation tar dagen den skickas plus resursens ledtid och kötid.
   - En operation utan tid räknas inte.
3. Saknar artikeln både fält och rutt gäller systeminställningen **Standardledtid (dagar)**, och är den 0 blir ledtiden 0 (se [Inställningar](/hjalp/system#installningar)).

Ledtiden styr **Senast starta** i [Tillverkningsförslag](/hjalp/tillverkning#tidsfasade-forslag) och golvet i det [föreslagna färdigdatumet](/hjalp/tillverkning#foreslaget-fardigdatum) (idag plus ledtid).

> **Exempel:** Stativet 2008 har tomt **Ledtid (dagar)** och två operationer, kapning och svets, som båda ryms på en arbetsdag. Med **Kötid mellan operationer (dagar)** 1 blir ledtiden 1 + 1 + 1 = 3 arbetsdagar. Skriver du 5 i fältet gäller 5, oavsett rutten.

**Avrundning** är ett steg som antal avrundas **uppåt** till: 1 ger hela tal, 5 ger 5, 10, 15 …, 7,38 ger hela stänger om 7,38 kg (högst 3 decimaler, tomt = ingen avrundning).

- Till skillnad från orderkvantiteten gäller den inte bara inköps- och tillverkningsförslagen utan **även antalet på orderrader**. När en rad läggs till eller antalet ändras på en inköpsorder, förfrågan, offert/kundorder eller när en tillverkningsorder skapas, avrundar systemet antalet uppåt till närmaste multipel och sparar det avrundade antalet — skriver du 12 på en artikel med Avrundning 5 blir raden 15.
- Avrundningen sker i grundenheten även när raden matas in i en alternativ enhet, så det visade antalet i den enheten kan bli ett "ojämnt" tal (1 m på en artikel med 1 st = 0,89 m och Avrundning 5 st blir 5 st = 4,45 m).
- Är både Orderkvantitet och Avrundning satta tillämpas orderkvantiteten först och avrundningen sist: 100 kg i stänger om 7,38 kg blir 103,32 kg, alltså 14 hela stänger.

### Kalkyl

Fliken räknar vad artikeln kostar: förkalkyler som du gör här och efterkalkyler från tillverkningsordrarna.

#### Förkalkylera

Ange **Antal att förkalkylera** och klicka **Förkalkylera**. Fältet är förifyllt med artikelns **Orderkvantitet** (fliken Lager, se [Planering och styrning](#planering-och-styrning)), annars 1 — skriv ett annat antal om du vill räkna på det. Materialkostnaden beräknas från strukturen och lönekostnaden från rutten och resursernas timkostnad.

Resultatet visas i panelen bredvid formuläret **utan att sparas**: hela kedjan från direkt material till försäljningspris, plus eventuella varningar. Kedjan har två kolumner:

- **Totalt** för hela det kalkylerade antalet
- **Per st**, där varje belopp delats med antalet.

Ställtidens kostnad fördelas därmed på det kalkylerade antalet och ingår i styckpriset: ett större antal ger ett lägre pris per styck. Ändrar du antalet töms panelen, eftersom siffrorna hörde till det gamla antalet.

> **Exempel:** Kantpressen tar 45 minuter att ställa om för diskbänken 3004, och resursen kostar 600 kr i timmen. Ställkostnaden är 450 kr. Förkalkylerar du 10 bänkar bär varje bänk 45 kr av den, med 50 bänkar bara 9 kr. Har bänken **Orderkvantitet** 10 står **Antal att förkalkylera** redan på 10 när du öppnar fliken.

**Räkna om underliggande nivåer** är en kryssruta under antalet. Utan den värderas ett tillverkat halvfabrikat i strukturen till sin **Standardkostnad** — ett fält som matas in för hand, och som alltså bara är så färskt som senaste inmatningen. Med kryssrutan i kostas varje tillverkat halvfabrikat i stället ur **sin egen struktur och rutt**, nivå för nivå hela vägen ned.

- Halvfabrikatet står kvar som **en** rad i specifikationen, märkt **halvfabrikat**, med priskällan **Beräknat (flernivå)**. Dess komponenter och operationer syns alltså inte som egna rader på slutartikeln — de ligger inne i dess à-pris.
- À-priset är halvfabrikatets **tillverkningskostnad (TVK) per styck**, alltså utan TO-påslag, utan Affo-påslag och utan generellt påslag. Affo och det generella påslaget läggs på en gång, längst upp på slutartikeln, och skulle annars räknas två gånger.
- Raden bär av samma skäl **inget MO-påslag** — materialomkostnaden är redan pålagd inne i halvfabrikatets egen kalkyl.
- Halvfabrikatets eget TO-påslag försvinner inte: det läggs till slutartikelns **TO-påslag** i kedjan och visas i specifikationen i kolumnen **TO-belopp** på halvfabrikatsraden. Likadant med halvfabrikatets materialpåslag: det läggs till slutartikelns **Materialpåslag** och visas i kolumnen **Materialpåslag** på halvfabrikatsraden.
- Underkalkylen körs för det **antal halvfabrikat den här kalkylen behöver** (kalkylantalet gånger antalet per slutartikel). Ställtiden i halvfabrikatets rutt fördelas därmed på det antalet, precis som slutartikelns egen ställtid — kalkylerar du 100 i stället för 10 sjunker alltså även halvfabrikatets styckpris.
- Ett halvfabrikat som varken har struktur eller rutt går inte att räkna om. Det räknas då till sitt standardpris, och kalkylen visar en varning om vilken artikel det gäller. Detsamma gäller om strukturen skulle vara cirkulär.
- Ändrar du kryssrutan töms panelen, av samma skäl som när du ändrar antalet: siffrorna hörde till den andra inställningen.

> **Exempel:** Diskbänken 3004 har stativet 2008 som tillverkat halvfabrikat, och stativets **Standardkostnad** sattes i våras. Sedan dess har stålröret blivit dyrare. Utan kryssrutan räknas stativet fortfarande till det gamla värdet. Med kryssrutan räknas 10 stativ om ur stativets egen struktur och rutt när du förkalkylerar 10 bänkar, och stativet står som en rad märkt **halvfabrikat**.

**Pröva påslag** — två fält under **Räkna om underliggande nivåer** för att räkna förkalkylen med andra prispåslag, se [Pröva påslag](#prova-paslag) nedan.

#### Sparade kalkyler

- **Spara kalkyl** i panelen lägger beräkningen som en ny rad i listan högst upp och öppnar **Kalkylspecifikation** direkt. Kalkylen räknas om vid sparningen, så byter någon inställning under tiden är det de nya påslagen som sparas.
- En sparad **Förkalkyl** tas bort med **Ta bort** längst till höger på raden (bekräftas först). **Efterkalkyl** har ingen sådan knapp — den är facit för vad ordern kostade och kan inte tas bort.
- En kalkyl som sparats med **Spara som prövad kalkyl** är märkt **Prövat** under typen i listan.
- Listan visar kolumnen **Styckpris** — försäljningspriset delat med kalkylens antal (för en efterkalkyl med det inlevererade antalet, som **Per st** nedan; **—** för en preliminär efterkalkyl eller när inget inlevererats), alltid härlett vid visning.
- Var materialkostnaden hämtas (standardpris eller huvudleverantörens pris) och påslagens storlek ställs in under **System → Kalkyler**, se [System & inställningar](/hjalp/system#kalkyler). Faller kalkylen tillbaka på ett annat pris än det valda visas en varning per rad.

**Efterkalkyl** görs från tillverkningsorderns detaljsida när ordern är klar, och listas här per order.

- Även dess kedja visas med **Totalt** och **Per st** — delat med det **inlevererade** antalet, inte orderns antal.
- En efterkalkyl som görs medan ordern är öppen är preliminär och har ingen **Per st**-kolumn, och inte heller en order där inget inlevererats.
- En efterkalkyl som sparades innan avvikelseanalysen fanns delas med orderns antal.

> **Exempel:** TO-1042 gällde 10 diskbänkar, men bara 8 levererades in. Kedjan i efterkalkylen summerar till 9 600 kr, så **Per st** blir 9 600 / 8 = 1 200 kr, inte 960 kr.

#### Kalkylspecifikation

Klicka på **Förkalkyl** eller **Efterkalkyl** i typkolumnen för att öppna **Kalkylspecifikation** — den visar exakt vad som kostade. Ryms inte en tabell på bredden går den att rulla i sidled.

**Överst** står vilka inställningar kalkylen kördes med, så att en gammal kalkyl går att förstå även om inställningarna ändrats sedan dess — inklusive om den kördes som flernivåkalkyl. Efter **generellt påslag** och **materialpåslag** står var procentsatsen kom från: *(företaget)*, *(varugruppen)* eller *(prövat)*. Kalkyler sparade före nivåerna visas som *(företaget)*.

**Material och lego** — en rad per komponent med antal, enhet, à-pris, belopp och **Priskälla**.

- Tjänsteartiklar i strukturen räknas som legokostnad och märks **lego**. Ett omräknat halvfabrikat märks **halvfabrikat** och har priskällan **Beräknat (flernivå)**.
- Har raden fått ett annat pris än det valda står **standardpris (fallback)**, eller **inget pris** när komponenten helt saknar pris och räknats som 0.
- Ett leverantörspris i annan valuta har under priskällan priset i valutan och kursen det räknades om med, till exempel *2,50 EUR · kurs 11,50* — à-priset och beloppet är i kronor.
- I en efterkalkyl med standardpris eller leverantörspris står också dagen priset togs, till exempel *uttag 2026-03-03*: dagen då komponenten senast togs ut på ordern.

**Operationer** — en rad per operation med timmar, **Ställtid**, timkostnad, lönebelopp, TO-procent, TO-belopp och **varav ställ/st** (ställtidens kostnad delad med kalkylens antal — det är den andelen som gör styckpriset lägre vid större kalkylantal).

- Förkalkylen räknar ställtid plus stycktid gånger antalet.
- Efterkalkylen räknar den tid som faktiskt rapporterats, varje dag till den dagens timkostnad. Har timkostnaden ändrats under tiden visar raden snittet.
- Är tiden registrerad som **Ställ** och **Produktion** (se [Tidrapporter](/hjalp/tillverkning#tidrapporter)) visar efterkalkylen verklig ställtid och ställkostnad per styck som förkalkylen. Annars, och på kalkyler sparade innan uppdelningen infördes, visas **—** i de kolumnerna. Ställ och stycke för sig finns i **Avvikelseanalys** nedan.

**Summering** — hela kedjan från direkt material till försäljningspris, med kolumnerna **Totalt** och **Per st**. Radernas belopp summerar alltid till kedjans direkta kostnader.

- Steget **Halvfabrikat** visas bara när kalkylen faktiskt innehåller ett omräknat halvfabrikat.
- **TO-påslag** står sist i kedjan, efter **Generellt påslag**. Det ingår varken i **Tillverkningskostnad (TVK)** eller **Självkostnad (SVK)** utan läggs direkt på försäljningspriset, utan Affo eller generellt påslag på sig. Beloppet är summan av operationsradernas **TO-belopp** och, i en flernivåkalkyl, halvfabrikatsradernas **TO-belopp**.
- **Materialpåslag** står mellan **Generellt påslag** och **TO-påslag** och visas bara när kalkylen har ett. Det är materialpåslaget på direkt material + MO-påslag (plus halvfabrikatens), och det ingår inte heller i TVK eller SVK. Kalkyler sparade innan materialpåslaget fanns har inget.
- Kalkyler sparade innan TO-påslaget flyttades ut ur tillverkningskostnaden visas i den nya ordningen med samma sparade belopp. Summan är fortfarande det sparade försäljningspriset, men deras TVK och SVK läses nu utan TO-påslaget.

**Avvikelseanalys** (bara på en efterkalkyl) — orderns avvikelse mot kalkylerat, i egna tabeller så att tabellerna ovan inte blir bredare. Överst står vilken materialkälla kalkylerat prissattes med och när (T₀, då ordern skapades). Beskrivningen av vad Kalkylerat, Utfall, Pris, Mängd och Påslag betyder står under [Avvikelseanalys](/hjalp/tillverkning#avvikelseanalys) i Tillverkning.

- **Material och lego** — **Kalkylerat antal**, **Kalkylerat à-pris**, **Antal**, **À-pris**, **Pris**, **Mängd** och **varav kassation** (kolumnen visas när något är kasserat). Ett negativt belopp är billigare än kalkylerat.
- **Operationer** — **Planerad ställ (h)**, **Verklig ställ (h)**, **Planerad stycke (h)**, **Verklig stycke (h)**, **Ej uppdelad (h)** och beloppen **Ställ**, **Stycke** och **Ej uppdelad**.
  - Är tiden registrerad som **Ställ** och **Produktion** visas verklig ställ och stycke och avvikelsen delas i **Ställ** och **Stycke**.
  - Saknar tiden typ, helt eller bara för en del av tiden, visar verklig ställ och stycke **—**, **Ej uppdelad (h)** är alla timmar på operationen och hela tidsavvikelsen står under **Ej uppdelad**.
  - **Timpris** — skillnaden mellan timkostnaden de dagar tiden arbetades och timkostnaden vid T₀ — står först och visas bara när någon operation har en sådan skillnad.
  - Legooperationer har en egen tabell med **Kalkylerat**, **Utfall**, **Pris** och **Mängd**.
- **Summering** — Kalkylerat, Utfall och Avvikelse med delarna. Utfall är tillverkningskostnaden i kedjan; öresresten från radernas avrundning står under Påslag.
- En efterkalkyl som sparats före avvikelseanalysen visar *Sparad före avvikelseanalysen — efterkalkylera och spara igen för att få den.*

Kalkyler gjorda innan specifikationen infördes saknar rader och visar **Inga rader sparade för den här kalkylen**; summeringen finns kvar.

#### Pröva påslag

Under **Pröva påslag** i formuläret på fliken **Kalkyl** finns fälten **Generellt påslag (%)** och **Materialpåslag (%)**. De är förifyllda med påslagen som gäller för artikeln: **varugruppens**, och är gruppens fält tomt, **företagets** under **System → Kalkyler** (se [Påslagen](/hjalp/system#paslagen)).

Ändra ett eller båda och klicka **Förkalkylera** för att se vad förkalkylen hade gett med de påslagen. Resultatet visas i panelen bredvid, där kedjans rader för **Generellt påslag** och **Materialpåslag** anger procentsatsen och var den kom från, till exempel *Generellt påslag 40 % (prövat)*.

> **Exempel:** Varugruppen för diskbänkar har 30 % generellt påslag, och du vill se vad 3004 skulle kosta kunden med 40 %. Du skriver 40 i **Generellt påslag (%)** och klickar **Förkalkylera**. TVK och SVK blir desamma som förut, men försäljningspriset blir högre, och kedjan visar *Generellt påslag 40 % (prövat)*.

- Bara de två prispåslagen kan prövas. **MO-, LO-, Affo- och TO-påslagen är alltid de vanliga**, så **Tillverkningskostnad (TVK)** och **Självkostnad (SVK)** är desamma som i en vanlig förkalkyl — det är försäljningspriset som ändras.
- Förhandsvisningen sparar ingenting, och ingenting under **System → Kalkyler** eller på varugruppen ändras. Rör du fälten töms panelen, eftersom siffrorna hörde till de gamla värdena.
- **Spara som prövad kalkyl** (knappen heter så i stället för **Spara kalkyl** när något påslag är ändrat) lägger kalkylen i listan märkt **Prövat**, och öppnar **Kalkylspecifikation**, som visar nivån efter varje påslag, till exempel *generellt påslag 40 % (prövat)*. En prövad kalkyl räknas som en vanlig förkalkyl i övrigt: den kan bli den senaste förkalkylen, men eftersom självkostnaden är densamma ändras varken kortet **Marginal** eller rapporterna.
- **Sätt försäljningspris** på en prövad kalkyl skriver det prövade priset till artikeln, och bekräftelsen säger att kalkylen är prövad. **Sätt standardpris** ger samma värde som i en vanlig kalkyl.
- Läskonton kan göra förhandsvisningen men inte spara den.

#### Föra tillbaka kalkylen till artikeln

Längst ned i **Summering** finns två knappar som för tillbaka kalkylens resultat till artikelregistret.

- De finns bara på en **sparad** kalkyl — förhandsvisningen skriver aldrig något, och siffran ska gå att spåra till en kalkyl som finns kvar och går att öppna.
- Både förkalkyl och efterkalkyl duger som källa. Efterkalkylen är det verkliga utfallet, och dess pris per styck räknas på det inlevererade antalet.
- Knapparna finns inte på en **preliminär** efterkalkyl (ordern är inte klar) eller när inget är inlevererat — gör en ny efterkalkyl när ordern är klar.

Knapparna:

- **Sätt standardpris** skriver kalkylens **tillverkningskostnad (TVK) per styck** till artikelns **Standardkostnad** på fliken Allmänt, och loggar ändringen i standardprishistoriken. Alltså utan TO-påslag, utan Affo-påslag och utan generellt påslag: fältet används även till lagervärdering och till värdet på tillverkningsinleveranser, och omkostnadspåslagen hör inte hemma i ett lagervärde. Kör du knappen nedifrån och upp — halvfabrikaten först, slutartikeln sist — blir också flernivåkalkylen rätt utan att kryssrutan behövs.
- **Sätt försäljningspris** skriver kalkylens **försäljningspris per styck** till artikelns **Försäljningspris**, alltså grundpriset längst ned i [priskedjan](/hjalp/forsaljning).

Båda bekräftas först, eftersom de skriver över ett fält du kan ha satt för hand. Trycker du en gång till utan att kalkylen ändrats läggs ingen ny historikrad till.

Ovanför knapparna står en jämförelse per st för **Standardkostnad** och **Försäljningspris**:

| Kolumn | Visar |
|---|---|
| **Nu på artikeln** | priset som står på artikeln just nu — *Inte satt* om fältet är tomt |
| **Kalkylen** | det knappen skulle skriva |
| **Skillnad** | kalkylen minus det nuvarande, i kronor och under det i procent — *Samma* när de är lika |

Efter **Sätt standardpris** eller **Sätt försäljningspris** visar **Nu på artikeln** det nya priset.

> **Exempel:** Bänken 3004 har **Standardkostnad** 36,20 kr och **Försäljningspris** 69,00 kr. En ny förkalkyl ger TVK 38,49 kr/st och försäljningspris 71,32 kr/st. Jämförelsen visar **Skillnad** +2,29 kr (+6,3 %) på standardkostnaden och +2,32 kr (+3,4 %) på försäljningspriset, så du ser vad knapparna ändrar innan du trycker.

> **Exempel:** Stativet 2008 ingår som halvfabrikat i diskbänken 3004. Du sparar först en förkalkyl på stativet och trycker **Sätt standardpris**, och sedan en förkalkyl på bänken och trycker **Sätt standardpris** där. Bänkens kalkyl läser då stativets nya standardkostnad, utan att **Räkna om underliggande nivåer** behövs.


#### Marginal

Kortet **Marginal** överst på fliken ställer artikelns **Försäljningspris** mot den senaste sparade **förkalkylens** självkostnad per styck (SVK — utan TO-påslag, materialpåslag och generellt påslag), och visar **täckningsbidraget** och täckningsgraden.

- Efterkalkyler räknas inte in — de beskriver en enskild tillverkningsorders utfall, inte vad artikeln kostar att sälja idag.
- Saknas antingen priset eller en sparad förkalkyl står det i kortet vilket av dem som fattas. Ingenting antas: en artikel utan kalkyl har en *okänd* kostnad, inte kostnaden noll.

> **Exempel:** Diskbänken 3004 har **Försäljningspris** 12 400 kr, och den senaste förkalkylen gav SVK 9 300 kr per styck. Kortet visar täckningsbidraget 3 100 kr och täckningsgraden 25 %.

### Revisioner

Fliken samlar artikelns revisionsregister och ritningarnas filer. Den har två kort: **Artikelrevisioner** och **Ritningar**.

**Artikelrevisioner** — artikelns egna revisioner (t.ex. A, B, C) med valfri **Kommentar**. Högst en revision är **Aktiv** åt gången och märks så i kolumnen **Status**.

- Lägg till med **+ Ny revision**: fyll i **Revision** och eventuellt **Kommentar (valfritt)**.
- Den första revisionen blir aktiv automatiskt. Finns det redan revisioner avgör bocken **Gör den till aktiv revision** (förvald) om den nya tar över.
- Menyn **⋯** på raden har **Aktivera** (flyttar markeringen till raden), **Ändra** (revisionsbeteckning och kommentar) och **Ta bort**. Tas den aktiva bort är ingen revision aktiv tills du aktiverar en annan.
- Artikelrevisioner har ingen fil — filerna hör till ritningarna.

**Ritningar** — artikeln kan ha flera frivilliga **ritningsnummer**.

- **+ Ny ritning** lägger till ett. Med **Första revision (valfritt)** får ritningen sin första revision på samma gång, och då kan också dess fil väljas.
- Varje ritningsnummer visas med sin aktiva revision bredvid numret och har sitt eget revisionsregister med samma regler som artikelrevisionerna: **+ Ny revision** vid ritningsnumret och **⋯** på raderna.
- **⋯** vid ritningsnumret har **Byt ritningsnummer** och **Ta bort ritningen**, som även tar bort dess revisioner och deras filer.

**Fil på ritningsrevisionen** — varje ritningsrevision kan ha en fil (PDF, JPEG eller PNG, högst 20 MB) i kolumnen **Fil**.

- Välj den i dialogen **Ny revision**: **Fil (valfritt)** laddar upp en ny, och **eller välj bland artikelns filer** tar en av filerna under fliken Filer.
- Eller välj den i efterhand med **⋯ → Lägg till fil** / **Byt fil** (den gamla filen tas då bort).
- **⋯ → Ta bort filen** tar bort filen men behåller revisionen, och **Ta bort** på revisionen tar bort filen också.

**Vilken fil som följer med:** bara den **aktiva** revisionens fil skickas och skrivs ut av sig själv —

- på tillverkningsordern (i den revision ordern byggs efter, se [Ritningar och revisioner](/hjalp/tillverkning#ritningar-och-revisioner))
- i legoinköpets mejl
- när ritningar bifogas offert, orderbekräftelse, förfrågan och inköpsorder.

En äldre revisions fil följer aldrig med, men öppnas med länken i kolumnen **Fil** — därifrån kan den skrivas ut när den behövs.

> **Exempel:** Ritningen R-3004 har revision 1 och 2, och revision 2 är aktiv. En ny tillverkningsorder på diskbänken 3004 får revision 2:s PDF på arbetsordern. Revision 1:s fil ligger kvar och kan öppnas med länken i kolumnen **Fil**, men följer aldrig med av sig själv.

Övrigt:

- Samma revisionsbeteckning kan inte förekomma två gånger på samma artikel respektive ritning ("Den revisionen finns redan."), och samma ritningsnummer kan inte läggas två gånger på samma artikel ("Artikeln har redan det ritningsnumret.").
- En fil som redan hör till en annan revision kan inte väljas ("Filen hör redan till en annan ritningsrevision.").
- Artikelrevision, ritningsnummer och ritningsrevision kan också läsas in med [artikelimporten](#importera-artiklar) (utan filer).
- Utan skrivbehörighet till artiklar visas registren utan knappar och menyer; filerna går fortfarande att öppna.

Med systeminställningen **Visa revisioner på dokument** (se [System](/hjalp/system)) skrivs aktiv artikelrevision och ritningsnummer med aktiv ritningsrevision ut per orderrad på offert, orderbekräftelse, inköpsorder och förfrågan.

### Filer

Överst ligger [produktbilderna](#produktbilder). Under **Ritningar och andra filer** ligger ritningar och andra dokument som hör till artikeln.

- Välj fil med filväljaren så laddas den upp direkt.
- Klicka på filnamnet för att öppna den och **Ta bort** för att koppla bort den.
- Kolumnen **Ritning** visar vilken ritningsrevision en fil hör till, t.ex. *R-1001 rev 2 · gällande* eller *· äldre* (se [Revisioner](#revisioner)). En fil utan ritning hör till artikeln i stort.

Regler:

- Tillåtna format: **PDF, JPEG, PNG och DXF**, max **20 MB** per fil.
- Vilka utskrifter och mejl en fil följer med på väljer du med kryssrutorna i listan, se [Filer som följer med på dokument](#filer-som-foljer-med-pa-dokument).

**DXF-filer.** En **DXF**, till exempel den utbredda plåten för en [plåtdetalj](#platdetalj-och-dxf), bifogas i mejlen och skickas till legoleverantören som de andra filerna. Den kan däremot inte skrivas ut, visas inte i terminalen och kan inte vara en ritningsrevisions fil. Därför har den ingen kryssruta i kolumnen **Tillverkning**.

Webbläsaren kan inte visa en DXF. Klickar du på namnet öppnar gawd i stället en egen bild av ritningen, med **Area utan hål**, **Yttermått**, **Hål** och skikten som i [Läs in DXF](#platdetalj-och-dxf). **Ladda ner** sparar filen och **Stäng** stänger bilden. Det gäller också DXF-filerna i panelen **Ritningar och filer** i beredningen och på raden **Ritningar** i artikelöversikten.

#### Produktbilder

Bilder som visar artikeln för kunder, till exempel i en webbutik. De är skilda från ritningarna och följer aldrig med på en utskrift eller i ett mejl.

- Välj en eller flera bilder med filväljaren så laddas de upp direkt. De ska vara JPEG eller PNG, max **20 MB** per bild. En artikel kan ha 20 bilder.
- Den första är **Huvudbild**. Ändra ordningen med pilarna, eller välj **Gör till huvudbild** i menyn **⋯**.
- Klicka på en bild för att se den stor. **Ta bort** finns i menyn **⋯**.

Ligger en produktbild redan bland de andra filerna väljer du **Flytta till Produktbilder** i menyn **⋯** på raden. Då försvinner den därifrån och följer inte längre med på utskrifter och mejl, och inte på de operationer där den är vald. En fil som hör till en ritningsrevision går inte att flytta.

> **Exempel:** Diskbänken 3004 har ritningen R-3004 och tre foton bland filerna. Fotona flyttas till **Produktbilder**, och fotot rakt framifrån blir huvudbild. Ritningen ligger kvar och följer med på tillverkningsordern som förut.

#### Filer som följer med på dokument

I listan **Ritningar och andra filer** kryssar du i vilka dokument varje fil ska följa med på. Valet görs en gång på artikeln och gäller sedan varje order.

| Kolumn | Filen följer med på |
| --- | --- |
| **Tillverkning** | tillverkningsorderns utskrift, även arbetsordern i terminalen |
| **Inköp** | förfrågan och inköpsorder, på utskriften och i mejlet |
| **Försäljning** | offert och orderbekräftelse, på utskriften och i mejlet |

- Ett kryss sparas direkt.
- På utskriften ligger filerna sist, i samma PDF som ordern. En PDF:s sidor behåller sin storlek, så en ritning i A3 förblir A3, och en bild blir en sida.
- I mejlet bifogas filerna var för sig.
- Ligger artikeln på flera rader kommer filen med en gång.
- En ritnings val hör till **ritningsnumret**. Nästa revision får därför samma val som den förra. Bara den gällande revisionens fil följer med, och en äldre revisions fil visar *–* i kolumnerna.
- Plocklista, följesedel och faktura får aldrig några filer.
- Kryssen styr inte vad du kan öppna. Terminalens ritningsknappar och listan på tillverkningsordern visar alla filer som gäller för ordern.

**Från början** är **Tillverkning** och **Inköp** ikryssade och **Försäljning** inte, så att en ritning aldrig går till en kund utan att ni har valt det. Vad som är ikryssat på nya filer och nya ritningsnummer ändras under **Nya filer följer med på** (se [System](/hjalp/system#dokument)).

**Ändra för en enskild utskrift eller ett mejl.** Bredvid orderns **Skriv ut** står till exempel *2 filer följer med utskriften · Ändra*. Klicka på den, kryssa i eller ur och välj **Skriv ut** eller **Ladda ner PDF**. I mejldialogen finns samma lista. Ändringen gäller bara den utskriften eller det mejlet och sparas varken på ordern eller på artikeln.

**Legorader** får alltid sin ritning, på utskriften och i mejlet, vad du än har kryssat i. Se [Lego-operationer](#lego-operationer).

> **Exempel:** Diskbänken 3004 har ritningen R-3004, *monteringsanvisning.pdf* och *kalkylunderlag.pdf*. På kalkylunderlaget kryssar du ur både **Tillverkning** och **Inköp**, och på R-3004 kryssar du i **Försäljning**. Tillverkningsordern skrivs nu ut med ritningen och monteringsanvisningen, och kunden får bara ritningen med orderbekräftelsen. När R-3004 får revision 3 följer den med på samma dokument.

## Kopierat

**Kopierat** är din egen arbetslista med artiklar. Du fyller den från de ställen där du hittar artiklar och använder den sedan där ett urval behövs — rutinen [Förkalkylera flera](#forkalkylera-flera) kan läsa listan som urval.

- Listan är **personlig**: ingen annan ser den, och den ligger kvar tills du tömmer den eller ersätter den — även efter utloggning. Den rymmer högst 5 000 artiklar; blir det fler avvisas kopieringen och ingenting läggs till.
- Artiklarna ligger i den ordning de kopierades. En artikel som redan finns i listan behåller sin plats.
- Du behöver ingen skrivbehörighet för att använda listan, och även ett konto som är **Endast läsning** kan kopiera.

> **Exempel:** Plåtpriset har höjts, och du vill räkna om diskbänkarna. Du söker på *diskbänk* i artikelregistret och klickar **Kopiera alla träffar (N)**. Sedan väljer du **Kopierat** som urval i [Förkalkylera flera](#forkalkylera-flera) och räknar om alla på en gång.

### Kopiera artiklar

Det finns tre ställen:

- **Artikelregistret** — markera rader och klicka **Kopiera (N)**, eller klicka **Kopiera alla träffar (N)** för att kopiera hela den aktuella sökningen med dess filter (alla sidor, inte bara de rader som visas).
- **Inköpsförslag och Tillverkningsförslag** — markera rader och klicka **Kopiera artiklar (N)**. Artiklarna på de markerade raderna kopieras en gång var; se [Orderförslag och Skapa ordrar](/hjalp/tillverkning#orderforslag-och-skapa-ordrar).
- **Artikelns struktur** (fliken Beredning) — **Kopiera komponenterna** kopierar strukturens komponenter, se [Beredning](#beredning).

Innehåller **Kopierat** redan artiklar frågar systemet *Kopierat innehåller N artiklar.* med tre val:

- **Lägg till** — de nya läggs sist.
- **Ersätt** — listan töms och fylls med de nya.
- **Avbryt**.

Är listan tom läggs artiklarna till direkt. Efteråt visas beskedet *N artiklar i Kopierat.* (eller *1 artikel i Kopierat.*) med det nya antalet.

### Sidan Kopierat

**Artiklar & lager → Kopierat** (`/artiklar/kopierat`) visar hela din lista i den ordning artiklarna kopierades, med löpnummer, **Artikelnummer** (länk till artikelkortet), **Benämning**, **Typ** och **Status** (**Aktiv** eller **Inaktiv**). Sidan är öppen för alla som har någon meny, även ett konto som är **Endast läsning**. Sidhuvudet visar antalet, till exempel *12 artiklar i listan — i den ordning de kopierades*.

- **Lägg till artikel** — sök fram en artikel i fältet överst och välj den; den läggs sist i listan och beskedet *A-100 lades till sist. 13 artiklar i Kopierat.* visas. Finns artikeln redan säger sidan *A-100 finns redan i Kopierat och behåller sin plats.* Fler artiklar på en gång kopierar du från artikelregistret, inköps- och tillverkningsförslagen eller en artikels struktur (se ovan).
- **Ta bort** på raden tar bort den artikeln ur listan; markera flera rader och klicka **Ta bort markerade (N)** i sidhuvudet för att ta bort dem på en gång. Rubrikens kryssruta markerar alla.
- **Förkalkylera Kopierat** öppnar [Förkalkylera flera](#forkalkylera-flera) med **Kopierat** som urval.
- **Töm Kopierat** tar bort alla artiklar ur listan, efter en bekräftelse. Artiklarna i sig påverkas aldrig — listan är bara en lista.

### Visa Kopierat i artikelregistret

I artikelregistret visar kryssrutan **Kopierat (N)** i verktygsraden bara artiklarna i din lista (adressen får `?copied=true`), sorterade som registret. Sökning och övriga filter fungerar som vanligt inom listan, och antalet ovanför tabellen följer. Knappen **Visa Kopierat** öppnar [sidan Kopierat](#sidan-kopierat) med listan i kopieringsordning.

### Förkalkylera Kopierat

När filtret **Kopierat (N)** är på visas länken **Förkalkylera Kopierat**. Den öppnar [Förkalkylera flera](#forkalkylera-flera) med **Kopierat** som urval. Samma knapp finns på sidan Kopierat.

### Ta bort och tömma

När filtret **Kopierat (N)** är på i artikelregistret:

- Markera rader och klicka **Ta bort ur Kopierat (N)** för att ta bort dem ur listan.
- **Töm Kopierat** tar bort alla artiklar ur listan, efter en bekräftelse. Artiklarna i sig påverkas inte.

Samma sak går att göra på [sidan Kopierat](#sidan-kopierat). Raderas en artikel försvinner den också ur alla listor.

## Förkalkylera flera

**Artiklar & lager → Förkalkylera flera** (`/artiklar/forkalkylera`) förkalkylerar många artiklar i ett svep:

1. Du väljer ett urval.
2. Du tittar på siffrorna.
3. Du sparar de rader du vill behålla.

Sidan kräver behörigheten **Artiklar** eller **Tillverkning**. Varje artikel räknas exakt som med **Förkalkylera** på artikelns flik [Kalkyl](#kalkyl).

Vill du i stället jämföra hur färdiga tillverkningsordrar faktiskt kostade mot kalkylerat, se [Efterkalkylera flera](/hjalp/tillverkning#efterkalkylera-flera).

### Urval

Välj mellan två urval:

- **Kopierat (N)** — artiklarna i din egen lista [Kopierat](#kopierat), i den ordning de kopierades. Länken **Visa och ändra** bredvid öppnar [sidan Kopierat](#sidan-kopierat), där du ser listan och kan lägga till och ta bort artiklar. Valet är avstängt när listan är tom; texten *Kopierat är tomt* länkar då till artikelregistret och till sidan Kopierat. Länken **Förkalkylera Kopierat** i artikelregistret och på sidan Kopierat öppnar sidan med Kopierat valt.
- **Filter** — sektionen **Filtrera** med **Artikelnummer**-intervall, **Varugrupp**, **Typ** (**Alla**, **Tillverkad**, **Köpt** eller **Tjänst**, förvalt **Tillverkad**), **Artikelkod** och kryssrutan **Bara aktiva** (förvalt på). Konfiguratormallar ingår aldrig.

**Artikelnummer**-intervallen: varje rad har fälten **Från** och **Till**.

- Båda är inklusive. Jämförelsen sker tecken för tecken, så "A-10" sorteras före "A-9", precis som i listan.
- Medan du skriver visar fälten artiklar som matchar på artikelnummer eller benämning, som när du söker en artikel i artikelregistret. Klickar du på en träff, eller väljer den med piltangenterna och **Enter**, fylls dess artikelnummer i.
- Du kan också skriva ett nummer som inte finns som artikel, till exempel början av en nummerserie.
- Lämnas ett av fälten tomt är intervallet öppet åt det hållet. En rad med båda fälten tomma begränsar ingenting.
- Med **+ Lägg till intervall** lägger du till fler rader (högst 20), och ✕ på raden tar bort den — en rad finns alltid kvar.
- En artikel tas med när den ligger i **något** av intervallen. Varugrupp, typ, artikelkod och **Bara aktiva** gäller därutöver för alla.

> **Exempel:** Era färdiga produkter har nummer i serien 3000–3099 och stativen i 2000–2099. Du lägger två intervall, **Från** 3000 **Till** 3099 och **Från** 2000 **Till** 2099, och låter **Typ** vara **Tillverkad** och **Bara aktiva** vara ikryssad. Urvalet blir alla aktiva tillverkade artiklar i de två serierna, men inga köpta artiklar som råkar ha nummer där.

Högst 500 artiklar kan förkalkyleras åt gången. Blir urvalet större visas ett felmeddelande och ingenting beräknas — snäva in det med artikelnummerintervall, varugrupp eller artikelkod.

**Visa urval** listar artiklarna som urvalet träffar — **Artikelnummer** (länk till artikeln), **Benämning** och **Typ**, i den ordning de förkalkyleras — utan att räkna något. Då kan du kontrollera urvalet innan du startar ett stort jobb.

- Överst står hur många artiklar urvalet har (*Urvalet har 37 artiklar*).
- Har urvalet fler än 500 artiklar säger en notis att det måste snävas in, och listan visar de första 500.
- Ändrar du urvalet försvinner listan, så den aldrig visar ett gammalt urval. **Dölj** stänger den.

### Antal

Varje artikel räknas med antalet i **sin senaste sparade förkalkyl**. Har artikeln ingen förkalkyl används **Antal när förkalkyl saknas** (förvalt 1). Kryssrutan **Räkna om underliggande nivåer** fungerar som på kortet.

Antalet går också att ändra **per rad** i tabellen: skriv ett nytt värde i radens **Antal** och tryck Enter eller lämna fältet, så räknas just den raden om med det antalet (under fältet står *räknar om…* medan det pågår).

- Ett eget antal vinner över både den senaste förkalkylens och **Antal när förkalkyl saknas**.
- Det ligger kvar när du klickar **Förkalkylera** igen.
- Esc ångrar ett värde du inte har lämnat än.

> **Exempel:** Diskbänken 3004 förkalkylerades senast för 10 st, och stativet 2008 har ingen förkalkyl alls. Med **Antal när förkalkyl saknas** 1 räknas bänken för 10 st och stativet för 1 st. Skriver du 20 i stativets **Antal** räknas raden om för 20 st, och anmärkningen blir *eget antal*.

### Tabellen

Klicka **Förkalkylera** (knappen visar **Beräknar…** medan det pågår). Inget sparas ännu. Tabellen har en rad per artikel:

- **Artikelnummer** (länk till artikelkortet) och **Benämning**. Eventuella varningar från kalkylen står under benämningen.
- **Antal** — ett fält du kan ändra, med anmärkningen *senaste förkalkyl*, *valt antal* eller *eget antal* som visar var antalet kom ifrån.
- **TVK/st** — tillverkningskostnaden per styck.
- **Förra TVK/st** med datum, och **Ändring** i kronor och procent. Ändringen visas bara när det finns en tidigare förkalkyl; en höjd kostnad är röd och en sänkt grön.
- **Standardpris** och **Försäljningspris** — artikelns nuvarande värden.
- **Pris/st** — förkalkylens försäljningspris per styck.

En artikel som inte går att kalkylera visar felet under benämningen och kan inte markeras. Alla övriga rader är markerade från början; rubrikens kryssruta markerar eller avmarkerar alla. Ovanför tabellen står en sammanfattning, till exempel *12 artiklar, varav 1 med fel*.

### Spara markerade

**Spara markerade (N)** sparar en ny **Förkalkyl** på varje markerad artikel.

- Antalet är det som visas i tabellen. Räknas en rad om när du klickar, väntar sparandet in den.
- Inställningen för underliggande nivåer är densamma som i förhandsvisningen.
- Knappen syns bara för dig som får spara kalkyler.
- Kalkylerna räknas om vid sparandet, så ändrade priser sedan förhandsvisningen kommer med.

Två kryssrutor, båda av från början, gör mer i samma svep:

- **Sätt standardpris** — artikelns standardpris sätts till den sparade kalkylens TVK per styck, som **Sätt standardpris** på kortet.
- **Sätt försäljningspris** — artikelns försäljningspris sätts till kalkylens pris per styck, som **Sätt försäljningspris** på kortet.

Ett pris på 0 skrivs aldrig härifrån.

- En köpt artikel utan struktur, eller en vars komponenter saknar pris, får TVK/st 0. Raden varnar redan i förhandsvisningen (*TVK/st är 0 — standardpris och försäljningspris sätts inte vid Spara*).
- Vid sparandet sparas kalkylen, men priserna lämnas orörda och artikeln listas bland felen.
- Vill du ändå sätta 0 gör du det på artikelkortet.

Är någon av dem ikryssad frågar systemet först, till exempel *Spara 12 förkalkyler och sätta standardpris och försäljningspris för 12 artiklar?*.

Efteråt visas *N förkalkyler sparade.* tillsammans med hur många standardpriser och försäljningspriser som sattes.

- Misslyckas en artikel listas den med orsak; de övriga påverkas inte.
- En artikel vars kalkyl sparades men vars pris inte kunde sättas finns både bland de sparade och i felen.
- Därefter räknas tabellen om automatiskt, så **Förra TVK/st**, **Standardpris** och **Försäljningspris** visar det nya läget.

## Prisjustering

**Artiklar & lager → Prisjustering** (`/artiklar/prisjustering`) ändrar många priser på en gång, med procent eller ett belopp. Sidan finns också under **Försäljning** och **Inköp**, så att den som bara har en av de behörigheterna hittar den:

1. Du väljer vilka priser som ska ändras.
2. Du förhandsgranskar dem.
3. Du genomför justeringen direkt eller planerar den till ett senare datum.

Varje justering får ett nummer (*PJ-1001*) och sparas med alla priser före och efter. Därför går den att följa upp och ångra i efterhand.

Listan visar alla justeringar med **Nummer**, **Pristyp**, **Ändring**, **Urval**, **Gäller från**, **Status** (**Planerad**, **Genomförd**, **Avbruten** eller **Ångrad**), **Rader** och **Skapad av**. Du kan filtrera på status och pristyp. Klicka på numret för att öppna justeringen.

En planerad justering vars datum har passerat utan att den genomförts står som **Planerad, försenad**. Det betyder att något hindrade den. Öppna den och prova **Genomför nu** så ser du felet.

### Pristyp

En justering ändrar en sorts pris. Vill du höja både standardpriset och försäljningspriset gör du två justeringar.

- **Leverantörspris** — priserna i artiklarnas leverantörskatalog (fliken [Inköp](#inkop)), i leverantörens valuta. Staffelpriserna justeras också.
- **Standardpris** — artikelns standardpris. Ändringen syns i prishistoriken.
- **Försäljningspris** — artikelns försäljningspris på kortet. Ändringen syns i prishistoriken.
- **Prislista** — raderna i prislistorna, med staffel, i prislistans valuta. Bara en administratör kan justera prislistor.
- **Kundpris** — kundernas priser per artikel, med staffel. Rabatter i procent, regler på varugrupp och ställpriser ändras inte.

Du ser bara de pristyper du har behörighet att ändra: leverantörspris med **Artiklar** eller **Inköp**, standardpris och försäljningspris med **Artiklar**, kundpris med **Försäljning**.

### Urval

Under **Urval** väljer du vilka priser som ska med. Ett tomt fält begränsar ingenting.

- **Leverantör** — för leverantörspris: just den leverantörens priser. För de andra pristyperna heter fältet **Huvudleverantör** och väljer artiklar som har leverantören som huvudleverantör.
- **Artikelkod** och **Sök** — artikelnummer, benämning eller leverantörens eller kundens artikelnummer, som i artikelregistret.
- **Varugrupp** och **Artikeltyp** — kryssa en eller flera. Ingen markerad betyder alla.
- **Bara aktiva artiklar** — förvalt på.
- **Valuta** — för leverantörspris, prislista och kundpris.
- **Prislista** och **Kund** — för pristyperna med samma namn.

Ett leverantörspris som saknas (inget pris på katalograden) tas inte med.

### Ändring

- **Ändra med** **Procent** eller **Belopp**. Ett positivt värde höjer och ett negativt (med minustecken) sänker. Procent kan vara från −99,99 till 1 000.
- Ett belopp gäller i varje pris egen valuta. Har urvalet priser i flera valutor måste du välja **Valuta** i urvalet, eller använda procent.
- **Avrundning** — **Ingen** (fyra decimaler som priserna sparas), **Öre**, **Hela kronor** eller **Tiotal**. Varje pris avrundas för sig, även staffelpriserna.
- **Gäller från** — förvalt i dag. Ett senare datum planerar justeringen. Ett datum före i dag går inte att välja.
- **Anteckning** — fri text, till exempel varför priserna ändras.

### Förhandsgranska

**Förhandsgranska** visar varje pris som ändras, med **Artikel**, **Benämning**, leverantör, prislista eller kund, **Från antal** (när urvalet har staffelpriser), **Valuta**, **Nuvarande**, **Egen ändring**, **Nytt** och **Ändring**. Inget sparas ännu.

- Alla priser är markerade från början. Avmarkera de som inte ska ändras; rubrikens kryssruta markerar eller avmarkerar alla.
- Ett pris som skulle bli negativt (*Blir negativt*) eller större än ett pris kan vara (*För stort pris*) kan inte markeras.
- *Redan planerad* betyder att priset redan finns i en annan planerad justering. Den som genomförs sist hoppar över priset, eftersom det då inte längre är det gamla.
- Högst 5 000 priser åt gången. Blir urvalet större visas ett felmeddelande — snäva in det.
- Ändrar du urvalet eller ändringen försvinner tabellen, så den aldrig visar gamla siffror. Klicka **Förhandsgranska** igen.

#### Egen ändring

Ska ett pris ändras med en annan procent eller ett annat belopp än resten skriver du det i radens fält **Egen ändring**. Fältet har samma enhet som justeringen: procent när du valt **Procent**, och radens valuta när du valt **Belopp**. Ett tomt fält betyder justeringens ändring, som står i fältet i grått.

- **Nytt** och **Ändring** räknas om direkt, med samma **Avrundning** som resten.
- Varje rad är fristående. Ett staffelpris, en annan leverantör eller en annan kund för samma artikel får sin egen ändring i sin egen rad.
- **0** behåller priset (avrundat).
- Ett pris som justeringens ändring gjorde negativt kan få en egen ändring som fungerar. Raden markeras då.
- Står det något som inte går att använda i fältet, till exempel en procent under −99,99, visas det under **Anmärkning**. **Nytt** och **Ändring** visar då "—", och raden kan inte markeras förrän du rättar eller tömmer fältet.
- Ändrar du urvalet eller ändringen töms fälten.

> **Exempel:** Leverantören höjer med 4 %, men plåten 1012 har ni ett avtal på 2 % för. Du förhandsgranskar med **Procent** 4 och skriver 2 i **Egen ändring** på 1012. **Nytt** visar 1012 höjd med 2 % och alla andra med 4 %. Sammanfattningen ovanför tabellen säger *48 priser, 48 markerade, 1 med egen ändring*.

### Genomför och planera

Knappen under tabellen heter **Genomför** när **Gäller från** är i dag och **Planera** när datumet är senare. Systemet frågar först, till exempel *Planera prisjusteringen? 48 priser ändras 2027-01-01.*

- **Genomför** ändrar priserna direkt.
- **Planera** sparar justeringen som **Planerad**. Priserna ändras automatiskt strax efter midnatt den dag **Gäller från** anger.

De nya priserna räknas fram när du sparar. Har ett pris ändrats sedan du förhandsgranskade sparas ingenting; tabellen visas i stället igen med priserna som de är nu, så att du kan granska och spara på nytt.

> **Exempel:** Leverantören höjer alla priser med 4 % från årsskiftet. Du väljer **Leverantörspris**, leverantören i **Leverantör**, **Procent** 4, **Avrundning** **Öre** och **Gäller från** 2027-01-01, och klickar **Förhandsgranska**. Tabellen visar 48 priser, varav 6 staffelpriser. Du avmarkerar en artikel där ni har ett fast avtalspris och klickar **Planera**. Den 1 januari ändras de 47 priserna. Hade någon i december redan skrivit in ett nytt pris på en av artiklarna, lämnas just det priset orört.

### Justeringen

Kortet visar justeringens **Pristyp**, **Ändring**, **Avrundning**, **Gäller från**, **Status**, **Rader**, **Urval**, vem som skapade den och när, och vem som genomförde, avbröt eller ångrade den. En planerad justering som genomförts på sitt datum står som genomförd *av jobbet*.

Under **Priser** står varje pris med **Tidigare**, **Nytt**, **Ändring** och **Utfall**. Har något pris fått en egen ändring står kolumnen **Egen ändring** också där, och **Ändring** överst säger hur många priser som har det:

- **Väntar** — justeringen är planerad.
- **Genomförd** — priset ändrades.
- **Överhoppad** — priset ändrades inte. **Skäl** säger varför: *Priset har ändrats* (någon har ändrat priset efter att justeringen sparades) eller *Priset finns inte längre* (raden har tagits bort).
- **Ångrad** och **Inte ångrad** — se Ångra nedan.
- **Inte genomförd** — justeringen avbröts innan priset ändrades.

Knapparna överst:

- **Genomför nu** (planerad) — ändrar priserna direkt i stället för på datumet.
- **Avbryt** (planerad) — inga priser ändras. Frågan har knapparna **Behåll** och **Avbryt prisjusteringen**. En avbruten justering kan inte planeras om; gör en ny med samma urval.
- **Ångra** (genomförd) — sätter tillbaka priserna till vad de var före justeringen. Ett pris som har ändrats igen sedan justeringen lämnas orört och står som **Inte ångrad**.
- **Ny med samma urval** — öppnar en ny justering med samma pristyp, urval och ändring, att justera och förhandsgranska. Radernas egna ändringar följer inte med.

Du behöver samma behörighet för knapparna som för att skapa justeringen av den pristypen.

## Artikelöversikt

**Artiklar & lager → Artikelöversikt** (`/artiklar/oversikt`) är artikelns planeringsbild: alla öppna behov och allt inkommande för en artikel, rad för rad i datumordning, med löpande disponibelt antal. Välj artikel i fältet **Artikel** (sökbart på artikelnummer eller benämning). Vald artikel ligger i adressen så sidan kan bokmärkas.

Överst visas:

- artikelnumret med benämning (länk till artikelkortet) och artikeltyp
- **Lagersaldo**, med **varav spärrat** när något står på en [spärrad lagerplats](/hjalp/lager#sparrade-lagerplatser)
- **Styrning**
- **Beställningspunkt** och **Säkerhetslager**, med *används inte (orderstyrd)* när artikeln är orderstyrd
- **Orderkvantitet** och **Avrundning** — antalen med artikelns grundenhet efter värdet, som Lagersaldo
- **Huvudleverantör** med **Ledtid**.

Tabellen har kolumnerna **Datum**, **Typ**, **Order**, **Kund/Leverantör**, **Antal** och **Disponibelt**:

- Första raden är **Lagersaldo idag** — utgångspunkten för kolumnen **Disponibelt**. Finns det saldo på spärrade lagerplatser heter raden **Lagersaldo idag (utan spärrat)** och räknar bara det som är till hands. Begreppet *saldo* används bara för det som faktiskt finns på lager (**Lagersaldo**); **Disponibelt** är vad som finns kvar att förfoga över efter behov och inkommande fram till och med raden.
- Därefter en rad per öppen orderrad, sorterad på datum: kundorderns datum (kundens avsändningsdag — leveransdatumet minus [transportdagar](/hjalp/forsaljning#leveransdagar) — medan kundorderkortet visar leveransdatumet), inköpsorderns förväntade leveransdatum respektive tillverkningsorderns färdigdatum. Rader utan datum visas sist som **Saknar datum**. Samma dag sorteras inkommande före behov.
- **Typ** är en av:
  - **Kundorder**
  - **Inköpsorder**
  - **Tillverkningsorder** — inleverans av artikeln själv
  - **Prognos** — för en prognosstyrd artikel. Numret är t.ex. *Prognos 2026-11 · v.47*, utan länk och i dämpad text, eftersom det inte är en order; se [Prognos](/hjalp/lager#prognos).
  - **Material till TO** — materialrad på frisläppt/pågående order, planerat minus uttaget
  - **Material till planerad TO** — beräknat ur strukturen, precis som i inköps- och tillverkningsförslagen.
- För materialrader visar **Kund/Leverantör** vilken artikel tillverkningsordern gäller. Klicka på den så byter översikten till den artikeln, så att du kan följa behovet uppåt ända till kundordern. Ordernumret i kolumnen **Order** är en länk till orderkortet.
- **Antal** är negativt för behov och positivt för inkommande; **Disponibelt** är den löpande summan från lagersaldot och nedåt. Ett negativt disponibelt antal markeras i rött — det visar när artikeln tar slut.
- Inköpsorder i status **Utkast** räknas med men märks **Utkast**, precis som IO-utkast i inköps- och tillverkningsförslagen.
- Raden **Ritningar** under artikelhuvudet listar artikelns filer från fliken **Filer** som länkar som öppnas i ny flik. En DXF öppnas i stället som gawds bild av ritningen (se [Filer](#filer)). Saknas filer, eller kunde de inte hämtas, står det **—**.
- Ordernumren i kolumnen **Order** är bara länkar när du får öppna orderkortet; annars visas numret som vanlig text. Kundorder kräver **Försäljning**, inköpsorder **Inköp** och tillverkningsorder **Tillverkning** eller **Tillverkningsorder (läsläge)** — med bara läsläget öppnas kortet i läsläge. Samma sak gäller artikelnumret överst, som kräver **Artiklar**. Se [Behörighetsgrupper](/hjalp/system#behorighetsgrupper).

> **Exempel:** Diskhon 1020 har 12 st i lager. Översikten börjar med **Lagersaldo idag** 12. Den 9:e står **Material till TO** för TO-1042 med −10, och **Disponibelt** blir 2. Den 10:e står en kundorder på 4 reservhoar, och **Disponibelt** blir −2 i rött. Den 12:e kommer en inköpsorder på 20 st, och **Disponibelt** blir 18. Du ser alltså att hoarna tar slut den 10:e, två dagar innan leveransen kommer.

**Datum på materialraderna.** **Material till TO** och **Material till planerad TO** dateras med tillverkningsorderns **startdatum**, alltså färdigdatum minus artikelns ledtid (se **Ledtid (dagar)** ovan) — inte färdigdatumet.

- Har ordern en planerad dag i [planerade dagar](/hjalp/tillverkning#planerade-dagar) som är låst eller påbörjad, eller ligger senare än så, gäller i stället den dagen.
- Utan färdigdatum används planens dag, annars saknar raden datum.

> **Exempel:** TO-1042 ska vara färdig fredag, och diskbänken 3004 har ledtiden 3 arbetsdagar. Är ordern inte låst eller planerad senare behövs diskhoarna från tisdag, och raden **Material till TO** i diskhons översikt står på tisdagen.

**Vad som räknas** avgörs av samma regler som i [Tillverkningsförslag](/hjalp/tillverkning#tillverkningsforslag):

- kundordrar i status **Bekräftad**/**Under tillverkning** (inte offerter)
- öppna inköpsordrar (legorader undantagna)
- tillverkningsordrar i status **Planerad**/**Frisläppt**/**Pågår**.

Det sista disponibla antalet är därför detsamma som förslagslistornas **Netto** för artikeln, med skillnaden att härlett behov från ännu inte skapade orderförslag inte ingår — översikten visar bara verkliga ordrar. Förfrågningar och offerter visas inte.

### Visa förslag

Kryssrutan **Visa förslag** till höger om artikelnamnet lägger till det inköps- och tillverkningsförslagen planerar men som ännu inte är ordrar. Då ser du behovet som ett förslag beställs eller tillverkas mot:

- **Material till förslag** — materialet till ett orderförslag på en artikel högre upp i strukturen, en rad per förslag. Raden är daterad med förslagets senaste startdatum, samma datum som inköps- och tillverkningsförslagen räknar med. **Order** visar förslagets vecka (t.ex. *Förslag v.50*), eller kundordern när förslaget är en konfigurerad kundorderrad. **Kund/Leverantör** visar artikeln förslaget gäller, och ett klick byter översikten till den.
- **Orderförslag** — artikelns egna förslag som inkommande, daterade med behovsdatumet och med huvudleverantören för inköp. Ett förslag vars senaste datum har passerat märks **Passerat**.

- Typen står i kursiv stil eftersom raderna inte är ordrar.
- Med förslagen slutar **Disponibelt** på det antal som inköps- och tillverkningsförslagen lämnar artikeln med.
- För en [prognosstyrd](/hjalp/lager#prognos) artikel förbrukar materialet till förslag prognosen precis som i inköps- och tillverkningsförslagen.
- Raden ovanför tabellen säger när förslagen beräknades.

I [Inköpsförslag och Tillverkningsförslag](/hjalp/tillverkning#orderforslag-och-skapa-ordrar) är **Visa förslag** ikryssad från början, och antalen du skriver i fälten **Förslag** och **Antal** räknas in direkt. Ett ändrat förslag får sitt nya antal, och materialet till det räknas om i komponenternas översikter. Ett sådant antal är understruket med prickar, och när du pekar på det visas det föreslagna antalet. På sidan Artikelöversikt och i panelen på andra sidor är rutan inte ikryssad från början.

> **Exempel:** Tillverkningsförslag föreslår 10 diskbänkar 3004 vecka 50, men ingen order är skapad än. I diskhons översikt syns behovet först när du kryssar i **Visa förslag**: då kommer raden **Material till förslag** med *Förslag v.50* och 3004 i **Kund/Leverantör**.

### Panelen i listor och kort

Artikelöversikten finns också som en **flyttbar panel** som öppnas ovanpå den sida du arbetar i, utan att du lämnar den.

Ikonknappen **Artikelöversikt** (tre rader) finns efter artikelnumret i Inköpsförslag, Tillverkningsförslag, tillverkningsorderlistan, artikelregistret, lagersaldolistan och på inköps- och kundorderkortens rader, samt uppe till höger på artikelkortet.

- Panelen ligger kvar medan du fortsätter arbeta i listan. Klicka på en annan rads knapp så byter panelen till den artikeln, eller byt artikel direkt i panelens fält **Artikel**.
- I [Inköpsförslag och Tillverkningsförslag](/hjalp/tillverkning#orderforslag-och-skapa-ordrar) följer en öppen panel dessutom raden du klickar på eller står i med markören.
- Dra i panelens huvud för att flytta den och i hörnet nere till höger för att ändra storleken, till exempel så att panelen får plats bredvid listan du arbetar i. Läget och storleken sparas i webbläsaren.
- **Öppna sida** går till sidan ovan med samma artikel, och **Stäng** (eller Esc) stänger panelen.
- På en smal skärm visas panelen i stället som ett ark längst ned på skärmen.

Samma panel visar också översikter över inköpsorder, kundorder och tillverkningsorder, och **Eget fönster** i panelhuvudet flyttar den till ett separat fönster som följer det du klickar på — se [Översikter och översiktsfönstret](/hjalp/komma-igang#oversikter-och-oversiktsfonstret).

## Importera alla filer

Exportfilerna från ett annat system läses in på en gång under **System → Importera och exportera**. Knappen **Importera** i artikelregistret öppnar samma sida. Stegen **Filer**, **Kontrollera** och **Resultat** beskrivs i [Importera och exportera](/hjalp/importera).

Så känns artikelfilerna igen:

| Fil | Känns igen som |
|---|---|
| Artikellistan och dess delexporter (planering, extra benämning) | **Artiklar** |
| Enheter-filen | **Enheter** |
| Operationslistan | **Operationer** |
| Materiallistan | **Struktur** |
| Prislista Inköp (vanlig och stafflad) | **Inköpspriser** |
| Prislista Försäljning (vanlig och stafflad) | **Kundpriser** |
| En lista med artikelnummer, prislista och pris — utan kund eller leverantör | **Prislistepriser** |
| En lista med artikelnummer och alternativ lagerplats | **Alternativa platser** |
| En lista med lagerplatser utan artikelnummer, t.ex. exporten från Lager → Lagerplatser | **Lagerplatser** |
| En lista med artikelnummer, lagerplats (eller lagerställe) och antal (eller saldo) | **Lagersaldon** |

Nivålistan känns inte igen. Ta bort den ur listan.

Artikelfilerna läses in i den här ordningen, hur de än släpps: lagerplatser → artiklar → enheter → alternativa platser → operationer → struktur → inköpspriser → prislistepriser → kundpriser → lagersaldon. Bland flera artikelfiler kommer de med en kolumn för benämning först, eftersom bara de kan skapa nya artiklar. En delexport som Extra-fält kompletterar sedan.

> **Exempel:** Du flyttar över från ett tidigare system och släpper artikellistan, Materiallistan och Operationslistan på en gång. Materiallistan innehåller stativet 2008, som bara finns i artikellistan. Kontrollen visar ändå inget fel för stativets strukturrader, eftersom artikelfilen läses in först och skapar stativet.

## Importera artiklar

Artikelfilen läses in under **System → Importera och exportera**, se [Importera och exportera](/hjalp/importera). Sidan visar vad som ändras innan något sparas. Mallens kolumner förklaras i [Importmallar](/hjalp/importmallar#artiklar).

**Artikelnummer** är obligatoriskt. Övriga kolumner:

- **Benämning** (krävs för nya artiklar), **Artikeltyp**, **Enhet**, **Varugrupp (kod)**, **Artikelkod**, **Standardpris**, **Försäljningspris**, **Vikt (kg)**, **Ytbehandling**, **Färg**, **Extra benämning** och **Aktiv**
- planeringsfälten **Beställningspunkt**, **Säkerhetslager**, **Styrning**, **Prognosstyrd**, **Spårning** (Ingen/Batch/Serienummer; kräver att [Använd batch- och serienummer](/hjalp/lager#batchnummer-och-sparbarhet) är på), **Ledtid (dagar)**, **Orderkvantitet**, **Avrundning** och **Partiformningsregel**
- revisionsfälten **Artikelrevision**, **Ritningsnummer** och **Ritningsrevision** (se nedan)
- inköpsfälten **Antal per förpackning** och **Leverantörsnr** (se nedan)
- lagerfälten **Huvudplats: lager** och **Huvudplats** (se nedan).

Kända rubriker (t.ex. "Artikelnummer", "Artikelbenämning", "Art.nr") känns igen av sig själva. Valet **Standardtyp** (Köpt/Tillverkad/Tjänst) under **Val för filen** används för nya artiklar när kolumnen Artikeltyp saknas eller cellen är tom.

Det som saknas i registren skapas i samma import. Kontrollen räknar upp det efter **Skapas samtidigt**:

- Okända enheter skapas med koden som namn.
- Okända varugruppskoder skapas på samma sätt om de är 1–4 siffror, annars blir raden fel. En ny varugrupp får momssatsen 25 %.
- En okänd artikelkod skapas med koden som både kod och namn.
- Heter en annan varugrupp eller artikelkod redan så får den nya namnet med ett löpnummer efter, t.ex. **3 (2)** — byt namn i registret efteråt.

Regler att känna till:

- **Allt eller inget.** Har en rad fel läses ingenting ur filen in. Varningar stoppar aldrig importen.
- **Tomma celler skriver aldrig över.** Vid uppdatering lämnas fält med tom cell orörda; vid ny artikel lämnas de tomma/med standardvärde.
- **Försäljningspris** är artikelns grundpris vid försäljning (kr per grundenhet). 0 är ett pris på 0 kr.
- **Huvudplats: lager** och **Huvudplats** sätter artikelns huvudplats. En plats som saknas skapas, **`***`** betyder ingen huvudplats, och en inaktiv eller spärrad plats kan inte väljas som ny huvudplats.
- **Artikeltypen tolkas ur flera stavningar.** Andra värden ger felet "Okänd artikeltyp".
  - "Tillverkad" och "M" ger Tillverkad.
  - "Köpt", "P" och "K" ger Köpt.
  - "Tjänst" och "Lego" ger Tjänst.
  - "Fiktiv" och "F" ger Tillverkad med fantomflaggan (se nedan).

  **"Fiktiv" (eller "F") är ett vanligt namn på en fantomartikel** och ger en **tillverkad** artikel med **fantomflaggan** satt — se [Artikeltyper](#artikeltyper). Att fiktiva artiklar blir tillverkade är avsiktligt: en fantomartikel löses upp till sina komponenter och måste därför ha en struktur, och fliken **Beredning** finns bara på tillverkade artiklar. Valet **Standardtyp** åsidosätts alltså av en Fiktiv-cell.
- **Artikeltyp, fantomflagga och enhet ändras aldrig på befintliga artiklar.** Avviker filens värde från artikelkortet visas en varning och det gamla värdet behålls (enhetslåset — se avsnittet om enheter).
- Nya artiklar utan mappad enhet får grundenheten **st**, och lagerplatsen sätts till **\*\*\*** precis som när en artikel skapas för hand.
- Belopp och vikter tolkas med svenskt decimalkomma ("1 234,56"), och **Aktiv** förstår Ja/Nej, 1/0 och true/false.
- Samma artikelnummer två gånger i filen ger fel på den andra raden.
- **Revisioner och ritningar** (se [Revisioner](#revisioner)):
  - **Artikelrevision** blir artikelns aktiva revision och läggs till om artikeln saknar den. Den tidigare aktiva ligger kvar som inaktiv, och kontrollen varnar med "Aktiv artikelrevision byts från A till B".
  - **Ritningsnummer** läggs till om artikeln saknar det; artikelns andra ritningsnummer ligger kvar.
  - **Ritningsrevision** blir den aktiva revisionen för ritningsnumret på samma rad och läggs till om den saknas. Utan ritningsnummer på raden blir det felet "Ritningsrevision kräver ett ritningsnummer på samma rad".
  - Importen tar aldrig bort en revision eller ett ritningsnummer, och samma fil en gång till ändrar ingenting.
  - Eftersom ett artikelnummer bara får förekomma en gång per fil importeras en artikels övriga ritningar i en ny körning.
- **Textformatera nummerkolumner i Excel.** Ett artikelnummer som `0042` lagras annars som talet 42 och importeras med den stavningen.
- **Delexporter av artikellistan** (utan benämningskolumn) läses in som rena uppdateringar: matchningen sker på artikelnummer och bara filens kolumner skrivs.
  - **Planering** (rubrikerna **Nettovikt**, **Beställningspunkt**, **Säkerhetslager**, **Orderkvantitet**, **Avrundningsantal**, **Styrning**, **Partiformningsregel** och **Ledtid** känns igen): vikten går till **Vikt (kg)** och planeringsfälten till Lager-flikens [Planering](#lager).
    - **Styrning** läses som **Lagerstyrd** eller **Orderstyrd**.
    - Ett **0** i filen betyder "ingen" och tömmer fältet.
    - **Orderkvantitet importeras bara på rader där Partiformningsregel är "Fast orderstorlek"** — med "Mot behov" är planeringen rent behovsstyrd, och en importerad orderkvantitet skulle göra artikeln till en multipelköpare här. En orderkvantitet som hoppas över (regeln är något annat eller tom) ger varningen "Orderkvantitet hoppades över — Partiformningsregel är inte Fast orderstorlek" på raden. Är kolumnen Partiformningsregel inte mappad tas orderkvantiteten som den är.
    - **Avrundningsantal** med fler än 3 decimaler avrundas med en varning.
    - **Ledtid** (hela dagar) hamnar där artikeltypen säger: en tillverkad artikel får den som **Ledtid (dagar)** på Lager-flikens planering, en köpt artikel som huvudleverantörens ledtid på Inköp-fliken, och en tjänst får ingen ledtid. Saknar den köpta artikeln huvudleverantör blir det varningen "Ledtiden importerades inte — artikeln har ingen huvudleverantör (importera Leverantörsnr först)". Importera därför filen med **Leverantörsnr** (Inköp och Ritningsnummer) före Planering; fliken **Alla filer** gör det av sig själv.
    - **Min. kvantitet**, **Säkerhetstid**, **Årsvolym** och de övriga planeringskolumnerna importeras inte (orderkvantiteten fungerar redan som minsta antal).
    - Exporten har ingen kolumn för **Prognosstyrd** — lägg till den i filen eller använd importmallen: **Ja** eller **Nej** (även 1/0), och en tom cell lämnar en befintlig artikels val orört.
  - **Extra benämning** (rubrikerna **Artikelnummer**, **Extra benämning**, **Färg**): färgen går till **Färg** och extra benämning till fältet **Extra benämning**. Radbrytningar i cellen behålls, och en text på mer än 2 000 tecken ger ett radfel. En tom cell lämnar artikelns befintliga text orörd.
  - **Inköp och ritningsnummer** (rubrikerna **Antal/kolli (Inköp)** och **Leverantörsnr** känns igen, liksom revisions- och ritningskolumnerna ovan):
    - Antalet går till **Antal per förpackning** på Inköp-fliken (0 tömmer fältet).
    - Leverantören blir artikelns **förvalda leverantör** på Inköp-fliken. Saknar artikeln en rad för leverantören läggs den till utan pris — priserna kommer med [inköpsprislistan](/hjalp/inkop#importera-inkopspriser) — och den tidigare förvalda leverantören ligger kvar men är inte längre förvald.
    - Leverantören måste redan finnas, annars blir raden ett radfel (se [Importera leverantörer](/hjalp/inkop#importera-leverantorer)).

> **Exempel:** Planeringsfilen har tätningslisten 1031 med Orderkvantitet 100 och Partiformningsregel "Mot behov". Orderkvantiteten importeras inte, och raden får varningen "Orderkvantitet hoppades över — Partiformningsregel är inte Fast orderstorlek". Stativet 2008 är tillverkat och har Ledtid 5 i samma fil, så det får **Ledtid (dagar)** 5 på Lager-fliken.

## Importera alternativa enheter

Filtypen **Enheter** läser exporten **Artikellista, Enheter** — en rad per artikel och enhet, med rubrikerna **Enh.**, **Omr.faktor**, **Inköpsorder** och **Kundorder**. De känns igen automatiskt. Förvald, Materialuttag, Rapportera inleverans, Packa för leverans, Rapportera utleverans, Lagerrapportering och Statistik importeras inte.

Kolumner: **Artikelnummer**, **Enhet** och **Omräkningsfaktor** är obligatoriska; **Inköpsenhet (Inköpsorder)** och **Försäljningsenhet (Kundorder)** är valfria.

Filen läses in under **System → Importera och exportera**, se [Importera och exportera](/hjalp/importera). Mallens kolumner förklaras i [Importmallar](/hjalp/importmallar#alternativa-enheter).

- **Raden med omräkningsfaktor 1 är artikelns grundenhet** och hoppas över — bara alternativa enheter importeras (de ligger på artikelkortets Allmänt-flik under **Enheter**).
  - Avviker den radens enhet från artikelns grundenhet visas en varning; grundenheten ändras aldrig av importen.
  - Står **Inköpsorder** eller **Kundorder** = Ja på grundenhetens rad blir grundenheten artikelns inköps- respektive försäljningsenhet igen. En alternativ enhet som en tidigare import valde tas alltså bort som förval.
- **Faktorn inverteras.** Filens Omr.faktor är antal *grundenheter per en alternativ enhet*. gawd lagrar det omvända — *alternativa enheter per grundenhet* — med sex decimaler. Samma enhet som grundenheten med en annan faktor än 1 är ett fel.
- **Inköpsorder** respektive **Kundorder** = Ja på en alternativ rad gör enheten till artikelns **Inköpsenhet** respektive **Försäljningsenhet** (förvalet på inköps- och kundorderrader). Två enheter med samma flagga på en artikel är ett fel, även när den ena är grundenhetens rad.
- Okända enhetskoder skapas i enhetsregistret precis som i artikelimporten. Artikeln måste redan finnas.
- En alternativ enhet som redan finns på artikeln får sin faktor uppdaterad; med **Hoppa över rader som redan finns** lämnas den orörd.

> **Exempel:** Rundstål Ø12 har grundenhet kg. Filens rad `m` säger 0,89, alltså 0,89 kg per meter. gawd lagrar det omvända: 1 kg = 1 / 0,89 = 1,123596 m.

Raderna med faktor 1 (en per artikel) står under **Hoppas över** i kontrollen och resultatet. Det är väntat och ingen brist i filen.

## Hoppa över befintliga rader

**Hoppa över rader som redan finns** står under **Val för filen** för varje filtyp. Med rutan ikryssad lämnas det som redan finns helt orört, och bara det nya läggs till. Utan kryss skrivs filens värden in på det som finns.

De överhoppade raderna visas under **Hoppas över** i steget **Kontrollera**, med en orsak. I steget **Resultat** står de i tabellen **Överhoppade rader**:

- **Spara som fil** laddar ner hela listan som en CSV-fil (`overhoppade-…`).
- **Skriv ut** öppnar listan i ett eget fönster och startar utskriften.

Listan på skärmen visar högst 200 rader, men den sparade och den utskrivna innehåller alltid alla.

> **Exempel:** Du har lagt till tre nya operationer i Operationslistan och vill inte att något på de gamla ändras. Med krysset kommer de tre nya in, och resten står under **Hoppas över**.

Krysset gäller bara det som redan finns i gawd.

- **Samma rad två gånger i filen är fortfarande ett fel**, eftersom filen då motsäger sig själv. Undantag: finns posten redan i gawd hoppas båda raderna över.
- Strukturen är ett undantag: där får samma komponent förekomma flera gånger på en artikel, se [Importera artikelstruktur](#importera-artikelstruktur).

## Importera artikelstruktur

Filtypen **Struktur** läser in strukturrader (BOM) — en rad per komponent. Filen läses in under **System → Importera och exportera**, se [Importera och exportera](/hjalp/importera). Mallens kolumner förklaras i [Importmallar](/hjalp/importmallar#artikelstruktur).

Kolumner: **Artikelnummer** (den tillverkade artikeln), **Komponentnummer** och **Antal** är obligatoriska; **Enhet**, **Operation**, **Pos.**, **Artikelbenämning (komponenten)**, **Komponentens artikeltyp** och **Komponentens standardpris** är valfria. De tre sista används bara tillsammans med **Skapa saknade artiklar**.

- **Den överordnade artikeln måste finnas**, i artikelregistret eller i en artikelfil som släpps samtidigt. Ett okänt nummer i kolumnen Artikelnummer blir ett fel — filen bär varken artikeltyp eller enhet för den överordnade artikeln, så den kan inte skapas automatiskt.
- **Skapa saknade artiklar** är en kryssruta under **Val för filen**. Med den ikryssad lägger importen upp de **komponenter** som inte finns i artikelregistret i stället för att stoppa filen. Utan kryss är en okänd komponent fortfarande ett fel.
  - Artikeln skapas ur radens egna kolumner: **Artikelbenämning (komponenten)** (obligatorisk när rutan är ikryssad), **Komponentens artikeltyp**, **Enhet** och **Komponentens standardpris**.
  - En fil med **en enda** benämningskolumn får den mappad automatiskt, oavsett om rubriken heter **Artikelbenämning**, **Benämning** eller **Komponentens benämning**.
  - Saknas typkolumnen eller är cellen tom används valet **Standardtyp**. "Fiktiv" ger en tillverkad artikel med fantomflaggan, precis som i artikelimporten.
  - Enheter som inte finns i enhetsregistret skapas med koden som namn, och den nya artikeln får lagerplatsen `***` — samma regler som i artikelimporten.
  - **Befintliga artiklar ändras aldrig** av strukturimporten: de tre kolumnerna läses bara för komponenter som saknas.
  - Kontrollen räknar upp de nya artiklarna efter **Skapas samtidigt**.
- **Första raden bestämmer.** Nämns samma nya komponent på flera rader skapas den en gång, med första radens uppgifter. Avviker benämning, artikeltyp eller standardpris på en senare rad visas en varning; avviker **enheten** blir raden ett fel — en ny artikel kan bara ha en grundenhet.
- **Enhet** avser en av **komponentens** enheter.
  - Lämnas den tom används komponentens grundenhet.
  - Anges en annan enhet måste den vara upplagd som **alternativ enhet** på komponenten (artikelkortets flik Allmänt), annars stoppas raden.
  - Antalet räknas alltid om till och lagras i komponentens grundenhet.
  - För en komponent som skapas av importen är enheten i stället artikelns **grundenhet**, och antalet räknas inte om.
- **Operation** anger sekvensnumret på en av artikelns egna operationer och styr när materialet dras (se [Koppla komponent till operation](#koppla-komponent-till-operation)).
  - **Finns operationen inte** — antingen för att sekvensnumret saknas på rutten, eller för att artikeln inte har någon rutt alls — importeras raden ändå med en **varning**, men utan koppling: materialet dras då vid slutrapporteringen. Importera därför gärna operationerna före strukturen om kopplingen ska bli rätt.
  - En [kalkyloperation](#kalkyloperationer) kan aldrig förbruka material och avvisas som **fel**, liksom ett värde som inte är ett heltal.
- **Kalkyl** förstår Ja/Nej, 1/0 och true/false; tom cell betyder Nej på en ny rad. Ja gör raden till en [kalkylrad](#kalkylrader-i-strukturen). Kolumnen **End. kal.** i en materiallista känns igen. En rad som är kopplad till en kalkyloperation kräver Kalkyl = Ja, annars blir det ett fel.
- **Pos.** är ritningspositionen på strukturraden, fri text på högst 20 tecken — en längre text blir ett radfel. Kolumnen **Pos.** i Materiallistan hamnar här automatiskt. Se artikelkortets [Beredning](#beredning).
- **Rader som redan finns** uppdateras, eftersom **Uppdatera befintliga strukturrader** är ikryssat från början (nedan). Med **Hoppa över rader som redan finns** lämnas de orörda i stället, se [Hoppa över befintliga rader](#hoppa-over-befintliga-rader). Är inget av dem ikryssat blir raden ett fel med texten "finns redan i strukturen".
- **Samma komponent flera gånger** på en artikel är tillåtet, t.ex. på två positioner (**Pos.**) eller till två operationer — varje filrad blir en egen strukturrad.
  - Kontrollen varnar med "Komponenten K ingår N gånger i strukturen för A" på alla rader för den komponenten.
  - Finns komponenten redan i strukturen paras filens rader ihop med de befintliga: först rader med samma **Pos.**, därefter i tur och ordning. En ihopparad rad räknas som befintlig (fel, överhoppad eller uppdaterad enligt kryssrutorna ovan och nedan), och en filrad som blir över läggs till som ny rad.
  - Strukturen på artikelkortet står i filens radordning, så "i tur och ordning" är samma ordning som i filen den importerades från. Samma fil en gång till med **Hoppa över rader som redan finns** lägger därför inte till något.
- **Uppdatera befintliga strukturrader** (under **Val för filen**) skriver över en komponent som redan ligger i artikelns struktur. Den skriver:
  - filens **antal och enhet**
  - **operationskopplingen** när kolumnen **Operation** är mappad — en tom cell tar då bort kopplingen
  - **Pos.** när cellen är ifylld — en tom Pos.-cell lämnar det sparade värdet orört
  - **Kalkyl** när kolumnen är mappad och cellen ifylld — en tom cell lämnar värdet orört.

  Frisläppta tillverkningsordrar påverkas inte — de behåller sin kopia av strukturen från frisläppet. Kontrollen visar vad som blir annorlunda under **Ändras**. Kryssrutan kan inte kombineras med **Hoppa över rader som redan finns**; kryssar du i den ena släcks den andra.
- **Cirkulära strukturer stoppas.** En rad som skulle göra att en artikel innehåller sig själv, direkt eller via flera led, blir ett fel — även när cirkeln uppstår först av två rader i samma fil.

> **Exempel:** Strukturen för stativet 2008 har benröret två gånger, på Pos. 3 och Pos. 4. Filen har tre rader för röret: Pos. 4, Pos. 3 och Pos. 5. Raderna med Pos. 3 och 4 paras ihop med de befintliga raderna och räknas som befintliga — fel, överhoppade eller uppdaterade enligt kryssrutorna. Raden med Pos. 5 blir över och läggs till som en ny strukturrad.

### Rapporten Materiallista

Rapporten **Materiallista** kan importeras rakt av. Kolumnerna känns igen av sig själva trots att filen använder samma rubrik två gånger:

- **Huvudartikel** blir den överordnade artikeln.
- Den **andra** kolumnen **Artikelnummer** blir komponenten, och den andra **Artikelbenämning** blir komponentens benämning.
- **Artikeltyp**, **Till operation**, **Kvantitet**, **Enhet**, **Pos.** och **Standardpris** hamnar rätt av sig själva.
- Kolumnerna **Pos.** och **End. kal.** hamnar på Pos. respektive Kalkyl av sig själva.

Förslaget syns under **Ändra kolumner**.

Övriga kolumner importeras inte och ska stå på **Importera inte**: **Pgrp**, **Inst.kvant.**, **Extra %**, **Status**, **A**, **Beredare**, **Spärrad (material)**, **Ersättningsartikel**, **Instruktion**, **Filer (material)**, **Villkor**, **Från och med** och **Till och med**.

- Systemets strukturrad har varken spillprocent eller giltighetsdatum.
- Materiallistans **Instruktion** hör till materialraden. Vår kommentar sitter på **operationen** och importeras från Operationslistan i stället (se [Importera operationer](#importera-operationer)).

Materiallistan bär allt som behövs för de komponenter som inte kom med i artikelexporten — kryssa i **Skapa saknade artiklar** så läggs de upp under importen.

## Importera operationer

Filtypen **Operationer** läser in rutter — en rad per operation. Filen läses in under **System → Importera och exportera**, se [Importera och exportera](/hjalp/importera). Mallens kolumner förklaras i [Importmallar](/hjalp/importmallar#operationer).

Kolumner:

- **Artikelnummer**, **Sekvensnr** och **Resurs** är obligatoriska.
- **Ställtid** och **Stycktid / Tid per enhet** krävs på varje rad med en vanlig resurs (se nedan).
- **Tidsenhet**, **Cykeltid**, **Beskrivning**, **Kalkyl**, **Kommentar**, **Packinstruktion**, **Legoleverantör**, **Ställpris**, **Styckpris** och **Transportkostnad** är valfria.

Regler per kolumn:

- **Artikeln måste redan finnas.** Är den inte tillverkad importeras operationen ändå, men med en varning — den används inte vid tillverkning.
- **Resurs** är resursens tresiffriga kod (se **Tillverkning → Resurser**). Resursen måste finnas i registret. Excel gör gärna om `007` till `7`; importen fyller på med nollor igen, men textformatera kolumnen om du vill vara säker.
- Rapporten **Operationslista** känns igen automatiskt: **Produktionsgrupp** blir Resurs, **Op.** blir Sekvensnr, **Operationens benämning** blir Beskrivning, **Instruktion** blir Kommentar, **Enhet** blir Tidsenhet, och **Ställtid**, **Stycktid** och **Endast kalkyl** hamnar rätt. (**Artikelbenämning** importeras däremot inte — det är artikelns namn, inte operationens.) Resurserna måste finnas, eller finnas med i en resursfil i samma import. Operationsfilen skapar dem inte.
- **Ställtid** och **Stycktid** krävs för operationer på en vanlig resurs: en sådan rad utan någon av tiderna — kolumnen omappad eller cellen tom — blir ett radfel. Saknar momentet ställtid skriver du `0`, eftersom ett gissat värde skulle slå igenom i förkalkylen utan att synas. Legooperationer har inga tider, så filen behöver inte tidskolumnerna för dem.
- **Lego-operationslistan** (exporten **Operationslista, Lego**) känns också igen automatiskt som **Operationer**. Kolumnerna blir samma fält som i operationsdialogen för legoresurser (där heter legoleverantören **Leverantör**, se [Lego-operationer](#lego-operationer)):
  - **Produktionsgrupp** blir Resurs (en legoresurs)
  - **Leverantör** blir **Legoleverantör**
  - **Ställkostnad** blir **Ställpris**
  - **Styckkostnad** blir **Styckpris**
  - **Transportkostnad** blir **Transportkostnad**.

  Leverantören måste finnas i registret; en tom cell ger legoresursens egen leverantör på en ny operation. Ställpriset avrundas till 2 och styckpriset till 4 decimaler, med en varning. Resursens och leverantörens namnkolumner, **Legoartikelnummer**, **Kötid**, leveransadressen och **Färg** importeras inte. Står lego-kolumnerna på en rad med en vanlig resurs ignoreras de med en varning. Med **Uppdatera befintliga operationer** skrivs bara ifyllda lego-celler, och en operation som flyttas från en legoresurs till en vanlig resurs får sina lego-uppgifter tömda, som i dialogen.
- **Tidsenhet** säger i vilken enhet de två tidskolumnerna är skrivna:

  | Tidsenhet | Ställtid | Stycktid | Visningsenhet |
  |---|---|---|---|
  | inte mappad eller tom cell | minuter | minuter per styck | |
  | **minuter/enhet** | minuter | minuter per styck | |
  | **antal/timme** | timmar | antal styck per timme | **st/h** |
  | **timmar/enhet** | timmar | timmar per styck | |
  | **sekunder/enhet** | sekunder | sekunder per styck | **sek/st** |

  - Operationslistan exporteras normalt med **antal/timme**. Importen räknar om: 0,2 h blir 12 min, 360 st/h blir 0,1667 min/st.
  - En okänd enhet blir ett radfel, aldrig en gissning.
  - En rad med antal/timme och stycktid 0 sparas som 0 min/st med en varning, eftersom 0 st/h saknar mening.
  - Lagringen är alltid minuter — se [Tidsenhet på operationen](#tidsenhet-pa-operationen).
  - På en **legoresurs** sätts tiderna alltid till 0 (med en varning om filen hade tider), precis som i dialogen.
- **Cykeltid** är operationens produktiva tid per styck (se [Cykeltid på operationen](#cykeltid-pa-operationen)). Operationslistans kolumn **Cykeltid** hamnar här — den lästes tidigare som ett alias för Stycktid, men gör inte det längre.
  - Den räknas om med **samma Tidsenhet som Stycktid** (med antal/timme är 120 st/h lika med 0,5 min/st).
  - 0 eller en tom cell betyder ingen cykeltid, och på en **legoresurs** ignoreras den.
  - Med **Uppdatera befintliga operationer** skrivs bara en ifylld cell (0 tömmer cykeltiden).
- **Beskrivning** är operationens namn (operationslistans **Operationens benämning**), max 255 tecken — en längre text blir ett radfel. En kolumn med rubriken **Beskrivning** hamnar här, inte i Kommentar. Se [Beskrivning på operationen](#beskrivning-pa-operationen).
- **Kalkyl** förstår Ja/Nej, 1/0 och true/false; tom cell betyder Nej. Se [Kalkyloperationer](#kalkyloperationer).
- **Kommentar** är operationens fritext (operationslistans **Instruktion**), max 1000 tecken — en längre text blir ett radfel.
  - Kryssrutan **Skriv ut kommentaren på arbetskortet** under **Val för filen** avgör om texterna skrivs ut på utskriften **Skriv ut TO**. Filen bär ingen egen kolumn för valet, så det gäller alla rader som har en kommentar.
  - Utan kryss sparas kommentaren men skrivs inte ut. Krysset kan sättas per operation efteråt på artikelkortet, se [Kommentar på operationen](#kommentar-pa-operationen).
- **Packinstruktion**, max 1000 tecken — en längre text blir ett radfel, aldrig en tyst avkortning. Se [Packinstruktion på operationen](#packinstruktion-pa-operationen).
- **Rader som redan finns** (samma artikel och sekvensnummer) uppdateras, eftersom **Uppdatera befintliga operationer** är ikryssat från början (nedan). Med **Hoppa över rader som redan finns** lämnas de orörda i stället, se [Hoppa över befintliga rader](#hoppa-over-befintliga-rader). Är inget av dem ikryssat blir raden ett fel.
- **Uppdatera befintliga operationer** (under **Val för filen**) skriver över en operation som redan finns.
  - Den skriver filens **resurs, ställtid, stycktid, tidsenhet och Kalkyl**, samt **beskrivning, kommentar och packinstruktion** för de celler som är ifyllda. En tom textcell lämnar det sparade värdet orört.
  - Utskriftsvalet för kommentaren följer kryssrutan **Skriv ut kommentaren på arbetskortet** bara på rader som har en kommentar som skiljer sig från den sparade. En oförändrad kommentar, som i en export som läses in igen, behåller sitt utskriftsval.
  - Det är så en rutt som importerats med fel tidsenhet rättas: läs in Operationslistan igen med kryssrutan i, så räknas tiderna om enligt **Enhet**-kolumnen.
  - En operation som har material kopplat till sig kan inte märkas Kalkyl — raden blir ett fel tills operationskopplingen tagits bort på strukturraden, precis som på artikelkortet.
  - Kontrollen visar vad som blir annorlunda under **Ändras**, med värdet före och efter.
  - Frisläppta tillverkningsordrar påverkas inte — de behåller sin kopia av operationerna från frisläppet.
  - Kryssrutan kan inte kombineras med **Hoppa över rader som redan finns**; kryssar du i den ena släcks den andra.

> **Exempel:** Operationslistan har **Enhet** antal/timme, och svetsningen av diskbänken 3004 har Ställtid 0,5 och Stycktid 5. Importen läser det som 0,5 timmar ställ och 5 bänkar i timmen, och sparar 30 min ställtid och 12 min/st med visningsenheten **st/h**. Hade kolumnen Tidsenhet inte varit mappad hade samma rad blivit 0,5 min ställtid och 5 min/st — då kör du om filen med **Uppdatera befintliga operationer** och mappad Tidsenhet.

## Importera material

Materialregistret kan läsas in från Excel eller CSV. Klicka **Importera** i **Material**, eller öppna **System → Importera och exportera**. Det kräver en administratör. Mallen och exporten har samma kolumner, se [Importmallar](/hjalp/importmallar).

**Benämningen** avgör vilket material raden gäller:

- Finns benämningen redan uppdateras de celler som är ifyllda. En tom cell ändrar ingenting.
- Har flera material samma benämning avgör **Materialnummer** vilket som menas.
- Finns materialet inte skapas det.

**Andra beteckningar** skrivs i en cell med semikolon emellan och standarden först: `AISI 304; SS 2333`. Har standarden flera ord skrivs ett kolon efter den: `DIN EN: 1.4301`. En ifylld cell ersätter alla materialets beteckningar.

Raderna kan också gälla material ur gawds materiallista. Det du ändrar ligger kvar när du hämtar listan igen, som när du ändrar på sidan.

> **Exempel:** Er stålleverantör räknar rostfritt med handelsdensiteten 8,0. Exportera **Material**, fyll i **Handelsdensitet (kg/dm³)** på de rostfria raderna och släpp filen under **Importera**. Kontrollen visar *Handelsdensitet – → 8* på just de materialen.

## Material och densitet

**Artiklar & lager → Material** (`/artiklar/material`) är registret över material med två densiteter i kg/dm³:

- **Fysisk densitet** — materialets verkliga densitet, som ger den verkliga vikten (t.ex. ur en volym från CAD, för frakt och lyft).
- **Handelsdensitet** — det värde stålhandeln räknar *teoretisk vikt* med när den prissätter och fakturerar per kg. Det är en konvention och inte den verkliga densiteten.

Vanliga handelsdensiteter:

| Material | Handelsdensitet |
|---|---|
| Kolstål och konstruktionsstål (S235, S355 m.fl., även varmförzinkat) | 7,85 |
| Austenitiskt rostfritt (1.4301, 1.4404 m.fl.) | 8,00 — fast 1.4301 egentligen väger omkring 7,9 |
| Aluminium | 2,70 |

Rostfri plåt 0,5 × 2000 × 1000 mm väger därför 8,0 kg i handeln.

> **Exempel:** Plåten 1012 är 1,5 × 1000 × 2000 mm i 1.4301, alltså 3 dm³. Handeln räknar 3 × 8,00 = 24,0 kg och fakturerar efter det. Den verkliga vikten, som spelar roll för frakt och lyft, är 3 × 7,9 = 23,7 kg.

Balk och standardprofiler (HEA, IPE, UPE, L-profil …) räknas inte med densitet: katalogens kg/m sparas på artikeln som **Vikt per meter (kg/m)** på fliken [Allmänt](#allmant). Står leverantörens kg/m där för ett rör, en stång eller en plåt gäller den i stället för den teoretiska vikt som räknas med handelsdensiteten. Vilket material en artikel är gjord av och vad den väger står under [Material och form på artikeln](#material-och-form-pa-artikeln).

En leverantör kan ha en egen handelsdensitet för ett material — fakturans vikt bygger på leverantörens siffra. gawd väljer handelsdensitet i den här ordningen:

1. **leverantörens** för materialet
2. annars **materialets handelsdensitet**
3. annars **fysisk densitet**.

Om registret:

- Listan kan sökas på benämning, materialnummer, andra beteckningar, standard och kategori, och filtreras på **Källa** (**gawds lista** eller **Egna**).
- Inaktiva material visas med **Visa inaktiva**.
- Kolumnen **Artiklar** visar hur många artiklar som är gjorda av materialet.
- Läsa registret får alla med en kontorsbehörighet. Lägga till, ändra och hämta gawds materiallista kräver **Artiklar**, och att ta bort ett material kräver administratör.

### gawds materiallista

**Hämta gawds materiallista** lägger in gawds egen svenska materiallista: 164 material som är vanliga i svenska verkstäder — konstruktionsstål, tunnplåt och rör, seghärdnings-, sätthärdnings-, automat- och verktygsstål, rostfritt, gjutjärn, aluminium, koppar, mässing och brons, plaster och gummi.

- Varje material har benämning, materialnummer (t.ex. 1.4301), standard, kategori, typ, fysisk densitet och [andra beteckningar](#andra-beteckningar).
- Kategorierna och typerna står på svenska. Stålen och legeringarna heter som i standarden (S355J2, X5CrNi18-10, EN AW-6082, CuZn39Pb3), och plasterna och gummit har förkortningen och det svenska namnet, till exempel *PE-HD (polyeten, hög densitet)*.
- Varje densitet och beteckning i listan är bekräftad av två oberoende källor. Material där källorna inte räckte till eller inte stämde överens är inte med ännu, till exempel DX51D och andra förzinkade plåtar, S690QL, gjutstål och gjutaluminium — lägg till dem som egna material så länge.

Knappen kan tryckas igen när som helst:

- Ett material som redan finns uppdateras med listans värden — men **aldrig ett fält som någon har ändrat i gawd**. Sådana fält är märkta **Ändrad** och behåller sitt värde. Efteråt visar gawd hur många material som lades till, uppdaterades och var oförändrade, och hur många som hade ändringar som behölls.
- Den **fysiska densiteten** är materialets verkliga densitet enligt standarden eller tillverkarnas datablad. För plaster och gummi beror densiteten på kvaliteten och blandningen: listans värde gäller en vanlig kvalitet, så ändra det om ditt datablad säger något annat — det skrivs då aldrig över.
- **Handelsdensiteten** fylls i efter stålhandelns regler: 7,85 för konstruktionsstål, tunnplåt och rör och för olegerade seghärdnings-, sätthärdnings- och automatstål (materialnummer 1.0xxx/1.1xxx, t.ex. C45E), 8,00 för austenitiskt rostfritt (1.4301, 1.4401, 1.4404, 1.4541 m.fl.) och 2,70 för aluminium vars densitet ligger högst 0,05 från 2,70. Legerade stål, verktygsstål, gjutstål, gjutjärn, ferritiskt, martensitiskt och duplext rostfritt, de tyngre aluminiumlegeringarna (2024, 7075 m.fl.), koppar och kopparlegeringar, plaster och gummi lämnas tomma — då gäller den fysiska densiteten.
- Ett material ur listan som tas bort kommer tillbaka nästa gång knappen trycks. Avmarkera **Aktivt** för att dölja det i stället.

**Från FreeCAD till gawds lista.** Före version 0.8.37 hämtade gawd materialen ur det fria CAD-programmet FreeCADs materialbibliotek. gawds lista har tagit över de FreeCAD-material som finns i den:

- Vid nästa **Hämta gawds materiallista** får de listans svenska kategori, typ och värden, utom i fält du har ändrat. FreeCADs S335JR blir till exempel S355JR och AlMgSi1F31 blir EN AW-6082.
- FreeCAD-material som inte finns i gawds lista (betong, glas, trä, titan, äldre stålnamn som St E 255 …) tas bort om ingen artikel är gjord av dem, ingen leverantör har en egen handelsdensitet för dem och ingen har ändrat dem. Annars blir de egna material och står kvar som de är.

### Andra beteckningar

Samma material har olika namn i olika länders standarder. X5CrNi18-10 (1.4301) heter till exempel AISI 304 i USA och SS 2333 i den gamla svenska standarden.

Under **Andra beteckningar** i materialets dialog står materialets namn i andra standarder, en rad per beteckning med **Standard** och **Beteckning**.

- **+ Lägg till beteckning** lägger till en rad och **Ta bort** tar bort den.
- Fältet Standard föreslår de vanligaste standarderna med sitt land, till exempel EN (Europa), SS (Sverige), DIN (Tyskland), AISI, UNS och ASTM (USA) och JIS (Japan), men du kan skriva vilken standard som helst.
- Samma beteckning får inte stå två gånger på ett material, och ett material kan ha högst 20 beteckningar.

Beteckningarna står under benämningen i listan. Sökningen hittar materialet på dem, med eller utan mellanslag: *SS 2333*, *SS2333* och *2333* hittar alla X5CrNi18-10. Det gäller också artikelns materialval och kolumnen **Material** i artikelimporten.

**Hämta gawds materiallista** lägger in listans beteckningar: det svenska SS-numret, det äldre tyska DIN-namnet, AISI, UNS, AA och andra.

- Ett par finns med bara när två oberoende källor anger det för materialet.
- Beteckningarna är ofta bara jämförbara och inte identiska: kraven på sammansättning och hållfasthet skiljer sig något mellan standarderna, så materialintyget avgör vid beställning.
- Ändrar du listan märks den **Ändrad**, och Hämta gawds materiallista skriver aldrig över den. **Återställ** hämtar listans beteckningar igen.

### Egna material och ändringar

**+ Nytt material** lägger till ett eget material med **Benämning**, **Materialnummer**, **Standard**, **Andra beteckningar**, **Kategori**, **Fysisk densitet (kg/dm³)** och **Handelsdensitet (kg/dm³)**. Klicka på ett material i listan för att ändra det. På ett material ur gawds lista visas också listans **Typ**, och fält du har ändrat märks **Ändrad**.

Bredvid **Ändrad** står listans eget värde, till exempel *gawds lista: 7,85*. **Återställ** skriver tillbaka listans värde i fältet och tar bort märkningen.

- Därefter följer fältet listan igen vid nästa **Hämta gawds materiallista**.
- Handelsdensiteten återställs till det värde reglerna ovan ger, eller blir tom.
- Står materialet inte längre i listan finns inget att återställa till, och då ändrar du fältet för hand.
- Återställningen syns i händelseloggen som **Återställt till gawds materiallista**.

> **Exempel:** Någon har skrivit 7,90 som handelsdensitet på S235JR. Fältet är märkt **Ändrad** med *gawds lista: 7,85* bredvid, och **Hämta gawds materiallista** låter 7,90 stå kvar. Du klickar **Återställ**, och fältet får 7,85 och följer listan igen.

**Ta bort** i materialets dialog tar bort materialet direkt när ingen artikel är gjord av det.

- Används det på artiklar säger dialogen hur många och ber dig välja det material artiklarna ska flyttas till. **Flytta och ta bort** flyttar alla artiklarna och tar sedan bort materialet i samma steg.
- Vill du behålla kopplingarna kan du i stället avmarkera **Aktivt**: materialet står kvar på artiklarna men kan inte väljas på nya.

### Leverantörernas handelsdensitet

I materialets dialog finns **Leverantörernas handelsdensitet**: välj leverantör, skriv leverantörens handelsdensitet och klicka **Lägg till**; **Ta bort** tar bort den. Det kräver behörigheten **Artiklar** eller **Inköp**.

> **Exempel:** En av era plåtleverantörer räknar 1.4301 med 7,93 i stället för 8,00. Du lägger in 7,93 för den leverantören på materialet. På deras inköpsorder får plåten 1012 då den teoretiska vikten 3 × 7,93 = 23,79 kg, medan andra leverantörer fortfarande räknar med 24,0 kg.

### Material och form på artikeln

Under **Material och form** på artikelkortets flik [Allmänt](#allmant) väljer du artikelns **Material** ur registret och dess **Form**.

- I fältet Material söker du på benämning, materialnummer eller en av materialets [andra beteckningar](#andra-beteckningar), till exempel SS 2333 eller AISI 304. Träfflistan visar kategorin och beteckningarna under varje material.
- Inaktiva material kan inte väljas, men ett material som inaktiverats efter att det valdes står kvar.

Formen bestämmer vilka mått du fyller i:

| Form | Mått (mm) |
|---|---|
| Plåt | **Tjocklek**, **Bredd**, **Längd** |
| Plåtdetalj | **Tjocklek**, **Area (mm²)** — arean utan hål, som **Läs in DXF** räknar ut, se [Plåtdetalj och DXF](#platdetalj-och-dxf) |
| Plattstång | **Bredd**, **Tjocklek**, **Längd per styck** |
| Rundstång | **Diameter**, **Längd per styck** |
| Fyrkantstång | **Sida**, **Längd per styck** |
| Sexkantstång | **Nyckelvidd**, **Längd per styck** |
| Rundrör | **Ytterdiameter**, **Godstjocklek**, **Längd per styck** |
| Fyrkant-/rektangelrör | **Bredd**, **Höjd**, **Godstjocklek**, **Standard**, **Ytterradie**, **Innerradie**, **Längd per styck** |
| Balk/standardprofil | **Längd per styck** — vikten är **Vikt per meter (kg/m)** |

Längden kan lämnas tom när artikeln säljs per meter, per m² eller per kg.

#### Plåtdetalj och DXF

En **Plåtdetalj** är en detalj som skärs ur plåt, till exempel en laserskuren konsol. Formen har bara **Tjocklek** och **Area (mm²)**, som är den utbredda plåtens yta utan hål.

- Vikten per styck är arean × tjockleken × densiteten.
- Vikten per m² är tjockleken × densiteten.
- En plåtdetalj har ingen **Vikt per meter (kg/m)**.

> **Exempel:** En laserskuren konsol i 2 mm 1.4301 har arean 30 000 mm² utan hål. Volymen är 30 000 × 2 = 60 000 mm³, alltså 0,06 dm³. Den teoretiska vikten blir 0,06 × 8,00 = 0,48 kg per styck och den verkliga 0,06 × 7,9 = 0,474 kg.

**Läs in DXF…** räknar ut arean ur DXF-filen med den utbredda plåten:

1. Välj **Plåtdetalj** som **Form** och klicka på **Läs in DXF…**.
2. Välj filen med **Välj DXF-fil…**, eller välj en DXF som redan ligger under [Filer](#filer).
3. gawd ritar upp konturen den hittat och visar **Area utan hål**, **Yttermått** och antalet **Hål**. Kontrollera att bilden och yttermåtten stämmer.
4. **Använd arean** skriver arean i fältet **Area (mm²)**. Den sparas med **Spara**.

Så läses filen:

- Linjer, bågar, cirklar, ellipser, polylinjer och splines kopplas ihop till slutna konturer. Den yttersta konturen är detaljen, och konturerna inuti den är hål. Bågar räknas exakt.
- Öppna linjer räknas inte, till exempel bockningslinjer och märkning. Går en öppen linje utanför detaljen visas en varning, eftersom ytterkonturen då troligen inte är sluten.
- Ändpunkter som ligger närmare varandra än 0,01 mm räknas som samma punkt.
- Har filen flera skikt kan du välja vilka som räknas. Dolda skikt och skikt vars namn liknar bockningslinjer, märkning, text eller mått (BEND, MARK, TEXT, DIM, bock, mått …) är avbockade från början, så att en graverad bokstav inte räknas som ett hål.
- Anger filen ingen enhet läses den som mm, och du kan välja cm, m eller tum i stället. Yttermåtten visar direkt om enheten är fel.
- Har filen flera detaljer väljs den största. Du väljer en annan i listan **Detalj** eller genom att klicka på den i bilden.
- Text, måttsättning och skrafferingar räknas inte. En binär DXF kan inte läsas, så spara den som DXF i textformat (ASCII).

Väljer du filen från datorn sparas den också under [Filer](#filer) när **Spara filen under Filer** är ikryssad. Rutan är inte ikryssad från början om en fil med samma namn och storlek redan ligger där.

En DXF som ligger under [Filer](#filer) kan du titta på när som helst: klicka på filnamnet så ritar gawd upp den på samma sätt, med area, yttermått, hål och skikt. Där finns också **Ladda ner**.

#### Hörnradier på fyrkant- och rektangelrör

Fyrkant- och rektangelrörens **Standard** avgör vilka hörnradier som räknas när radiefälten lämnas tomma:

- **Kallformat (KKR), EN 10219-2** — kallformade konstruktionsrör, KKR, det vanligaste i stålhandeln. Det är förvalet, och ett rör som sparades innan valet fanns räknas så.
- **Varmformat (VKR), EN 10210-2** — varmformade konstruktionsrör, VKR. Hörnen är mindre och röret innehåller alltså mer stål: 120 × 80 × 8 väger 22,6 kg/m som VKR mot 21,4 kg/m som KKR.
- **Precisionsrör, EN 10305-5** — svetsade, kalibrerade precisionsrör med nästan skarpa hörn, oftast med tunt gods.

Radierna beror på godstjockleken t:

| Standard | Godstjocklek | Ytterradie | Innerradie |
|---|---|---|---|
| EN 10219-2 (KKR) | upp till 6 mm | 2t | t |
| EN 10219-2 (KKR) | över 6 upp till 10 mm | 2,5t | 1,5t |
| EN 10219-2 (KKR) | över 10 mm | 3t | 2t |
| EN 10210-2 (VKR) | alla | 1,5t | t |
| EN 10305-5 | upp till 2,5 mm | 0,5t | 0 (skarpt innerhörn) |
| EN 10305-5 | över 2,5 mm | 1,75t | 0,75t |

- Ett tomt radiefält visar det tal som räknas.
- Ytterradien blir aldrig större än halva den minsta sidan.
- Fyller du bara i ytterradien behåller innerradien standardens avstånd till ytterradien: godstjockleken för EN 10219-2 och för EN 10305-5 över 2,5 mm, halva godstjockleken för EN 10210-2 och för EN 10305-5 upp till 2,5 mm.
- Innerradien blir aldrig mindre än 0.

> **Exempel:** Ett KKR 120 × 80 × 8 har godstjockleken 8 mm, alltså raden över 6 upp till 10 mm. Med tomma radiefält räknas ytterradien 2,5 × 8 = 20 mm och innerradien 1,5 × 8 = 12 mm. Skriver du bara ytterradien 18 blir innerradien 18 − 8 = 10 mm.

Standarderna tillåter också att den verkliga ytterradien avviker:

| Standard | Tillåten ytterradie |
|---|---|
| EN 10219-2 (KKR) | 1,6t–2,4t upp till 6 mm, 2t–3t upp till 10 mm, 2,4t–3,6t däröver |
| EN 10210-2 (VKR) | högst 3t |
| EN 10305-5 | högst 1,5t upp till 2,5 mm och högst 2,2t upp till 4 mm; ingen gräns däröver |

En egen ytterradie utanför standardens gränser ger en upplysning under fälten. Den hindrar inte att du sparar, eftersom leverantörers egna profiler kan avvika. För KKR 120 × 80 × 8 är gränserna 2t–3t, alltså 16–24 mm, så en ytterradie på 30 mm ger upplysningen.

#### Vikten på artikeln

Medan du skriver räknar gawd fram:

- **Teoretisk vikt** med materialets handelsdensitet — det handeln prissätter och fakturerar efter. Saknar materialet handelsdensitet räknas den fysiska, och raden säger det. Har artikeln en egen **Vikt per meter (kg/m)** räknas den teoretiska vikten med den i stället, och raden heter **Teoretisk vikt (Vikt per meter)**.
- **Verklig vikt** med materialets fysiska densitet.

**Vikt per meter (kg/m)** — ett tomt fält visar den teoretiska vikten per meter som gawd räknar ur formen, till exempel 21,385 för ett KKR 120 × 80 × 8 i konstruktionsstål. Siffran sparas inte utan följer material, standard och mått.

- Skriver du i stället leverantörens tabellvärde, till exempel 21,4, gäller det som teoretisk vikt — på artikeln och på [inköpsraden](/hjalp/inkop#teoretisk-vikt-och-pris-per-kg), där leverantören fakturerar efter sin tabell.
- Den verkliga vikten räknas fortfarande med den fysiska densiteten, och utan material visas bara den teoretiska vikten.
- Skiljer sig den inskrivna siffran mer än 5 % från den som räknas ur formen visas en upplysning under fälten, till exempel om ett mått har ändrats efter att siffran skrevs. Upplysningen hindrar inte att du sparar.

Vikten visas per meter (plåt och plåtdetalj per m²) och, när längden är ifylld, per styck — en plåtdetalj alltid per styck. Ett rundrör 60,3 × 3,2 i kolstål väger till exempel 4,506 kg/m teoretiskt.

Raden **Verklig vikt per** grundenhet visar vad en grundenhet väger:

- per meter när grundenheten är **m**
- per m² när den är **m2**
- per styck när den är **st**.

**Använd som vikt** skriver den i **Vikt (kg)** under Vikt & mått, som sparas med **Spara**. Med andra grundenheter (förp, l …) räknas ingen vikt per enhet.

> **Exempel:** Plåten 1012 har formen Plåt, 1,5 × 1000 × 2000 mm i 1.4301, och grundenheten st. gawd visar den teoretiska vikten 24,0 kg per styck och raden **Verklig vikt per** st med 23,7 kg. Klickar du **Använd som vikt** hamnar 23,7 i **Vikt (kg)**.

- Vikterna sparas inte på artikeln utan räknas om varje gång, så en ändrad densitet i registret syns direkt.
- Saknas mått som formen behöver, eller är måtten omöjliga (en godstjocklek över halva diametern), säger gawd det och sparar inte förrän det är rättat.

**Kopiera från** → **Information** tar med material och form.

Material, form och mått och **Vikt per meter (kg/m)** kan också läsas in och exporteras med artikelimporten. Kolumnerna heter **Vikt per meter (kg/m)**, **Material**, **Form**, **Form: standard** och **Form: …** för varje mått, se [Importmallar](/hjalp/importmallar#artiklar).

På inköpsordern visar raden artikelns teoretiska vikt med leverantörens handelsdensitet och priset per kg, se [Teoretisk vikt och pris per kg](/hjalp/inkop#teoretisk-vikt-och-pris-per-kg).

## Varugrupper

**Artiklar & lager → Varugrupper** är registret som styr artikelns **kontering och moms**. Varugruppen avgör:

- vilket intäkts- och kostnadskonto en fakturarad bokförs mot (konteringsreglerna sätts per varugrupp och momskod, se [Konteringsregler](/hjalp/ekonomi#konteringsregler))
- vilken **Momssats** artikeln har.

Varje varugrupp har:

- en **kod (1–4 siffror)**
- en **benämning**
- en **Momssats** (**25 %**, **12 %**, **6 %** eller **0 %**, förvalt 25 %)
- en valfri **Beskrivning** (högst 500 tecken, visas som kolumn i listan).

Listan visar momssatsen i kolumnen **Moms**; registret är platt utan huvudgruppsnivå. Skapa med **+ Ny varugrupp**, redigera genom att klicka på namnet.

**Momssatsen följer gruppen.** Artikeln kopplas till varugruppen på artikelkortets Allmänt-flik. **Alla artiklar i en varugrupp får gruppens momssats**: ändrar du **Momssats** på varugruppen följer alla dess artiklar med, och fakturarader ärver satsen som förval.

- En artikel utan varugrupp får 25 %.
- På artikelkortet är **Momssats** därför ett skrivskyddat fält bredvid **Varugrupp** (till exempel "12 % (från varugruppen)" eller "25 % (ingen varugrupp)") — byt varugrupp om artikeln ska ha en annan sats.

**Påslag per grupp.** **Generellt påslag (%)** och **Materialpåslag (%)** är gruppens egna prispåslag för förkalkylen (0–1000, högst två decimaler).

- Är fältet **tomt** — platshållaren visar *Företagets* med värdet, till exempel *Företagets (25 %)* — gäller företagets värde under [System → Kalkyler](/hjalp/system#paslagen). **0** betyder uttryckligen 0 %.
- Fälten avgörs var för sig, så en grupp kan ha eget generellt påslag och ärva materialpåslaget.
- Påslagen gäller bara försäljningspriset: **självkostnaden** och standardpriset påverkas inte.
- Listan visar dem i kolumnen **Påslag**, till exempel *40 % / —* (generellt / material, **—** där gruppen ärver).
- En ändring loggas i händelseloggen som **Påslag ändrade**, och redan sparade kalkyler räknas inte om.
- Att ändra påslagen kräver behörigheten **Artiklar**.

> **Exempel:** Varugruppen 30 *Diskbänkar* har **Generellt påslag (%)** 40 och tomt **Materialpåslag (%)**, som visar *Företagets (25 %)*. En ny förkalkyl på diskbänken 3004 räknar då med 40 % generellt påslag och företagets 25 % materialpåslag, och listan visar *40 % / —*. Bänkens självkostnad blir densamma som utan gruppens påslag.

Fältet **Nummerserie** väljer vilken artikelnummerserie nya artiklar i gruppen får sina nummer ur — standardserien **Artikelnummer** eller en egen artikelserie (se [System → Nummerserier](/hjalp/system#nummerserier)), se [Artikelnummer ur en nummerserie](#artikelnummer-ur-en-nummerserie).

Finns det kostnadsställen har gruppen även **Kostnadsställe (förval)**, som sätts på faktura- och leverantörsfakturarader för gruppens artiklar när inget annat kostnadsställe anges, se [Kostnadsställen och projekt](/hjalp/ekonomi#kostnadsstallen-och-projekt).

## Artikelkoder

**Grunddata → Artikelkoder** (under Inköp, Försäljning eller Artiklar) är ett register för **urval och gruppering i listor**. Artikelkoden påverkar inte kontering eller moms — det gör varugruppen.

Varje artikelkod har en **kod** (högst 20 tecken), en **benämning** (högst 100) och en valfri **Beskrivning** (högst 300 tecken). Kod och benämning är unika.

- **Sätt koden** på artikelkortets Allmänt-flik (fältet **Artikelkod**, **–** tar bort den) och i **Ny artikel**. Vid **Kopiera från** med **Information** förifylls den från förlagan. Importen sätter den från kolumnen **Artikelkod**, se [Importera artiklar](#importera-artiklar).
- **Välj ut på den** med filtret **Alla artikelkoder** i artikelregistret (kolumnen **Artikelkod** visar koden på varje artikel), i [Orderförteckningen](/hjalp/rapporter#orderforteckning) och i [Lagervärderingen](/hjalp/lager#lagervardering), där **Gruppera** också kan sättas till **Artikelkod** så att rapporten delas upp per artikelkod i stället för per varugrupp. Artiklar utan artikelkod samlas under **Utan artikelkod**.
- **Skapa och ändra** kräver behörigheten **Artiklar**. **Ta bort** (administratörer) fungerar som för övriga register: används koden på artiklar visar dialogen vilka, och du väljer en annan artikelkod under **Flytta kopplingarna till** — artiklarna flyttas dit och koden tas bort.

> **Exempel:** Ni ger alla reservdelar artikelkoden RES, oavsett varugrupp — diskhoar, tätningslister och ben. I Lagervärderingen sätter du **Gruppera** till **Artikelkod** och ser direkt vad reservdelslagret är värt, medan konteringen fortfarande följer varugrupperna.
