import { dirname, join } from "node:path/posix";
import ts from "typescript";

// Scanner behind shared-module-state.test.ts: what in the API's source lives
// once per process, and what picks a database or a signing key by itself. The
// rule and its limits are described in the test.

export type StateKind =
  | "let" // let or var
  | "store" // a const that starts as an empty container and is written to while the API runs
  | "table" // the same, but only written to as the module loads
  | "factory" // a const bound to something that keeps state of its own
  | "written" // anything else at module level that a function writes to
  | "static"; // a class's static field

export interface StateHit {
  file: string;
  name: string;
  kind: StateKind;
  line: number;
}

const K = ts.SyntaxKind;

const COLLECTIONS = new Set(["Map", "Set", "WeakMap", "WeakSet", "Array"]);
// A const declared with one of these stays as it was written, empty or not.
const READONLY_TYPE = /\b(?:ReadonlySet|ReadonlyMap|ReadonlyArray)<|\breadonly\s/;
// Built-in classes whose instances nothing here can change.
const STATELESS_CLASSES = new Set(["RegExp", "Date", "URL", "DateTimeFormat", "NumberFormat", "Collator", "PluralRules", "TextEncoder", "TextDecoder", "Error"]);
// A call by one of these names is taken to give something with a state of its
// own, also when the function is a package's and cannot be read.
const FACTORY_NAME = /^(?:(?:create|make|open|start|connect)(?![a-z])|(?:once|memo|memoize|debounce|throttle|[Ff]astify|postgres|drizzle)$)/;
const MUTATORS = new Set(["set", "add", "delete", "clear", "push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"]);
const OBJECT_WRITERS = new Set(["assign", "defineProperty", "defineProperties", "setPrototypeOf", "set", "deleteProperty"]);
// What these give back is still a part of the container.
const READS_INTO = new Set(["get", "at", "find", "findLast"]);
// These run the function they are given on the spot.
const RUN_AT_ONCE = new Set(["forEach", "map", "flatMap", "filter", "reduce", "reduceRight", "some", "every", "find", "findIndex", "sort", "toSorted", "replace", "replaceAll", "from"]);

const isStatic = (node: ts.PropertyDeclaration) => (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Static) !== 0;

function unwrap(e: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isNonNullExpression(e) || ts.isTypeAssertionExpression(e)) {
    e = e.expression;
  }
  return e;
}

// The last name of what is called: createX(…) and lib.createX(…) are both createX.
function calleeName(callee: ts.Expression): string {
  const e = unwrap(callee);
  return ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : "";
}

// Runs where it stands: (() => { … })() and rows.forEach((row) => { … }).
function runsAtOnce(fn: ts.Node): boolean {
  if (!ts.isArrowFunction(fn) && !ts.isFunctionExpression(fn)) return false;
  if (fn.asteriskToken) return false;
  let node: ts.Node = fn;
  while (ts.isParenthesizedExpression(node.parent)) node = node.parent;
  const call = node.parent;
  if (!ts.isCallExpression(call)) return false;
  return call.expression === node || (ts.isPropertyAccessExpression(call.expression) && RUN_AT_ONCE.has(call.expression.name.text));
}

// The function a piece of code runs in, or the file when it runs as the
// module loads. An instance field's initializer runs in the constructor.
function homeOf(node: ts.Node): ts.Node {
  let n = node.parent;
  while (!ts.isSourceFile(n)) {
    if (ts.isFunctionLike(n) && !runsAtOnce(n)) return n;
    if (ts.isPropertyDeclaration(n) && !isStatic(n)) return n;
    n = n.parent;
  }
  return n;
}

type Root = ts.Identifier | ts.ThisExpression;

function rootOf(target: ts.Expression): Root | null {
  let e = unwrap(target);
  for (;;) {
    if (ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e)) e = unwrap(e.expression);
    else if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && READS_INTO.has(e.expression.name.text)) e = unwrap(e.expression.expression);
    else return ts.isIdentifier(e) || isThis(e) ? e : null;
  }
}

const isThis = (e: ts.Node): e is ts.ThisExpression => e.kind === K.ThisKeyword;

// The object literal or the class that `this` stands for: in an object's
// method or accessor, or in a static member. An instance's own is no hit.
function holderOfThis(node: ts.Node): ts.ObjectLiteralExpression | ts.ClassLikeDeclaration | null {
  let fn = node.parent;
  while (!ts.isSourceFile(fn) && (ts.isArrowFunction(fn) || !(ts.isFunctionLike(fn) || ts.isPropertyDeclaration(fn)))) fn = fn.parent;
  const { parent } = fn;
  if (!parent) return null;
  if (ts.isClassLike(parent)) return ts.getCombinedModifierFlags(fn as ts.ClassElement) & ts.ModifierFlags.Static ? parent : null;
  const object = ts.isPropertyAssignment(parent) ? parent.parent : parent;
  return ts.isObjectLiteralExpression(object) ? object : null;
}

// The variable an object literal or a class is bound to, else itself.
function boundTo(holder: ts.ObjectLiteralExpression | ts.ClassLikeDeclaration): ts.Declaration {
  if (ts.isClassDeclaration(holder)) return holder;
  for (let n = holder.parent; !ts.isSourceFile(n) && !ts.isFunctionLike(n); n = n.parent) if (ts.isVariableDeclaration(n)) return n;
  return holder;
}

const isGlobalObject = (root: Root) => ts.isIdentifier(root) && (root.text === "globalThis" || root.text === "global");

interface Write {
  root: Root;
  at: ts.Node;
  // Through a method such as .set() or .push(), whose name alone does not say
  // that the thing is a container.
  byMethod: boolean;
}

function assignedTargets(e: ts.Expression): ts.Expression[] {
  const target = unwrap(e);
  if (ts.isArrayLiteralExpression(target)) return target.elements.flatMap(assignedTargets);
  if (ts.isSpreadElement(target)) return assignedTargets(target.expression);
  if (ts.isBinaryExpression(target)) return assignedTargets(target.left); // a default value
  if (ts.isObjectLiteralExpression(target)) {
    return target.properties.flatMap((p) =>
      ts.isPropertyAssignment(p) ? assignedTargets(p.initializer) : ts.isShorthandPropertyAssignment(p) ? [p.name] : ts.isSpreadAssignment(p) ? assignedTargets(p.expression) : []
    );
  }
  return [target];
}

function writesAt(node: ts.Node): Write[] {
  const through = (targets: ts.Expression[], byMethod = false) =>
    targets.flatMap((target) => {
      const root = rootOf(target);
      return root ? [{ root, at: node, byMethod }] : [];
    });
  if (ts.isBinaryExpression(node) && node.operatorToken.kind >= K.FirstAssignment && node.operatorToken.kind <= K.LastAssignment) {
    return through(assignedTargets(node.left));
  }
  if ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) && (node.operator === K.PlusPlusToken || node.operator === K.MinusMinusToken)) {
    return through([node.operand]);
  }
  if (ts.isDeleteExpression(node)) return through([node.expression]);
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
    const { expression: owner, name } = node.expression;
    if (ts.isIdentifier(owner) && (owner.text === "Object" || owner.text === "Reflect")) {
      return OBJECT_WRITERS.has(name.text) && node.arguments[0] ? through([node.arguments[0]]) : [];
    }
    if (MUTATORS.has(name.text)) return through([owner], true);
  }
  return [];
}

function programOf(files: Record<string, string>): ts.Program {
  const sources = new Map(Object.entries(files).map(([path, text]) => [`/${path}`, ts.createSourceFile(`/${path}`, text, ts.ScriptTarget.Latest, true)]));
  // Only the files given: no lib and no packages, so the checker knows names
  // and scopes but no types — enough here, and fast.
  return ts.createProgram(
    [...sources.keys()],
    { noLib: true, types: [], target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler },
    {
      getSourceFile: (name) => sources.get(name),
      getDefaultLibFileName: () => "lib.d.ts",
      writeFile: () => {},
      getCurrentDirectory: () => "/",
      getCanonicalFileName: (name) => name,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => "\n",
      fileExists: (name) => sources.has(name),
      readFile: () => undefined,
      resolveModuleNameLiterals: (literals, containing) =>
        literals.map(({ text }) => {
          const name = text.startsWith(".") ? join(dirname(containing), text).replace(/\.js$/, ".ts") : "";
          return { resolvedModule: sources.has(name) ? { resolvedFileName: name, extension: ts.Extension.Ts } : undefined };
        }),
    }
  );
}

export function sharedStateIn(files: Record<string, string>): StateHit[] {
  const program = programOf(files);
  const checker = program.getTypeChecker();
  const sources = program.getSourceFiles();
  const hits = new Map<string, StateHit>();

  // One hit per name, the first found.
  function hit(at: ts.Node, name: string, kind: StateKind) {
    const source = at.getSourceFile();
    const file = source.fileName.slice(1);
    const key = `${file}#${name}`;
    if (!hits.has(key)) hits.set(key, { file, name, kind, line: source.getLineAndCharacterOfPosition(at.getStart(source)).line + 1 });
  }

  // What a name stands for: its declaration in these files, or "outside" for
  // a package's export and the runtime's own globals.
  function declarationOf(id: ts.Identifier): ts.Declaration | "outside" | null {
    let symbol = ts.isShorthandPropertyAssignment(id.parent) ? checker.getShorthandAssignmentValueSymbol(id.parent) : checker.getSymbolAtLocation(id);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    if (!symbol?.declarations?.length) return "outside";
    return symbol.valueDeclaration ?? null;
  }

  const visitAll = (visit: (node: ts.Node) => void) => {
    const walk = (node: ts.Node): void => {
      visit(node);
      ts.forEachChild(node, walk);
    };
    for (const source of sources) walk(source);
  };

  // Every write, and the functions whose own variables a function inside them
  // writes to: a call to one gives something that remembers.
  const remembering = new Set<ts.Node>();
  const writes: { declaration: ts.Declaration | "outside"; write: Write }[] = [];
  visitAll((node) => {
    for (const write of writesAt(node)) {
      const holder = isThis(write.root) ? holderOfThis(write.root) : null;
      const declaration = isThis(write.root) ? holder && boundTo(holder) : declarationOf(write.root);
      if (declaration === null) continue;
      const home = homeOf(node);
      // Filled as the module loads. What is put on globalThis is there for all.
      if (ts.isSourceFile(home) && !(declaration === "outside" && isGlobalObject(write.root))) continue;
      if (declaration !== "outside") {
        const owner = homeOf(declaration);
        if (owner === home) continue;
        if (!ts.isSourceFile(owner)) {
          remembering.add(owner);
          continue;
        }
      }
      writes.push({ declaration, write });
    }
  });

  function remembers(callee: ts.Expression): boolean {
    // f(…), and lib.f(…) for a namespace import or an object in src.
    const e = unwrap(callee);
    const called = ts.isPropertyAccessExpression(e) ? e.name : e;
    if (!ts.isIdentifier(called)) return false;
    const declaration = declarationOf(called);
    if (declaration === null || declaration === "outside") return false;
    const fn = (ts.isVariableDeclaration(declaration) || ts.isPropertyAssignment(declaration)) && declaration.initializer ? unwrap(declaration.initializer) : declaration;
    if (!ts.isFunctionLike(fn)) return false;
    return remembering.has(fn) || ((ts.isFunctionDeclaration(fn) || ts.isFunctionExpression(fn)) && fn.asteriskToken !== undefined);
  }

  // Whether a value made as the module loads is a store. An empty list or
  // object inside a larger one is data (a table row without entries) until
  // something writes to it.
  function storeKind(expression: ts.Expression, inside = false): "store" | "factory" | null {
    const e = unwrap(expression);
    const first = (parts: readonly ts.Expression[], within = inside) => parts.map((part) => storeKind(part, within)).find((kind) => kind !== null) ?? null;
    if (ts.isAwaitExpression(e)) return storeKind(e.expression, inside);
    if (ts.isConditionalExpression(e)) return first([e.whenTrue, e.whenFalse]);
    if (ts.isBinaryExpression(e)) return first([e.left, e.right]);
    if (ts.isArrayLiteralExpression(e)) return e.elements.length === 0 ? (inside ? null : "store") : first(e.elements, true);
    if (ts.isObjectLiteralExpression(e)) {
      if (e.properties.length === 0) return inside ? null : "store";
      const spread = e.properties.some((p) => ts.isSpreadAssignment(p) && storeKind(p.expression, true) === "factory");
      return spread ? "factory" : first(e.properties.flatMap((p) => (ts.isPropertyAssignment(p) ? [p.initializer] : [])), true);
    }
    // createX().read holds on to what createX() remembers.
    if (ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e)) return storeKind(e.expression, true) === "factory" ? "factory" : null;
    if (ts.isNewExpression(e)) {
      const name = calleeName(e.expression);
      if (STATELESS_CLASSES.has(name)) return null;
      if (!COLLECTIONS.has(name)) return "factory";
      const [content] = e.arguments ?? [];
      const literal = content && unwrap(content);
      return !literal || name === "Array" || literal.kind === K.NullKeyword || (ts.isArrayLiteralExpression(literal) && literal.elements.length === 0) ? "store" : null;
    }
    if (ts.isCallExpression(e)) {
      const name = calleeName(e.expression);
      if ((name === "freeze" || name === "seal") && e.arguments[0]) return storeKind(e.arguments[0], true);
      return FACTORY_NAME.test(name) || remembers(e.expression) ? "factory" : null;
    }
    return null;
  }

  const namesIn = (name: ts.BindingName): string[] =>
    ts.isIdentifier(name) ? [name.text] : name.elements.flatMap((element) => (ts.isBindingElement(element) ? namesIn(element.name) : []));

  visitAll((node) => {
    if (ts.isVariableStatement(node) && ts.isSourceFile(node.parent)) {
      if (node.modifiers?.some((m) => m.kind === K.DeclareKeyword)) return;
      const isConst = (node.declarationList.flags & ts.NodeFlags.BlockScoped) === ts.NodeFlags.Const;
      for (const declaration of node.declarationList.declarations) {
        let kind: StateKind | null = !isConst ? "let" : declaration.initializer ? storeKind(declaration.initializer) : null;
        if (kind === "store" && declaration.type && READONLY_TYPE.test(declaration.type.getText())) kind = null;
        if (kind === "store" && !writes.some((w) => w.declaration === declaration)) kind = "table";
        if (kind) for (const name of namesIn(declaration.name)) hit(declaration, name, kind);
      }
    } else if (ts.isExportAssignment(node)) {
      const kind = storeKind(node.expression);
      if (kind) hit(node, "default", kind);
    } else if (ts.isPropertyDeclaration(node) && isStatic(node) && ts.isSourceFile(homeOf(node))) {
      const readonly = node.modifiers?.some((m) => m.kind === K.ReadonlyKeyword);
      const owner = node.parent.name ?? (ts.isVariableDeclaration(node.parent.parent) ? node.parent.parent.name : undefined);
      if (!readonly || (node.initializer && storeKind(node.initializer))) {
        hit(node, `${owner?.getText() ?? "class"}.${node.name.getText()}`, "static");
      }
    }
  });

  for (const { declaration, write } of writes) {
    if (declaration === "outside") {
      // db.delete(table) and z.set(…) are no writes to the package.
      if (!write.byMethod || isGlobalObject(write.root)) hit(write.at, write.root.getText(), "written");
      continue;
    }
    // A let in a block or a loop that runs as the module loads counts when a
    // function goes on writing to it.
    const isLet = ts.isVariableDeclaration(declaration) && ts.isVariableDeclarationList(declaration.parent) && !(declaration.parent.flags & ts.NodeFlags.Const);
    const name = ts.getNameOfDeclaration(declaration);
    hit(declaration, name && ts.isIdentifier(name) ? name.text : "this", isLet ? "let" : "written");
  }

  return [...hits.values()].sort((a, b) => a.file.localeCompare(b.file, "en") || a.line - b.line);
}

// The settings that say which database and which signing key: read in code as
// env.X, env["X"] or const { X } = env.
const COMPANY_SETTINGS = new Set(["DATABASE_URL", "JWT_SECRET"]);
const DB_PACKAGE = /^@navet\/db(?:\/|$)|(?:^|\/)packages\/db\//;

export interface CompanyChoice {
  // DATABASE_URL and JWT_SECRET named in the code.
  settings: string[];
  // The ways the first company's connection is taken from @navet/db.
  dbImports: string[];
  // Uses of an imported db that are not a parameter's default value.
  dbUses: number;
  // firstCompany (companies/company-context.ts), which reads both settings.
  firstCompany: boolean;
}

export function companyChoicesIn(text: string): CompanyChoice {
  const source = ts.createSourceFile("file.ts", text, ts.ScriptTarget.Latest, true);
  const settings = new Set<string>();
  const dbImports: string[] = [];
  const localNames = new Set<string>();
  let dbUses = 0;
  let firstCompany = false;
  const fromDb = (specifier: ts.Node | undefined) => specifier !== undefined && ts.isStringLiteralLike(specifier) && DB_PACKAGE.test(specifier.text);

  const visit = (node: ts.Node): void => {
    if ((ts.isIdentifier(node) || ts.isStringLiteralLike(node)) && COMPANY_SETTINGS.has(node.text)) settings.add(node.text);
    if (ts.isIdentifier(node) && node.text === "firstCompany") firstCompany = true;
    if (ts.isImportDeclaration(node) && fromDb(node.moduleSpecifier) && node.importClause && !node.importClause.isTypeOnly) {
      const { name, namedBindings } = node.importClause;
      if (name) dbImports.push(`import ${name.text}`);
      if (namedBindings && ts.isNamespaceImport(namedBindings)) dbImports.push(`import * as ${namedBindings.name.text}`);
      if (namedBindings && ts.isNamedImports(namedBindings)) {
        for (const element of namedBindings.elements) {
          if (element.isTypeOnly || (element.propertyName ?? element.name).text !== "db") continue;
          dbImports.push(`import { ${element.getText(source)} }`);
          localNames.add(element.name.text);
        }
      }
      return;
    }
    if (ts.isExportDeclaration(node) && !node.isTypeOnly && fromDb(node.moduleSpecifier)) {
      const named = node.exportClause && ts.isNamedExports(node.exportClause) ? node.exportClause.elements : null;
      if (!named || named.some((element) => !element.isTypeOnly && (element.propertyName ?? element.name).text === "db")) dbImports.push(node.getText(source));
      return;
    }
    if (ts.isCallExpression(node) && (node.expression.kind === K.ImportKeyword || calleeName(node.expression) === "require") && fromDb(node.arguments[0])) {
      dbImports.push(node.getText(source));
    }
    if (ts.isIdentifier(node) && localNames.has(node.text)) {
      const { parent } = node;
      // The name of a property (x.db, { db: x }) is no use of it; { db } is.
      const isName = (parent as { name?: ts.Node }).name === node && !ts.isShorthandPropertyAssignment(parent);
      if (!isName && !(ts.isParameter(parent) && parent.initializer === node)) dbUses++;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { settings: [...settings], dbImports, dbUses, firstCompany };
}
