// Hör till (0264): a TO made for another TO (manufacturing_orders.
// parent_order_id) gives its output to that TO's material before the FIFO
// coverage shares out anything else. Without it a Strukturorder — made
// although the parts are in stock — would read as made for stock, since
// stock always covers first.
//
// ONE rule for the three readers that share supply between demands: the
// pegging (pegging.ts), the behovsberäkning (requirements-calc.ts) and the
// Leveranstidskontroll's pool (delivery-time-check.ts). A pin takes the same
// quantity from the supply and from the demand, so what is left uncovered in
// total never changes — only whose need it is. A parent that is closed or
// cancelled has no need left, and its orders are ordinary supply again.
import { round4 } from "@navet/shared";

export interface PinSupply {
  parentOrderId?: string | null;
  quantity: number; // positive
}

export interface PinDemand {
  // The TO the material is for; absent/null for every other demand.
  orderId?: string | null;
  quantity: number; // positive
}

export interface OrderPin {
  supply: number; // index in `supplies`
  demand: number; // index in `demands`
  quantity: number;
}

// Both lists of ONE article, each in the order it is to be used.
export function orderPins(supplies: readonly PinSupply[], demands: readonly PinDemand[]): OrderPin[] {
  const pins: OrderPin[] = [];
  if (!supplies.some((s) => s.parentOrderId)) return pins;
  const left = demands.map((d) => d.quantity);
  supplies.forEach((supply, s) => {
    if (!supply.parentOrderId) return;
    let remaining = supply.quantity;
    demands.forEach((demand, d) => {
      if (demand.orderId !== supply.parentOrderId) return;
      const quantity = round4(Math.min(remaining, left[d]!));
      if (quantity <= 0) return;
      pins.push({ supply: s, demand: d, quantity });
      remaining = round4(remaining - quantity);
      left[d] = round4(left[d]! - quantity);
    });
  });
  return pins;
}
