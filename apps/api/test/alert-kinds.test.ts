import { describe, expect, it } from "vitest";
import { ALERT_AREAS, ALERT_AREA_LABELS, ALERT_DIGEST_ALWAYS_KINDS, ALERT_KINDS, effectivePermissions, type AlertKind } from "@navet/shared";
import {
  ALERT_KIND_CATALOG,
  alertKindDef,
  quoteFollowupSeverity,
  sortKinds,
  supplierInvoiceSeverity,
  visibleKinds,
} from "../src/modules/alerts/service/alert-kinds.js";

// Pure tests — the catalog is the only place a kind's permission lives, so
// this file is its spec: who sees what, the fixed order and the one kind
// whose rows change colour.

const user = (perms: string[]) => ({ role: "user" as const, permissions: effectivePermissions("user", perms) });

describe("the catalog", () => {
  it("has every shared kind exactly once, red before yellow", () => {
    expect([...ALERT_KIND_CATALOG.map((d) => d.kind)].sort()).toEqual([...ALERT_KINDS].sort());
    const colours = ALERT_KIND_CATALOG.map((d) => d.severity);
    const firstYellow = colours.indexOf("yellow");
    expect(colours.slice(firstYellow).every((c) => c === "yellow")).toBe(true);
    expect(ALERT_KIND_CATALOG.map((d) => d.kind)).toEqual([
      "stock_negative",
      "batch_expiry",
      "customer_invoice_overdue",
      "supplier_invoice_due",
      "quote_followup",
      "einvoice_failed",
      "einvoice_receive_failed",
      "email_failed",
      "offsite_backup",
      "plugin_delivery_failed",
      "invoice_scan_mail_failed",
      "order_confirmation_mail_failed",
      "fiscal_year_missing",
      "recurring_verification_failed",
      "leasing_contract_due",
      "instrument_calibration_due",
      "sales_order_late",
      "sales_order_delivery_risk",
      "purchase_order_late",
      "purchase_order_need_late",
      "manufacturing_order_late",
      "purchase_needed",
      "invoice_scans_pending",
      "manufacture_needed",
      "holidays_missing",
      "bank_unreconciled",
      "cost_center_missing",
      "deviations_overdue",
    ]);
  });

  it("gives every kind a label and a list page", () => {
    for (const def of ALERT_KIND_CATALOG) {
      expect(def.label.length).toBeGreaterThan(0);
      expect(def.listHref.startsWith("/")).toBe(true);
      expect(alertKindDef(def.kind)).toBe(def);
    }
  });

  // Aviseringar per område: a kind sits under the menu its permission comes
  // from, and the admin-only kinds under System — so whoever sees a heading
  // also has that menu. A new kind that breaks this needs a reason here.
  it("puts every kind under the area of its menu, the admin-only kinds under System", () => {
    for (const def of ALERT_KIND_CATALOG) {
      expect(ALERT_AREAS).toContain(def.area);
      expect(def.rule).toHaveLength(1);
      expect(def.area).toBe(def.rule[0] === "admin" ? "system" : def.rule[0]);
    }
    expect(Object.keys(ALERT_AREA_LABELS)).toEqual([...ALERT_AREAS]);
  });
});

describe("visibleKinds", () => {
  it("admin sees everything, in catalog order", () => {
    expect(visibleKinds({ role: "admin", permissions: [] })).toEqual(ALERT_KIND_CATALOG.map((d) => d.kind));
  });

  it("a user without a group sees nothing", () => {
    expect(visibleKinds({ role: "user", permissions: [] })).toEqual([]);
    expect(visibleKinds({ role: "user" })).toEqual([]);
  });

  it("Inköp alone gives the purchase kinds only", () => {
    expect(visibleKinds(user(["inkop"]))).toEqual([
      "supplier_invoice_due",
      "purchase_order_late",
      "purchase_order_need_late",
      "purchase_needed",
      "invoice_scans_pending",
    ]);
  });

  it("Försäljning gives the customer kinds, Tillverkning the TO kinds, Lager the stock kind", () => {
    expect(visibleKinds(user(["forsaljning"]))).toEqual([
      "customer_invoice_overdue",
      "quote_followup",
      "einvoice_failed",
      "sales_order_late",
      "sales_order_delivery_risk",
    ]);
    expect(visibleKinds(user(["tillverkning"]))).toEqual(["manufacturing_order_late", "manufacture_needed", "holidays_missing"]);
    expect(visibleKinds(user(["lager"]))).toEqual(["stock_negative", "batch_expiry"]);
    expect(visibleKinds(user(["ekonomi"]))).toEqual(["fiscal_year_missing", "recurring_verification_failed", "leasing_contract_due", "bank_unreconciled", "cost_center_missing"]);
    // Kvalitet: the mätinstrument to calibrate and the open avvikelser past Åtgärd senast.
    expect(visibleKinds(user(["kvalitet"]))).toEqual(["instrument_calibration_due", "deviations_overdue"]);
  });

  // Nobody can turn it off, so it must be worth reading every morning: the
  // company's only copy is not something an administrator chooses to hear of.
  it("keeps only the copy outside the server in every administrator's digest", () => {
    expect(ALERT_DIGEST_ALWAYS_KINDS).toEqual(["offsite_backup"]);
    expect(alertKindDef("offsite_backup")).toEqual({
      kind: "offsite_backup",
      label: "Säkerhetskopia utanför servern att åtgärda",
      severity: "red",
      rule: ["admin"],
      listHref: "/system/sakerhetskopiering",
      area: "system",
    });
  });

  it("Utskick som misslyckades, Tillägg, the copy outside the server and the invoice mailbox are admin-only: every menu together still does not give them", () => {
    const all = user(["artiklar", "inkop", "forsaljning", "tillverkning", "lager", "personal", "kvalitet", "ekonomi", "rapporter"]);
    expect(visibleKinds(all)).toEqual(
      ALERT_KIND_CATALOG.map((d) => d.kind).filter(
        (k) =>
          k !== "email_failed" &&
          k !== "offsite_backup" &&
          k !== "plugin_delivery_failed" &&
          k !== "invoice_scan_mail_failed" &&
          k !== "order_confirmation_mail_failed" &&
          k !== "einvoice_receive_failed"
      )
    );
  });

  it("the supervisor role is not admin", () => {
    expect(visibleKinds({ role: "supervisor", permissions: effectivePermissions("supervisor", ["inkop"]) })).toEqual([
      "supplier_invoice_due",
      "purchase_order_late",
      "purchase_order_need_late",
      "purchase_needed",
      "invoice_scans_pending",
    ]);
  });
});

describe("sortKinds", () => {
  it("returns catalog order and drops duplicates", () => {
    const kinds: AlertKind[] = ["manufacture_needed", "stock_negative", "sales_order_late", "stock_negative", "email_failed"];
    expect(sortKinds(kinds)).toEqual(["stock_negative", "email_failed", "sales_order_late", "manufacture_needed"]);
    expect(sortKinds([])).toEqual([]);
  });
});

describe("supplierInvoiceSeverity / quoteFollowupSeverity", () => {
  it("is red once the date has passed and yellow today or ahead", () => {
    expect(supplierInvoiceSeverity("2026-10-20", "2026-10-21")).toBe("red");
    expect(supplierInvoiceSeverity("2026-10-21", "2026-10-21")).toBe("yellow");
    expect(supplierInvoiceSeverity("2026-10-28", "2026-10-21")).toBe("yellow");
    expect(quoteFollowupSeverity("2026-10-20", "2026-10-21")).toBe("red");
    expect(quoteFollowupSeverity("2026-10-21", "2026-10-21")).toBe("yellow");
  });
});
