import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { companyChoicesIn, sharedStateIn, type StateKind } from "./helpers/shared-state-guard.js";

// Vakttest, flera företag: every company has a database and a Fastify app of
// its own (buildApp), but they all run in ONE Node process — so whatever lives
// at module level in apps/api/src is shared by them. A cache there gives one
// company's rows, or its silence, to another: plugin-events.ts kept the
// subscribed event types in a `let`, and company 2's events were lost for a
// minute after company 1 had filled it. State belongs in what buildApp makes
// (the closure of a service or a repository), or in a WeakMap per database.
//
// What the guard sees (helpers/shared-state-guard.ts, on TypeScript's own
// parser and scopes, imports between the files followed):
// - let:     a let or var at the top of a file, and one in a block, a loop or
//            an (() => { … })() there that a function goes on writing to;
// - store:   a const that starts empty — new Map(), new Set(), new WeakMap(),
//            new WeakSet(), new Array(), [], {}, also inside a larger literal
//            for the first five — and that a function writes to;
// - table:   the same, only written to as the file loads. Listed too: it is a
//            store the day a function writes to it, and the kind then changes;
// - factory: a const bound to something that remembers. That is a call to a
//            function in src with a variable of its own that a function inside
//            it writes to (createModelDirectory), a generator, any function
//            named create…/make…/open…/start…/connect…, once, memoize … or
//            Fastify/postgres/drizzle, and new X() for a class that is not a
//            known harmless built-in. createX().read and { ...createX() } too;
// - written: any other thing at module level that a function changes: a filled
//            table, an object through its own `this`, a function's property
//            (load.cache = …), a package's export or a global
//            (process.env.X = …; globalThis.x = … also as the file loads);
// - static:  a class's static field that is not readonly, or holds a store.
// A const declared ReadonlySet, ReadonlyMap or readonly X[] is data.
//
// It cannot see: a package's function that remembers under another name; a
// function in src that only passes on what another one remembers, unless its
// name says so; a factory made as an argument (wrap(createX())) or reached
// through a chain of calls (createX().start()); a container handed to a
// function that writes to its parameter, or written to through another name
// (const { rows } = TABLE; for (const row of TABLE) row.n = 1); a timer or a
// listener started as the file loads; the position a /g regular expression
// keeps between .test() calls; state inside a package or packages/shared.
// Review those by hand.
//
// A listed case must hold no company's data, or be keyed so that two
// companies cannot meet in it. An entry that no longer matches fails too.

const ALLOWED: Record<string, { kind: StateKind; why: string }> = {
  "companies/command.ts#console": { kind: "written", why: "only the commands in src/cli call runCommand: a process of their own that serves no company" },
  "modules/article/service/drawing-bom/labels.ts#BY_WORD": { kind: "table", why: "the headings of a parts list, built from the constant above it" },
  "modules/auth/service/auth.service.ts#dummyHash": { kind: "let", why: "the hash of a random value, compared with when the account does not exist" },
  "modules/auth/service/trust-proxy.ts#LOCAL": { kind: "factory", why: "the private address ranges, filled in as the file loads" },
  "modules/economy/service/sie-encoding.ts#BYTE_BY_CHAR": { kind: "table", why: "the CP437 character table" },
  "modules/mail/service/pdf-fonts.ts#fontFiles": { kind: "store", why: "the font files gawd ships, by file name" },
  "modules/mail/service/pdf-fonts.ts#patched": { kind: "store", why: "keyed on the font object of one PDF document" },
  "modules/planning/service/article-overview.ts#bomIndexByEdges": { kind: "store", why: "keyed on the array one calculation loaded, and gone with it" },
  "modules/purchase/service/invoice-scan/claude-interpreter.ts#sharedDirectory": { kind: "factory", why: "Anthropic's model list, one per API key" },
  "modules/purchase/service/invoice-scan/pdf-text.ts#pdfjsPromise": { kind: "let", why: "the pdfjs module itself, loaded once" },
  "modules/system/repository/secret-settings.ts#reported": { kind: "store", why: "which sealed values the log has named: the text differs between databases" },
  "modules/system/repository/secret-settings.ts#report": { kind: "let", why: "the process's log, set once by server.ts" },
  "modules/system/service/delivery-days.ts#steadyOffsets": { kind: "store", why: "Stockholm's offset from UTC per date" },
  "modules/system/service/plugin-events.ts#states": { kind: "store", why: "one state per database, keyed on its drizzle dialect" },
  "modules/system/service/secrets-key.ts#cached": { kind: "let", why: "SECRETS_KEY, one for the whole installation" },
  // The process's own, in a file nothing imports.
  "server.ts#log": { kind: "factory", why: "the process's log" },
  "server.ts#companies": { kind: "let", why: "the list of companies itself" },
  "server.ts#front": { kind: "factory", why: "the receiver that hands each call to its company" },
  "server.ts#stopping": { kind: "let", why: "the whole process is stopping" },
};

// Where the process decides which companies there are. Everywhere else the
// database, its address and the signing key come from buildApp's arguments.
const PROCESS = ["server.ts", "companies/", "cli/"];
const isProcess = (file: string) => PROCESS.some((place) => file === place || (place.endsWith("/") && file.startsWith(place)));

// firstCompany() gives company 1's address and key to whoever calls it, so
// each caller is listed: the default when no company was given.
const FIRST_COMPANY_BY_DEFAULT: Record<string, string> = {
  "app.ts": "buildApp without options.company: the tests",
};

const SRC = fileURLToPath(new URL("../src", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return path.endsWith(".ts") ? [path] : [];
  });
}

const sources = Object.fromEntries(sourceFiles(SRC).map((path) => [relative(SRC, path).split("\\").join("/"), readFileSync(path, "utf8")]));

describe("state shared by the companies in the process", () => {
  const found = new Map(sharedStateIn(sources).map((hit) => [`${hit.file}#${hit.name}`, hit]));

  it("nothing at module level can change unless it is listed with why no company's data is in it", () => {
    const unlisted = [...found].filter(([key, hit]) => ALLOWED[key]?.kind !== hit.kind).map(([key, hit]) => `${key} (${hit.kind}, line ${hit.line})`);
    expect(
      unlisted,
      "every company's app shares this: move it into what buildApp creates (the closure of the service or repository) or key it per database (plugin-events.ts) — or list it, with its kind, and why companies cannot mix in it"
    ).toEqual([]);
  });

  it("every listed case is still there", () => {
    expect(Object.keys(ALLOWED).filter((key) => found.get(key)?.kind !== ALLOWED[key]!.kind), "remove or update the entry").toEqual([]);
  });

  it("nothing imports server.ts", () => {
    expect(Object.keys(sources).filter((file) => /["'](?:\.\.?\/)+server\.js["']/.test(sources[file]!))).toEqual([]);
  });

  it("only the commands take over the process's output", () => {
    expect(Object.keys(sources).filter((file) => /\brunCommand\b/.test(sources[file]!) && !file.startsWith("cli/"))).toEqual(["companies/command.ts"]);
  });
});

describe("which company's database and signing key", () => {
  const choices = Object.entries(sources).map(([file, text]) => ({ file, ...companyChoicesIn(text) }));
  const elsewhere = choices.filter(({ file }) => !isProcess(file));

  it("only the process's own files read DATABASE_URL and JWT_SECRET", () => {
    expect(
      elsewhere.filter((c) => c.settings.length > 0).map((c) => `${c.file}: ${c.settings.join(", ")}`),
      "they are the first company's: take the company's own from buildApp (options.company)"
    ).toEqual([]);
  });

  it("only app.ts imports the first company's db, and only as buildApp's default", () => {
    expect(
      elsewhere.filter((c) => c.file !== "app.ts" && c.dbImports.length > 0).map((c) => `${c.file}: ${c.dbImports.join(" | ")}`),
      "the database comes as an argument (Db | Tx); import only its type"
    ).toEqual([]);
    const app = choices.find((c) => c.file === "app.ts")!;
    expect(app.dbImports).toEqual(["import { db }"]);
    expect(app.dbUses, "app.ts uses db outside a parameter's default").toBe(0);
  });

  it("only the listed defaults ask for the first company", () => {
    expect(elsewhere.filter((c) => c.firstCompany).map((c) => c.file).sort()).toEqual(Object.keys(FIRST_COMPANY_BY_DEFAULT).sort());
  });
});

describe("the guard is not blind", () => {
  const kinds = (text: string, others: Record<string, string> = {}) =>
    Object.fromEntries(sharedStateIn({ "a.ts": text, ...others }).map((hit) => [hit.file === "a.ts" ? hit.name : `${hit.file}#${hit.name}`, hit.kind]));

  it("sees let and var", () => {
    expect(kinds("let cache: string[] | null = null;")).toEqual({ cache: "let" });
    expect(kinds("export let a = 1, b = 2; var c;")).toEqual({ a: "let", b: "let", c: "let" });
    expect(kinds("let { a, b: [c] } = read();")).toEqual({ a: "let", c: "let" });
    expect(kinds("declare let ambient: string;")).toEqual({});
    // Inside a function it is one call's own.
    expect(kinds("export function f() { let n = 0; n++; return n; }")).toEqual({});
    // A loop's counter ends with the loop; one a function goes on using does not.
    expect(kinds("for (let i = 0; i < 3; i++) fill(i);")).toEqual({});
    expect(kinds("{ let n = 0; next = () => ++n; }")).toEqual({ n: "let" });
    expect(kinds("export const next = (() => { let n = 0; return () => ++n; })();")).toEqual({ n: "let" });
  });

  it("sees an empty container, and whether it is only filled as the file loads", () => {
    for (const empty of ["new Map()", "new Map<string, number>()", "new Map([])", "new Map(null)", "new Set()", "new WeakMap()", "new WeakSet()"]) {
      expect(kinds(`const cache = ${empty};`), empty).toEqual({ cache: "table" });
      expect(kinds(`const cache = ${empty}; export function f(k: object) { cache.delete(k); }`), empty).toEqual({ cache: "store" });
    }
    expect(kinds("const rows: string[] = []; export const add = (r: string) => rows.push(r);")).toEqual({ rows: "store" });
    expect(kinds("const rows = new Array(3); export const add = (i: number) => { rows[i] = 1; };")).toEqual({ rows: "store" });
    expect(kinds("const byId = {} as Record<string, number>; export const put = (id: string) => { byId[id] = 1; };")).toEqual({ byId: "store" });
    expect(kinds('const T = new Map(); for (const w of ["a"]) T.set(w, 1); ["b"].forEach((w) => T.set(w, 1));')).toEqual({ T: "table" });
    // Inside a literal, behind a choice, in a wrapper.
    expect(kinds("const state = { seen: new Set() };")).toEqual({ state: "table" });
    expect(kinds("const cache = globalThis.cache ?? new Map();")).toEqual({ cache: "table" });
    expect(kinds("const cache = Object.freeze({ seen: new Map() });")).toEqual({ cache: "table" });
    // A filled one is data, and so are a table's empty rows and a readonly type.
    expect(kinds('const T = new Set(["a"]); const U = { a: [], b: ["x"], c: {} }; const V = [1];')).toEqual({});
    expect(kinds("const T: Record<string, ReadonlySet<string>> = { a: new Set() }; const L: readonly string[] = [];")).toEqual({});
    // A new one per call.
    expect(kinds("export function f(rows: string[]) { const seen = new Set(); for (const r of rows) seen.add(r); return seen; }")).toEqual({});
  });

  it("sees what a function changes in something that began filled", () => {
    expect(kinds('const T = new Map([["a", 1]]); export function f() { T.set("b", 2); }')).toEqual({ T: "written" });
    expect(kinds("const settings = { rate: 1 }; export function f() { settings.rate = 2; }")).toEqual({ settings: "written" });
    expect(kinds("const settings = { n: { m: 1 } }; export const f = () => settings.n.m++;")).toEqual({ settings: "written" });
    expect(kinds('const T = { a: 1 } as Record<string, number>; export const f = () => { delete T["a"]; };')).toEqual({ T: "written" });
    expect(kinds("const T = { a: 1 }; export const f = (x: object) => Object.assign(T, x);")).toEqual({ T: "written" });
    expect(kinds("const T = { a: 1, b: 2 }; export const f = () => { [T.a, T.b] = [2, 1]; ({ x: T.a } = g()); };")).toEqual({ T: "written" });
    expect(kinds("const T = [{ id: 1, n: 0 }]; export const f = (id: number) => { T.find((r) => r.id === id)!.n = 1; };")).toEqual({ T: "written" });
    expect(kinds("export function load() { load.cache = 1; }")).toEqual({ load: "written" });
    // Through the object's own `this`, also in an arrow function in its method.
    expect(kinds("export const T = { last: null, set(v: string) { this.last = v; } };")).toEqual({ T: "written" });
    expect(kinds("const T = { rows: [1], add: function (r: number) { [r].forEach((x) => this.rows.push(x)); } };")).toEqual({ T: "written" });
    expect(kinds("const T = { get value() { return (this.cached ??= read()); } };")).toEqual({ T: "written" });
    expect(kinds("register({ n: 0, next() { return ++this.n; } });")).toEqual({ this: "written" });
    expect(kinds("export function f() { return { n: 0, next() { return ++this.n; } }; }")).toEqual({});
    // As the file loads it is still being written, and a copy is another list.
    expect(kinds("const T = { a: 1 }; T.a = 2; export const f = () => [...T.list].sort();")).toEqual({});
    // The same name inside the function is another variable.
    expect(kinds("const rows = [1]; export function f() { const rows = [2]; rows.push(3); }")).toEqual({});
    expect(kinds("const rows = [1]; export function f(rows: number[]) { rows.push(3); }")).toEqual({});
  });

  it("follows an import to the file that has the state, and sees a package or a global changed", () => {
    expect(kinds('import { T } from "./b.js"; export const f = () => T.push(1);', { "b.ts": "export const T = [1];" })).toEqual({ "b.ts#T": "written" });
    expect(kinds('import { T as U } from "./lib/c.js"; export const f = () => { U.x = 1; };', { "lib/c.ts": 'export * from "./b.js";', "lib/b.ts": "export const T = { x: 0 };" })).toEqual({
      "lib/b.ts#T": "written",
    });
    expect(kinds('import lib from "lib"; export const f = () => { lib.options.lang = "sv"; };')).toEqual({ lib: "written" });
    expect(kinds('export const f = () => { process.env.TZ = "UTC"; globalThis.cache = 1; };')).toEqual({ process: "written", globalThis: "written" });
    expect(kinds("(globalThis as any).cache ??= new Map();")).toEqual({ globalThis: "written" });
    expect(kinds("export const f = (k: string) => globalThis.cache.set(k, 1);")).toEqual({ globalThis: "written" });
    // A package's own method is no change to it, nor is a parameter's.
    expect(kinds('import { db } from "@navet/db"; export const f = (tx: Tx) => { db.delete(t); tx.delete(t); };')).toEqual({});
  });

  it("sees a factory by what its function remembers, and by its name", () => {
    const directory = "export function modelDirectory() { let current = null; return { read: () => { current = 1; return current; } }; }";
    expect(kinds('import { modelDirectory } from "./b.js"; const shared = modelDirectory();', { "b.ts": directory })).toEqual({ shared: "factory" });
    expect(kinds("const counter = () => { const seen = new Set(); return (id: string) => seen.add(id); }; const count = counter();")).toEqual({ count: "factory" });
    expect(kinds("function* ids() { let i = 0; while (true) yield i++; } const id = ids();")).toEqual({ id: "factory" });
    for (const call of ["createThing()", "lib.createThing()", "makeThing()", "await openThing()", "startThing()", "Fastify()", "postgres(url)", "once(f)", "memoize(f)"]) {
      expect(kinds(`const thing = ${call};`), call).toEqual({ thing: "factory" });
    }
    expect(kinds("const thing = new Directory();")).toEqual({ thing: "factory" });
    expect(kinds("const { log } = Fastify({ logger: true });")).toEqual({ log: "factory" });
    // Behind a namespace, a member, a spread, a default export or a method with `this`.
    expect(kinds('import * as lib from "./b.js"; const shared = lib.modelDirectory();', { "b.ts": directory })).toEqual({ shared: "factory" });
    expect(kinds(`${directory} export const read = modelDirectory().read;`)).toEqual({ read: "factory" });
    expect(kinds("const log = Fastify({ logger: true }).log; const api = { ...createThing(), x: 1 };")).toEqual({ log: "factory", api: "factory" });
    expect(kinds("export default new Map();")).toEqual({ default: "store" });
    expect(kinds(`${directory} export default modelDirectory();`)).toEqual({ default: "factory" });
    expect(kinds("const counter = () => ({ n: 0, next() { return ++this.n; } }); const count = counter();")).toEqual({ count: "factory" });
    // One that only counts on the way to its answer remembers nothing.
    expect(kinds("function sum(rows: number[]) { let n = 0; rows.forEach((r) => { n += r; }); return n; } const total = sum([1]);")).toEqual({});
    expect(kinds('const F = new Intl.DateTimeFormat("sv-SE"); const R = new RegExp("a"); const K = createHash("sha256").update("x").digest(); const N = numericMax(12, 2);')).toEqual({});
    // Made per call: each app gets its own.
    expect(kinds(`${directory} export const f = () => modelDirectory();`)).toEqual({});
  });

  it("sees a class's static fields", () => {
    expect(kinds("export class A { static count = 0; static readonly cache = new Map(); static readonly NAME = 'a'; n = 0; static of() { return new A(); } }")).toEqual({
      "A.count": "static",
      "A.cache": "static",
    });
    expect(kinds("export class A { static readonly byId = { a: 1 }; add() { A.byId.a = 2; } }")).toEqual({ A: "written" });
    expect(kinds("export class A { static readonly byId = { a: 1 }; static add() { this.byId.a = 2; } }")).toEqual({ A: "written" });
    expect(kinds("const B = class { static #last: string | null = null; };")).toEqual({ "B.#last": "static" });
    expect(kinds("export class A { rows: string[] = []; add(r: string) { this.rows.push(r); } }")).toEqual({});
  });

  it("does not read comments or strings as code", () => {
    expect(kinds("// let cache = null;\nconst text = `let cache = new Map();`;")).toEqual({});
  });

  it("sees a file that picks the first company by itself", () => {
    const settings = (text: string) => companyChoicesIn(text).settings;
    expect(settings("const url = process.env.DATABASE_URL;")).toEqual(["DATABASE_URL"]);
    expect(settings('const key = process.env["JWT_SECRET"];')).toEqual(["JWT_SECRET"]);
    expect(settings("const { DATABASE_URL: url, JWT_SECRET } = process.env;")).toEqual(["DATABASE_URL", "JWT_SECRET"]);
    expect(settings("function f(env = process.env) { return env.JWT_SECRET; }")).toEqual(["JWT_SECRET"]);
    expect(settings('// DATABASE_URL points at the database\nconst text = "set JWT_SECRET in .env"; process.env.WEB_ORIGIN;')).toEqual([]);

    const imports = (text: string) => companyChoicesIn(text).dbImports;
    for (const text of [
      'import { articles, db, type Db } from "@navet/db";',
      'import { db as database } from "@navet/db";',
      'import * as navet from "@navet/db";',
      'export { db } from "@navet/db";',
      'export * from "@navet/db";',
      'const { db } = await import("@navet/db");',
      'import { db } from "../../../../../packages/db/src/client.js";',
    ]) {
      expect(imports(text), text).toHaveLength(1);
    }
    expect(imports('import { articles, type Db, type db } from "@navet/db"; import type { db as x } from "@navet/db"; import { db } from "./fake.js";')).toEqual([]);

    const uses = (text: string) => companyChoicesIn(`import { db } from "@navet/db"; ${text}`).dbUses;
    expect(uses("export function buildApp(database = db) { return make({ db: database }); }")).toBe(0);
    expect(uses("const repo = createRepo(db);")).toBe(1);
    expect(uses("export function buildApp(database = db) { return make({ db }); }")).toBe(1);

    expect(companyChoicesIn('import { firstCompany as first } from "../companies/company-context.js";').firstCompany).toBe(true);
    expect(companyChoicesIn('import * as context from "../companies/company-context.js"; context.firstCompany();').firstCompany).toBe(true);
    expect(companyChoicesIn('import { FIRST_COMPANY_CODE } from "../companies/company-context.js";').firstCompany).toBe(false);
  });
});
