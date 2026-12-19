// The quantity a calculation starts at: the article's Orderkvantitet when it
// is set and above 0, else 1. EN regel for the Kalkyl tab's Antal att
// förkalkylera (användarens önskan 2026-12-19) and the configurator's
// Kalkylantal in the variant dialogs. The user can always type another.
//
// No imports on purpose: the API suite loads this file directly
// (web-calculation-quantity.test.ts).
export function defaultCalculationQuantity(orderQuantity: string | number | null | undefined): number {
  if (orderQuantity === null || orderQuantity === undefined || orderQuantity === "") return 1;
  const quantity = Number(orderQuantity);
  return Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
}
