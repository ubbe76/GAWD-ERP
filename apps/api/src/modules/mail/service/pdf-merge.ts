import { PDFDocument, StandardFonts, type PDFFont } from "pdf-lib";

// Appends article drawings to a generated document. PDF attachments have
// their pages copied in, in their own size (an A3 drawing stays A3);
// JPEG/PNG become one A4 page each, scaled to fit with a margin. A file that
// can't be read (damaged, password-protected) never fails the document — it
// gets a page saying so instead, since the card has said that the file
// follows (Filer på dokument).

export interface AttachableFile {
  filename: string;
  contentType: string;
  data: Buffer;
}

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 40;

// Concatenates whole documents in the given order — the batch printouts
// ("alla skapade inköpsorder" from the behovsberäkning) are just the single
// order PDFs back to back. A thin wrapper over appendFilesToPdf so both
// paths share one pdf-lib code path.
export async function mergePdfs(documents: Buffer[]): Promise<Buffer> {
  const [first, ...rest] = documents;
  if (!first) throw new Error("mergePdfs needs at least one document");
  return appendFilesToPdf(
    first,
    rest.map((data, i) => ({ filename: `document-${i + 2}.pdf`, contentType: "application/pdf", data }))
  );
}

// The standard font has only Latin-1 — a file name with anything else must
// not fail the page that tells about it.
function encodable(font: PDFFont, text: string): string {
  const known = new Set(font.getCharacterSet());
  return [...text].map((char) => (known.has(char.codePointAt(0)!) ? char : "?")).join("");
}

async function addUnreadablePage(merged: PDFDocument, filename: string): Promise<void> {
  const page = merged.addPage([A4.width, A4.height]);
  const bold = await merged.embedFont(StandardFonts.HelveticaBold);
  const regular = await merged.embedFont(StandardFonts.Helvetica);
  const maxWidth = A4.width - MARGIN * 2;
  page.drawText("Filen kunde inte skrivas ut", { x: MARGIN, y: A4.height - 90, size: 16, font: bold });
  page.drawText(encodable(regular, filename), { x: MARGIN, y: A4.height - 116, size: 11, font: regular, maxWidth });
  page.drawText("Den är skadad eller lösenordsskyddad. Öppna den från artikelkortets flik Filer och skriv ut den för sig.", {
    x: MARGIN,
    y: A4.height - 160,
    size: 11,
    lineHeight: 15,
    font: regular,
    maxWidth,
  });
}

export async function appendFilesToPdf(base: Buffer, files: AttachableFile[]): Promise<Buffer> {
  if (files.length === 0) return base;

  const merged = await PDFDocument.load(base);

  for (const file of files) {
    try {
      if (file.contentType === "application/pdf") {
        const source = await PDFDocument.load(file.data);
        const pages = await merged.copyPages(source, source.getPageIndices());
        for (const page of pages) merged.addPage(page);
        continue;
      }

      const image =
        file.contentType === "image/png" ? await merged.embedPng(file.data) : await merged.embedJpg(file.data);
      const page = merged.addPage([A4.width, A4.height]);
      const maxWidth = A4.width - MARGIN * 2;
      const maxHeight = A4.height - MARGIN * 2;
      const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);
      const width = image.width * scale;
      const height = image.height * scale;
      page.drawImage(image, {
        x: (A4.width - width) / 2,
        y: (A4.height - height) / 2,
        width,
        height,
      });
    } catch {
      await addUnreadablePage(merged, file.filename);
    }
  }

  return Buffer.from(await merged.save());
}
