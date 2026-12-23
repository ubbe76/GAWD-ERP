import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { auditLog, db, importLog, suppliers, users } from "@navet/db";
import type { ImportBatchPreviewInput, ImportCommitInput } from "@navet/shared";
import { createImportRepository } from "../src/modules/import/repository/import.repository.js";
import { createImportRunners } from "../src/modules/import/repository/import-run.js";
import { createImportService, type ImportRowResult } from "../src/modules/import/service/import.service.js";
import { maskedNumber } from "../src/modules/import/service/import-changes.js";
import { detectImportEntity } from "../src/modules/import/service/detect.js";
import { waitForLockWaiter } from "./helpers/year-end.js";

// Betaluppgifter: nothing is written that the user has not approved, and an
// approval is worth exactly what was shown — the server decides both.

const imports = createImportService(createImportRepository(db), createImportRunners(db));

const BG = "50501055";
const BG2 = "58056201";
const IBAN = "SE4550000000058398257466";

function file(fields: string[], rows: string[][], extra: Partial<ImportCommitInput> = {}): ImportCommitInput {
  return { mapping: Object.fromEntries(fields.map((field) => [field, field])), rows, ...extra };
}
const rowsOf = async (input: ImportCommitInput): Promise<ImportRowResult[]> => (await imports.preview("supplierPayments", input)).rows;
const approvalsOf = async (input: ImportCommitInput) => (await rowsOf(input)).flatMap((row) => (row.approval ? [row.approval.fingerprint] : []));
const supplier = async (number: string) => (await db.select().from(suppliers).where(eq(suppliers.supplierNumber, number)))[0]!;
const events = () => db.select().from(auditLog).where(eq(auditLog.action, "payment_details_updated"));

let userId: string;
beforeAll(async () => {
  const [user] = await db
    .insert(users)
    .values({ email: `pay-${crypto.randomUUID()}@example.com`, passwordHash: "x", name: "Importör Exempel", role: "admin" })
    .returning();
  userId = user!.id;
});
beforeEach(async () => {
  await db.execute(sql`TRUNCATE suppliers, import_log, audit_log CASCADE`);
  await db.insert(suppliers).values([
    { supplierNumber: "9001", name: "Stålgrossisten", paymentMethod: "bankgiro", bankgiro: BG },
    { supplierNumber: "9002", name: "Ytbehandlarna" },
    { supplierNumber: "9003", name: "Kugghjulet" },
  ]);
});

describe("planen", () => {
  it("shows what changes, and says whether it replaces something", async () => {
    const rows = await rowsOf(
      file(["supplierNumber", "bankgiro"], [["9001", "5805-6201"], ["9002", "5050-1055"], ["9003", ""]])
    );
    expect(rows.map((row) => row.errors)).toEqual([[], [], []]);
    expect(rows[0]!.approval).toMatchObject({ replaces: true, fields: [{ label: "Bankgiro", before: BG, after: BG2 }] });
    // A supplier without a payment method gets the one its only account answers.
    expect(rows[1]!.approval).toMatchObject({
      replaces: false,
      fields: [
        { label: "Betalningssätt", before: null, after: "Bankgiro" },
        { label: "Bankgiro", before: null, after: BG },
      ],
    });
    // Nothing filled in: nothing to approve.
    expect(rows[2]!.approval).toBeUndefined();
  });

  it("holds the card's rules against the merged details, in Swedish", async () => {
    const rows = await rowsOf(
      file(
        ["supplierNumber", "paymentMethod", "bankgiro", "iban", "chargeBearer"],
        [
          ["9002", "", "5050-1056", "", ""],
          ["9003", "IBAN", "", "", ""],
          ["9001", "Swish", "", "", ""],
          ["9001", "", "", "", "delat"],
          ["7777", "", "5050-1055", "", ""],
          ["", "", "5050-1055", "", ""],
        ]
      )
    );
    expect(rows.map((row) => row.errors)).toEqual([
      ["Bankgironumret ska vara 7–8 siffror med giltig kontrollsiffra"],
      ["IBAN saknas"],
      ['Okänt betalningssätt "Swish" — ange Bankgiro, Plusgiro, Bankkonto, IBAN, Utländskt kontonummer'],
      ["Leverantören 9001 står redan på rad 4"],
      ["Leverantören 7777 finns inte"],
      ["Leverantörsnummer saknas"],
    ]);
  });

  it("warns about another name and about several accounts without a payment method", async () => {
    const rows = await rowsOf(
      file(["supplierNumber", "name", "bankgiro", "iban"], [["9002", "Ytbehandlarna AB", BG, IBAN], ["9003", "kugghjulet", BG, ""]])
    );
    expect(rows[0]!.warnings).toEqual([
      "Leverantören 9002 heter Ytbehandlarna i gawd, inte Ytbehandlarna AB",
      "Betalningssätt saknas — leverantören kan inte betalas via betalfil förrän det är valt",
    ]);
    expect(rows[1]!.warnings).toEqual([]);
  });

  it("Hoppa över befintliga leaves a supplier that has details", async () => {
    const rows = await rowsOf(file(["supplierNumber", "bankgiro"], [["9001", BG2], ["9002", BG]], { skipExisting: true }));
    expect(rows.map((row) => row.skipReason)).toEqual(["Leverantören har redan betaluppgifter", undefined]);
  });
});

describe("godkännandet", () => {
  const input = file(["supplierNumber", "bankgiro"], [["9001", BG2], ["9002", BG], ["9003", BG]]);

  it("writes nothing without approvals", async () => {
    const result = await imports.commit("supplierPayments", input, { userId });
    expect(result).toMatchObject({ updated: 0, skipped: 3, changeSummary: { created: 0, changed: 0, removed: 0, unchanged: 0 } });
    expect(result.skippedRows.map((row) => row.reason)).toEqual(["Inte godkänd", "Inte godkänd", "Inte godkänd"]);
    expect((await supplier("9001")).bankgiro).toBe(BG);
    expect((await supplier("9002")).bankgiro).toBeNull();
    expect(await events()).toEqual([]);
  });

  it("writes the approved ones only, each with its event", async () => {
    const [first, second] = await approvalsOf(input);
    const result = await imports.commit("supplierPayments", { ...input, fileName: "bg.xlsx", approvals: [first!, second!] }, { userId });
    expect(result).toMatchObject({ updated: 2, skipped: 1, changeSummary: { created: 0, changed: 2, removed: 0, unchanged: 0 } });
    expect(result).not.toHaveProperty("notWritten");
    expect(result.skippedRows).toMatchObject([{ rowNumber: 4, reason: "Inte godkänd" }]);
    expect(await supplier("9001")).toMatchObject({ paymentMethod: "bankgiro", bankgiro: BG2 });
    expect(await supplier("9002")).toMatchObject({ paymentMethod: "bankgiro", bankgiro: BG });
    expect((await supplier("9003")).bankgiro).toBeNull();
    const logged = await events();
    expect(logged.map((event) => event.userId)).toEqual([userId, userId]);
    expect(logged.map((event) => event.detail)).toContainEqual({
      supplierNumber: "9001",
      name: "Stålgrossisten",
      before: { bankgiro: BG },
      after: { bankgiro: BG2 },
    });
  });

  it("an approval does not cover another number, another supplier or a changed file", async () => {
    const [approval] = await approvalsOf(file(["supplierNumber", "bankgiro"], [["9001", BG2]]));
    const other = file(["supplierNumber", "iban"], [["9001", IBAN]], { approvals: [approval!] });
    expect((await imports.commit("supplierPayments", other)).skippedRows[0]!.reason).toBe("Inte godkänd, eller ändrad sedan granskningen");
    const another = file(["supplierNumber", "bankgiro"], [["9002", BG2]], { approvals: [approval!] });
    expect((await imports.commit("supplierPayments", another)).skippedRows[0]!.reason).toBe("Inte godkänd, eller ändrad sedan granskningen");
    // The number belongs to somebody else by now, with the same details.
    await db.update(suppliers).set({ supplierNumber: "9101" }).where(eq(suppliers.supplierNumber, "9001"));
    await db.insert(suppliers).values({ supplierNumber: "9001", name: "En annan leverantör", paymentMethod: "bankgiro", bankgiro: BG });
    const same = file(["supplierNumber", "bankgiro"], [["9001", BG2]], { approvals: [approval!] });
    expect((await imports.commit("supplierPayments", same)).skippedRows[0]!.reason).toBe("Inte godkänd, eller ändrad sedan granskningen");
    expect(await events()).toEqual([]);
  });

  it("a supplier changed since the review is not written, whether before the import or during it", async () => {
    const approvals = await approvalsOf(input);
    await db.update(suppliers).set({ bankgiro: "9912346" }).where(eq(suppliers.supplierNumber, "9001"));
    const before = await imports.commit("supplierPayments", { ...input, approvals });
    // The plan is made again from what is stored now: another fingerprint.
    expect(before.skippedRows).toMatchObject([{ rowNumber: 2, reason: "Inte godkänd, eller ändrad sedan granskningen" }]);

    await db.update(suppliers).set({ bankgiro: BG }).where(eq(suppliers.supplierNumber, "9001"));
    let during: ReturnType<typeof imports.commit> | undefined;
    await db.transaction(async (tx) => {
      await tx.update(suppliers).set({ plusgiro: "4892162" }).where(eq(suppliers.supplierNumber, "9001"));
      during = imports.commit("supplierPayments", { ...input, approvals });
      await waitForLockWaiter();
    });
    expect((await during!).skippedRows).toMatchObject([{ rowNumber: 2, reason: "Ändrad sedan granskningen — kontrollera och godkänn igen" }]);
    expect(await supplier("9001")).toMatchObject({ bankgiro: BG, plusgiro: "4892162" });
  });

  it("the batch preview shows every supplier's change, for suppliers the same batch creates too, and keeps nothing", async () => {
    const files: ImportBatchPreviewInput["files"] = [
      { entity: "suppliers", ...file(["supplierNumber", "name"], [["9100", "Nya Leverantören"]]) },
      { entity: "supplierPayments", ...file(["supplierNumber", "bankgiro"], [["9100", BG], ["9001", BG2]]) },
    ];
    const preview = (await imports.previewBatch(files)).files[1]!;
    if (preview.status !== "previewed") throw new Error(preview.status);
    expect(preview.changeSummary).toEqual({ created: 0, changed: 2, removed: 0, unchanged: 0 });
    expect(await events()).toEqual([]);
    expect((await supplier("9001")).bankgiro).toBe(BG);
    // The approvals hold for the commits that follow, new ids and all.
    const approvals = preview.rows.map((row) => row.approval!.fingerprint);
    await imports.commit("suppliers", files[0]!);
    const { entity: _entity, ...payments } = files[1]!;
    expect(await imports.commit("supplierPayments", { ...payments, approvals })).toMatchObject({ updated: 2, skipped: 0 });
    expect((await supplier("9100")).bankgiro).toBe(BG);
  });
});

describe("importloggen", () => {
  it("keeps the end of an account number, never the whole, and no approvals", async () => {
    const input = file(["supplierNumber", "bankgiro"], [["9001", BG2]]);
    const result = await imports.commit("supplierPayments", { ...input, approvals: await approvalsOf(input) }, { userId });
    const [row] = await db.select().from(importLog).where(eq(importLog.id, result.logId!));
    expect(row!.changes).toEqual([
      { kind: "changed", key: ["9001"], fields: [{ field: "bankgiro", label: "Bankgiro", before: "••••1055", after: "••••6201" }] },
    ]);
    expect(row!.options).toEqual({});
    expect(JSON.stringify(row)).not.toContain(BG2);
    const [event] = await db.select().from(auditLog).where(eq(auditLog.entityId, row!.id));
    expect(JSON.stringify(event!.detail)).not.toContain(BG2);
  });

  it.each([["58056201", "••••6201"], ["1234", "••••34"], ["12", "••••2"], ["7", "••••"]])("masks %s as %s", (value, masked) => {
    expect(maskedNumber(value)).toBe(masked);
  });
});

describe("igenkänningen", () => {
  it("knows a file of accounts, and leaves a supplier file with a bankgiro column a supplier file", () => {
    expect(detectImportEntity(["Leverantörsnummer", "Bankgiro"])).toBe("supplierPayments");
    expect(detectImportEntity(["Leverantör", "Namn", "Betalningssätt", "IBAN", "BIC"])).toBe("supplierPayments");
    expect(detectImportEntity(["Leverantörsnummer", "Namn", "Organisationsnummer", "Bankgiro"])).toBe("suppliers");
    expect(detectImportEntity(["Leverantörsnummer", "Namn"])).toBe("suppliers");
  });
});
