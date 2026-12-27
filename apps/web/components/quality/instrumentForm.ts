import type { MeasuringInstrument } from "../../lib/measuringInstrument";

// The instrument's editable fields as form text, shared by the new
// instrument dialog and the card.
export interface InstrumentForm {
  number: string;
  name: string;
  type: string;
  serialNumber: string;
  location: string;
  calibrationIntervalMonths: string;
  permittedDeviation: string;
  deviationUnit: string;
  manufacturer: string;
  model: string;
  measuringRange: string;
  resolution: string;
  note: string;
}

// A new instrument is proposed yearly calibration: the usual interval, and
// one that is left blank by mistake would never be reminded about.
export function emptyInstrumentForm(): InstrumentForm {
  return {
    number: "",
    name: "",
    type: "",
    serialNumber: "",
    location: "",
    calibrationIntervalMonths: "12",
    permittedDeviation: "",
    deviationUnit: "",
    manufacturer: "",
    model: "",
    measuringRange: "",
    resolution: "",
    note: "",
  };
}

export function instrumentFormOf(i: MeasuringInstrument): InstrumentForm {
  return {
    number: i.number,
    name: i.name,
    type: i.type ?? "",
    serialNumber: i.serialNumber ?? "",
    location: i.location ?? "",
    calibrationIntervalMonths: i.calibrationIntervalMonths === null ? "" : String(i.calibrationIntervalMonths),
    permittedDeviation: i.permittedDeviation === null ? "" : String(i.permittedDeviation),
    deviationUnit: i.deviationUnit ?? "",
    manufacturer: i.manufacturer ?? "",
    model: i.model ?? "",
    measuringRange: i.measuringRange ?? "",
    resolution: i.resolution ?? "",
    note: i.note ?? "",
  };
}

// The request body: blank text is null (no number = the next in the series,
// no interval = Kalibreras inte).
export function instrumentBodyOf(form: InstrumentForm): Record<keyof InstrumentForm, string | null> {
  const body = {} as Record<keyof InstrumentForm, string | null>;
  for (const key of Object.keys(form) as (keyof InstrumentForm)[]) body[key] = form[key].trim() || null;
  return body;
}

// Only what was changed on the card, so another user's change to a field
// left alone here is not written back.
export function changedInstrumentFields(form: InstrumentForm, start: InstrumentForm): Partial<Record<keyof InstrumentForm, string | null>> {
  const [now, before] = [instrumentBodyOf(form), instrumentBodyOf(start)];
  return Object.fromEntries(Object.entries(now).filter(([key, value]) => value !== before[key as keyof InstrumentForm]));
}
