// Every import type on the page Importera och exportera, in the groups the
// page shows them in: what the file is called there and, in one sentence,
// what it is for. The columns, options and hints are the type's own
// (importEntities.ts).
import { IMPORT_COMMIT_ORDER, IMPORT_ENTITIES, type ImportEntityConfig } from "./importEntities";

export interface ImportCatalogType {
  entity: string;
  /** The name on this page — "Kundkontakter", where the type's own label may be just "Kontakter". */
  label: string;
  about: string;
}

export interface ImportCatalogGroup {
  title: string;
  types: ImportCatalogType[];
}

export const IMPORT_CATALOG: ImportCatalogGroup[] = [
  {
    title: "Artiklar",
    types: [
      { entity: "articles", label: "Artiklar", about: "Artikelregistret: benämning, typ, priser och planering." },
      { entity: "articleUnits", label: "Alternativa enheter", about: "Andra enheter än artikelns grundenhet, med omräkningsfaktor." },
      { entity: "routing", label: "Operationer", about: "Beredningens operationer med resurs och tider." },
      { entity: "bom", label: "Struktur", about: "Vilka komponenter och hur mycket material artikeln består av." },
    ],
  },
  {
    title: "Lager",
    types: [
      { entity: "stockLocations", label: "Lagerplatser", about: "Lager och platser, även tomma, fasta och spärrade." },
      { entity: "articleLocations", label: "Alternativa platser", about: "Fler platser än huvudplatsen där artikeln får ligga, i ordning." },
      { entity: "stockBalances", label: "Lagersaldon", about: "Antal per artikel och plats, som vid en inventering." },
    ],
  },
  {
    title: "Kunder och försäljningspriser",
    types: [
      { entity: "customers", label: "Kunder", about: "Kundregistret: adresser, villkor, språk och rabatt." },
      { entity: "customerContacts", label: "Kundkontakter", about: "Kontaktpersoner hos kunderna." },
      { entity: "customerDeliveryAddresses", label: "Kundernas leveransadresser", about: "Fler leveransadresser än kundens egen." },
      { entity: "priceListPrices", label: "Prislistepriser", about: "Prislistorna och deras priser, även staffling." },
      { entity: "customerPrices", label: "Kundpriser", about: "Avtalade priser per kund och kundens artikelnummer." },
    ],
  },
  {
    title: "Leverantörer och inköpspriser",
    types: [
      { entity: "suppliers", label: "Leverantörer", about: "Leverantörsregistret: adresser, villkor och språk." },
      { entity: "supplierContacts", label: "Leverantörskontakter", about: "Kontaktpersoner hos leverantörerna." },
      { entity: "supplierDeliveryAddresses", label: "Leverantörernas adresser", about: "Fler adresser än leverantörens egen." },
      { entity: "supplierPayments", label: "Betaluppgifter", about: "Bankgiro, konton och IBAN. Varje leverantör godkänns för sig." },
      { entity: "supplierPrices", label: "Inköpspriser", about: "Leverantörernas priser och artikelnummer, även staffling." },
    ],
  },
  {
    title: "Tillverkning",
    types: [
      { entity: "productionGroups", label: "Produktionsgrupper", about: "Avdelningarna som resurserna hör till." },
      { entity: "workCenters", label: "Resurser", about: "Maskiner och arbetsplatser med timkostnad." },
      { entity: "legoWorkCenters", label: "Legoresurser", about: "Arbete som köps av en leverantör." },
      { entity: "measuringInstruments", label: "Mätinstrument", about: "Mätinstrumenten med senaste kalibrering och vem som har dem." },
    ],
  },
  {
    title: "Grunddata",
    types: [
      { entity: "units", label: "Enheter", about: "Enheterna som artiklar och rader väljer ur: st, kg, m." },
      { entity: "articleCodes", label: "Artikelkoder", about: "Fri gruppering av artiklar." },
      { entity: "articleGroups", label: "Varugrupper", about: "Varugrupperna med moms, nummerserie och påslag." },
      { entity: "materials", label: "Material", about: "Materialregistret med materialnummer och densitet." },
      { entity: "packageTypes", label: "Kollityper", about: "Pallar och paket med mått och egenvikt." },
      { entity: "deliveryTerms", label: "Leveransvillkor", about: "Villkoren på order, även på engelska." },
      { entity: "paymentTerms", label: "Betalningsvillkor", about: "Villkoren som ger fakturans förfallodag." },
      { entity: "carriers", label: "Speditörer", about: "Transportörerna som order väljer ur." },
      { entity: "quoteLossReasons", label: "Förlustorsaker", about: "Varför en offert förlorades." },
      { entity: "deviationReasons", label: "Kvalitetsorsaker", about: "Orsakerna som avvikelser och kassationer väljer ur." },
    ],
  },
  {
    title: "Personal och ekonomi",
    types: [
      { entity: "employees", label: "Anställda", about: "Anställda med schema och stationer. Filen innehåller personnummer och löner." },
      { entity: "costCenters", label: "Kostnadsställen", about: "Kostnadsställena som konteringen väljer ur." },
      { entity: "projects", label: "Projekt", about: "Projekten med kund, datum och status." },
    ],
  },
];

const TYPES = new Map(IMPORT_CATALOG.flatMap((group) => group.types).map((type) => [type.entity, type]));

export function importTypeLabel(entity: string | null): string {
  return entity ? (TYPES.get(entity)?.label ?? entity) : "Okänd typ";
}

export function importConfig(entity: string | null): ImportEntityConfig | null {
  return entity ? (IMPORT_ENTITIES[entity] ?? null) : null;
}

export function isImportType(entity: string | undefined): entity is string {
  return entity !== undefined && TYPES.has(entity);
}

// The order the files are run in: what others refer to comes first.
export function importOrderOf(entity: string | null): number {
  const index = entity ? IMPORT_COMMIT_ORDER.indexOf(entity) : -1;
  return index === -1 ? IMPORT_COMMIT_ORDER.length : index;
}
