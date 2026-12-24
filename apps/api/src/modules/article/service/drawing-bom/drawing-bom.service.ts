import type { DrawingBomArticle, DrawingBomEngine, DrawingBomOutcome, DrawingBomProposal, InvoiceScanAiModel } from "@navet/shared";
import { AI_IMAGE_MAX_BASE64_CHARS, AI_PDF_MAX_PAGES, base64Length } from "../../../purchase/service/invoice-scan/ai-fields.js";
import { claudeInterpreterFactory } from "../../../purchase/service/invoice-scan/claude-interpreter.js";
import {
  AI_TEXTS,
  aiErrorText,
  InvoiceInterpreterError,
  type InvoiceInterpreterFactory,
  type InvoiceInterpreterFile,
} from "../../../purchase/service/invoice-scan/invoice-interpreter.js";
import { InvalidFileTypeError } from "../article.service.js";
import { aiDrawingBomRowsSchema, type AiDrawingBomRow } from "./ai-fields.js";
import { bomLookupKeys, matchBomRow, partOfPosition, type BomCandidate, type BomLookupKeys } from "./match.js";
import { readDrawingContent } from "./page-content.js";
import { mayHoldPartsList, readPartsLists, type BomTableRow } from "./table-rules.js";
import { cellText, parseBomUnit } from "./values.js";

// Läs in från ritning (Beredning, 2026-12-24): reads the parts list on one of
// the article's drawings and answers with a proposal. Stores nothing — the
// user reviews the list, and POST /articles/:id/bom/batch writes it.
//
// The rules read the PDF's own text on the server. The AI is asked only when
// the user presses Tolka med AI (its own mode under System → Fakturaskanning,
// off by default: a drawing is often the customer's), never by itself. The
// matching against the register is always done here, on the answer.

const FILE_TYPES: readonly string[] = ["application/pdf", "image/jpeg", "image/png"];

// Tolka med AI without a configured AI interpretation for drawings. 409.
export class DrawingBomAiNotConfiguredError extends Error {
  constructor() {
    super("AI interpretation of drawings is not configured");
    this.name = "DrawingBomAiNotConfiguredError";
  }
}

export const DRAWING_AI_TEXTS = {
  noRows: "AI-tjänsten hittade ingen stycklista på ritningen",
  truncated: "Svaret blev för långt — listan kan sakna rader på slutet",
} as const;

const AI_MAX_NUMBER = 9_999_999;
const positive = (value: number | null, max: number) => (value !== null && value > 0 && value <= max ? value : null);

function fromAi(row: AiDrawingBomRow): BomTableRow {
  return {
    position: cellText(row.position ?? "", 20),
    articleNumber: cellText(row.articleNumber ?? "", 50),
    otherNumbers: [],
    name: cellText(row.name ?? "", 255),
    quantity: positive(row.quantity, AI_MAX_NUMBER),
    unit: parseBomUnit(row.unit ?? ""),
    lengthMm: positive(row.lengthMm, 1_000_000),
    material: cellText(row.material ?? "", 100),
  };
}

export function createDrawingBomService(deps: {
  articles: {
    getArticle(id: string): Promise<{ articleNumber: string } | null>;
    downloadFile(articleId: string, fileId: string): Promise<{ contentType: string; data: Buffer }>;
  };
  repo: {
    candidates(keys: BomLookupKeys): Promise<BomCandidate[]>;
    articles(ids: string[]): Promise<Map<string, DrawingBomArticle>>;
  };
  settings: { read(): Promise<{ drawingAiMode: "off" | "manual"; aiApiKey: string | null; aiModel: InvoiceScanAiModel }> };
  interpreters?: InvoiceInterpreterFactory;
  log?: (msg: string, extra?: unknown) => void;
}) {
  const interpreters = deps.interpreters ?? claudeInterpreterFactory;
  const log = deps.log ?? ((msg: string, extra?: unknown) => console.error(msg, extra));

  async function byRules(file: { contentType: string; data: Buffer }): Promise<{ outcome: DrawingBomOutcome; rows: BomTableRow[] }> {
    if (file.contentType !== "application/pdf") return { outcome: "image", rows: [] };
    try {
      const content = await readDrawingContent(file.data, mayHoldPartsList);
      const rows = readPartsLists(content.views);
      return { outcome: rows.length > 0 ? "rows" : content.hasText ? "no_table" : "no_text", rows };
    } catch {
      return { outcome: "unreadable", rows: [] };
    }
  }

  async function byAi(file: { contentType: string; data: Buffer }, config: { apiKey: string; model: InvoiceScanAiModel }) {
    const failed = (aiError: string) => ({ rows: [] as BomTableRow[], uncertain: new Set<BomTableRow>(), aiError, aiModel: null as string | null });
    if (file.contentType !== "application/pdf") {
      if (base64Length(file.data.length) > AI_IMAGE_MAX_BASE64_CHARS) return failed(AI_TEXTS.imageTooLarge);
    } else {
      // pdfjs could not read it — the AI service may still.
      const pages = await readDrawingContent(file.data, () => false, { maxPages: 0 }).then(
        (content) => content.pageCount,
        () => null
      );
      if (pages !== null && pages > AI_PDF_MAX_PAGES) return failed(AI_TEXTS.tooManyPages);
    }
    try {
      const answer = await interpreters(config).interpretDrawingBom({ contentType: file.contentType as InvoiceInterpreterFile["contentType"], data: file.data });
      const parsed = aiDrawingBomRowsSchema.safeParse(answer.rows);
      if (!parsed.success) throw new InvoiceInterpreterError("invalid_response");
      const read = parsed.data.map((row) => ({ row: fromAi(row), uncertain: row.confidence === "low" })).filter(({ row }) => row.articleNumber !== null || row.name !== null);
      return {
        rows: read.map((r) => r.row),
        uncertain: new Set(read.filter((r) => r.uncertain).map((r) => r.row)),
        aiError: answer.truncated ? DRAWING_AI_TEXTS.truncated : read.length === 0 ? DRAWING_AI_TEXTS.noRows : null,
        aiModel: answer.model,
      };
    } catch (err) {
      // Never the provider's text: only the kind reaches the log.
      const known = err instanceof InvoiceInterpreterError;
      log("drawing parts list: AI interpretation failed", known ? { kind: err.kind, detail: err.detail } : { error: (err as Error)?.name });
      return failed(aiErrorText(err));
    }
  }

  return {
    async propose(articleId: string, fileId: string, engine: DrawingBomEngine): Promise<DrawingBomProposal> {
      const file = await deps.articles.downloadFile(articleId, fileId);
      if (!FILE_TYPES.includes(file.contentType)) throw new InvalidFileTypeError(file.contentType);
      const config = await deps.settings.read();
      const aiAvailable = config.drawingAiMode !== "off" && config.aiApiKey !== null;

      let rows: BomTableRow[];
      let outcome: DrawingBomOutcome;
      let uncertain: ReadonlySet<BomTableRow> = new Set();
      let aiError: string | null = null;
      let aiModel: string | null = null;
      if (engine === "ai") {
        if (!aiAvailable) throw new DrawingBomAiNotConfiguredError();
        ({ rows, uncertain, aiError, aiModel } = await byAi(file, { apiKey: config.aiApiKey!, model: config.aiModel }));
        outcome = rows.length > 0 ? "rows" : "no_table";
      } else ({ outcome, rows } = await byRules(file));

      const own = (await deps.articles.getArticle(articleId))?.articleNumber.toUpperCase();
      const candidates = rows.length > 0 ? await deps.repo.candidates(bomLookupKeys(rows)) : [];
      const matches = rows.map((row) => matchBomRow(row, candidates));
      const found = await deps.repo.articles([...new Set(matches.flatMap((m) => [m.articleId, m.suggestion?.articleId].filter((id): id is string => !!id)))]);
      const positions = new Set(rows.flatMap((row) => row.position ?? []));

      return {
        engine,
        outcome,
        aiAvailable,
        aiError,
        aiModel,
        rows: rows.map((row, i) => {
          const match = matches[i]!;
          const self = match.articleId === articleId || (row.articleNumber !== null && row.articleNumber.toUpperCase() === own);
          const suggested = match.suggestion && match.suggestion.articleId !== articleId ? found.get(match.suggestion.articleId) : undefined;
          return {
            position: row.position,
            articleNumber: row.articleNumber,
            name: row.name,
            quantity: row.quantity,
            unit: row.unit,
            lengthMm: row.lengthMm,
            material: row.material,
            uncertain: uncertain.has(row),
            article: self || !match.articleId ? null : (found.get(match.articleId) ?? null),
            suggestion: suggested ? { article: suggested, via: match.suggestion!.via } : null,
            self,
            partOf: partOfPosition(row.position, positions),
          };
        }),
      };
    },
  };
}

export type DrawingBomService = ReturnType<typeof createDrawingBomService>;
