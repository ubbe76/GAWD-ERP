// Underartiklar (the user's choice 2026-12-27): what a new TO is to bring
// with it — nothing, Order på det som saknas (made and bought, only what is
// short) or Strukturorder (a TO for every manufactured article in the
// structure). The forms create the TO first and hand the choice over to its
// card, which opens the list to look through: nothing more is created unseen.
import type { BomComponent } from "./types";

export const SUB_ORDER_CHOICES = ["none", "supply", "structure"] as const;
export type SubOrderChoice = (typeof SUB_ORDER_CHOICES)[number];

export const SUB_ORDER_TEXTS: Record<SubOrderChoice, { label: string; hint: string }> = {
  none: { label: "Bara den här ordern", hint: "Inget skapas för underartiklarna. Det går att göra senare på tillverkningsordern." },
  supply: { label: "Order på det som saknas", hint: "Tillverkar och köper det som inte finns i lager eller på order." },
  structure: {
    label: "Strukturorder",
    hint: "En tillverkningsorder på varje tillverkad artikel i strukturen, även lagerstyrda och även om det finns i lager.",
  },
};

// What the article's structure gives to choose between: null = no structure,
// no choice. `made`: something under it is manufactured, so Strukturorder has
// something to make (a phantom may hide a manufactured article — the list
// says so if it does not). A beställningsvara's structure comes out of its
// configuration, so it is not known here and both are offered.
export interface SubOrderOffer {
  made: boolean;
}

export function subOrderOffer(
  bom: readonly Pick<BomComponent, "componentType" | "componentIsPhantom" | "costingOnly">[],
  configured: boolean
): SubOrderOffer | null {
  if (configured) return { made: true };
  const parts = bom.filter((r) => !r.costingOnly);
  if (parts.length === 0) return null;
  return { made: parts.some((r) => r.componentType === "manufactured" || r.componentIsPhantom) };
}

export const DEFAULT_SUB_ORDERS: SubOrderChoice = "supply";

// What the form sends on: nothing without a structure, and never a
// Strukturorder on an article that has nothing to make.
export function effectiveSubOrders(offer: SubOrderOffer | null, picked: SubOrderChoice): SubOrderChoice {
  if (!offer) return "none";
  return picked === "structure" && !offer.made ? DEFAULT_SUB_ORDERS : picked;
}

// The handover to the TO card, as the release warnings' (releaseWarnings.ts):
// read once. Without storage the card just opens without the list.
const key = (orderId: string) => `nav-sub-orders:${orderId}`;

export function stashSubOrders(orderId: string, choice: SubOrderChoice) {
  if (choice === "none") return;
  try {
    sessionStorage.setItem(key(orderId), choice);
  } catch {
    // ignore — see above
  }
}

export function takeSubOrders(orderId: string): SubOrderChoice | null {
  try {
    const raw = sessionStorage.getItem(key(orderId));
    if (raw === null) return null;
    sessionStorage.removeItem(key(orderId));
    return SUB_ORDER_CHOICES.find((c) => c === raw) ?? null;
  } catch {
    return null;
  }
}
