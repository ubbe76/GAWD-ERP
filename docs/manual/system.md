# System & inställningar

**System** i gawd|ERP:s meny är endast synlig för administratörer och samlar systemomfattande inställningar.

## Kom igång

**System → Kom igång** är checklistan för en ny installation. Den har nio steg, och stegen bockas av av sig själva när uppgifterna finns i systemet.

Så länge något steg är kvar visas checklistan också överst på **Översikten** för administratörer, med hur många av de nio stegen som är klara.

Stegen:

- **Företagsinformation** — när företagets namn och organisationsnummer är ifyllda.
- **Användare** — när det finns minst en aktiv användare till.
- **Artiklar**, **Kunder och leverantörer** och **Resurser** — när registren har innehåll. Till dess finns en länk till **Prova med exempeldata**, som visar hur du skapar ett påhittat företag att prova med (se [Exempeldata](#exempeldata)).
- **Betalnings- och leveransvillkor** — när det finns minst ett av varje. Leveransvillkoren kan förifyllas med Combiterms under Grunddata.
- **Nummerserier** — det enda steget du bockar av själv, med **Markera som granskade** när du har kontrollerat prefix och nästa nummer.
- **Räkenskapsår och kontoplan** — när det finns ett räkenskapsår och konton. Kontoplanen kan förifyllas med BAS.
- **E-post** — när en SMTP-server är inställd.

Checklistan på Översikten:

- **Dölj checklistan** gömmer den för dig. Andra administratörer ser den fortfarande.
- Under System → Kom igång tar **Visa på Översikten** fram den igen, och **Dölj på Översikten** gömmer den därifrån.
- När alla steg är klara försvinner den av sig själv.

> **Exempel:** Anna Berg har just installerat gawd och fyllt i företagets namn och organisationsnummer. Översikten visar att ett av nio steg är klart. När hon har lagt upp ett konto åt Johan bockas **Användare** av, utan att hon behöver göra något mer.

## Användare

**System → Användare** hanterar inloggningskonton. Endast administratörer ser System-menyn.

Det första kontot skapas via `/register` (se [Komma igång](/hjalp/komma-igang)). Därefter skapar en administratör nya konton här, med:

- namn, e-post och lösenord
- roll: **Användare**, **Arbetsledare** eller **Administratör**
- **Behörighetsgrupp** (se [Behörighetsgrupper](#behorighetsgrupper)).

Listans kolumn **Behörighetsgrupp** visar gruppens namn, **Alla (administratör)** för administratörer och **Ingen åtkomst** för den som saknar grupp.

Ett tilläggs tekniska användare syns också i listan, märkt **Tillägg**. Den kan inte redigeras här utan hanteras under [Tillägg](/hjalp/tillagg).

E-postadressen skiljer inte på stora och små bokstäver. Den sparas med gemener, och `Anna.Berg@firma.se` och `anna.berg@firma.se` är samma konto — både vid inloggning och när ett nytt konto skapas.

### Lösenord och utloggning

- Ett **Nytt lösenord** loggar ut kontot överallt där det är inloggat, även på andra datorer och telefoner. Ett lösenord som kommit på avvägar slutar alltså gälla direkt.
- Byter du ditt eget lösenord förblir du inloggad där du gjorde det.
- Varje användare kan också byta sitt eget lösenord under [Mina inställningar](/hjalp/komma-igang#mina-installningar).
- **Logga ut** loggar bara ut den enhet du använder. Ett konto som är inloggat på flera stämpelterminaler loggas inte ut från de andra.

> **Exempel:** Johan har tappat sin telefon, och den är inloggad i gawd. Anna Berg öppnar Johans konto, skriver ett **Nytt lösenord** och sparar. Telefonen är utloggad direkt, och Johan loggar in med det nya lösenordet på datorn.

### Stänga av och ta bort

Att stänga av ett konto (status **Avstängd**) räcker i de flesta fall. Kontot kan inte logga in men syns kvar i listan.

För att helt bli av med ett konto finns knappen **Ta bort användare** längst ned när man redigerar en användare. Den är dold för det egna kontot — man kan inte ta bort sig själv. Ett bekräftelsemeddelande visas: "Ta bort användaren \<namn\>? Kontot försvinner ur listan och kan inte logga in, men historiken (ordrar, verifikat m.m.) behåller sin signatur."

Raderingen är mjuk:

- Kontot försvinner ur listan och kan inte längre logga in.
- Allt kontot en gång skapat eller attesterat behåller sin signatur.
- E-postadressen kan återanvändas för ett nytt konto.

Den sista aktiva administratören kan varken stängas av eller tas bort.

> **Exempel:** Sara har slutat. Anna sätter hennes konto till **Avstängd** samma dag, så att hon inte kan logga in. Ett år senare tar Anna bort kontot med **Ta bort användare**. Inköpsordrarna som Sara skapade bär fortfarande hennes signatur.

### Endast läsning

Kryssrutan **Endast läsning** på användaren gör kontot till ett läskonto. Det kan öppna allt som behörighetsgruppen ger, men inte ändra något. Det passar till exempel ett demokonto eller ett konto för revisorn.

Så märks det:

- Varje försök att spara, skapa, ta bort, stämpla, ladda upp en fil eller skicka e-post avvisas med meddelandet "Kontot kan bara läsa — ändringar är avstängda."
- Överst på varje sida står "Du är inloggad med ett konto som bara kan läsa. Ändringar är avstängda, och systeminställningarna (menyn System) visas bara för administratörer."
- Knapparna för att ändra visas fortfarande — det är systemet som säger nej när de används.

Det här fungerar ändå:

- Kontots egna inställningar, som bara gäller den egna användaren: [Favoriter](/hjalp/komma-igang#favoriter), färgtemat, **Rader per sida** och den [dagliga sammanställningen](/hjalp/aviseringar#daglig-sammanstallning-via-e-post) av aviseringar går att ändra som vanligt.
- Kontots eget lösenord, under **Mina inställningar**. Ett läskonto som flera delar, som ett demokonto, får rutan [Får byta sitt lösenord](#far-byta-sitt-losenord) urkryssad.
- [Meddelanden](/hjalp/komma-igang#meddelanden): kontot kan skriva och svara. Det är kontots egen kommunikation, och inga uppgifter i systemet ändras.
- Det som bara räknar och visar ett svar: **Leveranstidskontroll** (men inte att skapa tillverkningsordrarna efteråt), förkalkyl och efterkalkyl som inte sparas, samt konfiguratorns förhandsgranskning och prisberäkning.
- Utloggning fungerar alltid.

En administratör kan inte ha **Endast läsning**. Kryssrutan visas bara för rollerna **Användare** och **Arbetsledare**, och ett läskonto får en behörighetsgrupp som vilken användare som helst. Ändringen gäller direkt, även för den som redan är inloggad. I listan står **Endast läsning** efter rollen.

> **Exempel:** Revisorn ska granska bokslutet. Anna skapar ett konto med rollen **Användare**, en grupp med menyn **Ekonomi** och **Endast läsning** ikryssad. Revisorn kan öppna verifikat och rapporter. Försöker hen spara ett verifikat svarar gawd "Kontot kan bara läsa — ändringar är avstängda."

### Får öppna hela gawd på telefonen och surfplattan

En telefon och en surfplatta öppnar alltid [mobildelen](/hjalp/mobilen). Datorer visar alltid hela gawd.

Kryssrutorna **Får öppna hela gawd på telefonen** och **Får öppna hela gawd på surfplattan** på användaren ger kontot knappen **Öppna hela gawd** på den enheten. Då går resten av gawd också att använda där. Utan rutan kan kontot bara använda mobildelen på enheten.

- Båda rutorna är urkryssade för nya konton och gäller alla roller, även administratörer.
- **Får öppna hela gawd på surfplattan** kryssades i för alla konton som fanns när surfplattan fick mobildelen.
- [Stämpelterminalen](/hjalp/terminal) går alltid att öppna på en surfplatta, men på en telefon bara med rutan nedan.

> **Exempel:** Johan är arbetsledare och vill kunna öppna en kundorder från telefonen ute i verkstaden. Med **Får öppna hela gawd på telefonen** ikryssad har hans mobildel knappen **Öppna hela gawd**. Lisa har bara mobildelen på telefonen, och det räcker för att stämpla arbeten och rapportera.

### Får stämpla närvaro på telefonen

Arbeten stämplar en telefon alltid, i [Stämpla](/hjalp/mobilen#stampla). Närvaro (**Kom**, **Gå hem**, **Ta ut ATF**) stämplas annars på terminalen i verkstaden.

Med rutan **Får stämpla närvaro på telefonen** ikryssad kan kontot också stämpla närvaro på telefonen, i hela [stämpelterminalen](/hjalp/terminal):

- Rutan **Stämpelterminal** står då under [Stämpla](/hjalp/mobilen#stampla) på mobildelens startskärm.
- Terminalen öppnas utan **Öppna hela gawd**.
- Rutan är urkryssad för alla konton och påverkar inte surfplattor och datorer.

Tänk på att närvaro då kan stämplas varifrån telefonen än är. Vill du att närvaron stämplas på plats behåller du rutan urkryssad.

> **Exempel:** Montören Erik monterar storköksinredning hos kunderna och kommer sällan förbi verkstaden. Med **Får stämpla närvaro på telefonen** trycker han **Kom** i stämpelterminalen på telefonen när han börjar hos kunden. Personalen i verkstaden har rutan urkryssad och stämplar närvaro på terminalen där.

### Får byta sitt lösenord

Rutan **Får byta sitt lösenord** är ikryssad för alla konton. Kontot byter då sitt eget lösenord under [Mina inställningar](/hjalp/komma-igang#byt-losenord).

Kryssa ur rutan för ett konto som flera delar, till exempel ett besökskonto eller ett konto som hela lagret loggar in med. Annars kan en av dem byta lösenordet och låsa ute de andra.

- **Byt lösenord** under Mina inställningar ersätts då av texten "Lösenordet för det här kontot byts av en administratör." Det gäller även på telefonen.
- En administratör byter lösenordet i fältet **Nytt lösenord** när användaren ändras.
- Rutan gäller alla roller och påverkar inget annat, varken **Endast läsning** eller behörigheterna.

> **Exempel:** Demon på gawd.se har besökskontot besok@demo.gawd.se med **Endast läsning**. Rutan **Får byta sitt lösenord** är urkryssad, så ingen besökare kan byta lösenordet för de andra.

## Behörighetsgrupper

**System → Behörighetsgrupper** styr vilka delar av systemet en användare kommer åt.

- En grupp har en **Kod**, ett **Namn** och en lista **Rättigheter**.
- Varje användare tillhör högst en grupp, som väljs i fältet **Behörighetsgrupp** på användaren.
- Administratörer har alltid allt och behöver ingen grupp.
- **System** är bara för administratörer — ingen grupp kan ge åtkomst dit.

Skapa en grupp med **+ Ny behörighetsgrupp**, ändra den genom att klicka på raden och spara med **Spara grupp**.

### Rättigheterna

Rättigheterna är en fast lista i två delar: **Menyer** och **Verkstad**.

Under **Menyer** finns **Artiklar**, **Inköp**, **Försäljning**, **Tillverkning**, **Lager**, **Personal & lön**, **Kvalitet**, **Ekonomi** och **Rapporter**.

- En meny ger rätt att ändra i hela modulen — utom för ett konto med [Endast läsning](#endast-lasning), som bara kan läsa i de menyer gruppen ger.
- Alla som har minst en meny kan *läsa* i andra moduler när de behöver det: artikelval, kunder, leverantörer och uppgifter på andra modulers ordrar.
- Sidorna i en annan modul öppnas däremot bara med den modulens meny. En länk till en sida du inte får öppna (t.ex. ett ordernummer från en annan modul på ett kort eller på **Översikt**) visas som vanlig text.
- Knappar som skulle ändra i en annan modul visas inte, t.ex. **Skapa TO** på kundorderraden, som kräver **Tillverkning**.
- **Ekonomi** och **Rapporter** kan därmed ges till andra än administratörer. Länkarna **Verifikat F-…**/**L-…** på faktura- och betalningskort visas för den som kan öppna Ekonomi.

> **Exempel:** Gruppen INKOP har menyerna **Inköp** och **Lager**, och inköparen Maria är med i den. Står kundordern KO-5012 på ett kort hon öppnar är numret vanlig text, eftersom hon inte har **Försäljning**. Hon kan ändå välja kunder och artiklar där hennes egna rutiner behöver det.

Under **Verkstad** finns **Stämpelterminal**, **Artikelöversikt** och **Tillverkningsorder (läsläge)**.

- De är verkstadsprofilen — för den som bara ska stämpla och titta.
- Den som enbart har verkstadsrättigheter ser inga priser: standardkostnad, försäljningspris och legopriser döljs. Den som har minst en meny ser dem som vanligt.

Vissa rättigheter ingår i en meny: **Tillverkning** innefattar **Stämpelterminal** och **Tillverkningsorder (läsläge)**, och **Artiklar** innefattar **Artikelöversikt**. Formuläret visar dem som "ingår i ...".

> **Exempel:** Johan är med i en grupp som bara har de tre verkstadsrättigheterna. Han kan stämpla, öppna TO-1042 i läsläge och öppna artikelöversikten, men han ser varken standardkostnad eller försäljningspris.

### Färdiga grupper och tilläggens grupper

Vid uppgraderingen skapades två grupper:

- **Alla moduler** (kod ALLA: Artiklar, Inköp, Försäljning, Tillverkning, Lager och Personal & lön). Den fick alla befintliga användare som inte är administratörer, så ingen tappade åtkomst.
- **Verkstad** (kod VERKSTAD) är den färdiga verkstadsprofilen med de tre verkstadsrättigheterna.

Ett tilläggs egen grupp (**Tillägg: \<namn\>**, kod `plg-…`) syns också i listan, märkt **Tillägg** med en länk till tilläggets kort. Den ändras och tas bort bara där (se [Tillägg](/hjalp/tillagg#rattigheter-och-endast-lasning)) och kan inte väljas för en användare.

### Ändringar, Ingen åtkomst och arbetsledare

En ändring av en grupp gäller direkt — användarna behöver inte logga in igen. Att skapa, ändra och ta bort en grupp syns i [händelseloggen](#handelselogg) med rättigheterna före och efter, liksom när en API-klient skapas eller återkallas.

En användare utan grupp (**Ingen åtkomst**) når bara hjälpen och sidan **Ingen behörighet**.

Rollen **Arbetsledare** ger inte i sig åtkomst till modulerna:

- För att nå **Attestering** och **Löneunderlag** måste arbetsledaren också ha en grupp med **Personal & lön**.
- Personalregistret (**Ekonomi & lön → Anställda**) och dess uppgifter är bara för administratörer och för arbetsledare vars grupp har **Personal & lön**.
- Terminalen och TO-kortet ser bara anställningsnummer och namn.

### Förvalda favoriter

Kolumnen **Förvalda favoriter** visar hur många favoriter gruppen ger sina medlemmar. Så väljer du dem:

1. Klicka på **Välj** (eller **… st — Ändra**).
2. Välj favoriterna i listan **Lägg till …**. Under **Sidor** finns de sidor gruppens rättigheter öppnar, och under **Genvägar** till exempel **+ Ny kundorder**.
3. Ändra namnen om du vill. Flytta favoriterna med pilarna, eller ta bort dem med **Ta bort**.
4. Spara listan med **Spara**.

Favoriterna står grupperade per modul som under **Ändra** i menyn. Pilarna vid modulens namn flyttar hela modulen, och pilarna vid en favorit flyttar den inom modulen.

- En medlem som inte har gjort några egna ändringar i sina favoriter ser gruppens lista, och en ändring här når alla sådana medlemmar direkt.
- När medlemmen själv ändrar sina favoriter blir listan hens egen (se [Favoriter](/hjalp/komma-igang#favoriter)).
- Ändringen syns i händelseloggen som **Förvalda favoriter ändrade**.
- Ett tilläggs grupp har inga favoriter.

> **Exempel:** Säljarnas grupp får tre förvalda favoriter: kundorderlistan, offertlistan och genvägen **+ Ny kundorder**. Alla säljare som aldrig har ändrat sina favoriter ser dem direkt i menyn. En säljare som redan har lagt till en egen favorit behåller sin egen lista.

### Ta bort grupp

**Ta bort grupp** finns längst ned när man redigerar en grupp.

- Används gruppen inte av någon användare visas inget extra fält. Efter bekräftelsen "Ta bort behörighetsgruppen \<kod\>?" tas gruppen bort direkt.
- Används gruppen av någon användare visas fältet **Flytta användarna till (vid borttagning)**. Du måste först välja en grupp där, och användarna flyttas då dit. Utan val avvisas borttagningen.

> **Exempel:** Gruppen LAGER2 ska slås ihop med LAGER. Tre användare är med i LAGER2, så Anna väljer LAGER i **Flytta användarna till (vid borttagning)** och klickar **Ta bort grupp**. De tre hamnar i LAGER.

## Företagsinformation

**System → Företagsinformation** innehåller:

- företagets namn, organisationsnummer, adress/postnummer, kontaktuppgifter och webbplats
- **företagslogotyp** (uppladdning, max 2 MB). Bilden ska vara i formatet PNG eller JPEG. Andra format, till exempel SVG och WebP, tas inte emot, eftersom de inte går att skriva ut på dokumenten.

Uppgifterna används på dokument som inköpsorder och ordererkännande.

**Dokumentens huvud.** Dokumenten som går till kunder och leverantörer är offert, orderbekräftelse, faktura, förfrågan, inköpsorder, följesedel, betalningspåminnelse och reklamationsbesked. På dem står:

- uppe till vänster företagets namn, adress och kontaktuppgifter, och uppe till höger logotypen
- under dem dokumentets titel och nummer
- därunder kundens eller leverantörens adress (och leveransadressen) till vänster, och dokumentets uppgifter — datum, nummer, referenser och villkor — i en ruta till höger.

**Leveransadress (godsmottagning).** Sektionen har **Adress**, **Postnummer** och **Ort** för den plats där leverantörer levererar, om den skiljer sig från företagets adress.

- Tomma fält betyder att företagets adress används.
- Godsadressen används på inköpsorderns PDF och på legopallkortet när inköpsordern inte har en egen [Leveransadress](/hjalp/inkop#skapa).

> **Exempel:** Kontoret ligger på Storgatan 1, men godset tas emot vid verkstaden på Industrivägen 12. Med verkstadens adress under **Leveransadress (godsmottagning)** står Industrivägen 12 på inköpsordrarnas PDF, så länge ordern inte har en egen leveransadress.

**Betalning och registrering.** Här finns också **VAT-nummer**, **Säte**, **Bankgiro**, **Plusgiro**, **Bank**, **BIC/SWIFT**, **IBAN** och kryssrutan **Godkänd för F-skatt**.

- De ifyllda uppgifterna skrivs ut i **sidfoten på alla utgående dokument** — förfrågan, inköpsorder, offert, orderbekräftelse, faktura, följesedel, betalningspåminnelse och reklamationer som skickas ut — tillsammans med organisationsnumret, telefonen, e-posten och webbplatsen.
- Tomma fält utelämnas.
- Interna dokument (plocklistan och TO-utskriften) får ingen sidfot.

**E-postsignatur.** Under logotypen finns **E-postsignatur**. Där väljer du vilka företagsuppgifter som står i varje användares [e-postsignatur](/hjalp/komma-igang#e-postsignatur): **Logotyp**, **Företagsnamn**, **Adress**, **Telefon (växel)**, **E-post**, **Webbplats**, **Organisationsnummer**, **VAT-nummer** och **Säte**.

- Från början är logotypen, företagsnamnet, adressen, telefonen, webbplatsen och organisationsnumret ikryssade.
- Varje kryss sparas direkt och gäller alla användares signaturer.
- En uppgift som inte är ifylld i Företagsinformation är märkt *(inte ifyllt)* och utelämnas.
- Användarna väljer själva sina egna uppgifter och slår på signaturen under Mina inställningar.

> **Exempel:** Många kunder finns utomlands, så ni kryssar ur **Organisationsnummer** och kryssar i **VAT-nummer**. Från nästa mejl visar alla användares signaturer VAT-numret i stället för organisationsnumret.

**Speditörer.** Längst ner finns **Speditörer** — företagets egna kundnummer hos olika speditörer (t.ex. "vårt DHL-konto 12345").

- **+ Ny speditör** väljer en speditör ur [speditörsregistret](/hjalp/grunddata) och anger företagets kundnummer där.
- Varje speditör kan bara läggas till en gång.
- Numret används på inköpssidan: när **Frakt på vårt konto** är ikryssad på en inköpsorder eller förfrågan och den valda speditören finns i listan, skrivs "Vårt kundnr" ut bredvid speditören på dokumentet (se [Inköp](/hjalp/inkop)).

> **Exempel:** Ni har kundnummer 12345 hos DHL och har lagt in det under **Speditörer**. På IO-1024 väljer ni DHL som speditör och kryssar i **Frakt på vårt konto**. Inköpsordern visar då "Vårt kundnr" 12345 bredvid DHL, så att leverantören bokar frakten på ert konto.

## Fraktinställningar

**System → Frakt** (bara administratörer) styr transportbokningen, som används på [Försändelser](/hjalp/forsaljning#frakt). Transporten bokas via en förmedlare: **Sendify**, **nShift** eller **Shipmondo**.

Sidan visar bara inställningarna för de förmedlare som är påslagna under [Förmedlare](#formedlare), så att den inte blir längre än den behöver:

- Kortet [Gemensamt](#gemensamt) finns alltid.
- **Upphämtningstider** och **Fraktprodukter** visas när minst en förmedlare är påslagen.

### Förmedlare

Kortet **Förmedlare** har en kryssruta för varje förmedlare: **Sendify**, **nShift** och **Shipmondo**.

- En kryssruta sparas direkt och visar eller döljer förmedlarens kort nedanför.
- En förmedlare som slås av behåller sina sparade uppgifter och val. De finns kvar när den slås på igen.
- Utan någon påslagen förmedlare visas ingen **Boka transport**. [Eget fraktsätt](/hjalp/forsaljning#eget-fraktsatt) finns ändå.

**Förvald förmedlare** visas när minst en förmedlare är påslagen och sparas direkt.

- En ny försändelse bokas via den förvalda förmedlaren, om inte orderns eller kundens fraktprodukt hör till en annan förmedlare som är påslagen.
- Är den förvalda inte påslagen används den första som är det.
- Förmedlaren kan bytas på försändelsens utkast.
- Under fältet står det om en påslagen förmedlare ännu saknar sina uppgifter. Den används först när de är sparade.

nShift och Shipmondo är byggda efter förmedlarnas dokumentation och har ännu inte provats mot ett riktigt konto. Prova därför med **Testläge** eller **Sandlåda** innan de används skarpt.

> **Exempel:** Ni bokar det mesta via Sendify, men grossisten Storkök Syd vill ha sina pallar med ett eget avtal i Shipmondo. Ni slår på båda och väljer Sendify som **Förvald förmedlare**. Storkök Syd har en fraktprodukt från Shipmondo, så deras försändelser bokas via Shipmondo. Alla andra bokas via Sendify.

### Sendify

Kortet **Sendify** har fälten:

- **Miljö** — **Sandlåda** (test) eller **Produktion**.
- **API-nyckel** — skapas i Sendify under Settings → API. Nyckeln visas aldrig igen: ett tomt fält behåller den sparade (fältet visar **Nyckel sparad**) och **Ta bort nyckel** raderar den.
- **Spårningsintervall** — hur ofta spårningen körs automatiskt: **Varje timme**, **Var fjärde timme** eller **Dagligen**, se [Spårning](/hjalp/forsaljning#sparning). Under fältet visas **Senaste spårningskörning** (eller **Spårningen har inte körts ännu**).

Knapparna:

- **Spara Sendify** sparar kortet.
- **Testa anslutning** testar nyckeln i fältet **API-nyckel** mot vald **Miljö** utan att spara den. Är fältet tomt testas den sparade nyckeln.
- **Hämta produkter** hämtar Sendifys fraktprodukter till listan **Fraktprodukter**. Den använder den sparade nyckeln och miljön, så spara ändringarna först.

> **Exempel:** Anna klistrar in en ny nyckel från Sendify och klickar **Testa anslutning**, som går bra. Sedan klickar hon **Spara Sendify** och först därefter **Hämta produkter**, eftersom hämtningen använder den sparade nyckeln.

### Gemensamt

Kortet **Gemensamt** gäller alla förmedlare. När någon förmedlare är påslagen har det fälten:

- **Avsändarkontakt**, **Telefon** och **E-post** — avsändarens kontaktuppgifter. Adressen hämtas från [Företagsinformation](#foretagsinformation). Har adressen flera rader skickas den andra raden som avsändarens adressrad 2. Tom telefon eller e-post ger företagets.
- **Påslag (%)** och **Påslag (kr)** — läggs på förmedlarens pris och bildar **Kundpris** på försändelsen.
- **Bekräfta prisändring över (%)** — standard 5. Har priset ändrats mer än så sedan valet sparades krävs en bekräftelse vid bokning.

> **Exempel:** Förmedlarens pris är 400 kr. Med **Påslag (%)** 10 och **Påslag (kr)** 50 blir **Kundpris** 490 kr. Har förmedlarens pris stigit till 430 kr när du bokar, alltså mer än 5 %, får du bekräfta det nya priset först.

**Fraktartikel** finns alltid, eftersom den också gäller Eget fraktsätt. Det är artikeln (normalt av typen Tjänst) som frakten faktureras som:

- på fakturans fraktrader, se [Frakt på fakturan](/hjalp/forsaljning#frakt-pa-fakturan)
- på fraktraden som **Lägg till frakt** lägger på offerten/kundordern, se [Frakt på offert och order](/hjalp/forsaljning#frakt-pa-offert-och-order).

Utan fraktartikel går det att hämta priser men inte att lägga till frakten, och inga fraktrader föreslås i fakturadialogen. Spara med **Spara**.

**Upphämtningstider.** Här kryssas varje veckodag som har upphämtning, med tider **Från**/**Till**.

- En dag utan kryss har ingen upphämtning.
- Röda dagar i helgdagslistan har aldrig upphämtning, medan en kortdag räknas som en vanlig dag.
- Spara med **Spara upphämtningstider**.

> **Exempel:** Transportören hämtar måndag–fredag mellan 13:00 och 16:00. Ni kryssar i de fem dagarna med **Från** 13:00 och **Till** 16:00. Långfredagen är en röd dag i helgdagslistan och får ingen upphämtning, men en kortdag får upphämtning som vanligt.

**Fraktprodukter** listar alla förmedlares fraktprodukter (**Förmedlare**, **Transportör**, **Produkt**). Listan fylls med **Hämta produkter** på respektive förmedlares kort, och fylls också på när priser hämtas på en försändelse.

### nShift

Kortet **nShift** gäller bokning med företagets **egna avtal** hos till exempel DHL Freight, DB Schenker och PostNord via nShift Delivery (tidigare Unifaun).

nShift säljer ingen frakt till egna priser, så avtalen måste finnas. Kundnumren läggs på avsändaren i nShift (Underhåll → Avsändare → Transportörer).

Fälten:

- **Testläge** — bokningarna skickas inte till transportören och etiketterna märks TEST.
- **Prisfråga via API** — hämtar priset för varje tjänst. Det kräver nShift Professional och att transportörens prisinloggning finns i nShift (DHL e-ID, DB Schenkers e-tjänster). Utan prisfråga visas tjänsterna med **Pris saknas** och kundpriset skrivs för hand.
- **Nyckel-id** och **Hemlighet** — API-nyckeln skapas i nShift under Underhåll → API-nycklar, typ Web Services (REST), och kräver funktionen APIConnect. Uppgifterna visas aldrig igen; tomma fält behåller de sparade.
- **Avsändar-ID i nShift** — avsändarens ID (quickId) i nShift, som bär kundnumren. Förval *1*.
- **Tjänster att jämföra** — de tjänster som prisfrågas och erbjuds på försändelsen. Klicka först på **Hämta produkter**, som hämtar kontots tjänster från nShift.

**Spara nShift** sparar kortet. **Testa anslutning** läser avsändaren i nShift med de inskrivna eller sparade uppgifterna.

> **Exempel:** Ni har ett eget avtal med DB Schenker men inte nShift Professional, så **Prisfråga via API** är avslagen. Tjänsterna under **Tjänster att jämföra** visas då med **Pris saknas** på försändelsen, och du skriver kundpriset för hand innan du bokar.

### Shipmondo

Kortet **Shipmondo** gäller bokning till **Shipmondos egna priser** och med företagets **egna avtal** som aktiverats i Shipmondo (Inställningar → Frakt → Egna avtal).

Från Sverige har Shipmondo:

- egna priser för bland annat DHL Freight paket och pall och DSV Road paket
- egna avtal för DHL Freight, DSV Road (tidigare DB Schenker) inklusive pall och System, och PostNord.

Fälten:

- **Miljö** (**Sandlåda** eller **Produktion**) och **Shipmondos priser** — det sista styr om Shipmondos egna priser hämtas.
- **API-användare** och **API-nyckel** — skapas i Shipmondo under Inställningar → Integrationer → API. Uppgifterna visas aldrig igen; tomma fält behåller de sparade.
- **Egna avtal att prisfråga** — produkterna med eget avtal som erbjuds på försändelsen. Klicka först på **Hämta produkter**. Priset för ett eget avtal är transportörens, när transportören ger något; annars visas **Pris saknas** och kundpriset skrivs för hand.

**Spara Shipmondo** sparar kortet. **Testa anslutning** läser kontot i Shipmondo.

## E-faktura

**System → E-faktura** (bara administratörer) styr e-fakturor via Peppol. De skickas från fakturakortet eller automatiskt vid Utfärda, se [E-faktura (Peppol)](/hjalp/forsaljning#e-faktura-peppol).

gawd skickar genom tjänsten B2Brouter, så först behövs ett konto där.

### Ansluta till B2Brouter

1. Skapa ett konto hos B2Brouter och lägg in företagets uppgifter där. Under utvecklarinställningarna (API) skapas en **API-nyckel**. Aktivera också Peppol hos B2Brouter under **Kontoinställningar → Peppol** (identitetsverifiering och serviceavtal).
2. Välj **Miljö** — **Sandbox** eller **Produktion** — så att den stämmer med nyckeln (se nedan), och skriv in nyckeln i **API-nyckel**.
3. Klicka **Testa anslutning**. gawd frågar B2Brouter vilket konto nyckeln hör till och fyller i det skrivskyddade fältet **Konto** med kontots namn.
4. Kryssa i **Aktiverad** och klicka **Spara**. Då sparas också det testade kontot (id och namn tillsammans). Utan Aktiverad och en nyckel visar fakturakorten ingen sektion E-faktura.

**Nyckeln avgör miljön:**

| Nyckeln börjar på | Miljö |
|---|---|
| `test_` | B2Brouters testmiljö (**Sandbox**) |
| `prod_` (äldre produktionsnycklar saknar prefix) | **Produktion** — skickar riktiga fakturor |
| `stag_` | B2Brouters egen staging-miljö — kan inte användas i gawd |

- **Spara** och **Testa anslutning** vägrar en kombination som inte går ihop: en `test_`-nyckel med **Produktion**, en `prod_`-nyckel med **Sandbox** och alla `stag_`-nycklar.
- En äldre nyckel utan prefix godtas i båda miljöerna.
- En sparad nyckel som inte stämmer med **Miljö** används inte för att skicka eller hämta.
- Nyckeln visas aldrig igen: ett tomt fält behåller den sparade (fältet visar **Nyckel sparad**) och **Ta bort nyckel** raderar den.

**Peppol i testmiljön.** Aktiveringen under **Kontoinställningar → Peppol** gäller produktionsmiljön. Testmiljön har en egen Peppol-anslutning som inte följer med. Svarar en sandboxsändning "To use Peppol Network you need to configure this connection to your account" saknas den. Den läggs upp med B2Brouters API (`POST /accounts/{konto}/transports` med koden `peppol`) eller av B2Brouters support.

**Testa anslutning.** Inget sparas av testet. Byter du nyckel eller miljö töms **Konto** tills du testat igen.

Testet jämför också momsregistreringsnumret på B2Brouter-kontot med det i Företagsuppgifter. Skiljer de sig visas varningen "Momsnumret på B2Brouter-kontot (…) skiljer sig från Företagsuppgifter (…) — B2Brouter vägrar då fakturorna", eftersom B2Brouter bara tar emot fakturor där säljaren är kontots eget företag. Rätta då numret under Företagsinformation eller hos B2Brouter innan du skickar.

**Från Sandbox till Produktion.** Börja i **Sandbox** och testa med en egen testfaktura. Byt sedan till **Produktion** med produktionsnyckeln: byt miljö, skriv in den nya nyckeln, kör **Testa anslutning** och **Spara**.

- Sandboxsändningar och produktionssändningar loggas var för sig och märks med sin miljö.
- En sandboxsändning hindrar aldrig den riktiga: regeln "en pågående eller godkänd sändning i taget" gäller per miljö.

> **Exempel:** Anna skapar en nyckel som börjar på `test_`, väljer **Sandbox** och skickar en egen testfaktura. När den har gått igenom skapar hon en `prod_`-nyckel, byter **Miljö** till **Produktion**, skriver in nyckeln, kör **Testa anslutning** och sparar. Testsändningen ligger kvar i loggen, märkt med sin miljö, och hindrar inte att samma faktura skickas på riktigt.

Sektionen **Företagsuppgifter som skickas** visar vad som skrivs i e-fakturan som säljare: företagets namn, organisationsnummer, VAT-nummer, adress, bankgiro, plusgiro, IBAN och BIC.

- Uppgifterna hämtas från [Företagsinformation](#foretagsinformation) och ändras där (länken öppnar sidan).
- Saknas något som e-fakturan kräver listas det som en varning, till exempel "Organisationsnummer saknas". Sändningen stoppas då på fakturakortet tills det är åtgärdat.

### Status och automatisk sändning

**Statusintervall (minuter)** (5–1440, standard 30) anger hur ofta ett bakgrundsjobb frågar B2Brouter om utestående sändningars status (Skickas, Skickad). Under fältet visas **Senaste statuskörning**.

- Jobbet följer sändningar i 30 dagar. En sändning som blivit **Mottagen** ändras inte längre.
- Fakturakortets **Uppdatera status** hämtar statusen direkt.
- En sändning som fastnat i **Skickas** utan att ha skickats vidare märks **Misslyckad** efter tio minuter, så att den kan skickas igen. Nådde den aldrig B2Brouter står det "Sändningen avbröts". Ligger den kvar som oskickat utkast där står det "Sändningen avbröts hos B2Brouter — skicka igen".
- Detsamma gäller en sändning vars dokument inte längre finns hos B2Brouter.

**Skicka e-faktura automatiskt vid Utfärda** (förvalt på) skickar fakturan och kreditfakturan som e-faktura i samma ögonblick som de utfärdas:

- för kunder vars **Fakturaleverans** är **E-faktura (Peppol)**
- även när samlingsfaktureringens **Utfärda direkt** utfärdar dem.

Fakturan utfärdas alltid. Går sändningen inte att genomföra står orsaken på fakturakortet, se [E-faktura (Peppol)](/hjalp/forsaljning#e-faktura-peppol). Slå av inställningen om fakturorna ska granskas innan de skickas. Ändringen sparas med **Spara**.

> **Exempel:** Storkök Norr har **Fakturaleverans** **E-faktura (Peppol)**. När Anna utfärdar deras faktura skickas den direkt som e-faktura. Statusjobbet frågar B2Brouter var 30:e minut och följer sändningen tills den är **Mottagen**.

**Statusbesked direkt.** I stället för att vänta på statusjobbet kan B2Brouter meddela gawd så fort en sändning byter status.

- Det kräver att gawd nås från internet med https på **gawds adress** (under [Inställningar](#installningar), kortet Aviseringar). Kortet **Statusbesked direkt** visar adressen som B2Brouter ska anropa.
- **Aktivera statusbesked** registrerar adressen hos B2Brouter med den sparade nyckeln och miljön, och sparar nyckeln som gawd kontrollerar varje besked med. Kortet visar sedan **Aktivt**, miljön, adressen och **Senaste statusbesked**.
- gawd läser alltid statusen hos B2Brouter när ett besked kommer, så ett besked som kommer två gånger eller i fel ordning gör ingen skada.
- **Stäng av** tar bort registreringen hos B2Brouter.
- Byter du miljö efteråt varnar kortet att beskeden gäller den andra miljön — klicka **Aktivera statusbesked igen**.
- Statusjobbet fortsätter att köra som reserv även när statusbeskeden är aktiva.

**Aktivera statusbesked** ger också omedelbar hämtning av mottagna e-fakturor: kommer en e-faktura till B2Brouter hämtar gawd den direkt i stället för att vänta på **Hämtningsintervall (minuter)**, se [Mottagning](#mottagning).

> **Exempel:** **gawds adress** är https://erp.foretag.se och nås från internet. Anna klickar **Aktivera statusbesked**. När en faktura blir **Mottagen** syns det nu på fakturakortet nästan direkt, i stället för vid statusjobbets nästa körning.

### Mottagning

Sektionen **Mottagning** på **System → E-faktura** gör att leverantörers e-fakturor via Peppol kommer in av sig själva som poster i [Fakturainkorgen](/hjalp/inkop#fakturainkorg). Den kräver samma sparade **API-nyckel** och **Miljö** som sändningen, så testa anslutningen först.

1. Klicka **Ta emot e-faktura** och bekräfta. Företaget publiceras då i Peppol-katalogen som mottagare, och leverantörer som skickar via Peppol når er på organisationsnumret.
2. **Mottagning på** visas när B2Brouter har bekräftat. **Publicering** kan då fortfarande säga **Pågår**.
3. Vänta på publiceringen. Det kan ta en stund innan **Publicerad** visas.

Sektionen visar:

- **Peppol-id** — ert id (organisationsnumret med prefix `0007:`).
- **Publicering** (Peppol-nätet) och **Peppol-katalogen** — var för sig **Inte publicerad**, **Pågår** eller **Publicerad** (– när status saknas).
- **Dokumenttyper** — vilka dokument B2Brouter tar emot åt er (till exempel faktura, kreditfaktura och order). gawd läser in fakturorna och kreditfakturorna.

**Stäng av mottagning** stänger mottagningen igen. Fakturor som redan kommit ligger kvar i Fakturainkorgen.

**Har ni redan en annan e-fakturaleverantör?** Tar en annan accesspunkt emot för organisationsnumret i dag kan B2Brouter inte registrera det förrän det flyttats.

1. Svarar gawd att numret finns hos en annan leverantör visas fältet **Migreringskod**. Annars ligger fältet under rubriken *Har ni redan en annan e-fakturaleverantör?*. Det visas bara i **Produktion**.
2. Be den gamla leverantören om en migreringskod och skriv den i fältet.
3. Klicka **Ta emot e-faktura** igen.

Medan flytten pågår visar sektionen att den är under väg.

**Kostnad.** B2Brouter räknar mottagna fakturor som transaktioner, precis som skickade. Kontrollera att er plan hos B2Brouter räcker för både sändning och mottagning — gawd visar inga priser.

**Hämtningsintervall (minuter)** (5–1440) anger hur ofta ett bakgrundsjobb hämtar nya e-fakturor.

- **Spara intervall** sparar det.
- **Hämta nu** kör en hämtning direkt och visar resultatet, t.ex. "2 inlästa, 0 dubbletter, 0 kunde inte läsas". Är en hämtning redan igång får du beskedet att försöka igen om en stund.
- **Senaste hämtning** och **Senaste fel** visar hur det gick sist.
- Misslyckas hämtningen visas aviseringen **E-fakturor kunde inte hämtas** (röd, för administratörer) tills nästa hämtning lyckas.

**Mottagningslogg** listar varje mottagen e-faktura med **Mottagen**, **Avsändare**, **Fakturanr**, **Belopp** och **Utfall**. Loggen visar de 50 senaste. Utfallet är:

- **Inläst** — posten finns i Fakturainkorgen, med dess FI-nummer som länk.
- **Dubblett** — samma avsändare och fakturanummer fanns redan.
- **Kunde inte läsas** — dokumentet gick inte att tolka. Det ligger kvar hos B2Brouter — öppna det där.
- **Hanterad** — se nedan.

En rad som inte kunde läsas har knappen **Markera som hanterad**:

- Dokumentet kvitteras hos B2Brouter, raden får utfallet **Hanterad**, och fakturan registreras för hand, till exempel genom att ladda upp leverantörens PDF i Fakturainkorgen.
- Tills dess visas aviseringen **E-fakturor kunde inte hämtas** med antalet.
- De schemalagda hämtningarna hoppar över dokument som redan inte kunde läsas. **Hämta nu** försöker igen med dem.
- **Markera som hanterad** finns bara för rader i den valda miljön, eftersom dokumentet kvitteras med den sparade nyckeln.

Rader från **Sandbox** märks **Testläge (sandlåda)**.

> **Exempel:** En plåtleverantör skickar en faktura via Peppol som gawd inte kan tolka. Raden i **Mottagningslogg** får utfallet **Kunde inte läsas**, och aviseringen **E-fakturor kunde inte hämtas** visas. Ni ber leverantören om fakturan som PDF, laddar upp den i Fakturainkorgen och klickar **Markera som hanterad** på raden.

**Räkenskapsinformation.** Den mottagna XML-filen sparas oförändrad som räkenskapsinformation (sju år), även om fakturan i Fakturainkorgen senare avvisas och raderas. Originalfilen kan inte ändras eller tas bort. Det enda som ändras på en loggrad är utfallet.

## Fakturaskanning

**System → Fakturaskanning** (bara administratörer) styr hur inkomna leverantörsfakturor tolkas i [Fakturainkorgen](/hjalp/inkop#fakturainkorg). Sidan har fyra delar och en gemensam knapp **Spara**. Fälten sparas inte förrän du klickar på den.

### AI-tolkning

Reglerna läser PDF:ens textlager helt lokalt och används alltid. **AI-tolkning** är ett tillägg för:

- fakturor som reglerna inte klarar
- foton och inskannade PDF utan textlager (gawd har ingen lokal teckenigenkänning)
- stycklistor på ritningar som reglerna inte kan läsa, se [Läs in från ritning](/hjalp/artiklar#las-in-fran-ritning).

Utan API-nyckel lämnar ingen fil gawd.

Fälten:

- **Läge för fakturor**:
  - **Av** — ingen AI.
  - **Automatiskt när reglerna inte räcker** — AI körs på inkomna fakturor där reglerna inte hittar leverantör, fakturanummer, datum och belopp med säkerhet, eller som saknar textlager. För e-post bara när avsändaren är känd och verifierad, se nedan.
  - **Bara med knappen** — AI körs bara när någon trycker **Tolka med AI** på en faktura.
- **Läge för ordererkännanden**: samma val för leverantörernas ordererkännanden (Inköp → Ordererkännanden, se [Ordererkännanden](/hjalp/inkop#ordererkannanden)). **Automatiskt när reglerna inte räcker** tolkar ett ordererkännande som är ett foto eller en inskannad PDF, eller där reglerna inte hittade inköpsordern eller leveransdatumet. Samma API-nyckel och modell som för fakturorna, och samma tak per dag.
- **Läge för stycklistor på ritningar**: **Av** (förvalt) eller **Bara med knappen**. Med **Bara med knappen** visas **Tolka med AI** i dialogen **Läs in struktur från ritning** på artikelkortet. En ritning tolkas aldrig av AI automatiskt.
- **API-nyckel**: företagets egen nyckel hos Anthropic. Nyckeln visas aldrig igen: ett tomt fält behåller den sparade (fältet visar **Nyckel sparad**). **Ta bort nyckel** frågar först och raderar den; osparade ändringar i övriga fält rörs inte.
- **Modell**: vilken modell som tolkar, se [Välja modell](#valja-modell).
- **Testa anslutning** gör ett litet anrop med nyckeln i fältet (är det tomt testas den sparade) och vald modell. Fungerar det visas vilken modell som svarade, till exempel *Anslutningen fungerar — modell: Claude Opus 5.6.* Inget sparas av testet.

#### Välja modell

Anthropic släpper nya modeller flera gånger om året. Under **Modell** väljer du om gawd ska följa med eller stanna på en viss version:

- **Följ med till nya modeller**: **Senaste Opus (noggrannast)**, **Senaste Sonnet** eller **Senaste Haiku (snabbast, billigast)**. gawd frågar Anthropic vilken modell som är nyast och byter själv när det kommer en ny. Du behöver inte uppdatera gawd. En ny modell kan tolka lite annorlunda och ha ett annat pris.
- **Lås till en version**: **Claude Opus 5.6**, **Claude Opus 5.5**, **Claude Sonnet 5.6**, **Claude Sonnet 5.5** eller **Claude Haiku 5.5**. Den används tills du väljer något annat.

Det val som redan är sparat gäller tills någon ändrar det. Förvalet är **Claude Opus 5.5**.

Det händer att en helt ny modell inte tar emot anropet. Då använder gawd den senaste modellen i samma sort som gawd är testat med, och provar den nya igen senare. Går det inte att ta reda på vilken modell som är nyast används också den. En låst version byts aldrig ut av gawd.

Vilken modell som tolkade står vid fakturan och ordererkännandet, till exempel *Tolkad av AI (Claude Opus 5.6)*, och i dialogen **Läs in struktur från ritning**. Anthropic kan själva ha bytt till en annan av sina modeller om den valda avböjde filen. Då står den som svarade.

> **Exempel:** Företaget har valt **Senaste Opus**. En ny Opus kommer på måndagen. På tisdagen tolkas en faktura, och på den står den nya modellens namn. Ingen har behövt göra något.

> **Anthropic sparar det som skickas till Claude Opus 5.6 i 30 dagar.** Modellen går inte att använda utan det, och det gäller därför även **Senaste Opus**. Ett vanligt konto hos Anthropic är redan inställt så. Har företaget avtalat med Anthropic att inget får sparas nekas Claude Opus 5.6, och med **Senaste Opus** används då Claude Opus 5.5. Tänk på det innan du slår på läget för ritningar, som ofta är kundens.

**Automatisk AI på e-post.** En faktura från e-postlådan tolkas automatiskt bara när båda villkoren gäller:

- Avsändaren är känd: avsändaradressens domän är en aktiv leverantörs eller dess kontakters (för publika e-posttjänster som Gmail krävs den exakta adressen), eller adressen är exakt en användares.
- Den mottagande e-postservern har verifierat avsändarens domän: DKIM eller DMARC godkänd i brevets översta Authentication-Results-rubrik.

Ett brev utan sådan verifiering, eller med en avsändare som bara utger sig för att vara leverantören, tolkas inte automatiskt. Fakturan väntar då på **Tolka med AI**.

> **Exempel:** Leverantören Exempel Stålhandel AB har e-postadressen order@stalhandel.example.com på leverantörskortet. En faktura från faktura@stalhandel.example.com med godkänd DKIM tolkas automatiskt när reglerna inte räcker. Kommer en faktura i leverantörens namn från en Gmail-adress som inte finns hos leverantören, väntar den på **Tolka med AI**.

**Dagens tak.** Högst 100 automatiska AI-tolkningar görs per dag, fakturor och ordererkännanden tillsammans.

- När taket är nått väntar nya fakturor på knappen, och fakturan visar *Dagens tak för automatisk AI-tolkning är nått — tryck Tolka med AI*.
- Knappen **Tolka med AI** räknas inte mot taket.

**Vad som skickas.** Till AI-tjänsten skickas **fakturafilen och företagets namn och organisationsnummer** — inget annat.

- För en stycklista skickas bara ritningsfilen, och bara när någon trycker på **Tolka med AI**. Ritningar är ofta kundens. Kontrollera att de får lämnas ut innan du slår på läget.
- Leverantörsregistret, artikelregistret och inköpsordrarna skickas aldrig. Leverantören och inköpsordern matchas i gawd på svaret.
- Inget skickas utan företagets egen API-nyckel, och inget skickas i läget **Av**.
- AI:ns svar är bara ett förslag som en människa granskar innan något skapas.

### Inköpsorder

**Matcha mot inköpsorder** (förval på) låter tolkningen föreslå vilken inlevererad inköpsorder fakturan hör till, och koppla fakturans rader till orderraderna.

Av ger inga inköpsordersförslag, och raderna från AI blir fria rader utan koppling till artiklar.

> **Exempel:** Fakturan från plåtleverantören gäller IO-1024, som är inlevererad. Med **Matcha mot inköpsorder** på föreslår tolkningen IO-1024, och fakturans rader kopplas till orderns rader och artiklar.

### E-postlåda för fakturor

gawd kan läsa en IMAP-låda och lägga bifogade fakturor i Fakturainkorgen. Använd gärna en egen låda för fakturor.

- **Aktiverad** slår på läsningen.
- **Server**, **Port** och **Anslutning**:
  - **SSL/TLS (port 993)** (förvalet) krypterar anslutningen från början — det är det som många e-postleverantörer kallar SSL.
  - Med **STARTTLS (port 143)** måste servern slå på krypteringen. En server som inte gör det får aldrig lösenordet i klartext, och anslutningen misslyckas.
  - Byter du **Anslutning** följer **Port** med när den står på 993 eller 143.
  - Hos ett webbhotell är servernamnet ofta leverantörens eget och inte er egen domän. Certifikatet är utfärdat för leverantörens namn, och med fel namn svarar **Testa anslutning** att serverns certifikat inte gäller för namnet.
- **Användare** och **Lösenord**: lösenordet visas aldrig igen. Ett tomt fält behåller det sparade (**Lösenord sparat**), och **Ta bort lösenord** raderar det. Byter du **Server** eller **Användare** måste lösenordet skrivas in igen, både för **Spara** och **Testa anslutning** — det sparade lösenordet skickas aldrig till en annan server eller användare.
- **Mapp** är mappen som läses (förval `INBOX`), och **Mapp för inlästa** är dit lästa brev flyttas (förval `Nav/Inlästa`; skapas vid första körningen om den saknas). De två får inte vara samma mapp.
- **Intervall (minuter)** anger hur ofta lådan läses (1–60, förval 5).
  - Högst 50 brev läses per körning, och en körning slutar ta nya brev efter 8 minuter. Resten läses vid nästa körning.
  - Högst 10 bilagor per brev läses in. Övriga nämns under **Detalj** i **Senast lästa brev**.
- **Testa anslutning** loggar in med fälten på sidan och visar hur många olästa brev mappen har, och om mappen för inlästa finns eller skapas. Inget sparas.

Under fälten visas **Senaste körning** och, om den misslyckades, orsaken. Aviseringen **E-postlådan för fakturor kunde inte läsas** på [Aviseringar](/hjalp/aviseringar) pekar hit. gawd försöker igen vid nästa körning.

> **Exempel:** Fakturorna kommer till fakturor@foretag.se hos ert webbhotell. Med **Server** mail.foretag.se svarar **Testa anslutning** att serverns certifikat inte gäller för namnet. Med webbhotellets eget servernamn går testet igenom. gawd läser sedan lådan var femte minut och flyttar varje läst brev till `Nav/Inlästa`.

### Senast lästa brev

Listan **Senast lästa brev (fakturor)** visar de senaste breven som lästes: **Körd**, **Avsändare**, **Ämne**, **Resultat** och **Detalj** med länk till fakturorna som skapades. **Uppdatera** hämtar listan igen.

Resultatet är:

- **Inläst**
- **Ingen bilaga**
- **Fanns redan** — samma fil fanns i inkorgen
- **För stor**
- **Filtypen stöds inte** — t.ex. XML
- **Fel**.

### E-postlåda för ordererkännanden

Leverantörernas ordererkännanden kan komma till en egen IMAP-låda, till exempel `order@…`. gawd läser den på samma sätt som fakturalådan och lägger breven i [Ordererkännanden](/hjalp/inkop#ordererkannanden). Använd en annan adress än fakturalådan — då hamnar fakturor och ordererkännanden aldrig i fel inkorg.

Fälten är desamma som för fakturalådan: **Aktiverad**, **Server**, **Anslutning**, **Port**, **Användare**, **Lösenord**, **Mapp**, **Mapp för inlästa** och **Intervall (minuter)**. Samma regler gäller för lösenordet och mapparna, samma gränser per körning, och lådan har en egen **Testa anslutning**.

- Breven listas i **Senast lästa brev (ordererkännanden)**. Där betyder **Fanns redan** att samma fil redan fanns bland ordererkännandena, och länken **Öppna ordererkännande** går till posten.
- Varje bifogad PDF (eller foto, när brevet saknar PDF) blir ett eget **OE**-nummer som tolkas direkt.
- Med **Läge för ordererkännanden** **Automatiskt när reglerna inte räcker** tolkas det med AI på samma villkor som fakturorna från e-post: bara när avsändaren är känd och verifierad.
- Misslyckas en körning visas orsaken under fälten, och aviseringen **E-postlådan för ordererkännanden kunde inte läsas** pekar hit.

> **Exempel:** Leverantörerna skickar sina ordererkännanden till order@foretag.se, och den lådan läses som e-postlåda för ordererkännanden. Ett brev med en PDF blir ett eget OE-nummer i Ordererkännanden. Fakturorna går till fakturor@foretag.se och hamnar aldrig där.

## Företagsregistret

Under **System → Företagsregistret** kopplar du gawd till SCB:s allmänna företagsregister. Då kan du söka upp ett företag på namn eller organisationsnummer när du lägger upp en kund eller leverantör, och kontrollera att uppgifterna på korten stämmer. Tjänsten är gratis och frivillig.

### Skaffa och lägga in nyckeln

1. Gå till [registreraafr.scb.se](https://registreraafr.scb.se/) och ansök med BankID. SCB skickar nyckeln med e-post, vanligtvis samma dag. Nyckeln är personlig för den som ansöker och får enligt SCB inte delas med någon annan. Läs SCB:s villkor innan flera personer på företaget använder den.
2. Klistra in den i **API-nyckel (SCB)** och välj **Spara**. Nyckeln visas aldrig igen.
3. Sök på ert eget organisationsnummer under **Prova**.

**Ta bort nyckel** stänger av sökningen.

### Söka

Skriv ett namn eller ett organisationsnummer och välj **Sök**.

- **Organisationsnummer** kan skrivas med eller utan bindestreck, och ett svenskt VAT-nummer går också bra. gawd räknar först ut om kontrollsiffran stämmer. Gör den inte det är numret felskrivet, och ingen fråga skickas till SCB.
- **Namn** söks från början av namnet, så "Exempel" hittar *Exempelbolaget AB* men "bolaget" gör det inte. Det spelar ingen roll om du skriver AB eller Aktiebolag. Högst 50 träffar per skrivsätt visas, med de verksamma företagen först.

För företaget visas namn, organisationsnummer, postadress, om det är momsregistrerat och om det är registrerat för F-skatt. En gul ruta visas om det till exempel är i konkurs eller likvidation, är avregistrerat eller inte är verksamt.

- **Versaler:** text som registret har helt i versaler skrivs om, så EXEMPELSVETS AKTIEBOLAG blir *Exempelsvets Aktiebolag*. En förkortning som ser ut som ett ord kan bli fel, till exempel ABC som blir *Abc*. Rätta den i formuläret innan du sparar.
- **VAT-numret** räknas ut ur organisationsnumret. Ett företag i en momsgrupp använder gruppens nummer i stället, så kontrollera det mot företagets faktura.
- **Uppgifterna är SCB:s.** De flesta uppdateras en gång i veckan, så en helt ny konkurs eller adress kan saknas.
- **Bara det du söker på** skickas till SCB. En enskild firmas organisationsnummer är ägarens personnummer.
- Registret innehåller svenska företag, föreningar och myndigheter, inte utländska.

| Meddelande | Vad du gör |
|---|---|
| **SCB godkände inte API-nyckeln.** | Kontrollera att hela nyckeln kom med, eller lägg in en ny. |
| **SCB:s företagsregister svarar inte just nu.** | Försök igen om en stund. Registret uppdateras vid fyratiden på natten och kan då vara stängt en halvtimme. |
| **SCB:s företagsregister tar inte emot fler sökningar just nu.** | Vänta en stund och sök igen. |

> **Exempel:** En ny kund ringer och uppger organisationsnummer 559999-0017. gawd svarar att kontrollsiffran inte stämmer. Kunden läser upp numret igen, det var 559999-0016, och nu visas *Exempelsvets Aktiebolag* med adress. **Fyll i uppgifterna** lägger in allt i formuläret.

## Bank

Under **System → Bank** väljer du företagets bank och fyller i uppgifterna banken kräver i betalfilerna. gawd:

- gör betalfiler (pain.001) för leverantörsbetalningar — inrikes, SEPA och internationella (se [Utlandsbetalningar](/hjalp/inkop#utlandsbetalningar))
- läser bankens avier (camt.054) för inbetalningar och bekräftade utbetalningar, även i utländsk valuta.

Filerna laddas upp och ner i internetbankens filöverföring. Ett avtal om filöverföring med banken krävs.

**Bank** — Handelsbanken, SEB, Swedbank eller Nordea. Varje bank har sin variant av ISO 20022, och gawd anpassar filen efter den.

**Avtals-ID / kund-ID** — fältets namn följer banken:

| Bank | Fältet heter |
|---|---|
| Swedbank | *Avtals-ID för betalfil (t.ex. 123456789123B001)* |
| Handelsbanken | *Organisationsnummer eller Handelsbankens kundnummer* — lämnas fältet tomt används organisationsnumret |
| SEB | *Avtals-ID / kund-ID hos SEB* |
| Nordea | *Signer-ID (högst 13 siffror, i Nordea Business NB och siffror)* och *CCM-avtals-ID (8–18 siffror, i Nordea Business NB och siffror)* |

- Nordea kräver båda fälten: avtals-ID:t står som avsändarens id i varje betalning. I Nordea Business börjar båda med NB (t.ex. NB4321 och NB123456), och Signer-ID är samma nummer som sändar-ID.
- Mellanslag och bindestreck tas bort och små bokstäver blir stora när du sparar.
- Ett avtals-ID med fel form sparas inte (*CCM-avtals-ID (…) har fel format*).

**Debiteringskonto** — kontot inrikes betalningar dras från, ur **Företagsinformation**:

| Bank | Inrikes betalningar dras från |
|---|---|
| Swedbank | bara företagets **bankgiro** |
| Handelsbanken | IBAN |
| Nordea | IBAN eller plusgiro |
| SEB | IBAN eller bankgiro |

Debitering från IBAN utan bankgiro är inte dokumenterad av Swedbank för inrikes betalningar, så den vägen finns inte.

**Utlandsbetalningar** — betalningar utomlands (SEPA och internationella):

- De dras från företagets **IBAN** hos alla fyra banker, aldrig från bankgiro eller plusgiro, och IBAN:et ska vara ett svenskt konto (SE…).
- Ett Swedbank-företag som betalar inrikes från bankgiro behöver alltså också ett IBAN i Företagsinformation för att kunna betala utomlands.
- Nordea kräver dessutom företagets **ort** i Företagsinformation för utlandsbetalningar (från 14 november 2026), *Nordea kräver ort i Företagsinformation för utlandsbetalningar*.
- Hjälptexten under **Debiteringskonto** säger vilket konto utlandsbetalningarna dras från. Saknas det visas en varning överst, t.ex. *Utlandsbetalningar: Swedbank kräver IBAN i Företagsinformation för utlandsbetalningar. Betalningar utomlands kan inte exporteras förrän uppgiften är ifylld; inrikes betalningar påverkas inte.*
- Varningen står utanför listan *Saknas för att kunna skapa betalfiler*: ett företag som aldrig betalar utomlands är klart utan den.

> **Exempel:** Företaget har Swedbank och betalar svenska leverantörer från bankgirot. Nu ska en faktura i euro betalas till en leverantör i Tyskland, och överst på sidan står varningen att Swedbank kräver IBAN för utlandsbetalningar. När företagets svenska IBAN är ifyllt i Företagsinformation går betalningen att exportera. De inrikes betalningarna dras fortfarande från bankgirot.

Listan *Saknas för att kunna skapa betalfiler* visar vad som fattas. Där står även ett debiteringskonto i Företagsinformation som är ogiltigt (fel kontrollsiffra, eller IBAN som inte är svenskt), och t.ex. **Ort saknas i Företagsinformation** (Swedbank kräver ort från november 2026).

**Prova den första filen.** Alla fyra bankprofilerna är jämförda med bankernas egna specifikationer (MIG):

- SEB-profilen har jämförts med SEB:s MIG och stämmer, och visar därför ingen varning längre.
- Nordea-profilen följer Corporate Access, som filhanteringen i Nordea Business bygger på, och har provats i Nordeas testverktyg.

Prova ändå den första betalfilen i bankens testverktyg innan den skarpa betalningen:

- Swedbank Validex
- SEB Test Bench
- Nordeas testverktyg för Corporate Access (registreringen finns på Nordeas sida om Corporate Access; välj valideringen *Nordea Corporate Access V3 » Sweden*).

Gör om det för den första utlandsbetalningen, eftersom SEPA- och internationella betalningar har egna regler hos varje bank.

**Kända begränsningar hos Swedbank.** Betalningar till andra konton än bankgiro (bankkonto, plusgiro, IBAN) som saknar OCR- eller meddelandereferens får en nyckel som gawd räknar ut ur innehållet (en kontrollsumma) i stället för bankens referens, och förhandsgranskningen av avin visar en varning för raden.

## Nummerserier

**System → Nummerserier** styr numreringen av offerter, ordrar, förfrågningar, fakturor och artiklar:

| Serie | Prefix (standard) |
|---|---|
| Inköpsorder | IO- |
| Offert | OF- (från 1001) |
| Kundorder | KO- |
| Tillverkningsorder | TO- |
| Förfrågan | FO- |
| Faktura | FA- |
| Följesedel | FS- |
| Försändelse | FR- |
| Leverantörsfaktura | LF- |
| Betalning | BET- |
| Utbetalning | UTB- |
| Inventering | INV- |
| Anläggning | AN- |
| Betalfil | BO- |
| Mätinstrument | MI- |
| Kundnummer | (inget prefix) |
| Leverantörsnummer | (inget prefix) |
| Artikelnummer | (inget prefix, från 1001) |

Per serie kan du ändra prefix, **nästa nummer** och antal siffror (nollutfyllnad).

- Nästa nummer delas ut när posten skapas — utom fakturanumret, som delas ut när fakturan **utfärdas** (se [Fakturor](/hjalp/forsaljning#fakturor)), inte när den skapas som utkast.
- Serien **Offert** numrerar nya offerter. När en offert bekräftas får den nästa nummer ur **Kundorder**, och offertnumret följer med som referens (se [Offerter](/hjalp/forsaljning#offerter)).

> **Exempel:** Serien **Kundorder** har prefixet KO-, nästa nummer 5012 och 0 siffror, så nästa kundorder blir KO-5012. Med 6 siffror blir samma nummer KO-005012.

### Dokumentserierna

En ändring av en dokumentserie (alla utom kund-, leverantörs- och artikelnummer och mätinstrumentens nummer) sparas inte när nästa nummer inte skulle gå att använda:

- när prefix och nummer tillsammans blir **längre än 20 tecken**
- när nästa nummer **redan finns** på ett dokument, till exempel om du flyttar tillbaka nästa nummer.

Välj då ett kortare prefix, färre siffror eller ett nummer efter de som redan används.

Skulle ett nummer ändå visa sig vara upptaget när ett dokument skapas (efter en import eller återställning) sparas dokumentet inte, och felet säger att nästa nummer ska ändras här.

> **Exempel:** Den senaste kundordern är KO-5011. Försöker du sätta nästa nummer till 5000 sparas ändringen inte, eftersom KO-5000 redan finns på en order. Sätt i stället 5012 eller högre.

### Artikelserier

**Artikelnummer** är standardserien för nya artiklar som saknar artikelnummer (se [Artikelnummer ur en nummerserie](/hjalp/artiklar#artikelnummer-ur-en-nummerserie)).

- Till skillnad från orderserierna hoppar artikelserierna över nummer som redan finns. Du kan alltså låta serien börja mitt bland importerade artikelnummer.
- Raden visar därför nästa **lediga** nummer.
- Är 10 000 nummer i rad upptagna står det **Serien är full** — flytta fram nästa nummer med **Redigera**.

> **Exempel:** Ni har importerat artiklarna 1001–1050 och 1100. Serien står på 1001, men raden visar 1051 som nästa lediga nummer. När 1051–1099 har använts hoppar serien över 1100 och fortsätter på 1101.

Under **Egna artikelserier** skapar du fler artikelserier:

1. Klicka **+ Ny artikelserie**.
2. Fyll i **Namn** (unikt, det som visas i Ny artikel och på varugruppen), **Prefix**, **Nästa nummer** och **Antal siffror**.
3. Klicka **Skapa artikelserie**.
4. Koppla serien till en eller flera [varugrupper](/hjalp/artiklar#varugrupper) med gruppens fält **Nummerserie**. Serien kan också väljas direkt i Ny artikel.

- **Redigera** ändrar även namnet.
- **Ta bort** tar bort serien. Varugrupper som använde den får standardserien, och artiklarna behåller sina nummer.
- Standardserien och orderserierna kan inte tas bort eller byta namn.

> **Exempel:** Reservdelarna ska ha egna nummer. Ni skapar serien *Reservdelar* med prefixet R-, nästa nummer 1 och 4 siffror, och väljer den i varugruppen Reservdelar. Nästa nya artikel i den gruppen får R-0001, och nästa R-0002.

### Kund- och leverantörsnummer

- Serien **Kundnummer** (startar på 1001, utan prefix) används av kundregistret. En ny kund utan manuellt ifyllt kundnummer får nästa nummer härifrån.
- Serien **Leverantörsnummer** (startar på 5001, utan prefix) fungerar likadant för leverantörsregistret. En ny leverantör utan manuellt ifyllt leverantörsnummer får nästa nummer härifrån.

Manuellt satta nummer stäms inte av mot respektive serie. Sätter du t.ex. 1050 eller 5050 för hand kan serien så småningom hinna ikapp numret:

- Serien stegar då automatiskt vidare till nästa lediga nummer i stället för att krocka, förbi upp till fem tagna nummer i rad.
- Är sex eller fler tagna i en obruten följd behöver du justera seriens **nästa nummer** för hand här.

> **Exempel:** Någon har satt kundnumret 1050 för hand på Storkök Norr. När serien når 1050 får nästa nya kund 1051 i stället. Är 1050–1055 satta för hand, sex nummer i rad, måste du flytta fram **nästa nummer** själv.

### Mätinstrumentens nummer

Serien **Mätinstrument** (MI-) används när ett [mätinstrument](/hjalp/kvalitet#nytt-matinstrument) läggs upp utan eget nummer. Finns numret redan, för att någon har skrivit in det för hand, tar serien nästa lediga.

> **Exempel:** Ni har märkt ett instrument MI-3 själva innan serien kommit dit. De nya instrumenten blir MI-1, MI-2 och sedan MI-4.

## Exempeldata

Exempeldata är ett påhittat företag att prova systemet med: en tillverkare av rostfri storköksinredning. Den skapas på servern, inte i webbläsaren, med kommandot

```bash
sudo gawd exempeldata
```

(på en Mac `gawd exempeldata`, utan sudo). Är gawd installerat för hand kör du samma sak i katalogen med `docker-compose.yml`:

```bash
docker compose exec api node apps/api/dist/exempeldata.js
```

Kommandot lägger in

- fem resurser (Laserskärning, Kantpressning, Svetsning, Slipning, Montering) i produktionsgrupperna Plåtverkstad och Montering,
- tre anställda, och åtta mätinstrument i olika lägen: kalibrerade, förfallna, underkända och spärrade,
- tre leverantörer med leverantörskatalog och ett staffelpris, och fyra kunder — en med leveransadress och en med kontaktperson,
- råvaror och köpkomponenter med lagersaldo i lagerplatserna Råvarulager och Komponentlager,
- halvfabrikaten Bänkskiva, Underrede och Hyllplan och fantomartikeln Benpaket med struktur och operationer, och tre arbetsbord med försäljningspris.

Alla artiklar har standardpris, så kalkylen och marginalen ger rimliga siffror direkt.

Inga ordrar skapas. För att prova flödena kan du:

- lägga en kundorder på ett arbetsbord
- skapa en tillverkningsorder
- öppna Tillverkningsförslag och Inköpsförslag.

Exempeldata kan bara skapas på en tom installation:

- Så fort det finns artiklar, kunder, leverantörer, resurser, anställda eller mätinstrument vägrar kommandot och säger vilket register som inte är tomt. Ingenting ändras då.
- Betalningsvillkor, varugrupper och enheter som redan finns med samma kod eller samma namn återanvänds, liksom produktionsgrupper med samma kod och lagerplatser med samma namn.

**Börja på riktigt.** Exempeldatan kan inte tas bort post för post. När du har provat färdigt:

1. Kör `sudo gawd börja-om`. Det tömmer hela databasen och startar gawd som en ny installation. Kommandot tar en säkerhetskopia först och kräver att du skriver RADERA.
2. Skapa den första användaren igen med engångskoden (`sudo gawd kod`).

Se [Kommandot gawd](/hjalp/drift-utveckling#kommandot-gawd).

> **Exempel:** Anna kör `sudo gawd exempeldata` på den nya servern, lägger en kundorder på ett av arbetsborden och följer den genom Tillverkningsförslag och Inköpsförslag. När hon har provat färdigt kör hon `sudo gawd börja-om`, skriver RADERA och lägger sedan upp det riktiga företaget från början.

## Integrationer

**System → Integrationer** hanterar **API-klienter** för externa system, t.ex. en produktkonfigurator som skapar offerter programmatiskt. Klienten autentiserar med OAuth2 client credentials mot API:t.

1. Skapa en klient. gawd genererar ett klient-ID och en **hemlighet som bara visas en gång**.
2. Kopiera hemligheten direkt. Stänger du rutan innan du valt **Klar** frågar gawd "Secreten visas inte igen. Har du sparat den?".

**Återkalla** på en klient frågar först och kan inte ångras — klienten slutar fungera direkt.

Program som ska ligga *inne i* gawd — med egna sidor, flikar på korten och händelser — installeras i stället som [tillägg](/hjalp/tillagg).

### Rättigheter och kund

Varje klient får bara göra det du ger den rätt till. Välj rättigheter med kryssrutorna när du skapar klienten (**+ Ny klient**) eller med **Ändra** i listan:

| Rättighet | Ger klienten |
|---|---|
| **Läsa konfiguratorn** | Läsa publicerade mallar och räkna fram pris på ett val |
| **Läsa priser** | Fråga vad en artikel kostar för en kund (`GET /price-quote`), och räkna fram en konfiguration med kundens pris (`customerId` i `…/evaluate`) — utan den rättigheten räknar konfiguratorn bara mallens eget pris |
| **Skapa offert** | Lägga offerter (`POST /quotes`) — en offert utan `confirm` får ett offertnummer (OF-…) och ordern ett KO-nummer först när den bekräftas; med `confirm: true` får den KO-nummer direkt |
| **Bekräfta order** | Lägga bekräftade order (`confirm: true`) och bekräfta en offert (`POST /sales-orders/{id}/confirm`) |
| **Läsa struktur** | Läsa en artikels struktur (`GET /articles/{id}/bom`) |

Tre **förval** fyller i rättigheterna:

- **Hemsida** — Läsa konfiguratorn och Skapa offert. Välj också en **kund**, t.ex. en kund "Webbförfrågningar", så hamnar hemsidans offerter där.
- **Återförsäljare** — Läsa konfiguratorn, Läsa priser, Skapa offert och Bekräfta order. Välj återförsäljarens egen kund.
- **Intern** — alla rättigheter och ingen kund, för ett eget system.

En klient som är knuten till en **kund**:

- får bara skapa offert, fråga pris (även i konfiguratorn) och bekräfta order för den kunden — allt annat nekas
- får **aldrig sätta priset själv**. gawd räknar à-pris och rabatt för varje rad ur kundens priskedja (kundpris, prislista, rabatt och, för konfigurerade rader, konfiguratorns pris), och en rad med `unitPrice` eller `discountPercent` avvisas.

Utan kund får klienten agera för alla kunder, och en intern klient utan kund får skicka egna priser. **Hemsida** och **Återförsäljare** går inte att spara utan kund.

Ändringar gäller direkt, även för token klienten redan har hämtat.

> **Exempel:** Hemsidans konfigurator får en klient med förvalet **Hemsida** och kunden *Webbförfrågningar*. En besökare bygger ett diskbänksskåp, och offerten hamnar på Webbförfrågningar med priset ur gawds priskedja. Skickar hemsidan med ett eget `unitPrice` nekas anropet med `client-price-not-allowed`.

Klienter som skapades före 2026-10-15 har alla rättigheter och ingen kund och markeras **Full åtkomst** i listan — begränsa dem med **Ändra** till det de behöver.

### Konfigurator-API

Ett externt system (t.ex. en produktkonfigurator på webben) kan läsa artikelmallar och lägga offerter med konfigurerade rader. Alla anrop går mot `/api/v1` och kräver en token.

**Token.** Skapa en API-klient ovan och hämta en token med klient-ID och hemlighet. Skicka sedan `Authorization: Bearer <accessToken>` på varje anrop:

```
POST /api/v1/oauth/token
{ "clientId": "…", "clientSecret": "…" }
→ { "accessToken": "…", "tokenType": "Bearer", "expiresIn": 3600 }
```

**Vilka mallar syns.** Bara mallar där kryssrutan **Visa i API** är ikryssad på artikelns flik [Konfigurator](/hjalp/artiklar#konfigurator) — och bara på aktiva artiklar.

- En opublicerad eller inaktiv mall svarar 404 `configurator-template-not-found` på mallanropet och på `evaluate`, samma svar som för en mall som inte finns.
- En offertrad med `configuration` på en sådan mall svarar 409 `configurator-not-published` (*Mallen 63000 är inte publicerad för API:t*).
- Regeln gäller bara externa klienter. Inloggade användare i webben påverkas inte.

**1. Lista mallar** — `GET /api/v1/configurator/templates?search=&limit=&offset=` ger `{ rows, total }`, sorterat på artikelnummer:

```
{ "rows": [ { "articleId": "…", "articleNumber": "63000", "name": "Diskbänksskåp",
              "mode": "variants", "basePrice": 1000,
              "groups": [ { "code": "LOCK", "name": "Lås", "kind": "choice", "required": true } ] } ],
  "total": 1 }
```

**2. Hämta en mall** — `GET /api/v1/configurator/{artikel-id}` ger valgrupperna med det en kundvy behöver. Regler, strukturrader, operationer, kostnader och interna id:n lämnar aldrig systemet; vilka alternativ som är valbara och vilka gränser som gäller får du av `evaluate`.

```
{ "articleId": "…", "articleNumber": "63000", "name": "Diskbänksskåp", "mode": "variants", "basePrice": 1000,
  "groups": [
    { "code": "FARG", "name": "Färg", "kind": "choice", "required": false, "unit": null,
      "min": null, "max": null, "step": null, "default": "RD", "priceAdd": 0, "pricePerUnit": 0, "priceBaseValue": 0,
      "values": [ { "code": "RD", "name": "Röd", "priceAdd": 0 }, { "code": "BL", "name": "Blå", "priceAdd": 100 } ] },
    { "code": "BREDD", "name": "Bredd", "kind": "number", "required": true, "unit": "mm",
      "min": 500, "max": 2000, "step": null, "default": null, "priceAdd": 0, "pricePerUnit": 0.5, "priceBaseValue": 500, "values": [] } ] }
```

**3. Utvärdera ett val** — `POST /api/v1/configurator/{artikel-id}/evaluate` med `{ "selection": { "FARG": "BL", "BREDD": 1200 }, "customerId": "…", "quantity": 2 }`.

- `customerId` och `quantity` är valfria. Antal är 1 om det utelämnas.
- Med kund räknas kundens priser och rabatter. En okänd kund ger 404 `customer-not-found`.

Svaret säger om valet är giltigt och vad det kostar:

```
{ "valid": true, "key": "…",
  "groups": [ { "code": "FARG", "value": "BL", "defaulted": false, "availableValueCodes": ["RD","BL"], "errors": [] },
              { "code": "BREDD", "value": 1200, "min": 500, "max": 2000, "errors": [] } ],
  "errors": [],
  "price": { "base": 1000, "additions": [ { "groupCode": "FARG", "label": "Blå", "amount": 100 } ],
             "unitPrice": 1450, "discountPercent": 0, "source": "…" },
  "warnings": [] }
```

Ett ogiltigt val ger `valid: false` med meddelanden i `errors` och per grupp — samma meddelanden som dialogen **Konfigurera** visar.

`source` i `GET /price-quote` kan vara `calculated` (**Kalkylpris**): kunden har ett eget påslag och artikeln saknar kundpris och prislistepris, se [Kalkylpris och kundens påslag](/hjalp/forsaljning#kalkylpris-och-kundens-paslag). Priset kommer då utan rabatt. Underlaget (kalkylen och procentsatserna) visas bara för inloggade användare, inte för API-klienter.

**Förval, tomma val och `null`.** I `selection` gäller:

- En **saknad nyckel** betyder att gruppens förval används. Finns inget förval är gruppen tom.
- `null` betyder att gruppen medvetet lämnas **tom** — förvalet används inte. Det är samma sak som att välja **— Välj —** i dialogen **Konfigurera**.
  - För en obligatorisk grupp ger det felet att gruppen måste fyllas i.
  - För en ja/nej-grupp betyder `null` Nej.
- En gruppkod som mallen inte har ger `configurator-invalid-configuration` — utom när värdet är tomt (`null` eller `false`). Det ignoreras, eftersom en tom grupp ändå inte ingår i konfigurationen.

**4. Lägg en offert** — `POST /api/v1/quotes` är det vanliga offertanropet, men en rad kan ha `configuration` i stället för (eller utöver) ett eget à-pris:

```
POST /api/v1/quotes
{ "customerId": "…", "rows": [ { "articleId": "<mallens id>", "quantity": 2,
                                  "configuration": { "selection": { "FARG": "BL", "BREDD": 1200 } } } ] }
```

- Mall i läget **Variantartiklar**: systemet hämtar variantartikeln för valet eller skapar den, med mallens grundenhet och alternativa enheter (så `unitId` kan vara en av mallens enheter). Raden blir en vanlig rad på varianten, med variantens pris. Samma val igen återanvänder samma artikel. Samma variant får ligga på flera rader på en order.
- Mall i läget **Beställningsvara**: raden ligger kvar på mallen och sparar valen, etiketterna och prisuppdelningen. Samma mall kan ligga flera gånger med olika val.
- Pris och rabatt kommer ur utvärderingen (kundens priser och staffel räknas in) om raden inte anger eget `unitPrice`.
- Ett val som lämnade en valfri grupp tom behåller den tom även om mallen senare får ett förval. Blir gruppen obligatorisk måste raden ändras med **Ändra konfiguration**.

Offertens huvud kan även bära kundens egna referenser, alla valfria:

- `customerInquiryNumber` — kundens förfrågan, skrivs ut som **Er förfrågan** på offerten och orderbekräftelsen
- `customerOrderNumber` — kundens ordernummer, **Ert ordernummer**
- `customerReference` — **Er referens**.

**Svaret** (201) är `{ "order": …, "rows": [ … ] }`.

- `order` har `id`, `orderNumber`, `quoteNumber`, `documentKind` (`quote`/`order`), `status`, `customerId`, `customerOrderNumber`, `customerInquiryNumber`, `customerReference`, `deliveryAddressId`, `expectedDeliveryDate`, `quoteValidUntil`, `note`, `currency`, `exchangeRate`, `revision`, `costCenterId`, `projectId` och `createdAt` — samma `order` som `POST /api/v1/sales-orders/{id}/confirm` svarar med.
- Varje rad har `id`, `articleId` (varianten för en rad i läget **Variantartiklar**), `quantityOrdered`, `unitId`, `unitFactor`, `unitPrice`, `discountPercent`, `calculatedPrice` (priset är ett **Kalkylpris**), `expectedDeliveryDate`, `configuration` (valen och prisuppdelningen för en beställningsvara, annars `null`) och `setupForRowId` (raden är ställkostnaden för raden den pekar på).
- Antal och à-pris är i artikelns grundenhet.
- Interna uppgifter — kostnader och kalkyl, orderns påslag, frakt- och transportörspriser, hur priset räknades fram — lämnar aldrig systemet. En inloggad användare som anropar samma adress får hela orderkortets svar.

**Felkoder.**

| Kod | Status | Betyder |
|---|---|---|
| `validation-failed` | 400 | Anropet har fel form (fältfelen ligger i `issues`), eller `{artikel-id}` i adressen är inte ett uuid |
| `configurator-template-not-found` | 404 | Mallen finns inte, eller är inte publicerad/aktiv för en extern klient |
| `configurator-not-published` | 409 | Offertraden pekar på en opublicerad eller inaktiv mall |
| `configurator-invalid-configuration` | 400 | Valet är ogiltigt; meddelandena ligger i `details` |
| `configurator-variant-not-derivable` | 409 | Valet är giltigt men varianten kan inte byggas ur mallens struktur (*Kombinationen kan inte tillverkas — kontrollera mallens struktur i gawd*); rättas i gawd, se förhandsgranskningen under [Varianter](/hjalp/artiklar#varianter) |
| `configurator-variant-too-long` | 400 | Variantens artikelnummer eller benämning blir för lång |
| `configurator-not-variant-mode` / `configurator-not-to-order-mode` | 409 | Mallen bytte läge under anropet — hämta mallen igen |
| `article-is-template` | 409 | En rad utan `configuration` pekar på en mall i läget **Variantartiklar** (*63000 är en mall — välj en variant*) |
| `configuration-required` | 409 | En rad utan `configuration` pekar på en mall i läget **Beställningsvara** |
| `configuration-not-allowed` | 400 | En rad har `configuration` men artikeln är ingen mall |
| `price-not-found` | 400 | Raden saknar `unitPrice` och inget pris hittades (mallen saknar grundpris och kunden har inget eget pris) |
| `invalid-unit` | 400 | `unitId` är varken artikelns grundenhet eller en av dess alternativa enheter |
| `delivery-address-not-found` | 400 | `deliveryAddressId` hör inte till kunden |
| `configurator-variant-number-taken` / `configurator-variant-number-race` | 409 | Variantens artikelnummer är upptaget (nu eller av ett samtidigt anrop) — försök igen |
| `customer-not-found` | 404 | `customerId` finns inte |
| `client-scope-missing` | 403 | Klienten saknar rättigheten för anropet (se [Rättigheter och kund](#rattigheter-och-kund)) |
| `client-customer-mismatch` | 403 | Klienten är knuten till en annan kund än den i anropet |
| `client-price-not-allowed` | 403 | En klient knuten till en kund skickade `unitPrice` eller `discountPercent` — utelämna dem, gawd räknar priset |

**Prisets källa.** `price.source` i `evaluate` säger var grundpriset kommer ifrån:

- `customer_article` — kundpris på artikeln
- `customer_group` — kundpris på varugruppen
- `price_list` — kundens prislista
- `customer_discount` — kundens rabatt på grundpriset
- `article` — artikelns försäljningspris
- `null` — mallen saknar grundpris och inget kundpris finns. Då är `unitPrice` också `null`, och offertraden måste ange eget `unitPrice`.

> **Exempel:** Storkök Norr har ett eget kundpris på diskbänksskåpet 63000. `evaluate` med deras `customerId` svarar då med `source` `customer_article`. Utan `customerId` räknas mallens eget pris, och `source` blir `article`.

## Inställningar

**System → Inställningar** gäller hela företaget. Bara administratörer kan ändra dem. En kryssruta eller ett val sparas direkt, och ett fält sparas när du lämnar det. Inställningarna står nedan i grupper efter vad de påverkar, med ett exempel för var och en.

### Stämpelterminalen

**Tillåt flera samtidiga stämplingar** — av som standard. Styr om knappen **Stämpla in på arbete** visas i hemvyn när den anställde redan har en öppen stämpling. **Starta valda** i operationsväljaren stämplar alltid in på alla markerade operationer, oavsett inställningen (se [Stämpelterminalen](/hjalp/terminal)).

> **Exempel:** Lisa svetsar på TO-1042 och ska samtidigt köra kantpressen på TO-1045. Är inställningen av måste hon stämpla ut från svetsningen först. Är den på kan hon stämpla in på kantpressen direkt.

**Dela tid i ställ och produktion** — av som standard. Med den på:

- erbjuder stämpelterminalen **Starta ställ** och **Starta produktion** i stället för **Starta valda**, och **Ställ klart** på en ställstämpling (se [Ställ och produktion](/hjalp/terminal#stall-och-produktion))
- får **Rapportera tid** på tillverkningsordern och **Ny tidrapport** fältet **Typ** (se [Tidrapporter](/hjalp/tillverkning#tidrapporter))
- kan efterkalkylen och Kalkylutfall visa verklig ställtid och stycktid var för sig.

Tid som redan är registrerad ändras inte och räknas som Ej uppdelad.

> **Exempel:** Kantpressen tar 45 minuter att ställa om och sedan 2 minuter per bänkskiva. Johan trycker **Starta ställ**, och när verktyget sitter trycker han **Ställ klart** och fortsätter direkt på produktionen. I efterkalkylen syns då att ställtiden blev 55 minuter, fast beredningen säger 45.

**Kräv kod i stämpelterminalen** — av som standard. Med den på frågar terminalen efter den anställdes egen kod på 4 siffror efter anställningsnumret, innan stämpling, rapportering och meddelanden öppnas. Ingen kan då stämpla åt en kollega eller läsa någon annans meddelanden.

- Första gången väljer den anställde sin kod själv i terminalen.
- En glömd kod nollställs med **Nollställ terminalkoden** på personalkortet (se [Terminalkoden](/hjalp/lon#terminalkoden)).
- Efter 5 fel i rad spärras koden i 15 minuter.
- Skyddet gäller fullt ut när terminalen är inloggad med ett **verkstadskonto**: ett konto vars behörighetsgrupp bara har rättigheter under **Verkstad** (t.ex. **Stämpelterminal**) och ingen meny. Då vägrar gawd själv varje stämpling, rapportering, ATF-uttag och läsning av en anställds meddelanden utan rätt kod. Ett konto med en meny (t.ex. **Tillverkning**) frågar efter koden i terminalen, men kan fortfarande stämpla åt andra från till exempel **Pågående arbete**.
- Vilka som är närvarande, och de anställdas namn och nummer, visas som förut på terminalens startvy.
- En terminal som redan står öppen börjar fråga efter koden vid nästa anställningsnummer om den har ett verkstadskonto. Annars laddar du om sidan på terminalen.

Se också [Kod efter anställningsnumret](/hjalp/terminal#kod-efter-anstallningsnumret).

> **Exempel:** Terminalen vid svetsen är inloggad med kontot Verkstad, som bara har **Stämpelterminal**. Anna slår 14, sitt anställningsnummer, och väljer koden 2580 första gången. Nästa morgon slår hon 14 och 2580 och kommer till sin hemvy. Den som bara vet hennes nummer kommer inte längre än till kodsteget.

**Skriv ut arbetsorder och ritning vid instämpling** — **Manuellt** som standard. Väljer när terminalen skriver ut arbetsordern av sig själv efter **Starta valda**. Arbetsordern är samma utskrift som **Skriv ut TO**, med ritningarna som extra sidor.

- **Första operationen**: när någon stämplar in på ordern första gången.
- **Alla operationer**: första gången någon stämplar in på varje operation.
- **Manuellt**: bara med knappen **Skriv ut arbetsorder** i terminalen, som finns i alla lägena.

En terminal som redan står öppen läser inställningen när sidan laddas om. Se [Skriv ut arbetsorder](/hjalp/terminal#skriv-ut-arbetsorder), också om utskrift utan utskriftsdialog.

> **Exempel:** Med **Första operationen** stämplar Johan in på laserskärningen, den första operationen på TO-1042. Arbetsordern och ritningen kommer ut på skrivaren bredvid lasern. När Lisa senare stämplar in på svetsningen på samma order skrivs inget ut, men hon kan trycka **Skriv ut arbetsorder** om hon vill ha ett eget papper.

### Dokument

**Visa revisioner på dokument** — av som standard. Med den på skrivs artikelns aktiva revision, och ritningsnumret med aktiv ritningsrevision, ut på varje orderrad på offert, orderbekräftelse, inköpsorder och förfrågan. Revisionerna kommer från artikelkortets flik Revisioner (se [Artiklar](/hjalp/artiklar)).

> **Exempel:** Diskbänken 3004 har revision C och ritningen R-3004 i revision 2. Kundens orderbekräftelse visar då revision C och ritningen R-3004 i revision 2 på raden, så att kunden ser vilken utgåva ni tillverkar efter.

**Visa orderns revision på dokument** — på som standard. Orderns revision skrivs ut direkt efter ordernumret på offert, orderbekräftelse och inköpsorder.

> **Exempel:** Inköpsorder IO-1024 har ändrats en gång efter att den skickades. Den nya utskriften har rubriken **Inköpsorder IO-1024 / 2**, så leverantören ser att det är den andra versionen.

**Streckkod på inköpsorder** — på som standard. Inköpsorderns PDF har ordernumret som streckkod uppe till höger, så att en utskriven order kan skannas i [Inleverans](/hjalp/inkop#skanna-i-inleveransen). Streckkoden kommer med även på den PDF som skickas till leverantören. Stäng av inställningen om ni inte vill det.

> **Exempel:** Godset kommer med följesedeln och er utskrivna IO-1024. Lagret skannar streckkoden i Inleverans, och ordern öppnas direkt utan att någon behöver skriva numret.

**Extra benämning på dokument** — en kryssruta per dokument: **Förfrågan**, **Inköpsorder**, **Offert**, **Orderbekräftelse**, **Plocklista**, **Följesedel**, **Faktura** och **Tillverkningsorder**. Ingen är ikryssad från början. På ett valt dokument skrivs artikelns **Extra benämning** (fältet på artikelkortets Allmänt-flik, se [Artiklar](/hjalp/artiklar)) i liten stil under artikelnamnet. På **Tillverkningsorder** står den under artikelrubriken.

Texten läses från artikeln när dokumentet skrivs ut. En faktura arkiveras när den utfärdas och behåller texten den hade då.

> **Exempel:** Artikeln 1012 heter *Plåt 1,5 mm* och har extra benämningen *EN 1.4301, 2B, folierad*. Kryssar ni i **Inköpsorder** och **Plocklista** står materialbeteckningen under namnet där, men inte på kundens faktura.

**Nya filer följer med på** — kryssrutorna **Tillverkning**, **Inköp** och **Försäljning**. **Tillverkning** och **Inköp** är ikryssade från början. Inställningen avgör vad som är ikryssat när en fil eller ett ritningsnummer läggs till på en artikel. Filer som redan finns ändras inte. Kryssen per fil ändras på artikelkortet, se [Filer som följer med på dokument](/hjalp/artiklar#filer-som-foljer-med-pa-dokument).

> **Exempel:** Ni skickar alltid med ritningen till kunden. Kryssa i **Försäljning** här, så följer varje ny ritning med på offerten och orderbekräftelsen utan att någon behöver tänka på det.

### Antal vid inleverans, utleverans och rapportering

**Rest som förslag i antalsfältet** — en kryssruta per rutin. Ikryssad: antalsfältet fylls i med det som återstår på raden eller operationen. Inte ikryssad: fältet börjar tomt, inte med 0, och rader som lämnas tomma hoppas över.

| Rutin | Fält | Standard |
|---|---|---|
| **Inleverans** | **Ta emot nu** | ikryssad |
| **Utleverans** | **Leverera nu** (även tjänster och ställkostnadsrader) | ikryssad |
| **Rapportering** | **Antal klart** på operationsraderna i kortet **Rapportera** på tillverkningsordern | ikryssad |
| **Stämpling** | **Antal OK** vid **Stämpla ut** i [stämpelterminalen](/hjalp/terminal) och på [Pågående arbete](/hjalp/tillverkning#pagaende-arbete) | inte ikryssad |

Vid **Stämpling** fylls **Antal OK** bara i när ingen annan har en pågående stämpling på samma operation. Materialradernas förifyllda uttag i **Rapportera** berörs inte.

> **Exempel:** IO-1024 har 100 st beställda och 60 st mottagna. Med **Inleverans** ikryssad står 40 i **Ta emot nu**, och du ändrar bara om det kom ett annat antal. Utan krysset är fältet tomt, och du skriver själv det du har räknat.

**Tillåten överleverans på inköpsorder (%)** — hur mycket mer än beställt som får tas emot på en inköpsorderrad, i procent av radens antal. **0** = aldrig mer än beställt (standard). Tomt fält = ingen gräns. Se [Inleverans](/hjalp/inkop#inleverans).

> **Exempel:** Med 10 får en rad på 100 st ta emot högst 110 st totalt. Leverantören skickar 108 st, och allt kan tas emot. Skickar den 115 st tar du emot 110 st och skickar tillbaka resten.

**Tillåten överleverans på kundorder (%)** — samma sak för leveranser: hur mycket mer än beställt som får levereras på en kundorderrad. **0** = aldrig mer än beställt (standard), tomt fält = ingen gräns. Gäller kunder med **Överleverans** = **Systemets förval** på kundkortet. En kund kan i stället ha en egen procentsats eller spärra överleverans helt. Se [Utleverans](/hjalp/forsaljning#overleverans-till-kund).

> **Exempel:** Systemets förval är 0, men kunden Storkök Norr har **Överleverans** 5 % på kundkortet. På deras order på 40 hyllplan får ni leverera 42, eftersom två extra fick plats i kartongen. Till alla andra kunder levererar ni högst det beställda.

**Materialbrist vid rapportering** — vad som händer när en rapportering drar mer ingående material än det som finns. Tillgängligt är artikelns totala saldo på alla lagerplatser. Tjänsteartiklar kontrolleras aldrig.

- **Ingen kontroll** (standard): saldot kan bli negativt.
- **Varning**: du får frågan "Det saknas ingående delar: … Rapportera ändå?" innan något sparas. **Rapportera ändå** bokför rapporteringen, annars sparas ingenting.
- **Spärr**: rapporteringen nekas med en lista över de delar som saknas.

Gäller utstämpling i terminalen, **Slutför operation**, **Slutför order** och **Förbruka** på tillverkningsordern samt inleverans av legorader. Se [Materialbrist vid rapportering](/hjalp/tillverkning#materialbrist-vid-rapportering).

> **Exempel:** TO-1042 ska bygga 10 diskbänkar och behöver 10 diskhoar, men lagret har bara 8. Med **Varning** frågar terminalen när Lisa stämplar ut med 10 klara, och hon kan rapportera ändå och be inköp kolla saldot. Med **Spärr** går det inte förrän hoarna har tagits emot eller saldot har rättats.

### Pallkort

**Kod på pallkort** — om pallkortet får en kod för artikelnumret och ordernumret: **Ingen** (standard), **Streckkod** (Code 128) eller **QR-kod**. Gäller interna pallkort, även pallkortet vid [inleverans](/hjalp/inkop#etiketter-och-pallkort-vid-inleverans), och kunder som har **Systemets förval** i fältet **Kod på pallkort** på kundkortet. En kund kan ha ett eget val. Se [Pallkort](/hjalp/tillverkning#pallkort).

> **Exempel:** Ni väljer **QR-kod** för era egna pallar, så att lagret kan skanna dem med telefonen. Grossisten Storkök Syd vill ha **Streckkod** för sina handskannrar och får det med ett eget val på kundkortet.

**Tillåt utskrift av pallkort även om kollina inte stämmer med totalt antal** — på som standard. Styr dialogen **Pallkort**. På: du varnas men kan skriva ut ändå. Av: **Skriv ut** är avstängd så länge kollina inte summerar till **Totalt antal**, och summeringsraden säger "Utskrift kräver att kollina stämmer med totalt antal".

> **Exempel:** Ordern gäller 50 hyllplan, och du lägger upp två kollin med 20 st. Med inställningen på kan du skriva ut ändå, till exempel för att den sista pallen packas i morgon. Med den av måste kollina först bli 50 st.

### Lager

**Använd batch- och serienummer** — av som standard. Med den på:

- får artikelkortet fältet **Spårning** (Ingen, Batch eller Serienummer)
- håller lagerrutinerna reda på vilken batch saldot tillhör
- syns **Spårbarhet** i menyn under **Artiklar & lager**.

Inställningen kan bara stängas av när ingen artikel har batch- eller serienummer. Serienummerserier läggs upp under **System → Nummerserier** (**+ Ny serienummerserie**), och **Batcher som går ut inom (dagar)** styr aviseringen Utgångna batcher. Se [Batchnummer och spårbarhet](/hjalp/lager#batchnummer-och-sparbarhet).

> **Exempel:** Ni slår på inställningen och sätter **Spårning** = Batch på tätningslisten 1031. Varje inleverans får då ett batchnummer, och när en kund reklamerar en diskbänk ser ni under **Artiklar & lager → Spårbarhet** vilken leverans listen kom från och vilka andra ordrar som fick samma batch.

**Flera lager** — av som standard. Av: gawd har ett lager som inte visas, nya lagerplatser hamnar i det, och platserna skrivs med bara sitt namn. På: lager läggs upp under **Artiklar & lager → Lagerplatser**, och platserna skrivs med lagret framför. Kan bara stängas av när högst ett lager används. Se [Ett eller flera lager](/hjalp/lager#ett-eller-flera-lager).

> **Exempel:** Ni hyr ett externt lager för färdiga bänkar. Med **Flera lager** på lägger ni upp lagret *Extern* bredvid *Huvudlager*, och platserna skrivs till exempel *Extern — A1*. Med bara ett lager står det *A1*.

### Planering

**Orimligt mycket tid på en operation (veckor)** — när en operations återstående tid ensam skulle fylla sin resurs i fler vanliga veckor än så varnar **Planera**, **Flytta** och en ny tillverkningsorder (se [Planera](/hjalp/tillverkning#planera)). **4** är standard, decimaler går bra, och **0** stänger av varningen.

> **Exempel:** Laserskärningen har 40 timmar i veckan. Någon skriver av misstag 2 timmar per styck i stället för 2 minuter på en order på 100 st, alltså 200 timmar. Det är fem veckor, och Planera varnar innan ordern läggs ut.

**Standardledtid (dagar)** — tillverkningens ledtid i arbetsdagar för en tillverkad artikel som varken har **Ledtid (dagar)** ifyllt på artikelkortet eller någon rutt (se **Ledtid (dagar)** under [Artiklar](/hjalp/artiklar#lager)). Har artikeln en rutt räknas ledtiden ur operationerna som vanligt. Styr **senaste datum** att starta i [Tillverkningsförslag](/hjalp/tillverkning#tidsfasade-forslag), tillverkningsorderns startdatum (när materialet behövs) och golvet i det [föreslagna färdigdatumet](/hjalp/tillverkning#foreslaget-fardigdatum). 0–60 dagar med högst en decimal. **0** är standard och betyder ingen standardledtid.

> **Exempel:** Stativet 2008 har varken rutt eller **Ledtid (dagar)**. Med Standardledtid 3 räknar Tillverkningsförslag med att en order på stativet tar tre arbetsdagar, och föreslår att den startar tre arbetsdagar före behovet. Materialet till stativet behövs från starten, och Inköpsförslag räknar med det datumet.

**Kötid mellan operationer (dagar)** — arbetsdagar som läggs till **mellan** operationerna, inte före den första eller efter den sista. Två operationer får en kötid, tre får två. Nästa operation börjar tidigast arbetsdagen efter att den föregående är klar plus kötiden. Gäller i **Planera**, när en ny tillverkningsorder planeras, i **Leveranstidskontroll** och i ledtiden ur rutten, så att de räknar likadant. På en påbörjad tillverkningsorder räknas kötiden bara mellan de operationer som inte är klara. 0–60 dagar med högst två decimaler. **0** är standard.

En kötid med decimaler avrundas uppåt på summan, eftersom planeringen räknar i hela dagar:

| Kötid | Efter 1:a | Efter 2:a | Efter 3:e | Efter 4:e | Efter 5:e |
|---|---|---|---|---|---|
| 0,5 | 1 dag | 1 dag | 2 dagar | 2 dagar | 3 dagar |
| 0,25 | 1 dag | 1 dag | 1 dag | 1 dag | 2 dagar |

Tabellen visar den sammanlagda kötiden efter varje operation.

> **Exempel:** En diskbänk går genom laserskärning, kantpress och svets, och varje operation tar en dag. Utan kötid blir laserskärningen klar måndag, kantpressen tisdag och svetsen onsdag. Med kötid 1 hinner godset vänta en dag mellan varje steg: kantpressen onsdag och svetsen fredag.

### Prognos och ABC

**Prognos — historik (månader)** — hur många hela månader före innevarande som förbrukningen räknas över när snittet för en [prognosstyrd](/hjalp/lager#prognos) artikel tas fram. Heltal 1–36, förval 12.

**Prognos — horisont (månader)** — hur många månader framåt, från och med innevarande, prognosen planeras och kan få **Eget antal**. Heltal 1–24, förval 6.

> **Exempel:** Hyllplanet 3008 har förbrukat 240 st de senaste 12 månaderna. Med historik 12 och horisont 6 planeras 20 st per månad från december till och med maj.

**ABC — period (månader)** — hur många hela månader före innevarande som förbrukningsvärdet i [ABC-analysen](/hjalp/lager#abc-analys) räknas över. Heltal 1–36, förval 12.

**ABC — gräns A (%)** och **ABC — gräns B (%)** — gränserna för klass A och B på den ackumulerade andelen av förbrukningsvärdet. Hela procent, förval 80 och 95. A måste vara lägre än B, och de två fälten sparas alltid tillsammans.

> **Exempel:** Med gränserna 80 och 95 blir de artiklar som tillsammans står för de första 80 procenten av förbrukningsvärdet klass A, oftast plåten och diskhoarna. Nästa 15 procent blir B och resten, som skruv och tätningar, blir C.

### Inköp och försäljning

**Varna vid fler påminnelser än** — när flera inköpsordrar påminns samtidigt från inköpsorderlistan varnar gawd om fler påminnelser än så ska skickas. Förval 10, heltal 1–1000. Du kan skicka ändå efter varningen. Se [Påminn leverantören](/hjalp/inkop#paminn-leverantoren).

> **Exempel:** Du markerar alla 25 sena inköpsordrar och väljer att påminna. Med förvalet 10 frågar gawd först om du verkligen vill skicka 25 påminnelser, så att ett felklick inte skickar påminnelser till alla leverantörer på en gång.

**Offertens giltighetstid (dagar)** — hur länge en ny offert gäller: **Giltig t.o.m.** förifylls med dagens datum plus så många dagar. 0–365, förval 30. **0** = ingen giltighetstid. Gäller även offerter som skapas via konfiguratorns API. Datumet kan alltid ändras per offert (se [Offerter](/hjalp/forsaljning#giltighetstid-och-forlorade-offerter)).

> **Exempel:** Med 30 dagar får en offert som skapas den 1 december **Giltig t.o.m.** 31 december. Har kunden inte beställt då räknas offerten som utgången i offertuppföljningen.

**Ställkostnadsartikel** — artikeln som kundprisernas **Ställpris** läggs på som en egen orderrad, när en artikel med ställpris läggs på en offert eller order (se [Ställpris och ställkostnad](/hjalp/forsaljning#stallpris-och-stallkostnad)). Välj artikeln i artikelväljaren. Knappen **Ingen** tömmer valet och stänger av funktionen. Ändringen gäller rader som läggs till därefter, inte befintliga. En artikel som inte finns ger felet "Artikeln finns inte — välj en annan ställkostnadsartikel."

> **Exempel:** Ställkostnadsartikeln är 9001 *Ställkostnad*. Kunden Storkök Norr har ställpriset 450 kr på specialbänken 3006. När bänken läggs på deras order läggs en egen rad med 9001 *Ställkostnad* på 450 kr till automatiskt.

### Aviseringar

Kortet **Aviseringar** längre ned på sidan har sex fält (se [Aviseringar](/hjalp/aviseringar)):

- **gawds adress**, till exempel https://erp.foretag.se: behövs för länkarna i den dagliga sammanställningen. Tomt fält = mejlet skickas utan länkar.
- **Skicka sammanställningen klockan**: förval 07:00, svensk tid.
- **Leverantörsfakturor att betala inom (dagar)**: 0–60, förval 7. **0** = förfallna fakturor och de som förfaller i dag.
- **Offerter att följa upp inom (dagar)**: 0–60, förval 7. **0** = offerter som har gått ut och de som går ut i dag.
- **Leasingavtal att säga upp inom (dagar)**: 0–365, förval 30. **0** = avtal vars uppsägningsdag eller slutdatum är i dag, och utgångna avtal.
- **Kalibrering inom (dagar)**: 0–365, förval 30. **0** = mätinstrument som ska kalibreras senast i dag. Gränsen avgör också när ett mätinstrument får statusen **Kalibreras snart**. Den är densamma för alla instrument, så ett med kortare kalibreringsintervall än gränsen är nästan alltid med.

> **Exempel:** Med klockan 06:30 och fakturor inom 3 dagar får ekonomiansvarig varje morgon ett mejl med de leverantörsfakturor som förfaller inom tre dagar, och varje rad länkar till fakturan i gawd.

### Leveransdagar

Avsnittet **Leveransdagar** på **System → Inställningar** (`/system/installningar`) sätter förvalen för [leverantörernas](/hjalp/inkop#leveransdagar) och [kundernas](/hjalp/forsaljning#leveransdagar) fasta leveransdagar:

- **Leverantörer — Dagarna avser**: **Ankomst till oss** (förval) eller **Avsändning från leverantören**. **Transportdagar** (förval 0).
- **Kunder — Dagarna avser**: **Ankomst till kunden** eller **Avsändning från oss** (förval). **Transportdagar** (förval 0).

Hjälptexten säger: "Transportdagar räknas i arbetsdagar. Gäller leverantörer och kunder som inte har en egen inställning."

- En leverantör eller kund som anger eget läge eller egna transportdagar på sitt kort avviker från förvalet.
- Själva veckodagarna har inget förval — de anges alltid per leverantör respektive kund.

> **Exempel:** De flesta kunderna får sina bänkar med en transport som tar två arbetsdagar. Ni sätter kundernas **Transportdagar** till 2 och behåller **Avsändning från oss**. Storkök Norr ligger längre bort och har 3 transportdagar på sitt eget kort. Alla andra kunder räknar med förvalet 2.

### Leveransprecision

Avsnittet **Leveransprecision** på **System → Inställningar** sätter marginalerna som [Tillverkning → Leveransprecision](/hjalp/rapporter#leveransprecision) räknar med. Det har en rad för **Kundordrar** och en för **Inköpsordrar**. Dagarna räknas i hela kalenderdagar mot förväntat leveransdatum:

- **Sen efter (dagar)** — en leverans räknas som sen först när den kommer **mer än** så många dagar efter datumet. Förval **0**, det vill säga redan dagen efter är sen.
- **För tidig före (dagar)** — en leverans räknas som för tidig när den kommer **mer än** så många dagar före datumet. Tomt fält (förval) = av, och då räknas alla tidiga leveranser som i tid. **0** = varje leverans före datumet är för tidig.

Hela dagar 0–365. Fälten sparas när du lämnar dem, och ett ogiltigt värde ger felet "… måste vara ett heltal 0–365 dagar". Ändringen gäller rapporten direkt, även för perioder bakåt i tiden — ingenting lagras per order.

> **Exempel:** Med **Sen efter (dagar)** 2 räknas en leverans två dagar efter datumet som i tid, och en leverans tre dagar efter som sen. Med **För tidig före (dagar)** 5 räknas en leverans som kommer en vecka före datumet som för tidig, medan en som kommer tre dagar före är i tid.

### Lön, PAXml & schema

Tidkoderna för löneunderlagsexporten, övertidsreglerna, ATF-intjäningen och **Tillåt ATF-uttag via schemat** ställs inte här utan under **Ekonomi & lön → Lön, PAXml & schema** (se [Lön, PAXml & schema](/hjalp/lon#lon-paxml-schema)).

## Teman

**System → Teman** styr färgtemana. gawd har elva inbyggda teman, och du kan installera egna.

| Tema | Typ | Passar |
|---|---|---|
| **Ljust** | Ljust | Det förvalda. Ljusgrå sida med vita kort och gröna knappar. |
| **Fjord** | Ljust | Den som vill ha en blåare sida och mörkblå knappar. |
| **Sand** | Ljust | Den som tycker att vitt är för skarpt. Varma, dämpade färger. |
| **Honung** | Ljust | Honungsgul sida med krämvita kort och kastanjebruna knappar. |
| **Hög kontrast** | Ljust | Starkt ljus i verkstaden, äldre skärmar och den som ser sämre. Svart text och kraftiga kanter runt fälten. |
| **Mörkt** | Mörkt | Mörka lokaler. Nästan svart, med gröna knappar. |
| **Midnatt** | Mörkt | Djupt marinblått med ljusblå knappar. |
| **Nord** | Mörkt | Den som tycker att **Mörkt** är för svart. Mjukt gråblått efter paletten [Nord](https://www.nordtheme.com). |
| **Valnöt** | Mörkt | Varmt mörkbrunt med blå knappar. |
| **Te** | Mörkt | Mörkgrönt som teblad, med mjölkvit text och matchagröna knappar. |
| **Dracula** | Mörkt | Lila och rosa efter paletten [Dracula](https://draculatheme.com). |

Statusfärgerna betyder samma sak i alla teman: grönt är klart, blått på väg, gult sent och rött saknas eller stoppat.

Varje tema är samma sak: en uppsättning färger som gäller på alla sidor, även stämpelterminalen och inloggningen. Bara färger ingår — inte typsnitt eller logotyp.

### Förval och lås

- **Förvalt tema för företaget** är temat som visas för alla som inte själva valt något, och på inloggningssidan så länge ingen valt ett tema i den webbläsaren.
- **Lås temat för alla användare** döljer temaväljaren för alla, även på inloggningssidan, och tvingar fram det förvalda temat.

Användarnas egna val:

- Varje användares eget val sparas på användaren, så det följer med mellan datorer.
- Listan **Tema** i användarmenyn (initialerna uppe till höger) visar alla teman, grupperade i **Ljusa**, **Mörka** och **Egna**.
- Ett tema som tas bort ersätts för dess användare av det förvalda.

> **Exempel:** Ni gör ett eget tema i företagets blå färg och väljer det som **Förvalt tema för företaget**. Alla som inte har valt något eget ser det, även på inloggningssidan. Johan föredrar **Mörkt** och väljer det i användarmenyn. Slår ni på **Lås temat för alla användare** ser även Johan det blå temat.

### Temalistan

Tabellen visar **Namn**, **Typ** (Ljust eller Mörkt), **Skapat** (Inbyggt, Uppladdat eller Redigerare) och **Används av** (antal användare som valt temat). Märkena **Förval** och **Behöver ses över** visas vid namnet.

- **Redigera** öppnar temat i redigeraren.
- **Exportera** laddar ned temat som en temafil (`.json`).
- **Ta bort** tar bort ett eget tema efter en bekräftelse. Företagets förvalda tema kan inte tas bort — välj först ett annat förval.
- De inbyggda temana har bara **Exportera** och **Skapa kopia**, som öppnar redigeraren med det inbyggda temats färger som utgångspunkt.

Det får finnas högst 50 egna teman.

### Ladda upp tema

1. Klicka på **Ladda upp tema…** och välj en temafil (`.json`, högst 64 kB).
2. gawd läser filen i webbläsaren och kontrollerar den på servern innan något sparas. Dialogen visar **Namn**, typ, en förhandsvisning med appens riktiga knappar, tabell och formulär, samt varningar och fel.
3. Saknar filen namn, är namnet för långt eller redan taget ändrar du fältet **Namn**. Filen kontrolleras igen med det nya namnet.
4. Klicka **Installera**. Knappen är avstängd så länge det finns fel.

Kontrollen:

- En färg som saknas i filen fylls i automatiskt, och en varning visas. Saknas fler än tre blir det en enda rad, till exempel "40 av 45 färger saknas i filen och fylls i automatiskt."
- En okänd färg ignoreras med en varning — filen kan komma från en nyare version av gawd.
- Ett ogiltigt färgvärde är ett fel. Filen kan aldrig innehålla annat än färgvärden.
- Temat måste klara kontrastkravet nedan, annars kan det inte installeras.
- Har fälten svaga kanter (under 3:1, se nedan) visas "Fältens kanter syns svagt. Temat går att installera, och kanterna kan justeras i redigeraren:" med en rad per brist. Det är ett råd: temat går att installera ändå.
- Har modulfärgerna för svag kontrast (under 3:1, se nedan) visas på samma sätt "Modulfärgerna syns svagt. Temat går att installera, och färgerna kan justeras i redigeraren:".

> **Exempel:** En kollega skickar en temafil från en äldre version av gawd. Dialogen varnar att några färger saknas i filen och fylls i automatiskt, och förhandsvisningen visar hur det blir. Det finns inga fel, så du klickar **Installera**.

### Redigeraren

**Nytt tema** (eller **Redigera** på ett eget tema) öppnar redigeraren. Inställningarna står till vänster och en levande förhandsvisning till höger (under inställningarna på mobil).

Välj grundfärgerna så räknar gawd fram alla övriga färger:

- **Namn** och **Utgå från** (Ljust eller Mörkt — mallen som grundfärgerna, skuggor och överlägg utgår från). Att byta återställer grundfärgerna till mallens och tar bort ändringarna under Avancerat, så gawd frågar först om du har ändrat något.
- **Bakgrund**, **Ytor** (kort och tabeller), **Text** och **Accentfärg** (knappar, aktiv meny, länkar och en svag ton i fältet du skriver i). Varje färg väljs med färgväljaren eller skrivs som hex (`#rrggbb`).
- **Rubrikfärg** är valfri — tom betyder accentfärgen som text.
- **Statusfärger**: **Standard** använder mallens kulörer, **Egna** ger fyra färger för Pågår, Försenad, Stoppad och Klar.

**Exportera** i redigeraren laddar ned det aktuella, även osparade, läget som temafil. **Spara** lägger temat i listan och i temaväljaren direkt, utan ombyggnad.

> **Exempel:** Du klickar **Nytt tema**, väljer **Utgå från** Ljust och sätter **Accentfärg** till företagets blå. Knapparna, den aktiva menyn och länkarna blir blå i förhandsvisningen direkt, och övriga färger räknas fram. **Spara** lägger temat i temaväljaren.

#### Kontrastkravet och Justera

Varje textfärg måste ha kontrasten 4,5:1 mot de ytor den ligger på (WCAG AA), precis som de inbyggda temana. gawd väljer själv läsbara textfärger, men en kombination kan vara omöjlig, och en färg du ändrar för hand kan bryta kravet.

- Brister listas under **Kontrast**, till exempel "Dämpad text på Indataytor: 3,9:1, kräver 4,5:1".
- **Justera** flyttar förgrundens ljushet tills kravet klaras (behåller kulören) och lägger resultatet som en egen ändring.
- **Spara** är avstängd så länge brister finns, och servern kontrollerar alltid kravet igen.
- Ett färgfält med ett ogiltigt värde (inte på formen #rrggbb) markeras med "Ogiltigt värde" och håller också **Spara** avstängd.
- Lämnar du redigeraren med osparade ändringar, även med **Tillbaka**, frågar gawd först.

> **Exempel:** Du gör ytorna ljusgrå, och under **Kontrast** står "Dämpad text på Indataytor: 3,9:1, kräver 4,5:1". Du klickar **Justera**. Den dämpade texten blir mörkare men behåller sin kulör, bristen försvinner och **Spara** går att använda igen.

**Fältens kanter.** Fältens kanter (**Kantlinjer på kontroller**) bör ha minst 3:1 mot ytorna fälten ligger på, så att det syns var fälten är.

- De inbyggda temana klarar det, och gawd räknar fram en sådan kant ur grundfärgerna.
- Ett tema som sparats tidigare, eller en kant du ändrat för hand, kan vara svagare. Då står "Fältens kanter syns svagt. Temat går att spara ändå, men kanterna syns tydligt först vid 3:1." under **Kontrast**, med bristerna och en egen **Justera**.
- Det är ett råd och hindrar inte **Spara**.
- Klarar kanterna kravet står det "Fältens kanter klarar 3:1."

**Modulfärgerna.** Modulfärgerna (en per modul, i ikonlisten, på flikarna och i modulpanelen) bör på samma sätt ha minst 3:1 mot menyn, flikraden, sidans bakgrund och sin egen ruta i ikonlisten.

- gawd räknar fram dem ur de inbyggda temanas färger och ändrar bara ljusheten när temats ytor kräver det.
- Rutorna bakom ikonerna (**Modulruta, Artiklar & lager** och så vidare) räknar gawd fram ur modulfärgen och temats ytor.
- Ett tema som sparats innan modulfärgerna eller rutorna fanns får de inbyggda för sitt ljusa eller mörka läge.
- Ett tema från före 0.8.52 har också färger för Lager, Personal & lön, Kvalitet och Rapporter, som numera ingår i andra moduler. Temat går att läsa in som vanligt, och de färgerna hoppas över.
- Är någon för svag står "Modulfärgerna syns svagt. Temat går att spara ändå, men färgerna i menyn och på flikarna syns tydligt först vid 3:1." med en rad per modulfärg och **Justera**. Annars står det "Modulfärgerna klarar 3:1."
- Färgerna kan ändras en och en under **Avancerat**, i gruppen **Moduler**.

#### Avancerat

Under **Avancerat** (hopfällt) finns alla färger, grupperade och med sina namn.

- En färg du ändrar för hand markeras **Ändrad** och följer inte längre grundfärgerna. **Återställ** låter gawd räkna fram den igen.
- Finns det ändrade färger visas "N färger är ändrade under Avancerat och följer inte grundfärgerna" överst under **Grundfärger**.
- Ett sparat tema öppnas alltid med exakt sina sparade färger.

Ett uppladdat tema och en kopia av ett inbyggt tema saknar grundfärger från redigeraren. Då hämtas grundfärgerna ur temats färger. Bara de färger som grundfärgerna inte räknar fram likadant blir egna ändringar under Avancerat — övriga följer grundfärgerna.

### Behöver ses över

När en ny version av gawd lägger till en färg saknar redan sparade teman den. gawd fyller i den automatiskt och kontrollerar kontrasten på nytt, och temat märks **Behöver ses över**.

Inget tema slutar fungera — öppna det i redigeraren, kontrollera förhandsvisningen och spara om det.

## Kalkyler

**System → Kalkyler** styr hur för- och efterkalkylen räknar. Kalkylerna körs från artikelkortets flik **Kalkyl** och från tillverkningsordern (se [Artiklar](/hjalp/artiklar) och [Tillverkning](/hjalp/tillverkning)).

Inställningarna är företagets och gäller alla artiklar. Undantaget är **Generellt påslag** och **Materialpåslag**, som kan sättas per varugrupp (se [Påslagen](#paslagen)) och prövas på en enskild artikel (se [Pröva påslag](/hjalp/artiklar#prova-paslag)).

### Materialkostnad i förkalkylen och efterkalkylen

Förkalkylen och efterkalkylen har var sin inställning:

| Inställning | Val |
|---|---|
| **Materialkostnad i förkalkylen** | **Standardpris** eller **Aktiv leverantörs pris** |
| **Materialkostnad i efterkalkylen** | samma två, och dessutom **Verklig kostnad** |

Konfiguratorns förhandsvisning följer förkalkylens.

**Standardpris** — artikelns **Standardkostnad** på fliken Allmänt. Leverantörspriser påverkar inte kalkylen. Detta är standardvalet.

**Aktiv leverantörs pris** — priset hos **huvudleverantören** i artikelns leverantörskatalog på fliken Inköp.

- Saknar komponenten huvudleverantör, eller saknar huvudleverantören pris, används artikelns standardkostnad i stället. Kalkylen visar en varning om vilka rader som föll tillbaka.
- Saknas båda räknas raden som 0 kr, också med varning.
- Är priset i en annan valuta än SEK räknas det om till kronor med **dagens kurs** — samma kurser som på [Valutakurser](/hjalp/ekonomi#valutakurser), från Riksbanken eller inskrivna för hand — med fyra decimaler. Kalkylspecifikationen visar priset i valutan och kursen på raden.
- Finns ingen kurs för valutan används standardkostnaden i stället, med en varning som säger vilken valuta som saknar kurs. Priset läses aldrig som kronor.

> **Exempel:** Diskhon köps från en tysk huvudleverantör för 80 EUR. Med **Aktiv leverantörs pris** och dagens kurs 11,5000 räknar förkalkylen diskhon till 920 kr, och specifikationen visar 80 EUR och kursen på raden. Saknas kurs för EUR räknas diskhons standardkostnad i stället, med en varning.

**I efterkalkylen** räknar **Standardpris** och **Aktiv leverantörs pris** med priserna som gällde **när materialet togs ut** på ordern:

- Det är dagen för komponentens senaste uttag, och priser i annan valuta räknas med den dagens kurs.
- Standardkostnaden hämtas ur dess historik och leverantörspriset ur katalogprishistoriken på fliken Inköp (se [Artiklar](/hjalp/artiklar#inkop)). En efterkalkyl ger alltså samma svar om den görs om senare.
- Historiken började föras när funktionen infördes. För material som togs ut tidigare används det första kända priset.

**Verklig kostnad** — vad materialet **faktiskt kostade**: glidande medelpris vid förbrukningstillfället, härlett ur lagertransaktionerna på samma sätt som metoden *Vägt snitt* i [Lagervärdering](/hjalp/lager#lagervardering).

- Varje uttag värderas till medelpriset just innan det gjordes, och orderns uttag av samma artikel vägs ihop efter antal. En senare inleverans till annat pris ändrar alltså inte vad ett redan gjort uttag kostade.
- Valet finns **bara för efterkalkylen** — förkalkylen har inga förbrukningar att prissätta.
- Verklig kostnad räknar med den växelkurs inköpsordern hade när materialet levererades in.
- Material som förbrukats innan artikeln fått någon prissatt inleverans har inget medelpris att räkna på. Sådana rader faller tillbaka på standardpriset, med varning.
- Samma artikel uttagen vid flera operationer får **ett gemensamt** à-pris: lagerloggen registrerar vilken tillverkningsorder uttaget hörde till, inte vilken operation.

> **Exempel:** Plåten låg i lager till medelpriset 50 kr/kg när TO-1042 tog ut 100 kg. Veckan efter kom en ny leverans till 60 kr/kg. Efterkalkylen med **Verklig kostnad** räknar ändå plåten på TO-1042 till 50 kr/kg, alltså 5 000 kr.

### Leverantörspris vid staffel

Gäller bara när materialkostnaden hämtas från **Aktiv leverantörs pris** och huvudleverantören har staffelsteg i leverantörskatalogen (se [Artiklar](/hjalp/artiklar#inkop)):

- **Grundpris** — katalogradens **Pris**, priset för antal 1, används oavsett hur mycket kalkylen behöver av komponenten. Detta är standardvalet.
- **Staffelpris för kalkylantalet** — steget som matchar komponentens **totala antal i kalkylen** används. Det är kalkylantalet × antal per styck i strukturen (i flernivåkalkylen antalet på den nivån), och i efterkalkylen det antal som faktiskt förbrukades på ordern. Under lägsta steget gäller grundpriset.

> **Exempel:** Huvudleverantören säljer gångjärnet för 20 kr styck, och för 18 kr från 100 st. Ett skåp har 4 gångjärn i strukturen, och du kalkylerar 30 skåp, alltså 120 gångjärn. Med **Grundpris** räknas gångjärnet till 20 kr, med **Staffelpris för kalkylantalet** till 18 kr.

### Påslagen

Påslagen anges i procent och får ha decimaler. Alla är 0 % från början. Försäljningspriset blir alltså exakt lika med självkostnaden plus TO-påslaget tills du fyller i något.

- **MO-påslag (%)** — materialomkostnader. Läggs på det direkta materialet och ingår i tillverkningskostnaden och självkostnaden.
- **LO-påslag (%)** — legoomkostnader. Läggs på legokostnaden. **Artiklar av typen Tjänst i artikelns struktur räknas som legoarbete** och hamnar alltså under Legokostnad i stället för under Direkt material.
- **Affo-påslag (%)** — affärsomkostnader. Läggs på tillverkningskostnaden.
- **Generellt påslag (%)** — läggs på självkostnaden. Därefter läggs materialpåslaget och TO-påslaget till, och summan är försäljningspriset.
- **Materialpåslag (%)** — ett försäljningspåslag på materialet. Läggs på direkt material + MO-påslaget och ingår **bara i försäljningspriset**, inte i tillverkningskostnaden (TVK) eller självkostnaden (SVK).
  - Självkostnaden blir alltså den riktiga kostnaden, medan priset du sätter (och offererar via artikelns försäljningspris) bär påslaget för materialet.
  - Det läggs **bredvid** det generella påslaget, inte ovanpå: det generella påslaget räknas på självkostnaden som förut, och materialpåslaget får inget generellt påslag på sig.

**Varugruppen kan ha egna prispåslag.** På **Artiklar & lager → Varugrupper** har varje varugrupp fälten **Generellt påslag (%)** och **Materialpåslag (%)** (se [Artiklar](/hjalp/artiklar#varugrupper)).

- Ett påslag som varugruppen har gäller för gruppens artiklar i förkalkylen i stället för företagets. Är fältet tomt gäller **företagets** värde, och fälten avgörs var för sig.
- Bara de två prispåslagen kan sättas per varugrupp. **MO-, LO- och Affo-påslagen är alltid företagets** (och TO-påslaget resursens).
- **Självkostnaden** och standardpriset blir därför desamma oavsett varugrupp — det är försäljningspriset som skiljer sig.
- Varje kalkyl sparar vilken nivå påslagen kom från, och specifikationen och kedjan visar den (se [Artiklar](/hjalp/artiklar#kalkyl)).

> **Exempel:** Företagets **Generellt påslag (%)** är 20. Varugruppen Reservdelar har 35 i **Generellt påslag (%)** och tomt **Materialpåslag (%)**. En reservdel får då 35 % generellt påslag och företagets materialpåslag, medan dess självkostnad räknas precis som för andra artiklar.

**TO-påslaget sätts inte här.** Tillverkningsomkostnaden är knuten till resursen som utför operationen och anges som **TO-påslag (%)** per arbetsplats under **Tillverkning → Resurser**.

- TO-påslaget ingår **inte** i tillverkningskostnaden (TVK) eller självkostnaden (SVK).
- Det läggs till sist i kedjan, efter det generella påslaget, direkt på försäljningspriset.
- Det får därför varken Affo-påslag eller generellt påslag på sig.

**Halvfabrikat bär inget påslag.** Kör du en förkalkyl med **Räkna om underliggande nivåer** (se [Artiklar](/hjalp/artiklar#kalkyl)) kostas varje tillverkat halvfabrikat ur sin egen struktur och rutt. Det kommer in i kedjan som en egen post **Halvfabrikat**:

- Posten får varken MO- eller LO-påslag. Påslagen är redan pålagda en nivå ned, inne i halvfabrikatets egen tillverkningskostnad.
- Affo-påslaget och det generella påslaget träffar den däremot. De är företagsgemensamma och ska ligga på den färdiga artikeln exakt en gång.
- Halvfabrikatets eget TO-påslag följer inte med i posten utan läggs till kedjans **TO-påslag**, tillsammans med slutartikelns egna operationers. Det hamnar alltså på försäljningspriset precis som slutartikelns eget.
- Halvfabrikatets materialpåslag (på dess eget direkta material + MO) följer med upp på samma sätt och läggs till kedjans **Materialpåslag**.

> **Exempel:** Arbetsbordet består av halvfabrikaten Bänkskiva och Underrede, och du kalkylerar med **Räkna om underliggande nivåer**. Bänkskivans material har redan fått MO-påslag inne i bänkskivans egen tillverkningskostnad, så posten **Halvfabrikat** får inget MO-påslag till. Bordets Affo-påslag och generella påslag räknas däremot på hela bordet, bänkskivan inräknad.

### Så räknas försäljningspriset

Panelen **Så räknas försäljningspriset** längst ned på sidan visar hela kedjan med ett räkneexempel som uppdateras medan du skriver:

```
  Direkt material (dM)
+ MO-påslag  %  × dM
+ Direkt lön (dL)
+ Legokostnad
+ LO-påslag  %  × legokostnaden
+ Halvfabrikat        (inget påslag)
─────────────────────────────────
= Tillverkningskostnad (TVK)
+ Affo-påslag %  × TVK
─────────────────────────────────
= Självkostnad (SVK)
+ Generellt påslag % × SVK
+ Materialpåslag  % × (dM + MO)   (inget påslag på det)
+ TO-påslag     × dL   (per arbetsplats, inget påslag på det)
─────────────────────────────────
= Försäljningspris
```

> **Exempel:** En bänk har direkt material 1 000 kr och direkt lön 500 kr, utan lego och halvfabrikat. Med MO-påslag 10 %, Affo-påslag 5 %, generellt påslag 20 %, materialpåslag 10 % och resursens TO-påslag 30 % räknas det så här:
>
> - MO-påslag 100 kr, så TVK blir 1 000 + 100 + 500 = 1 600 kr.
> - Affo-påslag 80 kr, så SVK blir 1 680 kr.
> - Generellt påslag 20 % × 1 680 = 336 kr, materialpåslag 10 % × 1 100 = 110 kr och TO-påslag 30 % × 500 = 150 kr.
> - Försäljningspriset blir 1 680 + 336 + 110 + 150 = 2 276 kr.

Under panelen står **Var påslagen sätts**:

- MO, LO och Affo sätts av företaget (här).
- TO sätts av resursen (under **Tillverkning → Resurser**).
- **Generellt påslag** och **Materialpåslag** sätts av varugruppen, annars av företaget.

Det mest specifika gäller för varje påslag för sig.

Samma kedja visas som **Kalkylspecifikation** på artikelkortets flik Kalkyl efter varje beräkning.

Spara med **Spara**. Ändrade inställningar gäller från nästa beräkning — redan sparade kalkyler räknas aldrig om.

Varje kalkyl sparar dessutom de inställningar den kördes med, och visar dem överst i **Kalkylspecifikation**. En kalkyl från i våras går alltså att förstå även efter att du ändrat påslagen sedan dess.

## E-post (SMTP)

Under **E-post (SMTP)** på inställningssidan anges den externa SMTP-server som används för utgående e-post. Förfrågningar, inköpsordrar, offerter och orderbekräftelser skickas som PDF-bilagor direkt från respektive kort (se [Inköp](/hjalp/inkop) och [Försäljning](/hjalp/forsaljning)).

Varje användare kan i stället skicka dokumenten med [sitt eget e-postprogram](/hjalp/komma-igang#skicka-med-ditt-eget-e-postprogram). Då behövs inga uppgifter här, men den dagliga sammanställningen, påminnelser till flera leverantörer på en gång och mejl från mobildelen kräver dem.

Fälten är:

- **Server (host)** och **Port** — SMTP-serverns adress och port.
- **Anslutning** — **STARTTLS (port 587)** eller **SSL/TLS (port 465)**. Följ e-postleverantörens anvisningar.
- **Användarnamn** och **Lösenord** — inloggningen hos leverantören. Lösenordet visas aldrig efter att det sparats; lämna fältet tomt för att behålla det sparade. Lösenordet lagras krypterat i databasen, se [Krypterade nycklar och lösenord](#krypterade-nycklar-och-losenord).
- **Avsändarnamn** och **Avsändaradress** — hur avsändaren visas hos mottagaren, t.ex. "Företaget AB" och order@foretaget.se. Lämnas avsändaradressen tom används användarnamnet.

Så kontrollerar du inställningarna:

1. Spara med **Spara**.
2. Ange en mottagaradress och klicka **Skicka testmejl**. Resultatet visas direkt.

Testmejlet använder de sparade uppgifterna, så knappen är avstängd ("Spara ändringarna först") medan formuläret har osparade ändringar.

> **Exempel:** E-postleverantören anger servern smtp.example.com, port 587 och STARTTLS. Anna fyller i det, användarnamnet order@example.com och lösenordet, och lämnar **Avsändaradress** tom. Hon sparar och skickar ett testmejl till sig själv. När det har kommit fram skickas inköpsordrarna med order@example.com som avsändare.

## E-postlogg

**System → E-postlogg** listar alla utgående mejl med tid, dokument, mottagare, ämne och status.

- Status är **Skickat** eller **Misslyckat**. Håll muspekaren över statusen för felmeddelandet.
- Varje utskick loggas, även misslyckade.
- **Eget e-postprogram** under statusen betyder att en användare skickade mejlet med [sitt eget e-postprogram](/hjalp/komma-igang#skicka-med-ditt-eget-e-postprogram) och svarade att det har gått. Tiden är när användaren svarade.
- Sök på mottagare eller ämne, och filtrera på dokumenttyp och status.

Dokumentkolumnen länkar till respektive order/förfrågan/faktura. En betalningspåminnelse länkar till fakturan den gäller, och en avvikelserapport till [avvikelsen](/hjalp/kvalitet#skriva-ut-och-skicka). Varje kort visar också sina egna utskick under rubriken **E-post**.

**Skicka om.** Misslyckade utskick får knappen **Skicka om**. Den gör om utskicket med samma mottagare, kopia, ämne och meddelande, men med dokumentets aktuella innehåll. Rätta först SMTP-inställningarna (eller orsaken till felet) och skicka sedan om.

- Dagliga sammanställningar från [Aviseringar](/hjalp/aviseringar#daglig-sammanstallning-via-e-post) har dokumenttypen **Daglig sammanställning** och kan inte skickas om.
- Ett omskick av en **betalningspåminnelse** är alltid avgiftsfritt, se [Försäljning → Skicka påminnelse](/hjalp/forsaljning#skicka-paminnelse).

> **Exempel:** SMTP-lösenordet har bytts hos e-postleverantören men inte i gawd, och morgonens tre inköpsordrar står som **Misslyckat**. Anna skriver in det nya lösenordet under **E-post (SMTP)**, sparar och klickar **Skicka om** på de tre raderna. Leverantörerna får inköpsordrarna som de ser ut nu.

## Säkerhetskopiering

**System → Säkerhetskopiering** (endast administratörer) visar hur det går med [kopian utanför servern](#utanfor-servern) och hur mycket plats filerna tar ([Lagringsutrymme](#lagringsutrymme)), och har knappen som laddar ner en kopia.

Knappen **Ladda ner säkerhetskopia** skapar och laddar ner en **komplett** kopia av hela databasen som en komprimerad SQL-fil (`.sql.gz`). Kopian innehåller allt i systemet — artiklar, lager, ordrar, förfrågningar, leverantörsfakturor, kunder/leverantörer, uppladdade ritningar, leverantörsfakturornas underlag, företagslogotypen och inställningar. All data ligger i databasen; inget lagras separat på disk.

- Använd den för att ta en kopia innan du gör något riskabelt, eller för att flytta hela ERP:en till en annan server.
- Filen innehåller alla uppgifter — **förvara den säkert**.
- Avbryts nedladdningen avslutas också kopieringen på servern, så det går bra att börja om.

**Varje natt.** Utöver knappen görs en **automatisk säkerhetskopia varje natt** på servern.

- Den ligger på samma disk som databasen, och försvinner alltså om servern gör det. Därför behövs också en kopia [utanför servern](#utanfor-servern).
- Att **återställa** en kopia görs på servern med kommandot `gawd återställ`. Det sparar det som fanns före i en fil, se [Återställa en säkerhetskopia](/hjalp/drift-utveckling#aterstalla-en-sakerhetskopia). Så flyttar du också gawd, se [Flytta gawd till en ny server](/hjalp/drift-utveckling#flytta-gawd-till-en-ny-server).
- `gawd status` på servern varnar när den senaste nattliga kopian är äldre än två dygn.

### Utanför servern

Kortet överst på sidan visar hur det går med säkerhetskopian som ligger på en annan plats än servern. Den behövs om servern går sönder, brinner eller blir stulen.

Är något fel står varningarna först, med vad du ska göra. Samma varningar visas under [Aviseringar](/hjalp/aviseringar#system) för administratörer, och mejlas till den som har slagit på den dagliga sammanställningen där. Är allt som det ska står det **Fungerar** bredvid rubriken.

**När gawd sköter kopian** visar kortet:

- **Senaste kopia** — när den senaste kopian kom fram, för varje lagring.
- **Senaste provet** — den 1:a varje månad läser gawd in den senaste kopian på prov. Raden visar om kopian klarade det och vad den innehöll.
- **Sparas** — hur många kopior som sparas, till exempel *30 dagar, 12 månader och ett årsarkiv per stängt år*.
- **Årsarkiv** — de stängda räkenskapsåren, och när deras [årsarkiv](/hjalp/drift-utveckling#arsarkivet) gjordes. Det görs natten efter att året har stängts under **Årsbokslut**. Gör ni bokslutet i ett annat program kör du `sudo gawd extern arkiv <år>` på servern när det är klart.

Kopian sätts upp på servern med `sudo gawd extern sätt-upp`. Det går inte att göra härifrån, eftersom lösenfrasen och inloggningen till lagringen aldrig ska passera webbläsaren. Se [Krypterad extern backup](/hjalp/drift-utveckling#krypterad-extern-backup-bokforingslagen).

**När kopian sköts på annat sätt**, till exempel med Hyper Backup på en Synology eller Time Machine på en Mac, vet inte gawd om den går. Tala om det:

1. Klicka **Den sköts på annat sätt…**
2. Skriv i **Hur**, till exempel *Hyper Backup till kontoret varje natt*. Är det en provinstallation som inte behöver någon kopia skriver du det.
3. Klicka **Spara**.

Kortet visar sedan vad du skrev, och när och av vem det kontrollerades. Efter 90 dagar påminner gawd dig om att se efter att kopian går. Gör det, och klicka **Jag har kontrollerat den**. **Ändra…** byter texten, och **Ta bort** tar bort uppgiften, så att gawd varnar igen.

Skriv också ut [nödbladet](/hjalp/drift-utveckling#nodbladet) med `sudo gawd nödblad` på servern och förvara det inlåst. Det har det som behövs när servern är borta.

> **Exempel:** gawd kör på företagets Synology, och Hyper Backup lägger varje natt en kopia på en NAS hemma hos ägaren. Anna klickar **Den sköts på annat sätt…** och skriver *Hyper Backup till ägarens NAS varje natt*. Varningen försvinner. I mars påminner gawd henne. Hon öppnar Hyper Backup, ser att nattens kopia är gjord och klickar **Jag har kontrollerat den**.

### Krypterade nycklar och lösenord

API-nycklar och lösenord som sparas under System lagras **krypterade** i databasen med nyckeln `SECRETS_KEY` i serverns `.env`. Det gäller:

- e-post (SMTP)
- e-postlådorna för fakturor och ordererkännanden
- AI-nyckeln
- frakttjänsterna
- e-fakturan
- Riksbankens nyckel
- tilläggens webhook-hemligheter.

En säkerhetskopia eller en databasdump avslöjar dem alltså inte, och de visas aldrig i gawd efter att de sparats.

Nyckeln finns bara på servern. **Spara en kopia av den på ett säkert ställe utanför servern**, skilt från säkerhetskopiorna: den behövs för att återställa en kopia på en ny server.

Saknas nyckeln, eller är det en annan nyckel, läses de sparade nycklarna och lösenorden som tomma. Fälten visar att inget är sparat, och de skrivs in igen. All annan data påverkas inte. Se [Drift & utveckling](/hjalp/drift-utveckling#backup).

> **Exempel:** Ni flyttar gawd till en ny server och återställer gårdagens säkerhetskopia, men har inte med er `SECRETS_KEY`. Ordrar, artiklar och bokföring finns där som vanligt, men **E-post (SMTP)** visar inget sparat lösenord och Sendify ingen sparad nyckel. Med den gamla nyckeln i `.env` hade de följt med. Utan den skriver ni in lösenorden och nycklarna igen.

### Lagringsutrymme

Tabellen **Lagringsutrymme** visar hur mycket de uppladdade filerna tar, per slag: **Artikelfiler och ritningar**, **Produktbilder**, **Filer på operationer**, **Bilder och filer på avvikelser**, **Mätinstrument**, **Underlag på leverantörsfakturor**, **Fakturainkorgen**, **Underlag på verifikat**, **Arkiverade kundfakturor**, **Skickade e-fakturor**, **Mottagna e-fakturor**, **Mottagna e-fakturor (UBL-version)**, **Fraktsedlar och etiketter**, **Bankfiler** och **Företagslogotyp**.

- Varje slag har **Antal** och **Storlek**, och raden **Summa filer** står sist.
- Slag utan filer visas inte.
- Under tabellen står hur stor hela databasen är, ungefär så stor som en säkerhetskopia blir innan den komprimeras.

Alla filer ligger i databasen, inte som lösa filer på serverns disk. Det:

- håller ihop filen med posten den hör till
- gör att en enda säkerhetskopia räcker
- gör att bokföringens arkiverade fakturor och låsta underlag kan skyddas mot ändring.

Databasen klarar tiotals gigabyte filer utan problem. Det som växer är säkerhetskopiorna, som tar med alla filer varje gång.

- Tar filerna över 50 GB visas en påminnelse om det. Då kan det vara värt att flytta artikelfilerna till lagring utanför databasen.
- PDF-filer och bilder är redan komprimerade, så säkerhetskopian krymper inte mycket av komprimeringen.
- Tänk också på att **Kopiera från befintlig artikel** med delen **Ritningar och filer** lägger en egen kopia av varje fil på den nya artikeln.

> **Exempel:** **Artikelfiler och ritningar** tar 6 GB, och hela databasen 8 GB. Eftersom ritningarna är PDF-filer blir den komprimerade säkerhetskopian inte mycket mindre än 8 GB. Kopierar ni ofta artiklar med **Ritningar och filer** växer siffran för varje kopia.

**Exportera filer.** En enskild fil hämtas ut där den laddades upp, t.ex. på artikelkortets flik **Filer**. Vill du ha ut alla filer som vanliga filer laddar knappen **Exportera filer** under tabellen ner dem som en zip-fil, med en mapp per slag och därunder en mapp per post:

- **Artikelfiler**/*artikelnummer*, **Produktbilder**/*artikelnummer* (numrerade i den ordning de ligger) och **Operationer**/*artikelnummer*/**Op** *nummer*
- **Avvikelser**/*AV-nummer*, **Mätinstrument**/*instrumentets nummer*, **Leverantörsfakturor**/*LF-nummer*, **Fakturainkorgen**/*inkorgsnummer*
- **Verifikat**/*serie-år-nummer* (t.ex. `A-2026-17`), **Kundfakturor**/*fakturanummer*, **E-fakturor**/*fakturanummer*, **Mottagna e-fakturor**/*avsändare*/*fakturanummer*`.xml`
- **Fraktsedlar**/*sändningsnummer*, **Bankfiler**/**Utgående** eller **Inkommande**, **Logotyp**

- Filerna behåller sina namn. Två filer med samma namn i samma mapp får ` (2)`, ` (3)` … efter namnet.
- Tecken som inte får finnas i filnamn (t.ex. `/` i ett artikelnummer) blir `_`.
- Exporten ändrar ingenting i systemet — filerna ligger kvar.
- Zip-filen byggs medan den laddas ner, så stora mängder filer går bra. Den kan öppnas i Windows, macOS och Linux även när den blir större än 4 GB.

> **Exempel:** Artikeln DB/1200 har ritningen ritning.pdf. I zip-filen ligger den i mappen **Artikelfiler**/`DB_1200`, eftersom `/` inte får finnas i ett mappnamn.

## Händelselogg

**System → Händelselogg** (endast administratörer) listar statusövergångar och radändringar i hela systemet — vem gjorde vad och när. Varje rad visar:

- tid och användare
- typ, t.ex. Kundorder, Inköpsorder, Tillverkningsorder, Faktura, Leverantörsfaktura, Verifikat, Användare, Behörighetsgrupp, API-klient, Inställningar
- id — dokumentets nummer, t.ex. KO-5012 eller LF-31
- händelse, t.ex. Bekräftad, Ändrad, Borttagen, Bokförd
- en kort detalj — en radändring visas som **fält: gammalt värde → nytt värde**.

Sök på id eller händelse, och filtrera på typ, användare och tidsperiod (Från/Till). **Exportera** laddar ner den filtrerade listan som **CSV** eller **Excel**.

- En rad utan användare (kolumnen visar **System**) kommer från en systemhändelse utan inloggad användare bakom sig.
- En användare som senare tagits bort visas fortfarande med sitt namn.

Varje kort (kundorder, inköpsorder, tillverkningsorder, faktura, leverantörsfaktura) har också en egen sektion **Historik** längst ner. Den visar just den orderns eller fakturans egna händelser — samma information, förfiltrerad till kortet. Precis som händelseloggen visas sektionen bara för administratörer.

Ändringar av **Inställningar** loggas med vilka fält som ändrades, aldrig värdena. Ett SMTP-lösenord loggas bara som att fältet ändrades, aldrig med det gamla eller nya lösenordet.

> **Exempel:** Storkök Norr undrar varför priset på KO-5012 ändrades efter orderbekräftelsen. Anna söker på KO-5012 i händelseloggen och ser raden Ändrad med säljarens namn, tiden och detaljen med det gamla och det nya värdet.
