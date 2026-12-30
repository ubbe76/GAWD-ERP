# Komma igång

gawd|ERP är byggt kring kärnflödet **artikel → lager → inköp/försäljning → tillverkningsorder → tidrapportering → kalkyl**. Den här manualen beskriver alla rutiner. Det här kapitlet tar upp det som är gemensamt för hela systemet: att logga in, att hitta rätt och att arbeta i listor, kort och fält.

## Logga in

gawd öppnas i webbläsaren på serverns adress. Logga in med e-post och lösenord.

Under inloggningsrutan finns temaväljaren, med de ljusa temana **Ljust**, **Fjord**, **Sand**, **Honung** och **Hög kontrast**, de mörka **Mörkt**, **Midnatt**, **Nord**, **Valnöt**, **Te** och **Dracula**, och eventuella egna teman.

- Ett val där sparas bara i webbläsaren, eftersom ingen är inloggad än.
- Valet gäller inloggningssidan och den som loggar in i samma webbläsare utan att ha valt ett eget tema.
- Har du valt ett tema i användarmenyn gäller det i stället så fort du har loggat in.
- När administratören har låst temat visas ingen väljare.

Efter 10 misslyckade inloggningsförsök på samma konto spärras kontot i 15 minuter. Även rätt lösenord avvisas då, med *"För många misslyckade inloggningsförsök — försök igen om … min."* En lyckad inloggning nollställer räkningen.

Spärren skyddar mot lösenordsgissning. Vill en administratör släppa den tidigare räcker det att starta om API:t.

**Spärr per IP-adress.** Står en omvänd proxy framför gawd (nginx, Caddy, Cloudflare Tunnel) och `TRUST_PROXY=1` är satt i `.env` (se README:ns installation), räknas misslyckade försök också per IP-adress:

- Efter 30 misslyckade försök från samma adress, på vilka konton som helst, spärras adressen i 15 minuter. Även rätt lösenord avvisas då, med samma meddelande.
- En lyckad inloggning nollställer bara kontots räkning, inte adressens.
- Utan `TRUST_PROXY` finns bara spärren per konto.

> **Exempel:** gawd står bakom Caddy med `TRUST_PROXY=1`. En dator i lagret har ett gammalt lösenord sparat och försöker logga in på flera konton efter varandra. Efter 30 fel avvisas alla inloggningar från den datorn i 15 minuter, medan kollegornas datorer loggar in som vanligt.

> **Exempel:** Anna har Caps Lock påslaget och försöker tio gånger innan hon märker det. Nu avvisas även rätt lösenord i 15 minuter. Hon kan vänta ut spärren, eller be administratören starta om API:t, till exempel med `sudo gawd omstart` på en server som är installerad med skriptet (se [Kommandot gawd](/hjalp/drift-utveckling#kommandot-gawd)).

### Första gången

gawd har inga förinstallerade konton. Det första kontot skapar du själv, och det blir automatiskt administratör.

1. Gå till `/register` på gawds adress.
2. Fyll i fältet **Engångskod** med koden som API:t skriver i sin logg när det startar (på servern: `docker compose logs api`).
3. Fyll i **Namn**, **E-post** och **Lösenord** och klicka på **Skapa konto**. Du loggas in direkt.

Engångskoden gör att bara den som kommer åt servern kan skapa administratörskontot.

- Koden byts vid varje omstart, om den inte är fast satt som `SETUP_CODE` i `.env`.
- Är gawd installerat med installationsskriptet är koden fast. Skriptet visar den när det är klart, och `sudo gawd kod` visar den igen (se [Installera på en server](/hjalp/drift-utveckling#installera-pa-en-server)).
- Så fort ett konto finns stängs registreringssidan. Fler användare skapas därefter av en administratör under **System → Användare**.

> **Exempel:** gawd är nyinstallerat med skriptet på servern 192.168.1.50, men ingen skrev upp engångskoden. Anna kör `sudo gawd kod` på servern och får koden igen. Hon öppnar `http://192.168.1.50:3000/register`, fyller i koden och sina uppgifter och blir administratör. Sedan lägger hon upp kollegorna under **System → Användare**.

## Navigering

Menyn till vänster, toppremsan överst och statusraden längst ned ser likadana ut på alla sidor. Här står vad som finns var, och hur du tar dig runt med mus och tangentbord.

### Menyn

**Menyn** till vänster har två delar:

- **Ikonlisten** längst ut har sju ikoner: **Start**, **Artiklar & lager**, **Inköp**, **Försäljning**, **Tillverkning**, **Ekonomi & lön** och **System** (endast administratörer). Håller du muspekaren över en ikon visas modulens namn.
- **Modulpanelen** bredvid ikonlisten visar funktionerna i modulen du klickar på, grupperade som på modulens egen sida. Under Försäljning finns till exempel **Order**, **Fakturering**, **Reskontra**, **Rapporter** och **Register**. Du öppnar en funktion genom att klicka på den.

**Start** har **Översikt** och, under rubriken **Favoriter**, dina [favoriter](#favoriter).

Så hittar du det som tidigare hade en egen ikon:

- Lagret finns under **Artiklar & lager**.
- Kvalitet är en grupp under **Tillverkning**.
- Personal och lön finns under **Ekonomi & lön**.
- Rapporterna ligger under modulen de handlar om, se [Rapporter](/hjalp/rapporter).
- **Aviseringar** är klockan och **Hjälp** frågetecknet i [toppremsan](#toppremsan).

Du ser bara de moduler din behörighetsgrupp ger dig (se [Behörighetsgrupper](/hjalp/system#behorighetsgrupper)).

- Panelen byter modul utan att du lämnar sidan du står på.
- Funktionen du står i är markerad i panelen, och modulen den hör till är markerad i ikonlisten.
- Det du använder ofta kan du lägga som genvägar under [Favoriter](#favoriter) i panelen för **Start**.

**Varje modul har en egen färg:** Försäljning är blå, Tillverkning rostfärgad och så vidare. I ikonlisten står modulens ikon i sin färg på en ruta i en ton av färgen, ljus i de ljusa temana och mörk i de mörka. Modulen du står i har rutan fylld med färgen. **Start** hör inte till någon modul och har ingen ruta. Panelen har en markering i samma färg före modulens namn och vid funktionen du står i.

> **Exempel:** Du står i KO-5008 och vill se saldot på diskhon. Klicka på **Artiklar & lager** i ikonlisten. Panelen visar nu modulens funktioner, men kundordern står kvar på skärmen. Klicka på **Saldon** i panelen så öppnas saldolistan.

**Modulens egen sida:** **Översikt** överst i modulpanelen öppnar modulens sida. Där ligger alla dess funktioner i ett rutnät, med en kort förklaring under varje. Rutnätet har samma grupper som panelen. Under **Tillverkning** ligger till exempel **Tillverkningsförslag**, **Beläggning** och **Scheman** i gruppen **Planering**. Funktioner som du inte har behörighet till visas varken i panelen eller i rutnätet.

**Fäll ihop panelen** när sidan behöver mer plats: klicka på ikonen för den modul som panelen redan visar, eller på **«** i panelens överkant. Då syns bara ikonlisten. Ett klick på en modulikon visar panelen igen. Valet sparas på ditt konto.

**Namn under ikonerna** visar modulernas namn i ikonlisten. Du väljer det i användarmenyn eller under [Mina inställningar](#mina-installningar):

- **Av**: bara ikonerna. Namnet visas när du håller muspekaren över ikonen.
- **Liten**, **Normal** eller **Stor**: storleken på texten under varje ikon.

Ikonlisten blir lite bredare med namnen. Valet sparas på ditt konto och gäller också menyn på mobilen.

På **mobilen** och i fönster smalare än en surfplatta ligger menyn bakom knappen med tre streck uppe till vänster.

### Toppremsan

**Toppremsan** överst står kvar när du scrollar, liksom menyn.

- Längst till vänster finns gawds logga, som öppnar **Översikten**.
- Bredvid loggan finns **←** (Tillbaka) och **→** (Framåt), se [Tillbaka till listan](#tillbaka-till-listan).
- Mitt i remsan finns **Sök eller gå till** (se nedan).
- Till höger finns **Favorit**, som lägger till sidan du står på (se [Favoriter](#favoriter)), en klocka för [Aviseringar](/hjalp/aviseringar), ett kuvert för [Meddelanden](#meddelanden), ett frågetecken för **Hjälp** och din användarmeny.

Klockan visar hur många saker det finns att bevaka: en röd siffra när något är rött, annars en gul. Siffran hämtas när sidan har laddats och sedan var femte minut, och ett klick öppnar sidan Aviseringar. Klockan visas bara för den som får öppna Aviseringar.

Kuvertet bredvid klockan visar antalet olästa meddelanden.

Frågetecknet **Hjälp** bredvid kuvertet öppnar manualen. **F1** och hjälpknappen på en sida öppnar hjälpen för just den sidan.

### Sök eller gå till

**Sök eller gå till** mitt i toppremsan öppnar ett sökfält för hela systemet. Du når det också med **Ctrl+K** (**⌘K** på Mac) var som helst i gawd. På mobilen är sökningen ett förstoringsglas bredvid klockan.

- Skriv ett ordernummer, ett artikelnummer, ett kundnamn eller namnet på en sida.
- Från två tecken söker gawd bland kundorder och offerter, inköpsorder, tillverkningsorder, kundfakturor, artiklar, kunder och leverantörer.
- Under **Gå till** visas sidorna vars namn matchar, till exempel *lagervärdering* för Lagervärdering.
- Stora och små bokstäver och å, ä och ö spelar ingen roll.
- Utan söktext visar fältet **Senast öppnade**: de sidor du senast har öppnat i den här webbläsaren. Listan töms när du loggar ut och visar bara sidor du får öppna.
- **↑** och **↓** väljer, **Enter** öppnar och **Esc** stänger.

Du ser bara sidor och register som din behörighetsgrupp ger dig.

> **Exempel:** Storkök Norr ringer och frågar om sin order. Tryck **Ctrl+K** och skriv *5008*. Träffen *KO-5008 · Storkök Norr* visas bland kundordrarna, och du öppnar den med **↓** och **Enter**. Skriver du i stället *storkök* får du även kunderna med det i namnet.

### Sök i manualen

På **Hjälp**, och ovanför varje kapitel, finns fältet **Sök i manualen…**. Skriv ett eller flera ord och tryck **Sök**.

- Träffarna visar kapitel, avsnittsrubrik och ett utdrag med sökorden markerade.
- Ett klick tar dig direkt till avsnittet.
- Alla ord måste finnas i samma avsnitt.
- Stora och små bokstäver och å, ä och ö spelar ingen roll.

### Verktygsraden på dokumenten

På kundorder, offert, inköpsorder, förfrågan, tillverkningsorder och kundfaktura ligger knapparna för dokumentets flöde i en rad överst på kortet, ovanför dokumentets huvud. Det är till exempel **Lägg till rad**, **Bekräfta**, **Ta emot leverans**, **Efterkalkylera**, **Utfärda** och **Ändra status manuellt**.

- Knapparna har var sin ikon. Den gröna huvudknappen, till exempel **Bekräfta** eller **Starta tillverkning**, står sist.
- När du scrollar ned bland raderna står raden kvar under toppremsan och visar då dokumentets nummer och status. På mobilen följer raden med sidan som förut.
- Raden är alltid en rad. Får knapparna inte plats, i ett smalt fönster eller på mobilen, samlas de som inte får plats under **⋯** (Fler åtgärder) sist i raden.
- Huvudknappen ligger alltid kvar, och de mer sällsynta som **Förlorad…** och **Avbryt order** flyttar först.

### Tillbaka till listan

När du har öppnat ett kort från en lista, till exempel en artikel i **Artikelregister** eller en kund i **Kunder**, finns det tre sätt att komma tillbaka. Du behöver inte använda webbläsarens bakåtknapp.

- **Sökvägen** överst på kortet, till exempel **Artiklar & lager › Artikelregister**. Klicka på **Artikelregister** för att komma till listan, eller på **Artiklar & lager** för modulens sida. På kundorder, offert, inköpsorder, förfrågan, tillverkningsorder och faktura står sökvägen till vänster i verktygsraden, följd av dokumentets nummer.
- **Fliken:** klicka på fliken du står i, till exempel **Artikelregister**, så går den tillbaka till listan. Håller du muspekaren över fliken står det i verktygstipset. Se [Flikar](#flikar).
- **←** (Tillbaka) i toppremsan går till sidan du var på innan, och **→** (Framåt) dit igen. Håller du muspekaren över knappen ser du vilken sida den går till.

Listan är **som du lämnade den**: samma sökning, samma filter och samma sortering. Raden du kom från är markerad, så att du ser var du var. I tabellen kan du sedan gå vidare med **↑**, **↓** och **Enter**.

**←** och **→** följer fliken du står i. Varje flik har sin egen historik, så **←** går aldrig tillbaka i en annan flik. Ändrar du bara sökningen, filtret eller sorteringen på en sida räknas det inte som en ny sida, så **←** går till sidan innan och inte genom varje sökning du har skrivit. Har du osparade ändringar frågar gawd först, precis som när du klickar på en länk.

Webbläsarens egen bakåtknapp, musens bakåtknapp och **Alt+←** fungerar som förut. När flera flikar är öppna kan de dock backa i en annan flik än den du står i, så använd hellre **←** i toppremsan.

> **Exempel:** I **Kundorder** har du valt **Visa som tabell**, sökt på *Storkök* och sorterat på leveransdatum. Du öppnar KO-5008, tittar på raderna och klickar sedan på **←**. Listan visar träffarna för *Storkök* i samma ordning, och KO-5008 är markerad. Med **↓** och **Enter** öppnar du nästa order.

### Kortkommandon

Tryck **?** för att se kortkommandona. De flesta gäller bara när du inte skriver i ett fält. **F1** och **Ctrl+S** gäller även i ett fält.

| Tangent | Gör |
|---|---|
| **Ctrl+K** (**⌘K** på Mac) | Öppnar **Sök eller gå till**, var som helst i gawd |
| **F1** | Öppnar hjälpen för sidan du står på |
| **Ctrl+S** (**⌘S** på Mac) | Sparar formuläret du står i |
| **N** | Öppnar sidans **+ Ny …**, till exempel **+ Ny kundorder** |
| **↑** och **↓** | Flyttar en markerad rad i en lista |
| **Enter** | Öppnar den markerade raden |
| **Esc** | Tar bort markeringen |
| **Skift+↑** och **Skift+↓** | Markerar raderna du flyttar över, så att statusraden räknar dem (se [Listor: sök, filter och bläddring](#listor-sok-filter-och-bladdring)) |
| **1**–**9** | Byter flik (se [Flikar](#flikar)) |
| **Högerklick** på en rad | Öppnar radens ⋯-meny, där en sådan finns |

**F1** öppnar samma avsnitt i manualen som sidans **?**-knapp. På en sida utan **?**-knapp öppnas manualens början.

**Ctrl+S** sparar precis som formulärets egen knapp, till exempel orderhuvudet på ett orderkort eller **Lägg till rad**. Frågar formuläret något innan det sparar, som om ordern ska få en ny revision, kommer frågan som vanligt. Webbläsarens egen funktion för att spara sidan används aldrig i gawd, men övriga webbläsargenvägar fungerar som vanligt.

**N:** håller du muspekaren över knappen står kortkommandot i verktygstipset, till exempel *Ny kundorder (N)*.

Högerklickar du på en länk får du webbläsarens vanliga meny, till exempel för att öppna i en ny flik. På sidor som inte är listor, och när en dialog är öppen, fungerar piltangenterna som vanligt.

> **Exempel:** Eva registrerar en leverantörsfaktura och undrar vad ett fält betyder. Hon trycker **F1** medan markören står kvar i fältet, och manualens avsnitt för sidan öppnas. När hon har fyllt i resten sparar hon med **Ctrl+S** utan att leta upp knappen.

### Osparade ändringar

gawd varnar innan du tappar något du har skrivit. Har du ändrat en rad med **Ändra** på en kundorder, offert, inköpsorder eller förfrågan, eller skrivit ett nytt **Planerat färdigdatum** på en tillverkningsorder, utan att spara, frågar gawd *Du har osparade ändringar — lämna ändå?* innan du lämnar sidan eller stänger fliken.

- **Avbryt** låter dig stå kvar med det du skrivit.
- Att bara öppna **Ändra** utan att ändra något räknas inte.

> **Exempel:** Du ändrar antalet på en rad i IO-1024, men innan du har sparat klickar du på en annan inköpsorder i listan. gawd frågar först. Du väljer **Avbryt**, sparar raden och går sedan vidare.

### Användarmenyn

**Användarmenyn** är knappen med dina initialer uppe till höger. Där finns:

- ditt namn och din roll
- **Installera gawd**, när webbläsaren kan installera gawd som program (se [Installera som app](#installera-som-app))
- **Täthet** (se [Listor: sök, filter och bläddring](#listor-sok-filter-och-bladdring))
- **Flikar** (se [Flikar](#flikar))
- **Namn under ikonerna**: namnen i ikonlisten och deras storlek (se [Menyn](#menyn))
- **Favoriter**: var dina favoriter visas (se [Favoriter](#favoriter))
- länken **Mina inställningar** (se [Mina inställningar](#mina-installningar))
- **Tema**: listan med färgteman, grupperad i **Ljusa**, **Mörka** och **Egna** (se [Teman](/hjalp/system#teman))
- vilken version av gawd|ERP du använder, till exempel **Version 0.8.62**
- **Logga ut**.

Klickar du på versionen öppnas versionssidan på gawd.se med vad som är nytt i varje version. Versionen syns också i API:ets `GET /health`.

Temavalet sparas på användaren och följer med mellan datorer. Det gäller på alla sidor, även stämpelterminalen och inloggningen (se [Logga in](#logga-in) för väljaren där).

Administratören kan under **System → Teman** välja ett förvalt tema för företaget, låsa valet (då döljs väljaren) och installera egna teman. De egna temana syns i väljaren bredvid de tre inbyggda.

> **Exempel:** Anna väljer **Mörkt** på kontorsdatorn. När hon loggar in på den bärbara datorn hemma är gawd mörkt där också, eftersom valet följer hennes användare och inte datorn.

### Notiser

Efter en del rutiner visas en kort notis nere till höger med vad som gjordes, ofta med **Ångra** (eller **Ångra…** när det finns något att välja). Det gäller utleverans, inleverans och, på en tillverkningsorder, **Slutför**, **Förbruka**, **Rapportera tid** och **Slutför order**.

- Notisen försvinner efter några sekunder.
- Håller du muspekaren över den stannar den, och **✕** stänger den direkt.
- Ett fel visas längre och i rött.

> **Exempel:** Du tar emot 40 st på IO-1024 och inser direkt att det bara kom 30. Klicka på **Ångra** i notisen medan den syns, så tas inleveransen bort och du kan ta emot 30 st i stället.

### Statusraden och fönstrets namn

**Statusraden** längst ned (på datorn) visar:

- om gawd har kontakt med servern: **Ansluten**, **Sessionen har gått ut** (med en länk till **Logga in**) eller **Ingen kontakt med servern**. Kontakten kontrolleras en gång i minuten.
- vem som är inloggad, med vilken roll
- hur många flikar som är öppna
- versionen.

Mitt i raden står det som gäller sidan du har framför dig:

- i en lista: hur många rader som visas, till exempel *Visar 50 av 340*, eller *340 rader* när alla visas
- de rader du har markerat i listan, med summan av deras belopp och antal (se [Listor: sök, filter och bläddring](#listor-sok-filter-och-bladdring))
- **Sparad** med klockslaget, när du har sparat ett formulär på sidan, till exempel orderhuvudet med **Spara** eller **Ctrl+S**.

> **Exempel:** Du ändrar leveransdatumet i huvudet på KO-5008, trycker **Ctrl+S** och vänder dig om för att svara i telefon. När du tittar igen står **Sparad** med klockslaget mitt i statusraden, så du vet att ändringen gick igenom.

**Fönstrets namn:** webbläsarfliken och fönstret heter som sidan eller dokumentet du står på, till exempel *Kundorder KO-5008 – gawd | ERP*. Då går fönstren att skilja åt i aktivitetsfältet och med **Alt+Tab**.

## Flikar

På en bred skärm öppnas varje funktion i en egen **flik** i raden ovanför sidan, ungefär som i ett program: **Översikt**, **Kundorder**, **Artikelregister** och så vidare. Statusraden längst ned visar hur många flikar som är öppna.

Varje flik har en linje i sin moduls färg överst och ikonen i samma färg, så du ser vilken modul fliken hör till. **Grunddata**, som finns under flera moduler, har samma färg som **Artiklar & lager**. **Översikt**, **Hjälp** och tilläggens egna sidor har ingen färg.

### Öppna flikar

- **Öppna en funktion** i menyn, bland **Favoriter** eller i **Sök eller gå till** (Ctrl+K), så öppnas den i en ny flik. Har funktionen redan en flik visas den fliken i stället, så som du lämnade den.
- Väljer du i menyn den funktion vars flik du redan står i, går fliken tillbaka till funktionens första sida, till exempel listan.
- **Klickar du på fliken du står i** går den tillbaka till listan, som du lämnade den, se [Tillbaka till listan](#tillbaka-till-listan).
- **Dokumenten öppnas i funktionens flik:** klickar du på en order i listan **Kundorder** visas ordern i samma flik.
- En länk till en annan funktion, som kunden på ordern eller en kundorder i en artikels översikt, öppnar den funktionens flik. Fliken du stod i ligger kvar.
- **Ctrl+klick** (**⌘+klick** på Mac) på ett dokument öppnar det i en egen flik bredvid funktionens flik, så att du till exempel kan ha två kundorder öppna samtidigt.
- Mittenklick eller högerklick → **Öppna i ny flik** på en länk öppnar som vanligt en ny flik i webbläsaren.

**Ett dokument som skapas från ett annat** öppnas i sin funktions flik. Det gäller till exempel **Skapa kreditfaktura**, en förfrågan som blir inköpsorder, en försändelse, ett motverifikat och en leverantörsfaktura ur Fakturainkorgen.

- Hör det nya dokumentet till samma funktion som det du stod på, som en kreditfaktura från en faktura, får det en egen flik så att originalet ligger kvar.
- Det du skapar från en lista eller ett formulär **Ny …** öppnas där du står, som förut.
- **Skapa TO** på en kundorderrad och kundorderns TO-nummer visar i stället tillverkningsordern [bredvid kundordern](/hjalp/forsaljning#tillverkningsordrarna-bredvid-kundordern), när fönstret är brett nog.

> **Exempel:** Du står i KO-5008 och klickar på kundens namn. Kunden öppnas i kundernas flik, och KO-5008 ligger kvar i fliken **Kundorder**. Vill du samtidigt se KO-5011 Ctrl+klickar du på den i listan, så får den en egen flik bredvid.

### Byta, flytta och stänga flikar

- En flik **står kvar** när du byter till en annan: var du har scrollat och det du har skrivit men inte sparat finns kvar när du kommer tillbaka.
- **Byt flik** med siffertangenterna **1**–**9** när inget fält har fokus: **1** är den första fliken, **2** den andra och så vidare. Det fungerar även inifrån en flik. (Ctrl+Tab och Ctrl+1–9 är webbläsarens egna och lämnas orörda.)
- Med **←** och **→** flyttar du mellan flikarna när flikraden har fokus.
- **Dra** en flik till en ny plats i raden. Ett streck visar var den hamnar.
- **Stäng** en flik med **✕** eller med mittenknappen på musen. Har fliken osparade ändringar frågar gawd först. Stänger du den sista fliken öppnas Översikten.
- **Stäng alla** längst till höger i flikraden stänger alla flikar på en gång och öppnar Översikten. Har någon flik osparade ändringar frågar gawd först. Knappen syns när mer än en flik är öppen.
- Högst **8** flikar kan vara öppna. Öppnar du fler stängs den flik du använde för längst sedan, men aldrig en med osparade ändringar.

> **Exempel:** Du har flikarna Översikt, Kundorder och Inköpsorder öppna i den ordningen. Tryck **3** för att gå till inköpsordern och **2** för att gå tillbaka till kundordern. Det du hade börjat skriva på kundordern står kvar.

### Flikarna sparas

- **Adressfältet** visar adressen till fliken du står i, så ett bokmärke eller en kopierad länk går till samma sida. Fönstrets namn är flikens namn.
- Laddar du om sidan finns flikarna kvar, men det du inte hade sparat finns då inte kvar.
- Flikarna gäller det webbläsarfönstret. Ett nytt fönster börjar med sidan du öppnar.

**Flikarna sparas på ditt konto.** Öppnar du gawd igen, nästa dag eller på en annan dator, öppnas flikarna du hade bredvid sidan du kommer till. Till höger i flikraden står *Flikarna från förra gången är öppna igen*:

- **Stäng dem** stänger bara de flikarna, så att du kan börja om. Sidan du kom till står kvar.
- **✕** döljer bara raden.

Har du gawd öppet i två fönster samtidigt gäller det fönster där du senast ändrade flikarna.

> **Exempel:** Anna har Kundorder, Inköpsförslag och Saldon öppna när hon går hem. Nästa morgon loggar hon in på den bärbara datorn, och de tre flikarna öppnas igen bredvid sidan hon kommer till. Vill hon börja dagen utan dem klickar hon på **Stäng dem**. Vill hon senare på dagen stänga allt hon har öppnat klickar hon på **Stäng alla** längst till höger i flikraden.

### Utan flikar

- **Flikar** i användarmenyn stänger av flikarna (**Av**), så att varje sida öppnas som en vanlig sida igen. Valet sparas på ditt konto.
- På **mobilen** och i smala fönster (under 1 100 pixlar), som på en telefon eller en surfplatta, finns inga flikar. Sidorna öppnas som vanligt, och valet **Flikar** visas inte.
- Har du öppnat flikar i ett brett fönster finns de kvar, och de visas igen när fönstret blir brett.

## Installera som app

gawd är en webbsida och fungerar i alla moderna webbläsare. Vill du kan du dessutom installera gawd som ett program på datorn. Då får gawd

- ett eget fönster utan webbläsarens adressfält och flikar
- en egen ikon i Start-menyn, Dock eller programlistan
- **Översikten** som startsida varje gång programmet öppnas.

Det är fortfarande samma gawd: inget laddas ned, och programmet uppdateras när servern uppdateras.

Så installerar du gawd i olika webbläsare:

- **Chrome och Edge** (Windows, Mac och Linux, även Chromium på Linux): välj **Installera gawd** i användarmenyn. Knappen visas bara när webbläsaren erbjuder installationen.
- **Safari på Mac** (Safari 17 eller senare): användarmenyn säger hur — välj **Arkiv → Lägg till i Dock**.
- **iPhone och iPad**: tryck på **Dela** och välj **Lägg till på hemskärmen**.
- **Firefox** på datorn kan inte installera webbprogram; använd gawd i en flik som vanligt.

Installationen kräver att gawd nås över **https**. En installation som öppnas med `http://` i det lokala nätet kan bara läggas som ett vanligt bokmärke, och då visas ingen knapp. Programfönstrets namnlist följer ditt färgtema.

> **Exempel:** gawd nås på https://erp.foretag.se. Anna öppnar adressen i Edge på kontorsdatorn och väljer **Installera gawd** i användarmenyn. gawd får en egen ikon i Start-menyn och öppnas i ett eget fönster. På en dator som öppnar gawd på `http://192.168.1.50:3000` i det lokala nätet visas ingen knapp, och där läggs adressen som ett bokmärke i stället.

## Favoriter

**Favoriter** är dina egna genvägar, till exempel **Kundorder**, **Inköpsorder** eller en lista med ett visst urval. Favoriterna sparas på användaren, så de följer med mellan datorer och till mobilen, och ingen annan ser dem.

Klicka på **Start** i ikonlisten så visas de i panelen under rubriken **Favoriter**, efter **Översikt** (när favoriterna visas i menyn, se [Var favoriterna visas](#var-favoriterna-visas)). Så länge du inte har några står det en kort förklaring under rubriken.

### Lägg till en favorit

Det finns två sätt:

- **Lägg till en funktion:** för musen över en rad på en modulsida, till exempel **Försäljning**, och klicka på stjärnan till höger på raden. Funktionen läggs sist under **Favoriter** med samma namn som i rutnätet. Ett klick på den ifyllda stjärnan tar bort den igen. På en pekskärm syns stjärnorna hela tiden.
- **Lägg till sidan du står på:** klicka på **Favorit** i toppremsan, bredvid klockan för Aviseringar. Skriv ett **Namn** (förslaget är sidans rubrik) och klicka på **Lägg till**. När sidan redan är en favorit är stjärnan på **Favorit** ifylld, och ett klick tar bort den.

Sidan sparas med sina filter och sin sökning, så en favorit som "Bekräftade kundordrar" öppnar listan med samma urval. Vilken sida i listan du stod på sparas inte. Det går också att spara ett kort, till exempel en kund du ofta arbetar med.

- Du kan ha högst 20 favoriter, och ett namn får vara högst 60 tecken.
- En favorit till en sida som din behörighetsgrupp inte längre ger dig visas inte, men den finns kvar och kommer tillbaka om du får behörigheten igen. Under **Ändra** syns alla dina favoriter.

> **Exempel:** Du går igenom de bekräftade kundordrarna varje morgon. Välj **Bekräftad** i kundorderlistans filter, klicka på **Favorit** i toppremsan, skriv *Bekräftade kundordrar* som **Namn** och klicka på **Lägg till**. Nästa morgon räcker ett klick på favoriten för att få samma urval.

### Ändra och ordna favoriterna

Klicka på **Ändra** vid rubriken **Favoriter** för att byta namn, flytta favoriterna eller **Ta bort** dem. Ändringarna sparas när du klickar på **Spara**.

- Favoriterna står grupperade per modul: Försäljning, Inköp … och **Övrigt** för till exempel Aviseringar och Hjälp.
- Pilarna vid modulens namn flyttar hela modulen med dess favoriter. Pilarna vid en favorit flyttar den bara inom sin modul.
- Ordningen gäller både menyn och kortet på Översikten.
- En ny favorit hamnar sist i sin modul, eller sist i listan när den är först i sin modul.

**Genvägar:** under **Ändra** finns listan **Lägg till …** med genvägar som **+ Ny kundorder**, **+ Ny inköpsorder**, **+ Ny artikel** och **+ Ny avvikelse**. En sådan favorit öppnar listan med formuläret för en ny post direkt. Bara genvägar till sidor du får öppna visas.

> **Exempel:** Bo lägger upp flera inköpsordrar om dagen. Han klickar på **Ändra**, väljer **+ Ny inköpsorder** i listan **Lägg till …**, flyttar upp modulen Inköp överst med pilarna och klickar på **Spara**. Nu öppnar ett klick på genvägen inköpsorderlistan med formuläret för en ny inköpsorder.

### Gruppens favoriter

Administratören kan ge en behörighetsgrupp förvalda favoriter (se [Behörighetsgrupper](/hjalp/system#forvalda-favoriter)).

- Så länge du inte har ändrat dina favoriter visar menyn gruppens lista, och **Ändra** säger att det är gruppens.
- Ändrar du något blir listan din egen.
- **Använd gruppens favoriter** under **Ändra** ersätter din egen lista med gruppens. Knappen visas bara när gruppen har förvalda favoriter. Frågan innan säger hur många favoriter du har och hur många gruppen har.
- Efteråt visas en notis med **Ångra**, som lägger tillbaka din förra lista.

> **Exempel:** Gruppen Inköp har fem förvalda favoriter. Bo ser dem tills han lägger till en egen, och då blir listan hans. När administratören senare ger gruppen en sjätte favorit ser Bo den inte, eftersom han har en egen lista. Vill han ha gruppens lista klickar han på **Använd gruppens favoriter**.

### Var favoriterna visas

Välj under **Favoriter** i användarmenyn (knappen med dina initialer uppe till höger):

- **Menyn**: under **Start** i ikonlisten.
- **Översikten**: kortet **Favoriter** på Översikten.
- **Båda**.

Valet sparas på användaren.

Kortet läggs först på Översikten och kan flyttas under [Anpassa Översikten](#anpassa-oversikten).

- Där visas favoriterna som korta länklistor grupperade per modul, i den ordning du har gett dem under **Ändra** och med samma ikoner som i menyn.
- Kortet har en egen **Ändra**.
- Ett sparat filter eller en genväg som **+ Ny kundorder** hamnar under sidans modul, och kunder och leverantörer under Försäljning respektive Inköp.

Samma val finns också styckvis: kortet under **Anpassa** och bocken **Visa favoriterna i menyn** under **Ändra**. Har du tagit bort både kortet och bocken syns favoriterna ingenstans, och inget alternativ är markerat i användarmenyn.

## Meddelanden

Med **Meddelanden** skriver du till andra användare inne i gawd: en fråga om en order, ett besked till verkstaden eller en påminnelse till en anställd. Inget skickas som e-post.

- Varje meddelande startar en **konversation** med ett ämne, och svaren hamnar i samma tråd.
- Alla deltagare ser alla svar.
- Deltagarna väljs när konversationen skapas, och fler kan läggas till efteråt (se [Deltagare](#deltagare)).

### Kuvertet och inkorgen

**Kuvertet** i toppremsan, bredvid klockan, visar hur många olästa meddelanden du har. Kuvertet visas för alla som har minst en meny i sin behörighetsgrupp.

- Siffran hämtas när sidan har laddats och sedan en gång i minuten.
- När det kommer ett nytt meddelande visas en notis nere i hörnet, "Nytt meddelande från …", med **Öppna** som går till konversationen.
- Ett klick på kuvertet ger **Inkorgen** och **+ Nytt meddelande**.

**Inkorgen** (sidan **Meddelanden**, som också nås med **Ctrl+K**) listar dina konversationer med det senaste meddelandet överst: ämnet, vilka du skriver med, början av det senaste meddelandet och tiden.

- Olästa står i fetstil med antalet olästa.
- Sök på ämne eller text i sökfältet.
- Ett gem visar att konversationen har en bifogad länk.

### Skriva och svara

1. Klicka på **+ Nytt meddelande**, så öppnas dialogen **Nytt meddelande**.
2. Välj en eller flera under **Mottagare**: skriv i sökfältet för att hitta rätt och kryssa i. Mottagarna är grupperade i **Användare**, **Terminaler** och **Anställda**, och en konversation får blanda dem.
3. Fyll i **Ämne** och **Meddelande**.
4. Klicka på **Skicka** (eller **Ctrl+Enter**, **⌘+Enter** på Mac).

**Bifoga länk till sidan du står på** visas när du öppnar dialogen från kuvertet på en annan sida, till exempel en kundorder.

- Länken visas överst i konversationen under **Bifogad länk** och öppnar sidan med samma filter.
- Står du på ett kort, som en order, en artikel eller en kund, är rutan förkryssad.
- Den som saknar behörighet till sidan ser länkens namn som vanlig text.

**Konversationen** visar deltagarna, den bifogade länken och meddelandena med det äldsta överst.

- Skriv i rutan **Skriv ett svar…** och klicka på **Skicka** (eller Ctrl/⌘+Enter).
- En konversation räknas som läst när du öppnar den.
- Nya svar visas utan att du laddar om sidan, inom en minut.

> **Exempel:** Anna undrar om TO-1042 hinner bli klar till fredag. Hon står på ordern, klickar på kuvertet och på **+ Nytt meddelande**, väljer Bo under **Mottagare** och skriver ämnet *TO-1042 till fredag?*. Rutan **Bifoga länk till sidan du står på** är redan förkryssad, så Bo kommer till ordern med ett klick när han läser meddelandet.

### Arkivera och radera

- **Arkivera** tar bort konversationen ur inkorgen, bara för dig. Den ligger kvar under **Arkiverade** och kommer tillbaka till inkorgen av sig själv när någon skriver i den igen.
- **Återställ** på en arkiverad konversation lägger tillbaka den direkt.
- **Radera** (papperskorgen vid dina egna meddelanden) tar bort texten för alla i konversationen. Kvar står raden "Meddelandet togs bort" med ditt namn och tiden, så att tråden går att följa. Texten går inte att få tillbaka.
- Du kan bara radera dina egna meddelanden, och ett raderat meddelande räknas inte längre som oläst för någon.

> **Exempel:** Bo svarar att TO-1042 blir klar, och Anna arkiverar konversationen. På torsdagen skriver Bo att ordern ändå blir en dag sen, och konversationen står överst i Annas inkorg igen.

### Deltagare

Rutan **Deltagare** överst i konversationen visar vilka som är med.

- **Lägg till deltagare** kan alla i konversationen göra. Dialogen har samma urval som ett nytt meddelande, **Användare**, **Terminaler** och **Anställda**, utan dem som redan är med. Klicka på **Lägg till**.
- Den som läggs till ser hela konversationen, också det som redan är skrivet, och allt i den är oläst för hen.
- Lägger du till en terminal väljer du **Visas på terminalen t.o.m.**, med en vecka som förval.
- **Ta bort** (krysset vid en deltagare) finns bara för den som startade konversationen. Den som tas bort ser inte konversationen längre, men det hen har skrivit står kvar under hens namn. Tar du bort en terminal försvinner konversationen från stämpelterminalen direkt.
- **Lämna konversationen** finns för alla utom den som startade den. Du ser den inte längre och får inga nya meddelanden i den. Den som startade konversationen kan inte lämna den, eftersom ingen annan då kunde ta bort deltagare. Använd **Arkivera** i stället.

Varje ändring syns som en rad i tråden, till exempel "Anna lade till Bo och Terminal Verkstad", "Anna tog bort Bo" eller "Bo lämnade konversationen". En sådan rad gör inte konversationen oläst och tar inte fram en arkiverad konversation igen.

> **Exempel:** Anna startade konversationen om TO-1042 med Bo. Bo lägger till Eva, som ser hela tråden med allt som oläst, och i tråden står "Bo lade till Eva". Bara Anna kan ta bort Eva igen. Bo och Eva kan lämna konversationen när de vill, men Anna kan bara arkivera den.

### Meddelanden till terminaler och anställda

**Terminaler** är konton som bara har rättigheten **Stämpelterminal**, alltså de konton stämpelterminalerna i verkstaden är inloggade med. Ett meddelande till en terminal visas överst på terminalens startvy, för alla som går förbi.

- Välj under **Visas på terminalen t.o.m.** hur länge det ska stå kvar. Förvalet är en vecka och det längsta ett år.
- Skriver du mer i konversationen visas det också på terminalen, liksom svar från anställda som är med i den. Terminalen själv kan inte svara.
- I konversationen står "Visas på terminalen t.o.m." med datumet vid terminalen. Den som startade konversationen kan ta bort den från terminalen i förtid med **Ta bort från terminalen**.
- Raderade meddelanden och raderna om deltagare visas inte på terminalen.

> **Exempel:** Anna skriver till Terminal Verkstad att kantpressen får service på fredag förmiddag och väljer fredagen under **Visas på terminalen t.o.m.**. Meddelandet står överst på terminalens startvy resten av veckan och försvinner efter fredagen.

**Anställda** är personerna i personalregistret, med anställningsnummer och namn. De behöver inget användarkonto.

- Den anställde ser meddelandet i stämpelterminalen direkt efter att ha knappat in sitt anställningsnummer och kvitterar det med **OK, läst** (se [Stämpelterminalen](/hjalp/terminal#meddelanden-pa-terminalen)).
- I konversationen står "Oläst" vid den anställde tills dess, och sedan "Läst" med tiden.
- Skriver du mer i konversationen blir den oläst igen och visas nästa gång den anställde stämplar.
- Den anställde kan svara från terminalen med **Svara**. Svaret står i tråden under den anställdes namn med märkningen "via terminalen", och är oläst för er på kontoret som vilket meddelande som helst.
- Den anställde kan inte radera meddelanden i terminalen.

> **Exempel:** Anna skriver till Johan, anställningsnummer 23, att hans nya skyddsskor har kommit. När Johan knappar in 23 på morgonen ser han meddelandet och trycker **OK, läst**, och hos Anna står det "Läst" med tiden. Han svarar med **Svara** att han hämtar dem på lunchen, och svaret står i tråden märkt "via terminalen".

Raderas eller anonymiseras en anställd i personalregistret tas texten i den anställdes egna svar bort ("Meddelandet togs bort"). Efter en anonymisering står "Anonymiserad anställd" som avsändare, efter en radering "Borttagen anställd".

Skriv inget känsligt i ett meddelande till en terminal, för alla i verkstaden ser det. Ett meddelande till en anställd visas för den som knappar in den anställdes nummer.

## Mina inställningar

**Mina inställningar** öppnas från användarmenyn (knappen med dina initialer uppe till höger). Sidan gäller bara ditt eget konto och har fem delar:

- **Utseende och arbetssätt:** **Tema**, **Täthet**, **Flikar**, **Namn under ikonerna** och **Favoriter**. Det är samma val som i användarmenyn, som har kvar dem. Ett val sparas direkt och följer med dig mellan datorer.
- **Byt lösenord:** se nedan.
- **Skicka e-post med:** om mejlen går från gawd eller från ditt eget e-postprogram, se [Skicka med ditt eget e-postprogram](#skicka-med-ditt-eget-e-postprogram).
- **E-postmallar:** texten som förifylls när du skickar ett dokument med e-post, se [E-postmallar](#e-postmallar).
- **E-postsignatur:** en signatur med dina och företagets uppgifter under mejlen du skickar, se [E-postsignatur](#e-postsignatur).

### Byt lösenord

Skriv **Nuvarande lösenord**, **Nytt lösenord** (minst 8 tecken) och **Upprepa nytt lösenord** och klicka på **Byt lösenord**.

- Du loggas ut på andra datorer och telefoner där kontot är inloggat, men inte där du bytte.
- Skriver du fel nuvarande lösenord tio gånger spärras bytet i 15 minuter.
- Konton med **Endast läsning** kan också byta sitt lösenord.
- Ett konto som flera delar, till exempel ett besökskonto, kan sakna rätten. Då står "Lösenordet för det här kontot byts av en administratör." i stället, se [Får byta sitt lösenord](/hjalp/system#far-byta-sitt-losenord).
- Har du glömt lösenordet kan en administratör sätta ett nytt under **System → Användare** (fältet **Nytt lösenord** när användaren ändras).

> **Exempel:** Anna misstänker att någon har sett hennes lösenord och byter det under **Mina inställningar** på kontorsdatorn. Hon fortsätter arbeta där, men telefonen där hon också var inloggad loggas ut, och där loggar hon in med det nya lösenordet.

### Skicka med ditt eget e-postprogram

Ett dokument kan mejlas på två sätt. Båda knapparna finns i varje skickadialog:

- **Skicka** (eller **Skicka med gawd**): gawd skickar mejlet direkt. Det kräver att en administratör har ställt in [E-post (SMTP)](/hjalp/system#e-post-smtp).
- **Öppna i e-postprogram**: gawd gör mejlet klart med mottagare, ämne, text, signatur och bilagor. Du öppnar det i Outlook eller Apple Mail, kan ändra det och skickar det från din egen adress. Mejlet hamnar bland dina skickade, och det fungerar även utan E-post (SMTP).

Under **Skicka e-post med** väljer du **gawd** eller **Mitt e-postprogram**. Valet avgör vilken knapp som står först, och den används när du trycker **Enter**. Det sparas direkt och gäller bara dig.

Så skickar du med ditt eget program:

1. Klicka på **Öppna i e-postprogram** i dialogen. Webbläsaren hämtar en fil med mejlet, till exempel *IO-1024.eml*.
2. Öppna filen och skicka mejlet:
   - **Outlook** öppnar det som ett utkast. Klicka på **Skicka**.
   - **Apple Mail** visar det som ett mottaget mejl. Välj **Brev → Skicka igen** i menyn högst upp, så kan du ändra och skicka det.
3. Svara på frågan **Har du skickat mejlet?** i gawd med **Ja, markera som skickat**.

gawd kan inte se om mejlet har gått. Därför händer inget med dokumentet förrän du har svarat **Ja, markera som skickat**: en inköpsorder i **Utkast** blir **Skickad** först då, och en betalningspåminnelse registreras först då.

- Svarar du **Inte än** ligger frågan kvar överst på dokumentets kort, även för dina kollegor. Där finns också **Nej, ta bort**, om mejlet aldrig skickades.
- Utskicket står i [E-postloggen](/hjalp/system#e-postlogg) med **Eget e-postprogram** under statusen och tiden då du svarade.
- Dokumentet i mejlet är som det var när du klickade på **Öppna i e-postprogram**. Ändrar du ordern innan du skickar mejlet tar du bort det med **Nej, ta bort** och gör ett nytt. Ändrar du mottagaren eller texten i e-postprogrammet syns det inte i gawd.
- Konton med **Endast läsning** skickar inga dokument och har därför inte valet.
- Några mejl skickas alltid med gawd: påminnelser till flera leverantörer på en gång, **Skicka om** i E-postloggen, den dagliga sammanställningen och det du skickar från [mobildelen](/hjalp/mobilen).

> **Exempel:** Bo vill ha alla mejl till leverantörerna i sin egen Outlook och väljer **Mitt e-postprogram**. När han mejlar IO-1024 trycker han **Enter** i dialogen, öppnar *IO-1024.eml*, lägger till en rad om lossningen och skickar. Tillbaka i gawd svarar han **Ja, markera som skickat**, och ordern blir **Skickad**.

### E-postmallar

När du skickar ett dokument med e-post förifylls **Ämne** och **Meddelande** ur din mall för dokumenttypen och dokumentets språk. Du kan fortfarande ändra texten i varje utskick. Mallen gäller bara dig — en kollega har sin egen.

Det finns mallar för offert, orderbekräftelse, faktura, kreditfaktura, betalningspåminnelse, förfrågan, inköpsorder, en påminnelse om ordererkännande eller leverans till en leverantör, ett reklamationsbesked, en reklamation till leverantör och en avvikelserapport.

Utan egen mall används gawds förvalda text, till exempel *Hej! Se bifogad offert OF-1001. Med vänliga hälsningar* och ditt namn på raden efter hälsningen.

Så ändrar du en mall:

1. Välj **Dokument** och **Språk** (**Svenska** eller **Engelska**). En mall du har ändrat är märkt *(egen)*.
2. Skriv **Ämne** och **Meddelande**. Klicka på en platshållare under **Infoga** för att lägga in den där markören står.
3. **Förhandsvisning med exempeluppgifter** visar mejlet ifyllt med ditt namn, företagets namn och påhittade uppgifter för dokumentet.
4. Klicka på **Spara**. **Ångra ändringarna** tar tillbaka det som är sparat, och **Återställ förval** tar bort din egen text så att gawds förvalda text gäller igen.

Platshållarna skrivs inom klammerparenteser och fylls i när dialogen öppnas:

| Platshållare | Blir | Finns för |
|---|---|---|
| `{nummer}` | Dokumentets nummer | Alla |
| `{avsändare}` | Ditt namn | Alla |
| `{företag}` | Företagets namn ur **Företagsinformation** | Alla |
| `{kund}` | Kundens namn | Offert, orderbekräftelse, faktura, kreditfaktura, påminnelse, reklamationsbesked |
| `{leverantör}` | Leverantörens namn | Förfrågan, inköpsorder, påminnelserna till leverantören, reklamation till leverantör |
| `{kontakt}` | **Er referens** på dokumentet | Offert, orderbekräftelse, inköpsorder, påminnelserna till leverantören |
| `{belopp}` | Beloppet med valuta: offertens summa exklusive moms, fakturans och kreditfakturans belopp inklusive moms, påminnelsens belopp kvar att betala | Offert, faktura, kreditfaktura, påminnelse |
| `{förfallodatum}` | Förfallodatum | Faktura, påminnelse |
| `{giltig}` | **Giltig t.o.m.** | Offert |
| `{leveransdatum}` | Leveransdatum | Orderbekräftelse, förfrågan, inköpsorder, påminnelserna till leverantören |
| `{offertnummer}` | Offerten som ordern kommer från | Orderbekräftelse |
| `{rader}` | Raderna som återstår att leverera, med antal och leveransdatum — fylls i när mejlet skickas eller öppnas i ditt e-postprogram, så i dialogen står `{rader}` kvar | Påminnelse om leverans |

- En platshållare som inte finns för dokumenttypen, eller som är felstavad, kan inte sparas. Mallen visar vilken det gäller.
- Saknar dokumentet uppgiften blir platshållaren tom, så skriv till exempel inte *Hej {kontakt}!* om Er referens ofta saknas.
- Belopp skrivs på dokumentets språk (*12 500,00 kr* på svenska, *12,500.00 SEK* på engelska) och datum som *2026-12-31*.

> **Exempel:** Bo väljer **Dokument** inköpsorder och **Språk** **Svenska** och skriver ämnet *Inköpsorder {nummer} från {företag}* och ett meddelande som börjar *Hej {leverantör}!*. När han skickar IO-1024 till Exempel Stålhandel AB blir ämnet *Inköpsorder IO-1024 från* och ert företagsnamn, och meddelandet börjar *Hej Exempel Stålhandel AB!*.

Konton med **Endast läsning** skickar inga dokument och kan därför inte ändra mallarna.

### E-postsignatur

Med en e-postsignatur får mejlen du skickar dina och företagets uppgifter under meddelandet, med företagets logotyp. Den gäller bara dig — en kollega har sin egen.

Signaturen kommer med när du skickar en offert, orderbekräftelse, faktura, kreditfaktura, betalningspåminnelse, förfrågan, inköpsorder, ett reklamationsbesked, en reklamation till leverantör eller en avvikelserapport.

Så lägger du in signaturen:

1. Slå på **Lägg till signaturen i mejlen jag skickar**.
2. Kryssa under **Ta med** i de uppgifter som ska stå i signaturen: **Namn**, **Befattning**, **Telefon**, **Mobil** och **E-post**. Befattning, telefon och mobil skriver du här. Namn och e-post kommer från ditt konto. Mallarna skriver redan ditt namn under hälsningen (`{avsändare}`), så kryssa bara i **Namn** om du har tagit bort det ur mallarna.
3. **Förhandsvisning** visar signaturen som mottagaren ser den. Välj **Engelska** för att se den på engelska.
4. Klicka på **Spara**.

Under dina uppgifter står företagets uppgifter och logotyp. Vilka av dem som tas med väljer en administratör under [Företagsinformation](/hjalp/system#foretagsinformation). En uppgift som inte är ifylld utelämnas.

- Signaturen följer dokumentets språk. Mejl med ett dokument på engelska får engelska etiketter, till exempel *Phone* och *Reg. no*.
- Mejlet skickas med både en formaterad del och en ren textdel, så det går att läsa även i e-postprogram som bara visar text.
- Logotypen följer med i mejlet och visas bara om den är en PNG- eller JPEG-bild.
- I skickadialogen står *Din e-postsignatur läggs till under meddelandet.* när signaturen är påslagen.
- När ett misslyckat utskick skickas om från e-postloggen får mejlet signaturen hos den som skickade det första gången.

> **Exempel:** Bo slår på signaturen, kryssar i **Befattning**, **Telefon** och **E-post** och skriver *Inköpare* som befattning och sitt direktnummer som telefon. **Namn** kryssar han inte i, eftersom mallen redan skriver hans namn under hälsningen. När han skickar en inköpsorder på engelska står *Phone* i stället för Telefon under hans mejl.

Konton med **Endast läsning** skickar inga dokument och har därför ingen e-postsignatur.

## Översikten

Startsidan visar materialflödet i fyra stationer — Inköp, Lager, Tillverkning, Försäljning — med antal öppna ordrar och varningar (försenade ordrar, negativa saldon).

- Varje station är klickbar. Inköp, Tillverkning och Försäljning öppnar modulens sida, och Lager landar direkt på saldolistan som stationens siffror beskriver.
- Under stationerna finns **Att bevaka**, **Pågående tillverkning** och **Senaste lagerhändelser**.

**Att bevaka** är en sammanfattning av [Aviseringar](/hjalp/aviseringar#att-bevaka-pa-oversikten): en rad per typ med antalet, till exempel negativa saldon, försenade ordrar, förfallna fakturor och annat som behöver åtgärdas.

- Raderna står under områdesrubriker som **Inköp** och **Försäljning**, röda före gula inom området.
- En rad öppnar sidan Aviseringar vid den typen. **Visa alla (N)** öppnar sidan, och finns inget att bevaka står det "Inget att bevaka just nu."
- Typerna du ser beror på din behörighetsgrupp. Saknar du behörighet till en typ står det "Se Aviseringar" i stället för en siffra.
- Signalerna under stationerna ("2 försenade", "3 med negativt saldo") räknas ur samma aviseringar, så kortet och stationerna visar alltid samma sak.

En order räknas som försenad när någon av raderna som inte är fullt mottagen eller levererad har passerat sitt leveransdatum. Offerter och levererade ordrar räknas aldrig.

> **Exempel:** KO-5008 har två rader. Den första är levererad, och den andra skulle ha levererats i går. Ordern räknas då som försenad, både i signalen under stationen Försäljning och i **Att bevaka**. Hade den andra raden också varit levererad hade ordern inte räknats, oavsett datum.

Stationerna, raderna och knappen **+ Ny order** följer din behörighetsgrupp: det du inte får öppna visas som vanlig text i stället för som länk, och **+ Ny order** visas bara för den som kan öppna tillverkningsorderlistan.

### Anpassa Översikten

Knappen **Anpassa** i Översiktens sidhuvud, bredvid **+ Ny order**, öppnar dialogen **Anpassa Översikten**. Där väljer du själv vilka kort startsidan visar och i vilken ordning. Valet sparas på ditt konto och gäller bara dig. Andra användare, även i samma behörighetsgrupp, behåller sin egen Översikt.

Standardvyn har fyra kort:

| Kort | Innehåll |
|---|---|
| **Materialflöde** | De fyra stationerna Inköp, Lager, Tillverkning och Försäljning |
| **Att bevaka** | Antalet per typ ur [Aviseringar](/hjalp/aviseringar), per område |
| **Pågående tillverkning** | De första pågående och frisläppta tillverkningsordrarna |
| **Senaste lagerhändelser** | De sex senaste lagerrörelserna |

Utöver dem kan du lägga till kortet **Favoriter** (dina [favoriter](#favoriter) som rutor, hela bredden) och följande kort. Varje kort finns bara med i dialogen om du får öppna listan som kortets **Se alla** leder till, till exempel kundorderlistan för **Leveranser denna vecka**:

| Kort | Innehåll | Se alla |
|---|---|---|
| **Leveranser denna vecka** | Bekräftade kundordrar och kundordrar under tillverkning vars nästa leveransdatum infaller senast på söndag, sena först | Kundorder |
| **Inleveranser denna vecka** | Inköpsordrar i status Utkast, Skickad, Bekräftad eller Delvis mottagen vars nästa leveransdatum infaller senast på söndag (ett bekräftat datum går före det önskade), sena först. Under varje order står statusen, så att ett utkast som inte är skickat syns, och om leverantören har bekräftat den ([Bekräftat leveransdatum](/hjalp/inkop#bekraftat-leveransdatum)) | Inköpsorder |
| **Beläggning denna vecka** | Resurserna med planerad tid den här veckan, mest belastade först, med timmar mot kapacitet och procent | Beläggning |
| **Förfallna kundfakturor** | Samma rader som aviseringen med samma namn | Försäljning → Öppna poster |
| **Leverantörsfakturor att betala** | Samma rader som aviseringen med samma namn | Inköp → Öppna poster |
| **Offerter att följa upp** | Samma rader som aviseringen med samma namn | Offerter |
| **Öppna avvikelser** | Öppna reklamationer och avvikelser, de vars **Åtgärd senast** har passerat först | Avvikelser |
| **Leverans i fara** | Samma rader som aviseringen **Kundordrar med leverans i fara**: kundordrar där en rad är sen, saknar täckning eller väntar på ett sent halvfabrikat eller material ([Leveransläge](/hjalp/forsaljning#leveranslage)) | Kundorder filtrerad på **Leverans i fara** |

Så visar korten sina rader:

- Korten visar högst sex rader, och **Visa alla (N)** när listan är längre.
- En röd prick betyder försenad: leveransdatumet har passerat, fakturan har förfallit, ärendets **Åtgärd senast** har passerat eller resursen är belagd över 100 %.
- En gul prick betyder i dag, snart eller minst 90 % beläggning.
- En resurs utan veckoschema visar timmarna utan procent ("inget schema").
- Kan ett korts uppgifter inte läsas står det "Kunde inte läsa … just nu." i kortet, och resten av Översikten visas som vanligt.

Dialogen har en rad per kort:

- Kryssrutan **Visa** bestämmer om kortet visas, och knapparna ↑ och ↓ flyttar det i ordningen.
- **Spara** sparar valet och **Avbryt** stänger utan att spara.
- **Återställ standard** tar bort ditt val, så att de fyra korten i standardvyn visas i den ordning de har ovan.
- Ett nytt kort visas aldrig av sig självt, bara om du väljer det.
- Är inget kort valt står det "Inga kort valda." tillsammans med knappen **Anpassa**.

> **Exempel:** Bo arbetar med inköp och vill se veckans leveranser från leverantörerna direkt när han loggar in. Han klickar på **Anpassa**, kryssar i **Visa** för **Inleveranser denna vecka**, flyttar upp kortet med ↑ och klickar på **Spara**. Kollegorna i samma behörighetsgrupp ser ingen skillnad på sin Översikt.

**Materialflöde**, **Senaste lagerhändelser** och **Favoriter** tar hela sidans bredd. Alla andra kort är halva kort.

- Halva kort som står efter varandra delar två kolumner: det första hamnar till vänster, det andra till höger, och varje kort efter dem läggs under den kolumn som är kortast just då. Ett kort med få rader lämnar alltså inget tomrum bredvid ett långt.
- Ett ensamt halvt kort tar hela bredden.
- På en smal skärm står korten under varandra i den ordning du har valt.
- Checklistan **Kom igång** (för administratörer) ligger kvar överst och styrs av sin egen knapp **Dölj**.

> **Exempel:** Du har valt **Leveranser denna vecka**, **Förfallna kundfakturor** och **Offerter att följa upp** i den ordningen. Leveranserna hamnar till vänster och fakturorna till höger. Har fakturakortet färre rader än leveranskortet är högerkolumnen kortast, så offerterna läggs under fakturorna.

Översikten hämtar bara det korten du valt behöver. Döljer du **Materialflöde** och **Att bevaka** räknar sidan därför inte fram alla aviseringar, vilket gör den snabbare att öppna. Korten för fakturor, offerter och leverans i fara hämtar då bara sina egna. Konton med **Endast läsning** kan också anpassa sin egen Översikt.

## Lista och kort

Kundorder, Offerter, Inköpsorder, Förfrågningar, Tillverkningsordrar, Fakturor, Leverantörsfakturor, Artikelregister, Kunder och Leverantörer visas med en **smal lista** till vänster och det dokument du har valt till höger. Då kan du gå från dokument till dokument utan att lämna listan.

Listan har ett sökfält, filterknappar och två rader per dokument: kundens eller leverantörens namn, numret med datum och status. Under en öppen inköpsorder står på en tredje rad om leverantören har bekräftat den. Längst ned står hur många som visas av hur många det finns, och fler rader hämtas när du rullar mot slutet.

- **Klicka på en rad** så visas dokumentet till höger, och raden markeras i listan. Listan står kvar med samma sökning, urval och rullning när du byter dokument. I **Artikelregister** öppnas i stället hela artikelkortet, se nedan.
- **+** överst i listan skapar ett nytt dokument, som **+ Ny kundorder**.
- På **mobilen** och i smala fönster visas listan eller dokumentet, inte båda.

**Breda tabeller på dokumentet:** är en tabell bredare än kortet, till exempel radlistan på en kundorder bredvid listan på en bärbar dator, rullar den i sidled. **Första kolumnen** (artikelnumret, sekvensnumret) står kvar till vänster medan resten rullar, som i ett kalkylark. Det gäller alla tabeller i gawd utom på mobilen. Vill du se hela tabellen på en gång kan du fälla ihop modulpanelen med modulens ikon eller med **«** överst i panelen.

I **Artikelregistret** öppnar ett klick på en artikel hela artikelkortet direkt, utan listan, eftersom kortets flikar behöver bredden. Vill du ha kvar listan låser du den med **nålen** bredvid rubriken i den smala listan; då öppnas artikelkortet till höger om listan som andra dokument. Se [Öppna en artikel](/hjalp/artiklar#oppna-en-artikel). Sökvägen överst, **←** eller ett klick på fliken tar dig tillbaka till listan med samma sökning och urval, och artikeln du kom från är markerad. Se [Tillbaka till listan](#tillbaka-till-listan).

### Filterknapparna

**Filterknapparna** har en knapp per status (under Artikelregister en per artikeltyp), och du kan välja **flera samtidigt**: **Utkast** och **Skickad** under Inköpsorder visar ordrar med någon av de statusarna.

- Klicka på en vald knapp igen för att ta bort den. **Alla** tar bort alla val.
- **Öppna** under Förfrågningar väljer alla öppna statusar på en gång och är markerad så länge de alla är valda. Under Kundorder, Inköpsorder och Tillverkningsordrar behövs ingen sådan knapp: där visas bara de öppna ordrarna tills du kryssar i **Visa avslutade** (se nedan), så **Alla** är redan de öppna.
- **Sen** står för sig efter ett streck, liksom **Leverans i fara** under Kundorder, **Kommer för sent för behovet** under Inköpsorder och **Halvfabrikat sent** under Tillverkningsordrar. De lägger inte till fler dokument, utan smalnar av: de visar de sena (eller de som är i fara) bland statusarna du har valt, eller bland alla om ingen status är vald.
- I tabellen är statusfiltret en meny med samma val som kryssrutor. Knappen visar vad som är valt, till exempel **Utkast, Skickad**, och **Visa alla** tar bort valen. Varje kryss gäller direkt.

> **Exempel:** I Inköpsorder klickar du på **Skickad** och **Bekräftad** för att se allt som är på väg från leverantörerna. Klickar du sedan på **Sen** visas bara de av dem som är sena, och det är dem du ringer om först.

### Visa avslutade

Kundorder, Inköpsorder och Tillverkningsordrar visar från början bara ordrar som inte är avslutade. En order räknas som avslutad när allt är in- eller utlevererat:

| Lista | Döljer från början |
|---|---|
| Kundorder | **Levererad**, **Fakturerad** och **Avbruten** |
| Inköpsorder | **Stängd** (en inköpsorder stängs automatiskt när allt är mottaget), **Mottagen** och **Avbruten** |
| Tillverkningsordrar | **Klar**, **Stängd** och **Makulerad** |

**Alla** betyder då alla andra statusar. Kryssa i **Visa avslutade** under knapparna (i tabellen bredvid statusmenyn) för att få med dem. Då kan du också välja dem som knappar.

- En levererad kundorder hittas fortfarande av **Fakturera** och [Samlingsfakturering](/hjalp/forsaljning#samlingsfakturering).
- På en klar tillverkningsorder går det att efterrapportera fram till **Stäng order**.
- Hittar en sökning inget säger listan att avslutade ordrar visas med Visa avslutade.
- Exporten följer listan.

> **Exempel:** Storkök Norr frågar om en leverans i våras. Ordern syns inte i listan Kundorder, eftersom den är **Fakturerad**. Kryssa i **Visa avslutade** och sök på kundens namn, så kommer den med.

### Visa som tabell

**Visa som tabell** (knappen med rutnätet överst i listan) visar i stället den breda tabellen med alla kolumner, **Kolumner** och **Exportera**. **Visa som lista** i tabellens verktygsrad går tillbaka.

- Valet gäller den listan och sparas i webbläsaren.
- Tabellen visar samma sökning och samma filterval som listan hade.
- Öppnar du listan med ett filter, en sökning eller en genväg som **+ Ny kundorder**, till exempel från en favorit, visas tabellen.

### Dokumentkorten

Kundorder, offert, inköpsorder och förfrågan har samma uppbyggnad:

- **Överst** står var du är (till exempel **Försäljning › Kundorder › KO-5008**, med länkar tillbaka) och knapparna för det som går att göra i dokumentets status, med huvudåtgärden sist.
- **Under den** står numret med status, kundens eller leverantörens namn som rubrik och dokumentets steg, där steget dokumentet står i är markerat.
- **Huvudet** ändras direkt på kortet. När du har ändrat något visas *Osparade ändringar i huvudet* med **Ångra ändringar** och **Spara** (eller **Ctrl+S**). Sällan använda fält ligger under **Fler uppgifter**.
- **Flikarna** delar upp resten av kortet: **Rader** först, sedan till exempel **Leverans**, **Förhandsvisning**, **Dokument** och **Historik**. Fliken du väljer står i adressen.
- **+ Ny rad** sist i radlistan lägger till rader utan dialog: sök artikel, skriv antal (och pris), **Enter** lägger till och raden står tom för nästa. Ikonen **Fler fält…** öppnar dialogen **Lägg till rad** för det som inte ryms på raden.

> **Exempel:** Storkök Norr vill ha två diskbänkar 3004 till på KO-5008. Klicka i **+ Ny rad**, sök *3004*, skriv 2 som antal och tryck **Enter**. Raden läggs till, och den tomma raden står klar för nästa artikel.

## Översikter och översiktsfönstret

Artikelöversikten (se [Artikelöversikt](/hjalp/artiklar#artikeloversikt)) har tre systrar för order, och alla kan ligga i en flyttbar panel eller i ett eget fönster som följer det du klickar på.

### Orderöversikterna

Ikonknappen (tre rader) efter ordernumret i listorna Inköpsorder, Kundorder (inte Offerter) och Tillverkningsordrar öppnar **Inköpsorderöversikt**, **Kundorderöversikt** respektive **Tillverkningsorderöversikt**. Knappen finns i tabellvyn, se [Lista och kort](#lista-och-kort). Översikten öppnas i samma flyttbara panel som Artikelöversikten.

- Inuti en översikt visar ett klick på en order eller artikel den översikten i samma panel, och **← Tillbaka** går tillbaka.
- ⌘/Ctrl-klick öppnar kortet i en ny flik.
- I panelhuvudet finns **Eget fönster**, **Öppna sida** (artikel) eller **Öppna kortet** (order) och ✕.
- Priser visas inte i orderöversikterna.

Det här visar de tre översikterna:

- **Inköpsorderöversikten** visar huvudet — **Leverantör**, **Leverantörens ordernummer**, **Önskat leveransdatum**, **Bekräftat leveransdatum**, **Bekräftad av leverantör**, referenser, **Leveransvillkor**, **Leveransadress** när ordern har en egen, och **Notering** — och raderna med **Artikel**, **Benämning**, **Antal**, **Mottaget**, **Kvar**, **Enhet** och **Leveransdatum**, märkt bekräftat eller önskat.
- **Kundorderöversikten** visar huvudet med **Kund**, **Fakturakund** när den skiljer sig, **Kundens ordernummer**, referenser, **Leveransadress**, **Leveransdatum**, **Leveransvillkor**, **Speditör** och **Notering**, och raderna med bland annat **Levererat**, **Kvar**, **Leveransdatum** och **Tillverkningsorder**.
- **Tillverkningsorderöversikten** visar huvudet (**Artikel**, **Antal kvar**, **Färdigdatum**, **Planerad**, **Går till**) och strukturen som ett träd:
  - **Operationer** visar status, tid kvar, planerade dagar och om dagarna är **Låst**.
  - **Material** visar varje materialrad med **Antal**, **Uttaget** och **Kvar**. Under en rad med något kvar står det som täcker det: **Lager**, en inköpsorder, **Saknas** eller en tillverkningsorder, när materialet är ett halvfabrikat.
  - Halvfabrikatets tillverkningsorder fälls ut till egna operationer och eget material, nivå för nivå. **Fäll ut alla** och **Fäll ihop alla** öppnar eller stänger hela trädet.

Du ser bara de översikter du har behörighet till (samma som för motsvarande kort).

> **Exempel:** Storkök Norr undrar hur det går med KO-5008. Klicka på ikonknappen efter ordernumret i tabellen Kundorder. Kundorderöversikten visar raderna med **Levererat**, **Kvar** och **Tillverkningsorder**. Ett klick på tillverkningsordern visar Tillverkningsorderöversikten i samma panel, där du ser vilka operationer som är kvar och om materialet täcks av **Lager**, en inköpsorder eller **Saknas**.

### Översiktsfönstret

**Översiktsfönstret** är ett separat webbläsarfönster som visar en översikt och följer det du klickar på, så att du kan arbeta i gawd i det ena fönstret och ha informationen i det andra. Öppna det med **Översiktsfönster** i verktygsraden i [Inköpsförslag](/hjalp/inkop#inkopsforslag), [Tillverkningsförslag](/hjalp/tillverkning#tillverkningsforslag) och [Dagplan](/hjalp/tillverkning#dagplan), eller med **Eget fönster** i panelen. Medan fönstret är öppet står knappen som **Översiktsfönstret ✓**.

- I Inköpsförslag och Tillverkningsförslag visar fönstret Artikelöversikten för raden du klickar på eller står i, med **Visa förslag** ikryssad.
- I Dagplan visar ett klick på ett tillverkningsorder-nummer, eller var som helst på raden, **Tillverkningsorderöversikten** i fönstret, och Dagplan står kvar. Samma gäller IO- och TO-numren i materialkolumnen och KO- och IO-numren i **Utleveranser** och **Inleveranser**. Klickar du på en annan order byter fönstret.
- Översiktsknapparna i listorna går också till fönstret medan det är öppet.
- Utan öppet fönster öppnar numren korten som vanligt.
- **Öppna kortet** i fönstret öppnar kortet i gawd, i en egen flik.

Fönstret och sidan som öppnade det måste ligga i samma webbläsare: båda i den installerade webbappen eller båda i webbläsaren. Den installerade appen och webbläsaren ser inte varandra.

> **Exempel:** Bo går igenom Inköpsförslag med två skärmar. Han klickar på **Översiktsfönster** och drar det nya fönstret till den andra skärmen. När han klickar på raden för diskhon visar fönstret diskhons Artikelöversikt med **Visa förslag** ikryssad, och när han går vidare till nästa rad följer fönstret med.

## Listor: sök, filter och bläddring

Alla registerlistor (artiklar, kunder, leverantörer, ordrar, saldon, transaktioner, tidrapporter …) fungerar likadant.

### Sök och filter

- **Sökfältet** ovanför tabellen söker medan du skriver, till exempel på artikelnummer och benämning eller på ordernummer och namn, beroende på lista.
- **Filterval** (artikeltyp, varugrupp, orderstatus …) ligger bredvid sökfältet.
- Sökning, filter, sortering och sida ligger i sidans adress, så du kan bokmärka eller dela en filtrerad vy.

**Listan minns sitt filter**:

- Det du väljer i listans filter, till exempel status, ordertyp, lagerplats eller **Visa avslutade**, sparas på ditt konto för den listan. Sökningen sparas inte.
- Öppnar du listan utan filter, till exempel från menyn eller en favorit utan filter, får den tillbaka det du valde senast. Det gäller också den smala listan bredvid kortet, och listan och tabellen delar filtret.
- Filtren som gäller står som brickor under verktygsraden. **✕** på en bricka tar bort det filtret, och **Rensa filter** tar bort alla.
- En länk med ett eget filter, till exempel en favorit med ett filter eller **Visa alla** från en kund, visar sitt eget filter och ändrar inte det sparade.

> **Exempel:** Du väljer status **Bekräftad** i listan Kundorder och går sedan vidare till lagret. När du öppnar Kundorder från menyn nästa gång står brickan för Bekräftad kvar under verktygsraden, och listan visar bara bekräftade ordrar. Klicka på **✕** på brickan när du vill se alla igen.

### Rulla och bläddra

- **Listan fyller fönstret** på datorn: tabellen räcker ned till statusraden och har en egen rullningslist. Kolumnrubrikerna står kvar när du rullar, och fler rader hämtas när du närmar dig slutet. Statusraden visar hur många rader som visas av hur många.
- **Bläddring på mobilen och i smala fönster**: där visar listan 50 rader åt gången som standard, och under tabellen står "Visar X–Y av Z" med sidknappar. Bredvid finns **Rader per sida** (25/50/100/250). Valet sparas på ditt konto och gäller alla listor. På datorn styr det hur många rader som hämtas åt gången.
- Inköpsförslag, Tillverkningsförslag och Meddelanden bläddrar med sidknappar även på datorn.
- **När något hämtas:** en tabell som hämtar sina rader visar grå platshållarrader i tabellens form. När du söker, filtrerar, sorterar eller bläddrar i en lista bleknar de gamla raderna tills de nya har kommit.

**Hela raden öppnar:** i en lista öppnar ett klick var som helst på raden posten, som ett klick på numret.

- Klick på knappar, kryssrutor och andra länkar i raden gör det de brukar.
- Håller du **Ctrl** (**⌘** på Mac) öppnas posten i en egen flik, och med mittenknappen öppnas den i en ny flik i webbläsaren.
- Markerar du text i raden med musen öppnas ingenting, så att du kan kopiera.

### Sortering

**Sortering**: klicka på en kolumnrubrik för att sortera listan på den kolumnen. Första klicket sorterar stigande, nästa fallande och det tredje ger tillbaka listans egen ordning. En pil vid rubriken visar vilken kolumn listan är sorterad på och åt vilket håll.

- Tomma värden hamnar sist.
- Rader med samma värde står i listans egen ordning.
- Status sorteras i flödets ordning, till exempel Utkast före Skickad och Bekräftad, inte i bokstavsordning.
- Sorteringen sparas på ditt konto för varje lista för sig och gäller nästa gång du öppnar listan.
- **Exportera** ger raderna i samma ordning som listan.
- En kolumn som räknas fram när listan visas, till exempel ett bokfört värde, går inte att sortera på. Dess rubrik är vanlig text.

> **Exempel:** Klicka på rubriken **Leveransdatum** i tabellen Inköpsorder. Den tidigaste leveransen står nu först, och ordrar utan datum hamnar sist. Ett klick till ger den senaste först, och ett tredje ger tillbaka listans egen ordning.

### Markera rader

**Markera rader**: **Skift-klick** på en rad markerar den, och ett Skift-klick till tar bort markeringen. **Skift+↑** och **Skift+↓** markerar raderna du flyttar över. **Esc** tar bort markeringen.

Statusraden visar hur många rader som är markerade. I listor med belopp eller antal visar den också summan för de markerade raderna, en summa per valuta eller enhet. Att markera öppnar och ändrar ingenting; det är till för att räkna.

> **Exempel:** Storkök Norr frågar hur mycket tre av deras obetalda fakturor är på tillsammans. Skift-klicka på de tre raderna under **Försäljning → Öppna poster**. Statusraden visar *3 markerade* och summan av beloppen.

### Kolumner och täthet

- **Kolumner** längst till höger ovanför tabellen väljer vilka kolumner listan visar. Kolumnen med numret eller namnet du klickar på och kolumnerna för kryssrutor och ⋯-menyn finns alltid kvar. Ikonen på knappen färgas när listan skiljer sig från hur den är byggd.
- **Kolumnbredd**: dra i kanten till höger om en kolumnrubrik för att göra kolumnen smalare eller bredare. Dubbelklicka på kanten för att återställa den. Med tangentbordet: tabba till kanten och tryck **←** eller **→**. Ändringen gäller kolumnen tills du återställer den.
- **Kolumnordning**: för musen över rubrikraden så syns ett grepp bredvid varje rubrik som går att flytta. Dra det till en annan rubrik: vänstra halvan lägger kolumnen före, högra efter, och ett streck visar var den hamnar. I **Kolumner** gör pilarna **↑** och **↓** samma sak. Kolumnen med numret eller namnet och kolumnerna för kryssrutor och ⋯-menyn står kvar på sina platser.

Valen av kolumner, bredder och ordning sparas på ditt konto för varje lista för sig, och följer med mellan datorer. Kundorder och offerter har till exempel var sin uppsättning. **Återställ kolumnerna** i **Kolumner** ger tillbaka listan som den är byggd.

> **Exempel:** Lagret vill se leveransdatumet direkt efter numret i tabellen Kundorder. För musen över rubrikraden och dra greppet framför **Leveransdatum** till vänstra halvan av rubriken som står närmast efter numret. Ordningen sparas för kundorderlistan och följer med till andra datorer, men offertlistan ser ut som förut.

**Täthet** i användarmenyn gäller hela gawd på datorn:

- **Kompakt**, som är förvalt, ger mindre text, mindre luft och lägre tabellrader, så att mer får plats på skärmen, som i ett program.
- **Bekväm** är gawds större utseende med mer luft.

Valet sparas på ditt konto. På en telefon ändras ingenting, och där visas inte valet.

## Artikelväljaren

Där en artikel ska väljas (orderrader, tillverkningsorder, struktur) finns en **sökbar artikelväljare**:

1. Klicka i fältet, så visas de första träffarna.
2. Skriv för att söka på artikelnummer eller benämning.
3. Välj med piltangenterna och Enter, eller med ett klick.

Du kan också söka på en leverantörs eller kunds artikelnummer. Träffen visar då vems nummer det var, till exempel *Kundens art.nr VK-77 · Verkstaden AB*. Detsamma gäller artikelsökningen i **Sök eller gå till** (Ctrl+K).

> **Exempel:** Verkstaden AB beställer med sina egna artikelnummer. På deras order skriver du VK-77 i artikelväljaren och får er egen artikel, med träffen *Kundens art.nr VK-77 · Verkstaden AB*. Du behöver alltså inte slå upp vilket av era nummer det motsvarar.

## Tider (tt:mm)

Fält där du rapporterar eller anger en tid fylls i som timmar och minuter, **tt:mm**: `1:30` är en och en halv timme och `40:00` fyrtio timmar. Fälten har **(tt:mm)** i namnet.

Det gäller tidrapporter, frånvaro, paus, ATF, tiden på tillverkningsorderns **Rapportera**, resursens kapacitet per dag och löneinställningarna under Ekonomi & lön.

Så kan du skriva:

| Skriv | Blir | Regel |
|---|---|---|
| `130` | 1:30 | Bara siffror: de två sista siffrorna är minuterna |
| `0130` | 01:30 | |
| `4000` | 40:00 | |
| `90` | 1:30 | En eller två siffror är **minuter** |
| `8` | 0:08 | |
| `7:30`, `7.30` eller `7,30` | 7:30 | Kolon, punkt eller komma skiljer timmar och minuter |
| `4,5` | godtas inte | Minuterna skrivs alltid med två siffror |

- Skriver du bara siffrorna fylls kolonet i medan du skriver. Det räcker alltså med sifferknappsatsen på mobilen och surfplattan, som inte har något kolon.
- När du lämnar fältet skrivs tiden om till tt:mm, så att du ser hur den har lästs innan du sparar.
- Klockslagen i scheman och OB-tillägg fungerar likadant: `0730` blir 07:30 medan du skriver. Där är en eller två siffror hela timmar, så `7` blir 07:00.

> **Exempel:** Lisa har arbetat 7 timmar och 45 minuter på TO-1042. Hon skriver `745` i tidsfältet, och det står 7:45 redan medan hon skriver. Skriver hon bara `45` blir det 0:45, alltså 45 minuter, och inte 45 timmar.

Ställtid, stycktid och cykeltid i beredningen har kvar sina enheter (min, sek eller st/h), som står vid fälten. Listor och summor visar tiden som tidigare, i timmar med decimaler.

## Datumfält

Alla datumfält i gawd har samma datumväljare. Klicka i fältet eller på kalenderikonen så öppnas kalendern.

- Kalendern visar veckonumren till vänster och börjar på måndag.
- Lördagar, söndagar och de hela fridagarna i [helgdagsregistret](/hjalp/personal-tid#helgdagar) under **Tillverkning → Scheman** är röda, och en halvdag är understruken med prickar.
- Håll pekaren över en dag för att se dess namn, till exempel *Juldagen*.

Datumet sparas som förut, som `2026-12-21`.

Du kan också skriva i fältet:

| Skriv | Blir |
|---|---|
| `2026-12-21`, `20261221` eller `261221` | den dagen |
| `1221`, `21/12` eller `21.12` | 21 december, det år som ligger närmast i dag |
| `21/12 2027` eller `21/12-27` | 21 december 2027 |
| `v52` eller `vecka 52` | måndagen i vecka 52, det år som ligger närmast i dag |
| `v52 2027` eller `v52-27` | måndagen i vecka 52 år 2027 |
| `+5` eller `-3` | fem dagar fram eller tre dagar bak från i dag |
| `idag` | dagens datum |

*Närmast i dag* betyder att `v2` i december blir vecka 2 nästa år och att `v50` i januari blir vecka 50 förra året. Har fältet en gräns, som *tidigast i dag*, väljs i första hand ett datum innanför gränsen.

> **Exempel:** Det är måndag 14 december 2026, och leverantören bekräftar leverans vecka 52. Skriv `v52` i **Bekräftat leveransdatum**, så visar kalendern *→ måndag 2026-12-21 · vecka 52*. Skriver du i stället `+3` blir det torsdag 2026-12-17, och `v2` blir måndagen i vecka 2 år 2027.

- Medan du skriver visar kalendern vad det blir, till exempel *→ måndag 2026-12-21 · vecka 52*. När du lämnar fältet skrivs datumet ut. Enter skriver ut datumet utan att spara formuläret, och nästa Enter sparar.
- Text som inte är ett datum blir kvar och fältet markeras rött. Formuläret går inte att spara förrän datumet är rättat.
- Med tangentbordet: **↓** flyttar in i kalendern, pilarna flyttar en dag eller en vecka, **PgUp**/**PgDn** en månad (med **Shift** ett år), **Enter** väljer dagen och **Esc** stänger kalendern.
- **I dag** väljer dagens datum och **Töm** tömmer fältet. **Töm** finns inte i fält som måste fyllas i.
- I listornas datumfilter byts listan först när du lämnar fältet eller trycker Enter, inte för varje tecken.
- På mobilen och surfplattan öppnas enhetens egen datumväljare.

## Vanliga knappar

| Knapp | Betydelse |
|---|---|
| **+ Ny …** | Öppnar formulär för att skapa en post |
| **Spara** | Sparar formuläret; "Sparat" visas vid lyckad sparning, och statusraden visar **Sparad** med klockslaget |
| **Ändra / Ta bort** | Radknappar i tabeller; Ta bort kräver bekräftelse |
| En rad i en lista | Öppnar postens kort eller detaljsida |

## Utskrifter

**Skriv ut** på ett dokument, en lista eller en etikett öppnar webbläsarens utskriftsdialog direkt. Där väljer du skrivare — gawd väljer aldrig skrivare åt dig.

- Det fungerar likadant i webbläsaren (Chrome, Edge, Firefox) och i den installerade appen.
- Knappen visar **Skriver ut…** medan PDF:en hämtas.
- **Ladda ner PDF** sparar i stället filen på datorn utan att skriva ut.

Vid etiketter och pallkort väljer du format i dialogen (**A4-ark** eller **Etikettskrivare**, se [Lager](/hjalp/lager)). Skrivaren väljer du sedan i utskriftsdialogen, och där ska pappersstorleken stämma med formatet.

> **Exempel:** Du skriver ut etiketter till hyllorna på etikettskrivaren vid lagret. Välj formatet **Etikettskrivare** i dialogen, som ger en etikett på 100 × 50 mm per sida. I webbläsarens utskriftsdialog väljer du sedan etikettskrivaren och pappersstorleken 100 × 50 mm.

**Safari** på iPhone, iPad och Mac kan inte skriva ut en PDF på det sättet. Där öppnas PDF:en i en ny flik, och du skriver ut med **Dela → Skriv ut** (iPhone/iPad) eller **Arkiv → Skriv ut** (Mac). Tillåt popup-fönster för gawd om fliken inte öppnas.

## Licens

gawd|ERP är fri programvara, © 2026 Urban Källefors, och sprids under **GNU General Public License version 3 eller senare** (GPL-3.0-or-later). Du får använda, sprida och ändra programmet enligt licensens villkor; det levereras utan garanti. Den fullständiga licenstexten finns i filen `LICENSE` i källkoden.

Färgtemat **Dracula** bygger på [Dracula-paletten](https://draculatheme.com) (© 2023 Dracula Theme) och används under MIT-licensen — licenstexten finns i `licenses/Dracula-MIT.txt`. Färgtemat **Nord** bygger på [Nord-paletten](https://www.nordtheme.com) (© 2016-present Sven Greb) och används också under MIT-licensen, med licenstexten i `licenses/Nord-MIT.txt`.
