// Corrects one fault in postgres.js (3.4.x) after every install.
//
// When a connection is cut while a transaction is open, the transaction's
// ROLLBACK (or its next query) is written to a socket that is already gone.
// The write happens in a setImmediate, so it is an exception nobody can catch
// and it ends the whole process — with several companies in one process, one
// company's broken connection stops them all. The query is refused with
// CONNECTION_CLOSED instead, as the library does for a connection it has
// closed itself.
//
// Run by npm (postinstall). `--check` only says whether it has been done.
// A new version of the library with other code stops the install here: see if
// the fault is gone (postgres-connection-lost.test.ts) before this is removed.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const BEFORE = `  function execute(q) {
    if (terminated)
      return queryError(q, Errors.connection('CONNECTION_DESTROYED', options))
`;
const ADDED = `
    if (!socket) // gawd: packages/db/patch-postgres.mjs
      return queryError(q, Errors.connection('CONNECTION_CLOSED', options))
`;

// …/postgres/cjs/src/index.js
const root = join(dirname(createRequire(import.meta.url).resolve("postgres")), "../..");
for (const file of ["src/connection.js", "cjs/src/connection.js"]) {
  const path = join(root, file);
  const source = readFileSync(path, "utf8");
  if (source.includes(BEFORE + ADDED)) continue;
  if (process.argv.includes("--check") || source.split(BEFORE).length !== 2) {
    console.error(`${path} is not corrected: see packages/db/patch-postgres.mjs`);
    process.exit(1);
  }
  writeFileSync(path, source.replace(BEFORE, BEFORE + ADDED));
}
