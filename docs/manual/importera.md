# Importera och exportera

Under **System → Importera och exportera** läser du in uppgifter från Excel eller ett annat system, hämtar mallar, exporterar det som redan finns och ser vad som har importerats. Bara administratörer kommer åt sidan. Knappen **Importera** i ett register, till exempel **Artikelregister**, **Kunder** eller **Lagerplatser**, öppnar samma sida.

Sidan har tre flikar:

- **Importera** — läs in filer
- **Mallar och export** — tomma mallar, och filer med det som redan finns
- **Logg** — alla importerade filer och vad de ändrade

## Så importerar du

1. **Filer.** Dra och släpp filerna på sidan, eller klicka **Välj filer**. Du kan släppa alla sorters filer på en gång, högst 30: artiklar, kunder, priser och lagersaldon. Varje fil känns igen på sina rubriker. Klicka **Kontrollera**.
2. **Kontrollera.** Du ser vad varje fil skulle ändra, innan något sparas. Klicka **Importera** när det stämmer.
3. **Resultat.** Du ser vad som blev inläst, fil för fil.

Excel (.xlsx) och CSV går att läsa. I en arbetsbok läses det första bladet. En fil får ha högst 10 000 rader och vara högst 20 MB.

> **Exempel:** Du byter från ett annat system och har fyra filer: leverantörer, artiklar, inköpspriser och lagersaldon. Släpp alla fyra på en gång. Filerna körs i rätt ordning av sig själva: leverantörerna före artiklarna, och saldona sist. Inköpspriserna hittar alltså artiklarna fast de skapas i samma omgång.

### Kontrollera filerna

Varje fil har en egen ruta med en sammanfattning, till exempel *3 nya · 12 ändras · 480 oförändrade · 2 fel*. Knapparna under visar raderna bakom siffrorna:

- **Fel** — rader som inte går att läsa in, och varför
- **Ändras** — vad som ändras, med värdet före och efter
- **Nya** — det som läggs till
- **Tas bort** — det som försvinner. Det händer där filen ersätter en hel uppsättning, till exempel ett staffelsteg som inte finns med i filen.
- **Varningar** — rader som läses in, men som du bör titta på
- **Hoppas över** — rader som inte läses in, och varför

Efter **Skapas samtidigt** står det som filen lägger upp på köpet, till exempel en ny enhet eller ett nytt betalningsvillkor.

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
3. Släpp den rättade filen på sidan. Den ersätter den gamla. Det gör också en fil av samma sort med samma namn.

Går kontrollen inte att genomföra, till exempel för att nätet är nere, står felet överst på sidan. Klicka **Kontrollera igen**.

Filer som ligger efter en fil med fel kontrolleras först när felet är rättat, eftersom de kan bero på den.

> **Exempel:** I en fil med 800 artiklar saknar två rader artikelnummer. Ladda ned filen med felen, fyll i numren på de två raderna och släpp filen igen. De andra 798 raderna behöver du inte röra.

### Ordningen

Filerna läses in i den här ordningen, hur de än släpps:

1. Leverantörer med kontakter, adresser och betaluppgifter
2. Produktionsgrupper, resurser och legoresurser
3. Lagerplatser, artiklar, enheter och alternativa platser
4. Operationer och struktur
5. Inköpspriser och prislistepriser
6. Kunder med kontakter och leveransadresser, och sedan kundpriser
7. Lagersaldon

Vad varje fil får innehålla, och reglerna för den, står i kapitlet den hör till: [Artiklar](/hjalp/artiklar#importera-alla-filer), [Lager](/hjalp/lager#importera-lagersaldon), [Inköp](/hjalp/inkop#importera-alla-leverantorsfiler), [Försäljning](/hjalp/forsaljning#importera-alla-kundfiler) och [Tillverkning](/hjalp/tillverkning#importera-resurser).

### Om importen stannar

Filerna läses in en i taget. Stannar importen på en fil är filerna före den inlästa, men inte den och inte de efter. Rätta felet, klicka **Importera fler filer** och släpp filerna igen. Du kan släppa alla: en fil som redan är inläst ändrar inget som stämmer.

Lämnar du sidan medan importen pågår läses filen som är på gång in, men inte de efter. Loggen visar vilka som hann med.

## Mallar och export

Filtyperna står i grupper, med en mening om vad varje fil är till för.

- **Ladda ned mall** ger en tom Excelfil med rätt rubriker och en förklaring av varje kolumn. Alla kolumner beskrivs också i [Importmallar](/hjalp/importmallar).
- **Exportera markerade** ger det som redan finns, i samma kolumner som mallen. Kryssa för en eller flera typer. Med flera typer får du en zip-fil med en fil per typ.

Exporten går att ändra i Excel och läsa in igen. Läser du in den utan att ha ändrat något, ändras ingenting.

Välj också:

- **Format** — **Excel (.xlsx)** eller **CSV**
- **Artiklar** — **Alla artiklar**, **Kopierat** (din egen lista från artikelregistret) eller **Urval** med artikelnummer, varugrupp och typ. Valet gäller det som hör till artiklar.
- **Bara aktiva**

En export på fler än 10 000 rader delas i flera filer i en zip-fil. Packa upp den och släpp alla filerna på en gång under **Importera**.

> **Exempel:** Alla hyllplan ska få ett nytt säkerhetslager. Kryssa för **Artiklar**, välj **Urval** och hyllplanens varugrupp, och exportera. Ändra kolumnen **Säkerhetslager** i Excel och släpp filen under **Importera**. Kontrollen visar bara säkerhetslagret under **Ändras**.

## Logg

Loggen har en rad för varje importerad fil: när, vem, vilken fil och hur många poster som var nya, ändrades, togs bort eller hoppades över. Klicka på filens namn för att se vad som ändrades, med värdet före och efter. Listan kan sparas med **Exportera**.

Ändringarna sparas i 12 månader. Raden i loggen finns kvar efter det.

En import går inte att ångra med en knapp. Behöver du gå tillbaka visar loggen de gamla värdena, och en fil med dem kan läsas in igen.

> **Exempel:** Priset på en artikel ser konstigt ut. Sök fram importen i loggen, öppna den och titta under **Ändrade**: där står vad priset var före, vem som läste in filen och när.
