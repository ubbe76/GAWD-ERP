import { createSupplierSchema } from "@navet/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { auditLog, db, suppliers } from "@navet/db";
import { createPurchaseRepository } from "../src/modules/purchase/repository/purchase.repository.js";
import { createPurchaseService, InvalidSupplierPaymentDetailsError } from "../src/modules/purchase/service/purchase.service.js";
import { createSupplierInvoiceRepository } from "../src/modules/purchase/repository/supplier-invoice.repository.js";
import { createSupplierInvoiceService } from "../src/modules/purchase/service/supplier-invoice.service.js";
import { InvalidStatusTransitionError } from "../src/modules/purchase/service/purchase.service.js";
import { createRegisterRepository } from "../src/modules/register/repository/register.repository.js";
import { createRegisterService } from "../src/modules/register/service/register.service.js";
import { createMailRepository } from "../src/modules/mail/repository/mail.repository.js";
import { createMailService } from "../src/modules/mail/service/mail.service.js";
import { createVerificationPoster } from "../src/modules/economy/service/verification-poster.js";
import { readPostingSettings } from "../src/modules/system/service/posting-settings.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { testArticleService, testDocumentPdfService, testSystemService } from "./helpers/services.js";
import { failure, waitForLockWaiter } from "./helpers/year-end.js";
import { makeApprovedSupplierInvoice, makeSupplier, resetBanking, setupBanking } from "./helpers/banking.js";
import { parsed } from "./helpers/parsed.js";

const purchaseService = createPurchaseService(
  createPurchaseRepository(db),
  createRegisterService(createRegisterRepository(db)),
  createMailService(createMailRepository(db), testSystemService, () => ({ async sendMail() {} })),
  testDocumentPdfService,
  testArticleService,
  testSystemService,
  {
    reportOperationQuantities: async () => { throw new Error("not wired"); },
    assertMaterialBeforeSubcontractReceipt: async () => {},
    undoPurchaseReceiptReportInTx: async () => { throw new Error("SubcontractOperationReporter not wired in this test"); },
    updateRoutingOperation: async () => { throw new Error("not wired"); },
  },
  createAuditRepository(db)
);
const supplierInvoiceService = createSupplierInvoiceService(
  createSupplierInvoiceRepository(db),
  createVerificationPoster({ read: readPostingSettings }),
  createAuditRepository(db)
);

let userId: string;
beforeEach(async () => {
  await resetBanking();
  userId = (await setupBanking()).user.id;
});
afterAll(resetBanking);

describe("leverantörens betalningsuppgifter", () => {
  // Händelseloggen: supplier / payment_details_updated, only the changed
  // fields, written with the change (supplier-payment-audit.ts).
  const paymentLog = async (supplierId: string) =>
    db
      .select({ detail: auditLog.detail, userId: auditLog.userId })
      .from(auditLog)
      .where(sql`${auditLog.entityType} = 'supplier' and ${auditLog.action} = 'payment_details_updated' and ${auditLog.entityId} = ${supplierId}`)
      .orderBy(auditLog.createdAt, auditLog.id);

  it("logs changed payment details with before and after, and nothing when nothing changed", async () => {
    const supplier = await makeSupplier({ name: "Plåtlagret AB", bankgiro: "50501055", paymentMethod: "bankgiro" });
    // Same number in another spelling, and a field that is no payment detail.
    await purchaseService.updateSupplier(supplier.id, { bankgiro: "5050-1055", paymentMethod: "bankgiro" }, userId);
    await purchaseService.updateSupplier(supplier.id, { name: "Plåtlagret i Norr AB" }, userId);
    expect(await paymentLog(supplier.id)).toEqual([]);

    await purchaseService.updateSupplier(supplier.id, { plusgiro: "4892162", paymentMethod: "plusgiro" }, userId);
    expect(await paymentLog(supplier.id)).toEqual([
      {
        userId,
        detail: {
          supplierNumber: supplier.supplierNumber,
          name: "Plåtlagret i Norr AB",
          before: { paymentMethod: "bankgiro", plusgiro: null },
          after: { paymentMethod: "plusgiro", plusgiro: "4892162" },
        },
      },
    ]);

    // Emptying a number is a change too.
    await purchaseService.updateSupplier(supplier.id, { bankgiro: null }, userId);
    const log = await paymentLog(supplier.id);
    expect(log).toHaveLength(2);
    expect(log[1]!.detail).toMatchObject({ before: { bankgiro: "50501055" }, after: { bankgiro: null } });
  });

  it("logs the payment details a supplier is created with, and none for a supplier without", async () => {
    const plain = await purchaseService.createSupplier(parsed(createSupplierSchema, { name: "Utan uppgifter AB", currency: "SEK", active: true }), userId);
    expect(await paymentLog(plain.id)).toEqual([]);
    const created = await purchaseService.createSupplier(
      parsed(createSupplierSchema, { name: "Med bankgiro AB", currency: "SEK", active: true, paymentMethod: "bankgiro", bankgiro: "5050-1055" }),
      userId
    );
    expect(await paymentLog(created.id)).toEqual([
      {
        userId,
        detail: {
          supplierNumber: created.supplierNumber,
          name: "Med bankgiro AB",
          before: { paymentMethod: null, bankgiro: null },
          after: { paymentMethod: "bankgiro", bankgiro: "50501055" },
        },
      },
    ]);
  });

  it("reads 'before' under the row lock: a PATCH that waited logs what the first one wrote", async () => {
    const supplier = await makeSupplier({ bankgiro: "50501055", paymentMethod: "bankgiro" });
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const first = db.transaction(async (tx) => {
      await tx.update(suppliers).set({ plusgiro: "4892162" }).where(eq(suppliers.id, supplier.id));
      await held;
    });
    const second = purchaseService.updateSupplier(supplier.id, { plusgiro: null }, userId);
    await waitForLockWaiter();
    release();
    await first;
    await second;
    const log = await paymentLog(supplier.id);
    expect(log).toHaveLength(1);
    expect(log[0]!.detail).toMatchObject({ before: { plusgiro: "4892162" }, after: { plusgiro: null } });
  });

  it("stores normalized details on create", async () => {
    const supplier = await purchaseService.createSupplier(parsed(createSupplierSchema, {
      name: "Plåtlagret AB", currency: "SEK", active: true, paymentMethod: "bankgiro", bankgiro: "5050-1055",
    }));
    expect(supplier).toMatchObject({ paymentMethod: "bankgiro", bankgiro: "50501055" });
  });

  it("checks the merged state on update: switching method needs the stored number", async () => {
    const supplier = await makeSupplier({ plusgiro: "4892162" });
    const switched = await purchaseService.updateSupplier(supplier.id, { paymentMethod: "plusgiro" });
    expect(switched.paymentMethod).toBe("plusgiro");
    const error = await failure(purchaseService.updateSupplier(supplier.id, { paymentMethod: "bankgiro" }));
    expect(error).toBeInstanceOf(InvalidSupplierPaymentDetailsError);
    expect((error as InvalidSupplierPaymentDetailsError).problems).toEqual({ bankgiro: "Bankgiro saknas" });
    // Clearing the field the method needs is refused too.
    const cleared = await failure(purchaseService.updateSupplier(supplier.id, { plusgiro: "" }));
    expect((cleared as InvalidSupplierPaymentDetailsError).problems).toEqual({ plusgiro: "Plusgiro saknas" });
  });

  // The merged pre-check runs on an unlocked read: when another PATCH
  // switches the method meanwhile, the table's CHECK is the only guard and
  // its 23514 is mapped to the same 400 the pre-check would have given.
  it("maps the table's CHECK to the same 400 when a concurrent PATCH made the pre-check stale", async () => {
    const supplier = await makeSupplier({ paymentMethod: "bankgiro", bankgiro: "50501055", iban: "SE4550000000058398257466" });
    let patch: Promise<unknown> | undefined;
    await db.transaction(async (holder) => {
      await holder.update(suppliers).set({ paymentMethod: "iban" }).where(eq(suppliers.id, supplier.id));
      // Clearing the IBAN is fine against the stored bankgiro method …
      patch = failure(purchaseService.updateSupplier(supplier.id, { iban: "" }));
      await waitForLockWaiter();
    });
    // … but lands on the switched row, where only the CHECK stands.
    const error = await patch!;
    expect(error).toBeInstanceOf(InvalidSupplierPaymentDetailsError);
    expect(Object.keys((error as InvalidSupplierPaymentDetailsError).problems)).toEqual(["paymentMethod"]);
    const [row] = await db.select().from(suppliers).where(eq(suppliers.id, supplier.id));
    expect(row).toMatchObject({ paymentMethod: "iban", iban: "SE4550000000058398257466" });
  });

  it("rejects a bad check digit", async () => {
    const error = await failure(
      purchaseService.createSupplier(parsed(createSupplierSchema, { name: "X", currency: "SEK", active: true, paymentMethod: "bankgiro", bankgiro: "5050-1056" }))
    );
    expect((error as InvalidSupplierPaymentDetailsError).problems.bankgiro).toMatch(/kontrollsiffra/);
  });
});

// Valuta steg 2: an IBAN of any country, a foreign account number with BIC
// or bank id, avgiftsfördelning and betalningskod; a payee abroad needs
// street, town and country.
describe("leverantörens uppgifter för utlandsbetalning", () => {
  const usPayee = {
    name: "Lakeside Tooling Inc.",
    currency: "USD",
    active: true,
    country: "US",
    address: "400 Harbor Drive",
    postalCode: "60601",
    city: "Chicago",
    paymentMethod: "foreign_account" as const,
    foreignAccountNumber: "1234 5678 9012",
    clearingSystem: "usaba",
    clearingMemberId: "123-456-780",
    bankName: "Example Bank N.A.",
    chargeBearer: "DEBT" as const,
    paymentReportingCode: "130",
  };

  it("stores a foreign account number with its bank id, normalized; förval SHAR and 101", async () => {
    const us = await purchaseService.createSupplier(parsed(createSupplierSchema, usPayee));
    expect(us).toMatchObject({
      paymentMethod: "foreign_account",
      foreignAccountNumber: "123456789012",
      clearingSystem: "USABA",
      clearingMemberId: "123456780",
      bankName: "Example Bank N.A.",
      chargeBearer: "DEBT",
      paymentReportingCode: "130",
    });
    const de = await purchaseService.createSupplier(parsed(createSupplierSchema, {
      name: "Müller GmbH", currency: "EUR", active: true, country: "DE", address: "Hauptstraße 5", city: "Berlin", paymentMethod: "iban", iban: "DE89 3704 0044 0532 0130 00",
    }));
    expect(de).toMatchObject({ paymentMethod: "iban", iban: "DE89370400440532013000", bic: null, chargeBearer: "SHAR", paymentReportingCode: "101" });
  });

  it("refuses a payee abroad without street and town, and a foreign account without BIC or bank id", async () => {
    const error = await failure(purchaseService.createSupplier(parsed(createSupplierSchema, { ...usPayee, address: undefined, city: undefined, clearingSystem: undefined, clearingMemberId: undefined })));
    expect(error).toBeInstanceOf(InvalidSupplierPaymentDetailsError);
    expect((error as InvalidSupplierPaymentDetailsError).problems).toEqual({
      bic: "Ange BIC eller bank-id (t.ex. ABA routing number)",
      address: "Gatuadress krävs för en utländsk mottagare",
      city: "Ort krävs för en utländsk mottagare",
    });
    const bic = await failure(purchaseService.createSupplier(parsed(createSupplierSchema, { name: "Ankara AŞ", currency: "TRY", active: true, country: "TR", address: "Cad. 1", city: "Ankara", paymentMethod: "iban", iban: "TR330006100519786457841326" })));
    expect((bic as InvalidSupplierPaymentDetailsError).problems).toEqual({ bic: "BIC krävs för IBAN utanför SEPA-området" });
  });

  it("holds an address-only PATCH to the address rules, and the payment details to all of them", async () => {
    const us = await purchaseService.createSupplier(parsed(createSupplierSchema, usPayee));
    const blank = await failure(purchaseService.updateSupplier(us.id, { address: "" }));
    expect((blank as InvalidSupplierPaymentDetailsError).problems).toEqual({ address: "Gatuadress krävs för en utländsk mottagare" });
    const sweden = await failure(purchaseService.updateSupplier(us.id, { country: "SE" }));
    expect((sweden as InvalidSupplierPaymentDetailsError).problems).toEqual({ country: "Ett utländskt kontonummer kräver att leverantörens land inte är Sverige" });
    // An older foreign payee without BIC (stored before the rule): an address
    // edit is not locked by it, a payment-detail edit is.
    const old = await makeSupplier({ name: "Old Ltd", country: "TR", paymentMethod: "iban", iban: "TR330006100519786457841326" });
    expect((await purchaseService.updateSupplier(old.id, { address: "Cad. 1", city: "Ankara" })).address).toBe("Cad. 1");
    const touched = await failure(purchaseService.updateSupplier(old.id, { chargeBearer: "DEBT" }));
    expect((touched as InvalidSupplierPaymentDetailsError).problems).toEqual({ bic: "BIC krävs för IBAN utanför SEPA-området" });
  });

  it("the database keeps a foreign account's bank id together and refuses an unknown charge bearer", async () => {
    await expect(makeSupplier({ name: "X", country: "US", paymentMethod: "foreign_account", foreignAccountNumber: "1" })).rejects.toThrow();
    await expect(makeSupplier({ name: "Y", clearingSystem: "USABA" })).rejects.toThrow();
    await expect(makeSupplier({ name: "Z", chargeBearer: "CRED" as never })).rejects.toThrow();
    await expect(makeSupplier({ name: "W", paymentReportingCode: "1a1" })).rejects.toThrow();
    const ok = await makeSupplier({ name: "V", country: "US", paymentMethod: "foreign_account", foreignAccountNumber: "1", clearingSystem: "USABA", clearingMemberId: "123456780" });
    expect(ok.paymentMethod).toBe("foreign_account");
  });
});

describe("fakturans betalningsreferens", () => {
  it("is set on an approved invoice and cleared with null", async () => {
    const supplier = await makeSupplier();
    const invoice = await makeApprovedSupplierInvoice(supplier.id, { registrationNumber: "LF-T10", gross: 500 });
    const set = await supplierInvoiceService.updatePaymentReference(invoice.id, { paymentReference: { kind: "ocr", value: "4605127" } }, userId);
    expect(set).toMatchObject({ paymentReferenceKind: "ocr", paymentReference: "4605127" });
    const cleared = await supplierInvoiceService.updatePaymentReference(invoice.id, { paymentReference: null }, userId);
    expect(cleared).toMatchObject({ paymentReferenceKind: null, paymentReference: null });
  });

  it("is refused on a paid or cancelled invoice", async () => {
    const supplier = await makeSupplier();
    const invoice = await makeApprovedSupplierInvoice(supplier.id, { registrationNumber: "LF-T11", gross: 500 });
    await db.execute(sql`UPDATE supplier_invoices SET status = 'paid' WHERE id = ${invoice.id}`);
    const error = await failure(
      supplierInvoiceService.updatePaymentReference(invoice.id, { paymentReference: { kind: "message", value: "x" } }, userId)
    );
    expect(error).toBeInstanceOf(InvalidStatusTransitionError);
  });
});
