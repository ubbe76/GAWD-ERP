"use client";

import { DateInput } from "../ui/DateInput";
import { Field, Input, Select, Textarea } from "../ui/Field";
import { FormRow } from "../ui/Form";
import {
  LEASING_NOTICE_MONTHS_MAX,
  LEASING_OBJECT_TYPE_LABELS,
  LEASING_PAYMENT_INTERVAL_LABELS,
  LEASING_TERM_MONTHS_MAX,
  type LeasingContractFields,
  type LeasingObjectType,
  type LeasingPaymentInterval,
} from "../../lib/leasing";
import type { Supplier } from "../../lib/types";

// The contract's editable fields as form text, shared by the new-contract
// dialog and the card. Amounts are strings so a half-typed number survives.
export interface LeasingForm {
  objectName: string;
  objectType: LeasingObjectType;
  identifier: string;
  supplierId: string;
  supplierContractNumber: string;
  startDate: string;
  termMonths: string;
  paymentInterval: LeasingPaymentInterval;
  paymentAmount: string;
  firstPaymentAmount: string;
  residualValue: string;
  noticeMonths: string;
  note: string;
}

export function emptyLeasingForm(): LeasingForm {
  return {
    objectName: "",
    objectType: "machine",
    identifier: "",
    supplierId: "",
    supplierContractNumber: "",
    startDate: "",
    termMonths: "36",
    paymentInterval: "month",
    paymentAmount: "",
    firstPaymentAmount: "",
    residualValue: "0",
    noticeMonths: "",
    note: "",
  };
}

export function leasingFormOf(contract: LeasingContractFields & { note: string | null }): LeasingForm {
  return {
    objectName: contract.objectName,
    objectType: contract.objectType,
    identifier: contract.identifier ?? "",
    supplierId: contract.supplierId ?? "",
    supplierContractNumber: contract.supplierContractNumber ?? "",
    startDate: contract.startDate,
    termMonths: String(contract.termMonths),
    paymentInterval: contract.paymentInterval,
    paymentAmount: String(contract.paymentAmount),
    firstPaymentAmount: contract.firstPaymentAmount === null ? "" : String(contract.firstPaymentAmount),
    residualValue: String(contract.residualValue),
    noticeMonths: contract.noticeMonths === null ? "" : String(contract.noticeMonths),
    note: contract.note ?? "",
  };
}

// The request body: empty text becomes null, blank numbers stay out of the
// body only where the API requires a value (the server answers 400).
export function leasingBodyOf(form: LeasingForm) {
  const text = (value: string) => (value.trim() === "" ? null : value.trim());
  return {
    objectName: form.objectName.trim(),
    objectType: form.objectType,
    identifier: text(form.identifier),
    supplierId: form.supplierId || null,
    supplierContractNumber: text(form.supplierContractNumber),
    startDate: form.startDate,
    termMonths: form.termMonths,
    paymentInterval: form.paymentInterval,
    paymentAmount: form.paymentAmount,
    firstPaymentAmount: text(form.firstPaymentAmount),
    // Restvärde is optional in the form: blank means none (0), never a 400.
    residualValue: form.residualValue.trim() === "" ? "0" : form.residualValue,
    noticeMonths: text(form.noticeMonths),
    note: text(form.note),
  };
}

type Part = "avtal" | "belopp";

export function LeasingFields({
  form,
  set,
  suppliers,
  part,
  idPrefix,
}: {
  form: LeasingForm;
  set: (patch: Partial<LeasingForm>) => void;
  suppliers: Supplier[];
  part: Part | "all";
  idPrefix: string;
}) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <>
      {(part === "all" || part === "avtal") && (
        <>
          <FormRow>
            <Field label="Objekt" htmlFor={id("object")}>
              <Input id={id("object")} value={form.objectName} onChange={(e) => set({ objectName: e.target.value })} required maxLength={200} />
            </Field>
            <Field label="Typ" htmlFor={id("type")}>
              <Select id={id("type")} value={form.objectType} onChange={(e) => set({ objectType: e.target.value as LeasingObjectType })}>
                {Object.entries(LEASING_OBJECT_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
          </FormRow>
          <FormRow>
            <Field label="Reg.-/serienummer" htmlFor={id("identifier")}>
              <Input id={id("identifier")} value={form.identifier} onChange={(e) => set({ identifier: e.target.value })} maxLength={100} />
            </Field>
            <Field label="Leasegivare" htmlFor={id("supplier")}>
              <Select id={id("supplier")} value={form.supplierId} onChange={(e) => set({ supplierId: e.target.value })}>
                <option value="">Ingen</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </Select>
            </Field>
          </FormRow>
          <FormRow>
            <Field label="Leasegivarens avtalsnummer" htmlFor={id("supplier-number")}>
              <Input
                id={id("supplier-number")}
                value={form.supplierContractNumber}
                onChange={(e) => set({ supplierContractNumber: e.target.value })}
                maxLength={100}
              />
            </Field>
          </FormRow>
        </>
      )}
      {(part === "all" || part === "belopp") && (
        <>
          <FormRow columns={3}>
            <Field label="Startdatum" htmlFor={id("start")}>
              <DateInput id={id("start")} value={form.startDate} onValueChange={(value) => set({ startDate: value })} required />
            </Field>
            <Field label="Avtalstid (månader)" htmlFor={id("term")}>
              <Input
                id={id("term")}
                type="number"
                min="1"
                max={LEASING_TERM_MONTHS_MAX}
                step="1"
                value={form.termMonths}
                onChange={(e) => set({ termMonths: e.target.value })}
                required
              />
            </Field>
            <Field label="Betalas per" htmlFor={id("interval")}>
              <Select id={id("interval")} value={form.paymentInterval} onChange={(e) => set({ paymentInterval: e.target.value as LeasingPaymentInterval })}>
                {Object.entries(LEASING_PAYMENT_INTERVAL_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
          </FormRow>
          <FormRow columns={3}>
            <Field label="Avgift exkl. moms" htmlFor={id("amount")}>
              <Input id={id("amount")} type="number" step="0.01" min="0" value={form.paymentAmount} onChange={(e) => set({ paymentAmount: e.target.value })} required />
            </Field>
            <Field label="Första avgiften (om förhöjd)" htmlFor={id("first")}>
              <Input id={id("first")} type="number" step="0.01" min="0" value={form.firstPaymentAmount} onChange={(e) => set({ firstPaymentAmount: e.target.value })} />
            </Field>
            <Field label="Restvärde" htmlFor={id("residual")}>
              <Input id={id("residual")} type="number" step="0.01" min="0" value={form.residualValue} onChange={(e) => set({ residualValue: e.target.value })} />
            </Field>
          </FormRow>
          <FormRow>
            <Field label="Uppsägningstid (månader)" htmlFor={id("notice")}>
              <Input
                id={id("notice")}
                type="number"
                min="1"
                max={LEASING_NOTICE_MONTHS_MAX}
                step="1"
                value={form.noticeMonths}
                onChange={(e) => set({ noticeMonths: e.target.value })}
              />
            </Field>
          </FormRow>
        </>
      )}
      {(part === "all" || part === "avtal") && (
        <FormRow>
          <Field label="Anteckning" htmlFor={id("note")}>
            <Textarea id={id("note")} value={form.note} onChange={(e) => set({ note: e.target.value })} rows={3} maxLength={5000} />
          </Field>
        </FormRow>
      )}
    </>
  );
}
