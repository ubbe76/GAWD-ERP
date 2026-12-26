# Importera och exportera

Under **System → Importera och exportera** läser du in uppgifter från Excel eller ett annat system, hämtar mallar, exporterar det som redan finns och ser vad som har importerats. Bara administratörer kommer åt sidan. Knappen **Importera** i ett register, till exempel **Artikelregister**, **Kunder**, **Lagerplatser** eller **Anställda**, öppnar samma sida.

Sidan har tre flikar:

- **Importera** — läs in filer
- **Mallar och export** — tomma mallar, och filer med det som redan finns
- **Logg** — alla importerade filer och vad de ändrade

## Så importerar du

1. **Filer.** Dra och släpp filerna på sidan, eller klicka **Välj filer**. Du kan släppa alla sorters filer på en gång, högst 60: grunddata, artiklar, kunder, priser och lagersaldon. Varje fil känns igen på sina rubriker. Klicka **Kontrollera**.
2. **Kontrollera.** Du ser vad varje fil skulle ändra, innan något sparas. Klicka **Importera** när det stämmer.
3. **Resultat.** Du ser vad som blev inläst, fil för fil.

Tre sorters filer går att läsa:

- **Excel (.xlsx)** — varje ifyllt blad i arbetsboken läses som en egen fil. Tomma blad och bladet *Instruktioner* hoppas över. Heter bladet som filtypen, till exempel *Kunder*, känns det igen även på namnet.
- **CSV**
- **Zip** — alla Excel- och CSV-filer i zip-filen läses, även de som ligger i mappar. Filer med bara rubriker hoppas över. En zip-fil med lösenord går inte att läsa. Är filen för stor för att läsas på en gång säger sidan till. Dela då upp den.

Ett blad eller en CSV-fil får ha högst 200 000 rader. Filen du släpper får vara högst 20 MB. Släpper du flera riktigt stora filer säger sidan till om de inte får plats tillsammans. En fil med fler än 10 000 rader läses in i omgångar, se [Stora filer](#stora-filer).

Under *Läses inte* står de blad och filer i uppladdningen som inte läses, och varför.

> **Exempel:** Du byter från ett annat system och har fyra filer: leverantörer, artiklar, inköpspriser och lagersaldon. Släpp alla fyra på en gång. Filerna körs i rätt ordning av sig själva: leverantörerna före artiklarna, och saldona sist. Inköpspriserna hittar alltså artiklarna fast de skapas i samma omgång.

> **Exempel:** Du vill lägga upp allt i en och samma fil. Hämta mallarna för det du behöver som en arbetsbok, fyll i ett blad i taget och släpp arbetsboken. Sidan visar en ruta per ifyllt blad.

### Kontrollera filerna

Varje fil har en egen ruta med en sammanfattning, till exempel *3 nya · 12 ändras · 480 oförändrade · 2 fel*. Knapparna under visar raderna bakom siffrorna:

- **Fel** — rader som inte går att läsa in, och varför
- **Ändras** — vad som ändras, med värdet före och efter
- **Nya** — det som läggs till
- **Tas bort** — det som försvinner. Det händer där filen ersätter en hel uppsättning, till exempel ett staffelsteg som inte finns med i filen.
- **Varningar** — rader som läses in, men som du bör titta på
- **Hoppas över** — rader som inte läses in, och varför

Efter **Skapas samtidigt** står det som filen lägger upp på köpet, till exempel en ny enhet eller ett nytt betalningsvillkor.

Släpper du många filer samlas de där inget ändras på en rad, *Inget ändras i 14 filer*. Klicka på raden för att se dem.

Leverantörernas **betaluppgifter** kontrolleras på ett annat sätt: där kryssar du i de leverantörer som ska sparas, se [Importera betaluppgifter](/hjalp/inkop#importera-betaluppgifter).

> **Exempel:** Du har höjt försäljningspriset på tolv artiklar i en exporterad fil. Under **Ändras** står tolv artiklar med *Försäljningspris 120 → 135*. Står det fler artiklar där, har något annat i filen också ändrats.

Behövs ett val av dig, frågar sidan:

- **Filen känns inte igen.** Välj vad den innehåller i listan, eller ta bort den.
- **En kolumn som måste finnas saknas**, eller två kolumner läses som samma sak. Välj rätt kolumn i tabellen som visas.

Under *Läses inte* står kolumnerna som filen har men som inte läses in. Ska en av dem med, öppna **Ändra kolumner**.

**Val för filen** har de val som gäller just den sortens fil. **Hoppa över rader som redan finns** lägger bara till det som är nytt och lämnar resten orört. Ändrar du ett val kontrolleras filerna igen av sig själva. För operationer och struktur är **Uppdatera befintliga operationer** och **Uppdatera befintliga strukturrader** ikryssade från början.

### När en fil har fel

En fil läses in helt eller inte alls. Så länge en fil har fel går det inte att importera.

1. Klicka **Ladda ned filen med felen**. Du får din egen fil tillbaka, med en ny kolumn först, **Fel i gawd**, som säger vad som är fel på raden.
2. Rätta raderna i Excel. Kolumnen med felen kan stå kvar, den läses inte.
3. Släpp den rättade filen på sidan. Den ersätter den gamla. Det gör också en fil av samma sort med samma namn. Släpper du samma arbetsbok eller zip-fil igen ersätts allt som kom från den.

Går kontrollen inte att genomföra, till exempel för att nätet är nere, står felet överst på sidan. Klicka **Kontrollera igen**.

Filer som ligger efter en fil med fel kontrolleras först när felet är rättat, eftersom de kan bero på den.

> **Exempel:** I en fil med 800 artiklar saknar två rader artikelnummer. Ladda ned filen med felen, fyll i numren på de två raderna och släpp filen igen. De andra 798 raderna behöver du inte röra.

### Ordningen

Filerna läses in i den här ordningen, hur de än släpps:

1. Kostnadsställen och övrig grunddata: enheter, artikelkoder, kollityper, villkor, speditörer, orsaker, material och varugrupper
2. Leverantörer med kontakter, adresser och betaluppgifter
3. Produktionsgrupper, resurser och legoresurser, sedan anställda och därefter mätinstrument
4. Lagerplatser, artiklar, alternativa enheter och alternativa platser
5. Operationer och struktur
6. Inköpspriser och prislistepriser
7. Kunder med kontakter och leveransadresser, sedan projekt och kundpriser
8. Lagersaldon

Vad varje fil får innehålla, och reglerna för den, står i kapitlet den hör till: [Artiklar](/hjalp/artiklar#importera-alla-filer), [Lager](/hjalp/lager#importera-lagersaldon), [Inköp](/hjalp/inkop#importera-alla-leverantorsfiler), [Försäljning](/hjalp/forsaljning#importera-alla-kundfiler), [Tillverkning](/hjalp/tillverkning#importera-resurser), [Kvalitet](/hjalp/kvalitet#importera-matinstrument), [Grunddata](/hjalp/grunddata#importera-grunddata), [Personal & lön](/hjalp/lon#importera-anstallda) och [Ekonomi](/hjalp/ekonomi#importera-kostnadsstallen-och-projekt).

### Stora filer

En fil med fler än 10 000 rader delar gawd upp själv och läser in i omgångar. Du släpper den som den är och ser den som en fil hela tiden.

- **Rader som hör ihop hålls ihop.** En artikels hela struktur eller alla dess staffelpriser hamnar alltid i samma omgång.
- **Hela filen kontrolleras först.** Medan det pågår ser du hur långt kontrollen kommit, till exempel *40 000 av 100 000 rader*. Finns det fel någonstans i filen går den inte att importera.
- **Sedan sparas en omgång i taget** tills allt är klart. Du kan lämna sidan under tiden. Importen fortsätter, och öppnar du sidan igen inom två timmar ser du hur det går eller hur det gick. Senare står det i loggen.
- **Stoppa importen** avbryter efter den omgång som är på gång. Det som redan är sparat blir kvar.

100 000 artiklar tar ungefär en och en halv minut att kontrollera och lika lång tid att läsa in. Struktur och priser går fortare. På en liten server tar det längre tid. Andra kan få vänta på att spara just de uppgifter som kontrolleras eller läses in, så kör de riktigt stora filerna när ingen annan arbetar.

> **Exempel:** Du har en fil med 60 000 artiklar från det gamla systemet. Släpp den och klicka **Kontrollera**. Efter en stund står det *60 000 nya*. Klicka **Importera**. Filen läses in i sex omgångar, och i loggen står den på en enda rad.

### Om importen stannar

Filerna läses in en i taget. Stannar importen på en fil är filerna före den inlästa, men inte den och inte de efter. Rätta felet, klicka **Importera fler filer** och släpp filerna igen. Du kan släppa alla: en fil som redan är inläst ändrar inget som stämmer.

Har filen fler än 10 000 rader kan de första omgångarna vara sparade när importen stannar, till exempel om servern startas om. Då står det hur många rader som är inlästa, både på sidan och i loggen. Släpp samma fil igen: det som redan är sparat visas som oförändrat, och resten läses in.

Lämnar du sidan medan importen pågår fortsätter den ändå. Pågår en annan import redan väntar din tills den är klar.

## Mallar och export

Filtyperna står i grupper, med en mening om vad varje fil är till för.

- **Ladda ned mall** ger en tom Excelfil med rätt rubriker och en förklaring av varje kolumn. Alla kolumner beskrivs också i [Importmallar](/hjalp/importmallar).
- **Exportera markerade** ger det som redan finns, i samma kolumner som mallen.
- **Ladda ned tomma mallar** ger mallarna för allt du har kryssat för på en gång.

Kryssa för en eller flera typer, eller klicka **Markera allt**. Med flera typer får du **en arbetsbok med ett blad per typ**. Väljer du formatet CSV blir exporten i stället en zip-fil med en CSV-fil per typ.

Exporten går att ändra i Excel och läsa in igen. Läser du in den utan att ha ändrat något, ändras ingenting.

Välj också:

- **Format** — **Excel (.xlsx)** eller **CSV**
- **Artiklar** — **Alla artiklar**, **Kopierat** (din egen lista från artikelregistret) eller **Urval** med artikelnummer, varugrupp och typ. Valet gäller det som hör till artiklar.
- **Bara aktiva**

Fler än 10 000 rader av en typ delas på flera blad, till exempel *Artiklar* och *Artiklar (2)*. Exporterar du bara den typen blir det i stället flera filer i en zip-fil. Släpp arbetsboken eller zip-filen som den är under **Importera**.

Skulle arbetsboken bli för stor för att läsas in igen får du en zip-fil med en arbetsbok per typ. Packa upp den och släpp några filer i taget, i samma ordning som under **Mallar och export**: grunddatan före artiklar, kunder och leverantörer.

Exporten av **Anställda** innehåller personnummer, adresser och löner. Ta bort filen när du är klar med den.

> **Exempel:** Alla hyllplan ska få ett nytt säkerhetslager. Kryssa för **Artiklar**, välj **Urval** och hyllplanens varugrupp, och exportera. Ändra kolumnen **Säkerhetslager** i Excel och släpp filen under **Importera**. Kontrollen visar bara säkerhetslagret under **Ändras**.

> **Exempel:** Du vill flytta registren till en ny installation. Klicka **Markera allt** och **Exportera markerade**. Släpp arbetsboken under **Importera** i den nya installationen: grunddatan, leverantörerna, artiklarna och kunderna läses in i rätt ordning. Två saker behöver finnas i förväg, eftersom de inte har någon importfil: **nummerserierna** som varugrupperna använder och **veckoschemana** som de anställda har. Lägg upp dem med samma namn och kod som förut. Saknas någon säger kontrollen vilken. Ordrar, fakturor och bokföring följer inte med.

## Logg

Loggen har en rad för varje importerad fil: när, vem, vilken fil och hur många poster som var nya, ändrades, togs bort eller hoppades över. Klicka på filens namn för att se vad som ändrades, med värdet före och efter. Listan kan sparas med **Exportera**.

Ändringarna sparas i 12 månader. Raden i loggen finns kvar efter det. Loggen visar att en anställds adress eller lön ändrades, men inte vad som stod där.

En import går inte att ångra med en knapp. Behöver du gå tillbaka visar loggen de gamla värdena, och en fil med dem kan läsas in igen.

> **Exempel:** Priset på en artikel ser konstigt ut. Sök fram importen i loggen, öppna den och titta under **Ändrade**: där står vad priset var före, vem som läste in filen och när.
