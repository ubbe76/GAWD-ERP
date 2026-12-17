import type { PriceAdjustmentKind, PriceAdjustmentPreview, PriceAdjustmentStatus } from "@navet/shared";

// Prisjustering — the domain errors. The route maps them to a status; the
// code is derived from the class name (error-body.ts) and the Swedish text
// lives in the web's dictionary (lib/errorMessages.ts).

// 404
export class PriceAdjustmentNotFoundError extends Error {
  constructor(id: string) {
    super(`Price adjustment ${id} not found`);
    this.name = "PriceAdjustmentNotFoundError";
  }
}

// 403: the user may not write this price kind (the kind's own writer's
// rule — access-rules.ts PRICE_ADJUSTMENT_KIND_WRITE).
export class PriceAdjustmentKindForbiddenError extends Error {
  constructor(readonly kind: PriceAdjustmentKind) {
    super(`Insufficient permissions to adjust ${kind} prices`);
    this.name = "PriceAdjustmentKindForbiddenError";
  }
}

// 400: an amount applies in each row's own currency, so the selection must
// hold one currency.
export class PriceAdjustmentMixedCurrenciesError extends Error {
  constructor(readonly currencies: string[]) {
    super(`An amount needs one currency — the selection holds ${currencies.join(", ")}`);
    this.name = "PriceAdjustmentMixedCurrenciesError";
  }
}

// 400: the selection holds more prices than one adjustment may.
export class PriceAdjustmentTooManyError extends Error {
  constructor(readonly max: number) {
    super(`The selection holds more than ${max} prices — narrow it down`);
    this.name = "PriceAdjustmentTooManyError";
  }
}

// 400: a chosen row's new price would be negative (or larger than a price
// can be).
export class PriceAdjustmentInvalidPriceError extends Error {
  constructor(readonly keys: string[]) {
    super(`${keys.length} of the chosen prices would be negative or too large`);
    this.name = "PriceAdjustmentInvalidPriceError";
  }
}

// 400: Gäller från is before today.
export class PriceAdjustmentDateInPastError extends Error {
  constructor(today: string) {
    super(`validFrom must not be before today (${today})`);
    this.name = "PriceAdjustmentDateInPastError";
  }
}

// 409: a chosen price is no longer the one the preview showed (or no longer
// in the selection). Nothing was written; the answer carries a fresh preview.
export class PriceAdjustmentStaleError extends Error {
  constructor(readonly preview: PriceAdjustmentPreview) {
    super("The prices have changed since the preview");
    this.name = "PriceAdjustmentStaleError";
  }
}

// 409: Genomför nu or Avbryt on an adjustment that is not planned.
export class PriceAdjustmentNotPlannedError extends Error {
  constructor(number: string, readonly status: PriceAdjustmentStatus) {
    super(`Price adjustment ${number} is ${status}, not planned`);
    this.name = "PriceAdjustmentNotPlannedError";
  }
}

// 409: Ångra on an adjustment that is not applied.
export class PriceAdjustmentNotAppliedError extends Error {
  constructor(number: string, readonly status: PriceAdjustmentStatus) {
    super(`Price adjustment ${number} is ${status}, not applied`);
    this.name = "PriceAdjustmentNotAppliedError";
  }
}
