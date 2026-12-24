import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_NEW_FILE_DOCUMENTS, DOCUMENT_FILE_QUERY_MAX, FILE_DOCUMENT_AREAS } from "@navet/shared";
import {
  chosenKeys,
  documentFileContext,
  DOCUMENT_FILE_QUERY_MAX as WEB_QUERY_MAX,
  FILE_DOCUMENT_AREA_FIELDS,
  FILE_DOCUMENT_AREAS as WEB_AREAS,
  filesFollowText,
  pdfHrefWithFiles,
  preselectedIds,
  printableFiles,
  type DocumentFile,
} from "../../web/lib/documentFiles";

// Filer på dokument in the web app: the dialogs' pure rules, the mirrored
// constants, and which documents offer the list.
const file = (key: string, extra: Partial<DocumentFile> = {}): DocumentFile => ({
  key,
  fileId: `${key}-fil`,
  articleId: "a",
  articleNumber: "1000",
  filename: `${key}.pdf`,
  contentType: "application/pdf",
  sizeBytes: 1,
  drawingNumber: null,
  revision: null,
  preselected: false,
  printable: true,
  locked: false,
  ...extra,
});
const files = [
  file("lego", { locked: true, preselected: true }),
  file("a", { preselected: true }),
  file("b"),
  file("dxf", { preselected: true, printable: false }),
];
const web = (path: string) => readFileSync(new URL(`../../web/${path}`, import.meta.url), "utf8");

describe("filer på dokument (web)", () => {
  it("mirrors the shared areas and the query's bound", () => {
    expect(WEB_AREAS).toEqual([...FILE_DOCUMENT_AREAS]);
    expect(WEB_QUERY_MAX).toBe(DOCUMENT_FILE_QUERY_MAX);
    expect(DEFAULT_NEW_FILE_DOCUMENTS).toEqual(["manufacturing", "purchase"]);
    expect(FILE_DOCUMENT_AREA_FIELDS).toEqual({ manufacturing: "withManufacturing", purchase: "withPurchase", sales: "withSales" });
  });

  it("starts from the article cards' choice and keeps the locked files out of the keys", () => {
    expect([...preselectedIds(files)]).toEqual(["lego-fil", "a-fil", "dxf-fil"]);
    expect(chosenKeys(files, preselectedIds(files))).toEqual(["a", "dxf"]);
    expect(printableFiles(files).map((f) => f.key)).toEqual(["lego", "a", "b"]);
  });

  it("leaves the address alone until the choice is another, and never sends a DXF to a printout", () => {
    const at = (ids: string[], href = "/pdf") => pdfHrefWithFiles(href, files, new Set(ids));
    expect(at(["lego-fil", "a-fil", "dxf-fil"])).toBe("/pdf");
    expect(at(["a-fil"])).toBe("/pdf");
    expect(at(["a-fil", "b-fil"])).toBe("/pdf?files=a,b");
    expect(at(["b-fil"], "/pdf?variant=quote")).toBe("/pdf?variant=quote&files=b");
    expect(at([])).toBe("/pdf?files=none");
  });

  it("writes the button and the line under a file's name", () => {
    expect([0, 1, 3].map(filesFollowText)).toEqual([
      "Inga filer följer med utskriften",
      "1 fil följer med utskriften",
      "3 filer följer med utskriften",
    ]);
    expect(documentFileContext(file("a"))).toBe("1000");
    expect(documentFileContext(file("a", { drawingNumber: "R-1", revision: "B" }))).toBe("1000 · Ritning R-1 rev B");
  });

  it("is offered by every document that carries files, and by no other", () => {
    expect(web("components/manufacturing/OrderRevisionsSection.tsx")).toContain("/document-files`");
    for (const path of [
      "app/inkop/ordrar/[id]/page.tsx",
      "app/inkop/forfragningar/[id]/page.tsx",
      "components/sales/SalesOrderCardPage.tsx",
      "components/mobile/purchase/MobilePurchaseOrderCard.tsx",
      "components/planning/ProposalsPageClient.tsx",
      "components/purchase/CreatedInquiriesPanel.tsx",
      "components/supply/PurchaseOrderMail.tsx",
    ]) {
      expect(web(path), path).toMatch(/filesHref[:,]/);
    }
    for (const path of [
      "components/purchase/PurchaseReminderDialog.tsx",
      "app/forsaljning/fakturor/[id]/page.tsx",
      "app/kvalitet/avvikelser/[id]/page.tsx",
    ]) {
      expect(web(path), path).not.toContain("document-files");
    }
  });
});
