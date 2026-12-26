// Every import type's columns, options and hints, and the order the types
// are committed in (IMPORT_COMMIT_ORDER mirrors packages/shared/src/import.ts
// — the web app cannot import @navet/shared). What a type is called on the
// page, and its group there, is importCatalog.ts.
import type { ImportOptionConfig } from "../components/import/ImportOptionsPanel";
import {
  ARTICLE_IMPORT_FIELDS,
  ARTICLE_LOCATION_IMPORT_FIELDS,
  ARTICLE_UNIT_IMPORT_FIELDS,
  BOM_IMPORT_FIELDS,
  CUSTOMER_CONTACT_IMPORT_FIELDS,
  CUSTOMER_DELIVERY_ADDRESS_IMPORT_FIELDS,
  CUSTOMER_IMPORT_FIELDS,
  CUSTOMER_PRICE_IMPORT_FIELDS,
  PRICE_LIST_PRICE_IMPORT_FIELDS,
  ROUTING_IMPORT_FIELDS,
  STOCK_BALANCE_IMPORT_FIELDS,
  STOCK_LOCATION_IMPORT_FIELDS,
  SUPPLIER_CONTACT_IMPORT_FIELDS,
  SUPPLIER_DELIVERY_ADDRESS_IMPORT_FIELDS,
  SUPPLIER_PAYMENT_IMPORT_FIELDS,
  SUPPLIER_IMPORT_FIELDS,
  SUPPLIER_PRICE_IMPORT_FIELDS,
  LEGO_WORK_CENTER_IMPORT_FIELDS,
  PRODUCTION_GROUP_IMPORT_FIELDS,
  WORK_CENTER_IMPORT_FIELDS,
  UNIT_IMPORT_FIELDS,
  ARTICLE_CODE_IMPORT_FIELDS,
  ARTICLE_GROUP_IMPORT_FIELDS,
  PACKAGE_TYPE_IMPORT_FIELDS,
  DELIVERY_TERM_IMPORT_FIELDS,
  PAYMENT_TERM_IMPORT_FIELDS,
  CARRIER_IMPORT_FIELDS,
  QUOTE_LOSS_REASON_IMPORT_FIELDS,
  DEVIATION_REASON_IMPORT_FIELDS,
  MATERIAL_IMPORT_FIELDS,
  EMPLOYEE_IMPORT_FIELDS,
  COST_CENTER_IMPORT_FIELDS,
  PROJECT_IMPORT_FIELDS,
  MEASURING_INSTRUMENT_IMPORT_FIELDS,
  type ImportFieldConfig,
} from "./importFields";

export interface ImportEntityConfig {
  entity: string;
  // Manual chapter for the HelpLink — "artiklar" unless the entity is
  // documented in the purchase/sales chapter (the price imports).
  chapter: "artiklar" | "inkop" | "forsaljning" | "lager" | "tillverkning" | "grunddata" | "lon" | "ekonomi" | "kvalitet";
  anchor: string;
  fields: ImportFieldConfig[];
  defaults?: Record<string, string>;
  /** What is worth knowing about the file, under Val för filen. */
  notice?: string;
  skipExistingHint: string;
  extraOptions?: ImportOptionConfig[];
}

// Mirrors ARTICLE_BOUND_EXPORT_ENTITIES in packages/shared/src/import.ts: the
// types whose export follows an article selection (Kopierat, Urval).
export const ARTICLE_BOUND_EXPORT_ENTITIES = [
  "articles",
  "articleUnits",
  "articleLocations",
  "routing",
  "bom",
  "supplierPrices",
  "priceListPrices",
  "customerPrices",
  "stockBalances",
];

// Mirrors IMPORT_COMMIT_ORDER in packages/shared/src/import.ts: the order
// files of several pages are committed in, each type after the ones it needs.
export const IMPORT_COMMIT_ORDER = [
  "costCenters",
  "units",
  "articleCodes",
  "packageTypes",
  "deliveryTerms",
  "paymentTerms",
  "carriers",
  "quoteLossReasons",
  "deviationReasons",
  "materials",
  "articleGroups",
  "suppliers",
  "supplierContacts",
  "supplierDeliveryAddresses",
  "supplierPayments",
  "productionGroups",
  "workCenters",
  "legoWorkCenters",
  "employees",
  "measuringInstruments",
  "stockLocations",
  "articles",
  "articleUnits",
  "articleLocations",
  "routing",
  "bom",
  "supplierPrices",
  "priceListPrices",
  "customers",
  "customerContacts",
  "customerDeliveryAddresses",
  "projects",
  "customerPrices",
  "stockBalances",
];

export const IMPORT_ENTITIES: Record<string, ImportEntityConfig> = {
  articles: {
    entity: "articles",
    chapter: "artiklar",
    anchor: "importera-artiklar",
    fields: ARTICLE_IMPORT_FIELDS,
    defaults: { articleType: "purchased" },
    skipExistingHint:
      "Artiklar som redan finns i artikelregistret uppdateras inte — de lämnas precis som de är och listas som överhoppade i resultatet. Utan kryss uppdateras de med filens värden.",
  },
  articleUnits: {
    entity: "articleUnits",
    chapter: "artiklar",
    anchor: "importera-alternativa-enheter",
    fields: ARTICLE_UNIT_IMPORT_FIELDS,
    notice:
      "Raden med omräkningsfaktor 1 är artikelns grundenhet och hoppas över — bara alternativa enheter importeras. Filens omräkningsfaktor (Omr.faktor) är antal grundenheter per alternativ enhet; gawd lagrar det omvända (alternativa enheter per grundenhet), så faktorn inverteras.",
    skipExistingHint:
      "Alternativa enheter som redan finns på artikeln behåller sin faktor. Utan kryss uppdateras faktorn med filens värde.",
  },
  routing: {
    entity: "routing",
    chapter: "artiklar",
    anchor: "importera-operationer",
    fields: ROUTING_IMPORT_FIELDS,
    skipExistingHint:
      "Operationer vars sekvensnummer redan finns på artikeln hoppas över i stället för att stoppa hela importen. Befintliga operationer ändras inte.",
    extraOptions: [
      {
        key: "updateExisting",
        label: "Uppdatera befintliga operationer",
        hint:
          "Operationer som redan finns på artikeln (samma sekvensnummer) skrivs över med filens resurs, tider, tidsenhet, Kalkyl, beskrivning, kommentar och packinstruktion i stället för att stoppa importen — så rättas en rutt som importerats med fel tidsenhet. Tomma textceller lämnar det sparade värdet orört. Frisläppta tillverkningsordrar påverkas inte. Kan inte kombineras med Hoppa över rader som redan finns.",
        exclusiveWithSkipExisting: true,
      },
      {
        key: "printCommentOnWorkCard",
        label: "Skriv ut kommentaren på arbetskortet",
        hint:
          "Kommentaren från filen (kolumnen Instruktion) skrivs ut på utskriften Skriv ut TO. Filen bär ingen egen kolumn för valet, så det gäller alla rader med kommentar. Utan kryss sparas kommentaren men syns bara på artikelkortet — den kan kryssas i per operation efteråt.",
      },
    ],
  },
  bom: {
    entity: "bom",
    chapter: "artiklar",
    anchor: "importera-artikelstruktur",
    fields: BOM_IMPORT_FIELDS,
    defaults: { articleType: "purchased" },
    skipExistingHint:
      "Komponenter som redan ligger i artikelns struktur hoppas över i stället för att stoppa hela importen. Befintliga strukturrader ändras inte.",
    extraOptions: [
      {
        key: "updateExisting",
        label: "Uppdatera befintliga strukturrader",
        hint:
          "Komponenter som redan ligger i artikelns struktur skrivs över med filens antal och enhet, operationskopplingen (när kolumnen Operation är mappad) och Pos. i stället för att stoppa importen. En tom Pos.-cell lämnar det sparade värdet orört. Frisläppta tillverkningsordrar påverkas inte. Kan inte kombineras med Hoppa över rader som redan finns.",
        exclusiveWithSkipExisting: true,
      },
      {
        key: "createMissingArticles",
        label: "Skapa saknade artiklar",
        hint:
          "Komponenter som inte finns i artikelregistret läggs upp automatiskt ur kolumnerna Artikelbenämning (komponenten), Komponentens artikeltyp, Enhet och Komponentens standardpris — i stället för att stoppa importen. Befintliga artiklar ändras aldrig, och den överordnade artikeln skapas aldrig.",
        revealsDefaults: ["articleType"],
      },
    ],
    notice:
      "Importera operationerna först om strukturraderna ska kopplas till en operation — kolumnen Operation slår upp sekvensnumret på artikelns befintliga rutt. Saknas operationen importeras raden ändå, utan koppling, och materialet dras vid slutrapporteringen. Samma komponent får förekomma flera gånger på en artikel (t.ex. olika Pos.) — raderna importeras var för sig och kontrollen varnar.",
  },
  supplierPrices: {
    entity: "supplierPrices",
    chapter: "inkop",
    anchor: "importera-inkopspriser",
    fields: SUPPLIER_PRICE_IMPORT_FIELDS,
    notice:
      "Två sorters prislistor läses: den vanliga listan (med Förvald = huvudleverantör) och den stafflade listan (Gränsvärde antal + den andra Pris-kolumnen som staffelpris). Rabatt räknas in i priset. Ställpris och Prisdatum importeras inte.",
    skipExistingHint:
      "Leverantörer som redan finns i artikelns katalog lämnas orörda, staffel inräknad. Utan kryss uppdateras pris, artikelnummer och huvudleverantör med filens värden.",
  },
  customerPrices: {
    entity: "customerPrices",
    chapter: "forsaljning",
    anchor: "importera-kundpriser",
    fields: CUSTOMER_PRICE_IMPORT_FIELDS,
    notice:
      "Priset sparas som kundens artikelpris (från antal 1). Den stafflade listan (Gränsvärde antal + Pris (staffling)) ger ett kundpris per steg och ersätter kundens tidigare staffel på artikeln; Pris 0 med staffel betyder inget eget pris under första steget. Rabatt räknas in i priset. Kundens artikelnummer sparas på kundkortet. Rader utan kund (Kundkoppling saknas) och rader med varken pris eller kundens artikelnummer hoppas över. Ställpris sparas på kundpriset och varje steg (kräver pris eller staffel på raden). Prisdatum importeras inte.",
    skipExistingHint:
      "Kunder som redan har ett pris (staffel inräknad) eller ett artikelnummer på artikeln behåller det. Utan kryss uppdateras de med filens värden.",
  },
  stockLocations: {
    entity: "stockLocations",
    chapter: "lager",
    anchor: "importera-lagerplatser",
    fields: STOCK_LOCATION_IMPORT_FIELDS,
    notice:
      "En rad per lagerplats, med Lager och Lagerplats som nyckel: en plats som saknas skapas (även lagret), en som finns får de celler filen fyller i. Tom cell lämnar fältet orört; en ny plats blir fast, aktiv och ospärrad. Exporten från Lager → Lagerplatser går att läsa in som den är. En plats med saldo kan inte inaktiveras, och en lagerplats kan inte byta namn genom filen — ett annat namn är en annan plats.",
    skipExistingHint:
      "Lagerplatser som redan finns lämnas precis som de är. Utan kryss uppdateras de med filens värden.",
  },
  articleLocations: {
    entity: "articleLocations",
    chapter: "lager",
    anchor: "importera-alternativa-lagerplatser",
    fields: ARTICLE_LOCATION_IMPORT_FIELDS,
    notice:
      "En rad per artikel och alternativ lagerplats; radernas ordning i filen blir platsernas ordning. Filen ersätter hela uppsättningen för varje artikel den nämner — artiklar som inte står i filen rörs inte. En rad utan lagerplats tömmer artikelns alternativa platser. Huvudplatsen sätts i artikelfilen.",
    skipExistingHint:
      "Artiklar som redan har alternativa lagerplatser behåller dem. Utan kryss ersätts de med filens.",
  },
  priceListPrices: {
    entity: "priceListPrices",
    chapter: "forsaljning",
    anchor: "importera-prislistepriser",
    fields: PRICE_LIST_PRICE_IMPORT_FIELDS,
    notice:
      "En rad per prislista, artikel och Från antal, med priset i prislistans valuta. En prislista som saknas skapas. Artikelns rader i prislistan ersätts av filens — artiklar som inte står i filen behåller sina priser. En prislistas valuta ändras inte av importen.",
    skipExistingHint:
      "Artiklar som redan har priser i prislistan behåller dem. Utan kryss ersätts de med filens.",
  },
  stockBalances: {
    entity: "stockBalances",
    chapter: "lager",
    anchor: "importera-lagersaldon",
    fields: STOCK_BALANCE_IMPORT_FIELDS,
    notice:
      "Antal är saldot på lagerplatsen efter importen, som vid en inventering: skillnaden mot dagens saldo bokas som en lagerjustering. Samma fil två gånger ändrar alltså inget. Lager och lagerplatser som saknas skapas. En ökning värderas till À-pris, annars artikelns standardkostnad.",
    skipExistingHint:
      "Lagerplatser där artikeln redan har ett saldo lämnas orörda och listas som överhoppade. Utan kryss sätts saldot till filens antal.",
  },
  customers: {
    entity: "customers",
    chapter: "forsaljning",
    anchor: "importera-kunder",
    fields: CUSTOMER_IMPORT_FIELDS,
    skipExistingHint:
      "Kunder som redan finns i registret uppdateras inte — de lämnas precis som de är och listas som överhoppade i resultatet. Utan kryss uppdateras de med filens värden. Lämna rutan avmarkerad för Övrigt-, Postadress- och Fakturaadress-filerna — de uppdaterar kunderna som Lista-filen skapar, och deras fält skrivs annars aldrig in.",
  },
  customerContacts: {
    entity: "customerContacts",
    chapter: "forsaljning",
    anchor: "importera-kunder",
    fields: CUSTOMER_CONTACT_IMPORT_FIELDS,
    skipExistingHint:
      "Kontakter som redan finns hos kunden (samma namn) hoppas alltid över och listas i resultatet, med eller utan kryss. Befintliga kontakter ändras aldrig — det finns ingen uppdatering, bara skapande.",
  },
  customerDeliveryAddresses: {
    entity: "customerDeliveryAddresses",
    chapter: "forsaljning",
    anchor: "importera-kunder",
    fields: CUSTOMER_DELIVERY_ADDRESS_IMPORT_FIELDS,
    notice: "En adress som är identisk med kundens egen adress hoppas alltid över.",
    skipExistingHint:
      "Leveransadresser som redan finns på kunden (samma adress, postnummer, ort och land) hoppas alltid över och listas i resultatet, med eller utan kryss. Befintliga leveransadresser ändras aldrig.",
    extraOptions: [
      {
        key: "setAsDefault",
        label: "Sätt som förvald leveransadress",
        hint:
          "En kund som ännu inte har någon förvald leveransadress får sin första importerade adress som förvald. En kund som redan har en förvald behåller den — importen sätter aldrig en ny förvald adress åt en kund som redan har en. Är kolumnen Förvald mappad avgör den per rad i stället.",
        defaultChecked: true,
      },
    ],
  },
  suppliers: {
    entity: "suppliers",
    chapter: "inkop",
    anchor: "importera-leverantorer",
    fields: SUPPLIER_IMPORT_FIELDS,
    skipExistingHint:
      "Leverantörer som redan finns i registret uppdateras inte — de lämnas precis som de är och listas som överhoppade i resultatet. Utan kryss uppdateras de med filens värden. Lämna rutan avmarkerad för Övrigt- och Postadress-filerna — de uppdaterar leverantörerna som den första filen skapar, och deras fält skrivs annars aldrig in.",
  },
  supplierContacts: {
    entity: "supplierContacts",
    chapter: "inkop",
    anchor: "importera-leverantorer",
    fields: SUPPLIER_CONTACT_IMPORT_FIELDS,
    skipExistingHint:
      "Kontakter som redan finns hos leverantören (samma namn) hoppas alltid över och listas i resultatet, med eller utan kryss. Befintliga kontakter ändras aldrig — det finns ingen uppdatering, bara skapande.",
  },
  supplierDeliveryAddresses: {
    entity: "supplierDeliveryAddresses",
    chapter: "inkop",
    anchor: "importera-leverantorer",
    fields: SUPPLIER_DELIVERY_ADDRESS_IMPORT_FIELDS,
    notice: "En adress som är identisk med leverantörens egen adress hoppas alltid över.",
    skipExistingHint:
      "Leveransadresser som redan finns på leverantören (samma adress, postnummer och ort) hoppas alltid över och listas i resultatet, med eller utan kryss. Befintliga leveransadresser ändras aldrig.",
    extraOptions: [
      {
        key: "setAsDefault",
        label: "Sätt som förvald leveransadress",
        hint:
          "En leverantör som ännu inte har någon förvald leveransadress får sin första importerade adress som förvald. En leverantör som redan har en förvald behåller den — importen sätter aldrig en ny förvald adress åt en leverantör som redan har en.",
        defaultChecked: true,
      },
    ],
  },
  supplierPayments: {
    entity: "supplierPayments",
    chapter: "inkop",
    anchor: "importera-betaluppgifter",
    fields: SUPPLIER_PAYMENT_IMPORT_FIELDS,
    notice:
      "En rad per leverantör. Tom cell lämnar fältet orört. Bara de leverantörer du godkänner i listan sparas, och varje ändring står i händelseloggen.",
    skipExistingHint: "Leverantörer som redan har betaluppgifter lämnas precis som de är.",
  },
  productionGroups: {
    entity: "productionGroups",
    chapter: "tillverkning",
    anchor: "importera-resurser",
    fields: PRODUCTION_GROUP_IMPORT_FIELDS,
    notice:
      "En avdelning i filen blir en produktionsgrupp. Har filen en rad per resurs importeras varje avdelning en gång.",
    skipExistingHint:
      "Produktionsgrupper som redan finns (samma kod) uppdateras inte. Utan kryss uppdateras namnet med filens värde.",
  },
  workCenters: {
    entity: "workCenters",
    chapter: "tillverkning",
    anchor: "importera-resurser",
    fields: WORK_CENTER_IMPORT_FIELDS,
    notice:
      "En resurs har ett tresiffrigt nummer. Har filen en kolumn Kostnadsrad importeras bara raden Ordinarie per resurs. Avdelningar som saknas skapas som produktionsgrupper.",
    skipExistingHint:
      "Resurser som redan finns (samma nummer) uppdateras inte. Utan kryss uppdateras de med filens ifyllda värden; tomma celler skriver aldrig över.",
  },
  legoWorkCenters: {
    entity: "legoWorkCenters",
    chapter: "tillverkning",
    anchor: "importera-resurser",
    fields: LEGO_WORK_CENTER_IMPORT_FIELDS,
    notice: "Legoresursens leverantör måste finnas, eller finnas med i en leverantörsfil bland filerna.",
    skipExistingHint:
      "Legoresurser som redan finns (samma nummer) uppdateras inte. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  units: {
    entity: "units",
    chapter: "grunddata",
    anchor: "importera-grunddata",
    fields: UNIT_IMPORT_FIELDS,
    notice:
      "En rad per enhet. Finns enhetskoden redan uppdateras de celler filen fyller i, annars skapas enheten. Artiklarnas alternativa enheter med omräkningsfaktor är en egen filtyp: Alternativa enheter.",
    skipExistingHint: "Poster som redan finns (samma kod) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  articleCodes: {
    entity: "articleCodes",
    chapter: "grunddata",
    anchor: "importera-grunddata",
    fields: ARTICLE_CODE_IMPORT_FIELDS,
    skipExistingHint: "Poster som redan finns (samma kod) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  articleGroups: {
    entity: "articleGroups",
    chapter: "grunddata",
    anchor: "importera-grunddata",
    fields: ARTICLE_GROUP_IMPORT_FIELDS,
    notice:
      "En rad per varugrupp. Nummerserien och kostnadsstället måste finnas. Momssatsen gäller alla artiklar i gruppen, och ett ändrat påslag slår på försäljningspriserna som räknas med påslag.",
    skipExistingHint: "Poster som redan finns (samma kod) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  packageTypes: {
    entity: "packageTypes",
    chapter: "grunddata",
    anchor: "importera-grunddata",
    fields: PACKAGE_TYPE_IMPORT_FIELDS,
    skipExistingHint: "Poster som redan finns (samma kod) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  deliveryTerms: {
    entity: "deliveryTerms",
    chapter: "grunddata",
    anchor: "importera-grunddata",
    fields: DELIVERY_TERM_IMPORT_FIELDS,
    skipExistingHint: "Poster som redan finns (samma kod) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  paymentTerms: {
    entity: "paymentTerms",
    chapter: "grunddata",
    anchor: "importera-grunddata",
    fields: PAYMENT_TERM_IMPORT_FIELDS,
    notice:
      "En rad per betalningsvillkor. Bara ett villkor vars kod är ett antal dagar (30) ger en förfallodag på fakturan.",
    skipExistingHint: "Poster som redan finns (samma kod) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  carriers: {
    entity: "carriers",
    chapter: "grunddata",
    anchor: "importera-grunddata",
    fields: CARRIER_IMPORT_FIELDS,
    skipExistingHint: "Poster som redan finns (samma kod) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  quoteLossReasons: {
    entity: "quoteLossReasons",
    chapter: "grunddata",
    anchor: "importera-grunddata",
    fields: QUOTE_LOSS_REASON_IMPORT_FIELDS,
    skipExistingHint: "Poster som redan finns (samma kod) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  deviationReasons: {
    entity: "deviationReasons",
    chapter: "grunddata",
    anchor: "importera-grunddata",
    fields: DEVIATION_REASON_IMPORT_FIELDS,
    notice:
      "En rad per orsak. En ny orsak måste gälla minst ett av kund, leverantör, internt och kassation.",
    skipExistingHint: "Poster som redan finns (samma kod) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  materials: {
    entity: "materials",
    chapter: "artiklar",
    anchor: "importera-material",
    fields: MATERIAL_IMPORT_FIELDS,
    notice:
      "En rad per material, med benämningen som nyckel. Har flera material samma benämning avgör materialnumret. Rader för gawds egna material skrivs också över, och det du ändrar ligger kvar när materiallistan hämtas igen.",
    skipExistingHint: "Material som redan finns lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  employees: {
    entity: "employees",
    chapter: "lon",
    anchor: "importera-anstallda",
    fields: EMPLOYEE_IMPORT_FIELDS,
    notice:
      "En rad per anställd. Förvalda stationer och veckoscheman måste finnas. PIN-kod, inloggning och saldon följer inte med filen, och en anonymiserad anställd kan inte ändras. Filen innehåller personuppgifter — ta bort den när du är klar.",
    skipExistingHint: "Anställda som redan finns (samma nummer) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  measuringInstruments: {
    entity: "measuringInstruments",
    chapter: "kvalitet",
    anchor: "importera-matinstrument",
    fields: MEASURING_INSTRUMENT_IMPORT_FIELDS,
    notice:
      "En rad per mätinstrument. Ett nyare datum i Senast kalibrerad läggs till som en kalibrering, godkänd om inte Resultat säger något annat, och en ny innehavare får instrumentet från i dag. Innehavaren måste finnas bland de anställda. Spärr, kassering, äldre kalibreringar och intyg följer inte med filen.",
    skipExistingHint: "Mätinstrument som redan finns (samma nummer) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  costCenters: {
    entity: "costCenters",
    chapter: "ekonomi",
    anchor: "importera-kostnadsstallen-och-projekt",
    fields: COST_CENTER_IMPORT_FIELDS,
    skipExistingHint: "Kostnadsställen som redan finns (samma kod) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
  projects: {
    entity: "projects",
    chapter: "ekonomi",
    anchor: "importera-kostnadsstallen-och-projekt",
    fields: PROJECT_IMPORT_FIELDS,
    notice:
      "En rad per projekt. Kunden måste finnas, eller finnas med i en kundfil bland filerna.",
    skipExistingHint: "Projekt som redan finns (samma kod) lämnas precis som de är. Utan kryss uppdateras de med filens ifyllda värden.",
  },
};

// Excel templates, served statically from public/importmallar (generated by
// `npm run generate:import-templates -w apps/api`). Keyed by import entity for
// every import page, not just the article ones.
export const IMPORT_TEMPLATE_FILES: Record<string, string> = {
  articles: "importmall-artiklar.xlsx",
  articleUnits: "importmall-enheter.xlsx",
  routing: "importmall-operationer.xlsx",
  bom: "importmall-struktur.xlsx",
  supplierPrices: "importmall-inkopspriser.xlsx",
  customerPrices: "importmall-kundpriser.xlsx",
  stockBalances: "importmall-lagersaldon.xlsx",
  stockLocations: "importmall-lagerplatser.xlsx",
  articleLocations: "importmall-alternativaplatser.xlsx",
  priceListPrices: "importmall-prislistepriser.xlsx",
  customers: "importmall-kunder.xlsx",
  customerContacts: "importmall-kundkontakter.xlsx",
  customerDeliveryAddresses: "importmall-kundadresser.xlsx",
  suppliers: "importmall-leverantorer.xlsx",
  supplierContacts: "importmall-leverantorskontakter.xlsx",
  supplierDeliveryAddresses: "importmall-leverantorsadresser.xlsx",
  supplierPayments: "importmall-betaluppgifter.xlsx",
  workCenters: "importmall-resurser.xlsx",
  legoWorkCenters: "importmall-legoresurser.xlsx",
  productionGroups: "importmall-produktionsgrupper.xlsx",
  units: "importmall-enhetsregister.xlsx",
  articleCodes: "importmall-artikelkoder.xlsx",
  articleGroups: "importmall-varugrupper.xlsx",
  packageTypes: "importmall-kollityper.xlsx",
  deliveryTerms: "importmall-leveransvillkor.xlsx",
  paymentTerms: "importmall-betalningsvillkor.xlsx",
  carriers: "importmall-speditorer.xlsx",
  quoteLossReasons: "importmall-forlustorsaker.xlsx",
  deviationReasons: "importmall-kvalitetsorsaker.xlsx",
  materials: "importmall-material.xlsx",
  employees: "importmall-anstallda.xlsx",
  measuringInstruments: "importmall-matinstrument.xlsx",
  costCenters: "importmall-kostnadsstallen.xlsx",
  projects: "importmall-projekt.xlsx",
};
