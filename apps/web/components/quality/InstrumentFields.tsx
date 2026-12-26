"use client";

import { Field, Input, Textarea } from "../ui/Field";
import { FormHint, FormRow } from "../ui/Form";
import { CALIBRATION_INTERVAL_MONTHS_MAX, MEASURING_INSTRUMENT_NUMBER_MAX } from "../../lib/measuringInstrument";
import type { InstrumentForm } from "./instrumentForm";

export function InstrumentFields({
  form,
  set,
  types,
  part,
  idPrefix,
  isNew = false,
}: {
  form: InstrumentForm;
  set: (patch: Partial<InstrumentForm>) => void;
  // Types written before, as suggestions.
  types: string[];
  // main = the few that matter; more = the rest.
  part: "main" | "more";
  idPrefix: string;
  // A blank number is the next in the series — only when it is registered.
  isNew?: boolean;
}) {
  const text = (key: keyof InstrumentForm, label: string, maxLength = 100, extra: { required?: boolean; list?: string } = {}) => (
    <Field label={label} htmlFor={`${idPrefix}-${key}`}>
      <Input id={`${idPrefix}-${key}`} value={form[key]} onChange={(e) => set({ [key]: e.target.value })} maxLength={maxLength} {...extra} />
    </Field>
  );

  if (part === "more") {
    return (
      <>
        <FormRow>
          {text("manufacturer", "Tillverkare")}
          {text("model", "Modell")}
        </FormRow>
        <FormRow>
          {text("measuringRange", "Mätområde")}
          {text("resolution", "Upplösning")}
        </FormRow>
        <Field label="Anteckning" htmlFor={`${idPrefix}-note`}>
          <Textarea id={`${idPrefix}-note`} value={form.note} onChange={(e) => set({ note: e.target.value })} rows={3} maxLength={5000} />
        </Field>
      </>
    );
  }

  return (
    <>
      <FormRow>
        {text("name", "Benämning", 200, { required: true })}
        <Field label="Nummer" htmlFor={`${idPrefix}-number`}>
          <Input
            id={`${idPrefix}-number`}
            value={form.number}
            onChange={(e) => set({ number: e.target.value })}
            maxLength={MEASURING_INSTRUMENT_NUMBER_MAX}
            required={!isNew}
            placeholder={isNew ? "Tomt = nästa nummer" : undefined}
          />
        </Field>
      </FormRow>
      <FormRow>
        {text("type", "Typ", 100, { list: `${idPrefix}-types` })}
        {text("serialNumber", "Serienummer")}
      </FormRow>
      <datalist id={`${idPrefix}-types`}>
        {types.map((type) => (
          <option key={type} value={type} />
        ))}
      </datalist>
      <FormRow>
        {text("location", "Förvaras")}
        <Field label="Kalibreringsintervall (månader)" htmlFor={`${idPrefix}-interval`}>
          <Input
            id={`${idPrefix}-interval`}
            type="number"
            min="1"
            max={CALIBRATION_INTERVAL_MONTHS_MAX}
            step="1"
            value={form.calibrationIntervalMonths}
            onChange={(e) => set({ calibrationIntervalMonths: e.target.value })}
          />
          <FormHint attached>Tomt = kalibreras inte.</FormHint>
        </Field>
      </FormRow>
    </>
  );
}
