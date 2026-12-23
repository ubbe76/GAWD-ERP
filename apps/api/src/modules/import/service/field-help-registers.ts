// Field help for the grunddata types (steg 3): the registers keyed on a code,
// the materials, the employees, the kostnadsställen and the projects. Part of
// IMPORT_FIELD_HELP (field-help.ts — read its head first: one source for the
// templates, the wizard and the manual); a file of its own only for its size.
//
// Every key column has a heading of its OWN (Enhetskod, Speditörskod …):
// that is how a CSV of "code, name" is told apart (detect-registers.ts).
import type { ImportEntity } from "@navet/shared";
import type { FieldHelpEntry } from "./field-help.js";

const DECIMAL = "decimalkomma eller punkt";
const YES_NO = "Ja/Nej, 1/0 eller true/false";
const UNTOUCHED = "Tom cell lämnar fältet orört på en befintlig post.";

function code(header: string, what: string, max: number, example: string, extra = ""): FieldHelpEntry {
  return {
    field: "code",
    label: header,
    required: true,
    header,
    text: true,
    description: `${what}, max ${max} tecken. Finns koden redan uppdateras posten, annars skapas en ny. Koden kan inte bytas genom filen.${extra}`,
    example,
  };
}

function name(example: string, header = "Benämning"): FieldHelpEntry {
  return {
    field: "name",
    label: header,
    required: false,
    header,
    description: `Max 100 tecken. Två poster kan inte ha samma benämning. En ny post utan benämning får koden som benämning. ${UNTOUCHED}`,
    example,
  };
}

function nameEn(example: string): FieldHelpEntry {
  return {
    field: "nameEn",
    label: "Benämning (engelska)",
    required: false,
    header: "Benämning (engelska)",
    description: `Skrivs på engelska dokument, max 100 tecken. Saknas den används den svenska. ${UNTOUCHED}`,
    example,
  };
}

function active(what: string): FieldHelpEntry {
  return {
    field: "active",
    label: "Aktiv",
    required: false,
    header: "Aktiv",
    description: `${YES_NO}. ${what} En ny post blir aktiv om cellen är tom. ${UNTOUCHED}`,
    example: "Ja",
  };
}

const packageMeasure = (field: string, header: string, example: string, what: string): FieldHelpEntry => ({
  field,
  label: header,
  required: false,
  header,
  description: `${what}, 0 eller mer, ${DECIMAL}. ${UNTOUCHED}`,
  example,
});

const applies = (field: string, header: string, what: string, example: string): FieldHelpEntry => ({
  field,
  label: header,
  required: false,
  header,
  description: `${YES_NO}. ${what} En orsak måste gälla minst ett av kund, leverantör, internt och kassation. ${UNTOUCHED}`,
  example,
});

const markup = (field: string, header: string, what: string): FieldHelpEntry => ({
  field,
  label: header,
  required: false,
  header,
  text: true,
  description: `${what} i procent, 0–1000, ${DECIMAL}. En ny varugrupp utan värde följer företagets påslag. ${UNTOUCHED}`,
  example: "15",
});

export type RegisterHelpEntity = Extract<
  ImportEntity,
  | "units"
  | "articleCodes"
  | "packageTypes"
  | "deliveryTerms"
  | "paymentTerms"
  | "carriers"
  | "quoteLossReasons"
  | "deviationReasons"
  | "articleGroups"
  | "materials"
  | "employees"
  | "costCenters"
  | "projects"
>;

export const REGISTER_FIELD_HELP: Record<RegisterHelpEntity, FieldHelpEntry[]> = {
  units: [
    code("Enhetskod", "Enhetens kod, som den skrivs på artiklar och dokument", 20, "st"),
    name("Styck"),
    {
      field: "codeEn",
      label: "Kod (engelska)",
      required: false,
      header: "Kod (engelska)",
      description: `Enhetens kod på engelska dokument, max 20 tecken. Saknas den används den svenska koden. ${UNTOUCHED}`,
      example: "pcs",
    },
  ],
  articleCodes: [
    code("Artikelkod", "Artikelkodens kod", 20, "RF"),
    name("Rostfritt"),
    {
      field: "description",
      label: "Beskrivning",
      required: false,
      header: "Beskrivning",
      description: `Fri text, max 300 tecken. ${UNTOUCHED}`,
      example: "Artiklar i rostfritt stål",
    },
  ],
  packageTypes: [
    code("Kollitypskod", "Kollitypens kod", 20, "EUR"),
    name("EUR-pall"),
    {
      field: "parcelKind",
      label: "Kolliart",
      required: false,
      header: "Kolliart",
      description: `Paket eller Pall. En ny kollityp utan värde blir Paket. ${UNTOUCHED}`,
      example: "Pall",
    },
    packageMeasure("lengthMm", "Längd (mm)", "1200", "Förvald längd i millimeter"),
    packageMeasure("widthMm", "Bredd (mm)", "800", "Förvald bredd i millimeter"),
    packageMeasure("heightMm", "Höjd (mm)", "1000", "Förvald höjd i millimeter"),
    packageMeasure("tareWeight", "Egenvikt (kg)", "25", "Emballagets egen vikt i kilo"),
    packageMeasure("loadingMeters", "Flakmeter", "0,4", "Flakmeter per kolli"),
    {
      field: "stackable",
      label: "Stapelbar",
      required: false,
      header: "Stapelbar",
      description: `${YES_NO}. En ny kollityp utan värde är inte stapelbar. ${UNTOUCHED}`,
      example: "Nej",
    },
  ],
  deliveryTerms: [
    code("Leveransvillkorskod", "Leveransvillkorets kod", 20, "FCA"),
    name("Fritt fraktföraren"),
    nameEn("Free carrier"),
    {
      field: "description",
      label: "Förklaring",
      required: false,
      header: "Förklaring",
      description: `Förklarar villkoret, max 300 tecken. ${UNTOUCHED}`,
      example: "Säljaren lämnar varan till köparens fraktförare",
    },
  ],
  paymentTerms: [
    code(
      "Betalningsvillkorskod",
      "Betalningsvillkorets kod",
      20,
      "30",
      " Är koden ett antal dagar (30) räknas förfallodagen ur den."
    ),
    name("30 dagar netto"),
    nameEn("30 days net"),
  ],
  carriers: [code("Speditörskod", "Speditörens kod", 20, "BIL"), name("Egen bil")],
  quoteLossReasons: [
    code("Förlustorsakskod", "Orsakens kod, bokstäverna A–Z och siffror", 10, "PRIS"),
    name("Priset"),
    active("En inaktiv orsak går inte att välja på nya offerter."),
  ],
  deviationReasons: [
    code("Kvalitetsorsakskod", "Orsakens kod, bokstäverna A–Z och siffror", 10, "MATT"),
    name("Måttfel"),
    nameEn("Dimensional error"),
    applies("appliesCustomer", "Gäller kund", "Orsaken går att välja på kundreklamationer.", "Ja"),
    applies("appliesSupplier", "Gäller leverantör", "Orsaken går att välja på leverantörsreklamationer.", "Ja"),
    applies("appliesInternal", "Gäller internt", "Orsaken går att välja på interna avvikelser.", "Ja"),
    applies("appliesScrap", "Gäller kassation", "Orsaken går att välja när en operation rapporteras med kassation.", "Nej"),
    active("En inaktiv orsak går inte att välja på nya ärenden."),
  ],
  articleGroups: [
    code("Varugruppskod", "Varugruppens kod, 1–4 siffror", 4, "10"),
    name("Diskbänkar", "Namn"),
    {
      field: "description",
      label: "Beskrivning",
      required: false,
      header: "Beskrivning",
      description: `Fri text, max 500 tecken. ${UNTOUCHED}`,
      example: "Egna diskbänkar och tillbehör",
    },
    {
      field: "vatRate",
      label: "Momssats (%)",
      required: false,
      header: "Momssats (%)",
      text: true,
      description: `25, 12, 6 eller 0. Gäller alla artiklar i gruppen. En ny varugrupp utan värde får 25. ${UNTOUCHED}`,
      example: "25",
    },
    {
      field: "numberSeries",
      label: "Nummerserie",
      required: false,
      header: "Nummerserie",
      description: `Namnet på artikelnummerserien som nya artiklar i gruppen får sitt nummer ur. Serien måste finnas under System → Nummerserier. ${UNTOUCHED}`,
      example: "Köpartiklar",
    },
    {
      field: "costCenterCode",
      label: "Kostnadsställe",
      required: false,
      header: "Kostnadsställe",
      text: true,
      description: `Koden på kostnadsstället som föreslås på fakturarader i gruppen. Kostnadsstället måste finnas och vara aktivt. ${UNTOUCHED}`,
      example: "100",
    },
    markup("generalMarkupPercent", "Generellt påslag (%)", "Varugruppens generella påslag"),
    markup("materialMarkupPercent", "Materialpåslag (%)", "Varugruppens materialpåslag"),
  ],
  materials: [
    {
      field: "name",
      label: "Benämning",
      required: true,
      header: "Benämning",
      description:
        "Materialets benämning, max 100 tecken. Finns den redan uppdateras materialet, annars skapas ett nytt. Har flera material samma benämning avgör Materialnummer vilket raden gäller. Benämningen kan inte bytas genom filen.",
      example: "X5CrNi18-10",
    },
    {
      field: "materialNumber",
      label: "Materialnummer",
      required: false,
      header: "Materialnummer",
      text: true,
      description: `Materialets nummer (W.nr), max 20 tecken. ${UNTOUCHED}`,
      example: "1.4301",
    },
    {
      field: "standardCode",
      label: "Standard",
      required: false,
      header: "Standard",
      description: `Standarden som materialet beskrivs i, max 50 tecken. ${UNTOUCHED}`,
      example: "EN 10088-2",
    },
    {
      field: "designations",
      label: "Andra beteckningar",
      required: false,
      header: "Andra beteckningar",
      description: `Materialets namn i andra standarder, standarden först och semikolon mellan dem, högst 20. En ifylld cell ersätter alla beteckningar på materialet. ${UNTOUCHED}`,
      example: "AISI 304; SS 2333",
    },
    {
      field: "category",
      label: "Kategori",
      required: false,
      header: "Kategori",
      description: `Fri gruppering i materialregistret, max 50 tecken. ${UNTOUCHED}`,
      example: "Rostfritt stål",
    },
    {
      field: "physicalDensity",
      label: "Fysisk densitet (kg/dm³)",
      required: false,
      header: "Fysisk densitet (kg/dm³)",
      description: `Materialets verkliga densitet, större än 0, ${DECIMAL}. ${UNTOUCHED}`,
      example: "7,9",
    },
    {
      field: "tradeDensity",
      label: "Handelsdensitet (kg/dm³)",
      required: false,
      header: "Handelsdensitet (kg/dm³)",
      description: `Densiteten som stålhandeln räknar teoretisk vikt med, större än 0, ${DECIMAL}. ${UNTOUCHED}`,
      example: "8",
    },
    active("Ett inaktivt material går inte att välja på nya artiklar."),
  ],
  employees: [
    {
      field: "employeeNumber",
      label: "Anställningsnummer",
      required: true,
      header: "Anställningsnummer",
      text: true,
      description:
        "Den anställdas unika nummer, max 50 tecken. Finns numret redan uppdateras den anställda, annars skapas en ny. Numret kan inte bytas genom filen.",
      example: "104",
    },
    {
      field: "name",
      label: "Namn",
      required: false,
      header: "Namn",
      description: `Max 255 tecken. Krävs för en ny anställd. ${UNTOUCHED}`,
      example: "Kim Exempel",
    },
    active("En inaktiv anställd kan inte stämpla in."),
    {
      field: "phone",
      label: "Telefon",
      required: false,
      header: "Telefon",
      text: true,
      description: `Max 50 tecken. ${UNTOUCHED}`,
      example: "070-123 45 67",
    },
    {
      field: "email",
      label: "E-post",
      required: false,
      header: "E-post",
      description: `En giltig e-postadress, max 255 tecken. ${UNTOUCHED}`,
      example: "kim@example.com",
    },
    {
      field: "address",
      label: "Adress",
      required: false,
      header: "Adress",
      description: `Max 255 tecken. ${UNTOUCHED}`,
      example: "Verkstadsgatan 4",
    },
    {
      field: "postalCode",
      label: "Postnummer",
      required: false,
      header: "Postnummer",
      text: true,
      description: `Max 20 tecken. ${UNTOUCHED}`,
      example: "123 45",
    },
    {
      field: "city",
      label: "Ort",
      required: false,
      header: "Ort",
      description: `Max 100 tecken. ${UNTOUCHED}`,
      example: "Storstad",
    },
    {
      field: "workCenterCodes",
      label: "Förvalda stationer",
      required: false,
      header: "Förvalda stationer",
      text: true,
      description: `Resursernas nummer med komma mellan. Resurserna måste finnas. En ifylld cell ersätter alla förvalda stationer. ${UNTOUCHED}`,
      example: "110, 120",
    },
    {
      field: "personalIdentityNumber",
      label: "Personnummer",
      required: false,
      header: "Personnummer",
      text: true,
      description: `ÅÅMMDD-XXXX eller ÅÅÅÅMMDD-XXXX, med eller utan bindestreck. ${UNTOUCHED}`,
      example: "19900101-0000",
    },
    {
      field: "employedFrom",
      label: "Anställd från",
      required: false,
      header: "Anställd från",
      text: true,
      description: `Datum, ÅÅÅÅ-MM-DD. ${UNTOUCHED}`,
      example: "2024-08-01",
    },
    {
      field: "employedTo",
      label: "Anställd till",
      required: false,
      header: "Anställd till",
      text: true,
      description: `Datum, ÅÅÅÅ-MM-DD. ${UNTOUCHED}`,
      example: "2026-12-31",
    },
    {
      field: "employmentType",
      label: "Anställningsform",
      required: false,
      header: "Anställningsform",
      description: `Timlön eller Månadslön. Avgör hur Lön läses. ${UNTOUCHED}`,
      example: "Månadslön",
    },
    {
      field: "wage",
      label: "Lön (kr)",
      required: false,
      header: "Lön (kr)",
      description: `Kronor per timme eller per månad efter Anställningsform, 0 eller mer, ${DECIMAL}. ${UNTOUCHED}`,
      example: "32000",
    },
    {
      field: "weeklyHours",
      label: "Veckoarbetstid (timmar)",
      required: false,
      header: "Veckoarbetstid (timmar)",
      text: true,
      description: `Timmar per vecka, 0–168: 38,25 eller 38:15. ${UNTOUCHED}`,
      example: "40",
    },
    {
      field: "overtimeCompensation",
      label: "Övertidsersättning",
      required: false,
      header: "Övertidsersättning",
      description: `Utbetalning eller Komptid. En ny anställd utan värde får Utbetalning. ${UNTOUCHED}`,
      example: "Utbetalning",
    },
    {
      field: "weekScheduleCode",
      label: "Standardveckoschema",
      required: false,
      header: "Standardveckoschema",
      text: true,
      description: `Koden på ett veckoschema som finns under Personal & lön. ${UNTOUCHED}`,
      example: "DAG",
    },
    {
      field: "atfMode",
      label: "ATF: uttagsläge",
      required: false,
      header: "ATF: uttagsläge",
      description: `Tidbank eller Veckouttag. En ny anställd utan värde får Tidbank. ${UNTOUCHED}`,
      example: "Tidbank",
    },
    {
      field: "atfMinutesPerWeek",
      label: "ATF per vecka (minuter)",
      required: false,
      header: "ATF per vecka (minuter)",
      text: true,
      description: `Hela minuter per vecka, 0–600: 72 eller 1:12. En anställd utan värde följer systemets inställning. ${UNTOUCHED}`,
      example: "72",
    },
    {
      field: "atfStartDate",
      label: "ATF: intjäning från",
      required: false,
      header: "ATF: intjäning från",
      text: true,
      description: `Datum, ÅÅÅÅ-MM-DD. Utan datum tjänas ingen ATF in. ${UNTOUCHED}`,
      example: "2024-08-01",
    },
  ],
  costCenters: [
    code("Kostnadsställekod", "Kostnadsställets kod", 20, "100"),
    {
      ...name("Verkstaden", "Namn"),
      description: `Max 100 tecken. Ett nytt kostnadsställe utan namn får koden som namn. ${UNTOUCHED}`,
    },
    active("Ett inaktivt kostnadsställe går inte att välja på nya rader."),
  ],
  projects: [
    code("Projektkod", "Projektets kod", 20, "P26-01"),
    {
      ...name("Skolkök Storstad", "Namn"),
      description: `Max 100 tecken. Ett nytt projekt utan namn får koden som namn. ${UNTOUCHED}`,
    },
    {
      field: "customerNumber",
      label: "Kundnummer",
      required: false,
      header: "Kundnummer",
      text: true,
      description: `Numret på kunden som projektet drivs för. Kunden måste finnas i kundregistret. ${UNTOUCHED}`,
      example: "1001",
    },
    {
      field: "startDate",
      label: "Startdatum",
      required: false,
      header: "Startdatum",
      text: true,
      description: `Datum, ÅÅÅÅ-MM-DD. ${UNTOUCHED}`,
      example: "2026-09-01",
    },
    {
      field: "endDate",
      label: "Slutdatum",
      required: false,
      header: "Slutdatum",
      text: true,
      description: `Datum, ÅÅÅÅ-MM-DD, tidigast startdatumet. ${UNTOUCHED}`,
      example: "2027-03-31",
    },
    {
      field: "status",
      label: "Status",
      required: false,
      header: "Status",
      description: `Öppet eller Stängt. Ett stängt projekt går inte att välja på nya rader. Ett nytt projekt utan värde är öppet. ${UNTOUCHED}`,
      example: "Öppet",
    },
    active("Ett inaktivt projekt går inte att välja på nya rader."),
  ],
};
