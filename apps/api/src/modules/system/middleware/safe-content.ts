import type { FastifyReply, FastifyRequest } from "fastify";

// No answer from the API may run a script when a browser opens it directly.
// Uploaded files are served from the same address as the program, so an SVG
// or HTML file with a script in it would run with the reader's session — and,
// with several companies on one address, could read another company's data.
//
// Every answer gets nosniff (the browser believes the declared type), and
// every answer whose type is not on the list below gets a policy that stops
// scripts and gives the document an origin of its own. The list is what a
// browser cannot run a script from; anything new, unknown or missing gets the
// policy without anyone having to remember it. PDF is on the list because a
// script in one never reaches the page's address, and Chrome versions have
// refused to show a PDF under `sandbox`.
// (Fastify's own 400 and 414 for an address it cannot read are sent past the
// hooks, without either header. They are always JSON.)
//
// The policy only governs a document the browser opens: a download, and a
// picture in an <img>, are not affected by it. Styles and embedded pictures
// are allowed so that an SVG opened directly still looks right.
export const SAFE_CONTENT_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";

const SCRIPTLESS_TYPES = new Set([
  "application/json",
  "application/pdf",
  "application/octet-stream",
  "application/zip",
  "application/gzip",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "text/csv",
  "text/css",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/bmp",
]);

// One type with ordinary parameters. A comma is never accepted: it is how two
// headers are joined (`image/png, text/html`), and which of the two counts is
// up to the reader. Stored content types come from whoever uploaded the file.
const ONE_TYPE = /^\s*([a-z0-9.+-]+\/[a-z0-9.+-]+)\s*(;[^,]*)?$/i;

export function isScriptless(contentType: unknown): boolean {
  if (typeof contentType !== "string") return false;
  const type = ONE_TYPE.exec(contentType)?.[1];
  return type !== undefined && SCRIPTLESS_TYPES.has(type.toLowerCase());
}

// An onSend hook, registered once on the root of the app so that every scope
// inherits it. It only sets headers and never touches the payload, so a
// streamed answer (the backup, the file export) is still streamed.
export function safeContent() {
  return async (_req: FastifyRequest, reply: FastifyReply) => {
    reply.header("X-Content-Type-Options", "nosniff");
    if (!isScriptless(reply.getHeader("Content-Type"))) reply.header("Content-Security-Policy", SAFE_CONTENT_POLICY);
  };
}
