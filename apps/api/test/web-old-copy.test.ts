import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// `gawd titta`: the web of an old copy must not be mistaken for gawd. The
// variable is read when the files are loaded, so they are loaded anew for each
// value of it.

const web = fileURLToPath(new URL("../../web/", import.meta.url));
const read = (path: string) => readFileSync(join(web, path), "utf8");

async function load<T>(value: string | undefined, path: string): Promise<T> {
  vi.resetModules();
  vi.stubEnv("GAWD_KOPIA", value);
  return (await import(path)) as T;
}
const oldCopy = (value: string | undefined) => load<typeof import("../../web/lib/oldCopy.js")>(value, "../../web/lib/oldCopy.js");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("what the web knows about an old copy", () => {
  it.each([
    ["2026-10-01 02.30", "Gammal kopia · 2026-10-01 kl. 02.30 · bara att titta i"],
    ["1", "Gammal kopia · bara att titta i"],
  ])("says so when GAWD_KOPIA is %s", async (value, note) => {
    expect(await oldCopy(value)).toMatchObject({ OLD_COPY: true, OLD_COPY_NOTE: note });
  });

  it.each([undefined, ""])("is gawd itself when GAWD_KOPIA is %s", async (value) => {
    expect(await oldCopy(value)).toMatchObject({ OLD_COPY: false, SESSION_COOKIE: "session" });
  });

  it.each(["2026-10-01 02.30", undefined])("looks for the cookie the api sets (GAWD_KOPIA %s)", async (value) => {
    const { SESSION_COOKIE } = await oldCopy(value);
    const api = await load<{ SESSION_COOKIE: string }>(value, "../src/modules/auth/middleware/auth.middleware.js");
    expect(SESSION_COOKIE).toBe(api.SESSION_COOKIE);
  });

  it("does not take gawd's session, for the same host, for the copy's", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    const { proxy } = await load<typeof import("../../web/proxy.js")>("1", "../../web/proxy.js");
    const ask = (path: string, cookie: string) => proxy(new NextRequest(new URL(path, "http://gawd.test:3900"), { headers: { cookie } }));
    expect((await ask("/kunder", "session=gawds")).headers.get("location")).toContain("/login");
    // A dead session of the copy is cleared, and only that one.
    expect((await ask("/login", "session=gawds; gawd_kopia=dead")).headers.getSetCookie().map((c) => c.split("=")[0])).toEqual(["gawd_kopia"]);
  });

  // How a list or a phone shows gawd is remembered in cookies too, some of them
  // for a year: a click in the copy must not change gawd.
  it.each([
    ["2026-10-01 02.30", "nav-hela-nav-kopia"],
    [undefined, "nav-hela-nav"],
  ])("remembers Öppna hela gawd by itself (GAWD_KOPIA %s)", async (value, name) => {
    const chosen = (await load<typeof import("../../web/app/mobil/hela/route.js")>(value, "../../web/app/mobil/hela/route.js")).GET();
    expect(chosen.headers.getSetCookie()).toEqual([expect.stringMatching(new RegExp(`^${name}=1; `))]);
    const forgotten = (await load<typeof import("../../web/app/mobil/tillbaka/route.js")>(value, "../../web/app/mobil/tillbaka/route.js")).GET();
    expect(forgotten.headers.getSetCookie()).toEqual([expect.stringMatching(new RegExp(`^${name}=; `))]);
  });

  it("gives the choices names of their own, in the server and in the browser", async () => {
    const { displayCookie } = await load<typeof import("../../web/lib/displayCookie.js")>(undefined, "../../web/lib/displayCookie.js");
    expect([displayCookie("nav-list-view", true), displayCookie("nav-list-view", false)]).toEqual(["nav-list-view-kopia", "nav-list-view"]);
    for (const marked of [true, false]) {
      vi.stubGlobal("document", { documentElement: { hasAttribute: (name: string) => marked && name === "data-old-copy" } });
      expect(displayCookie("nav-list-pin")).toBe(marked ? "nav-list-pin-kopia" : "nav-list-pin");
    }
    // A use without it would be gawd's own cookie, also in the copy.
    const bare = sources().flatMap(({ path, text }) =>
      text
        .split("\n")
        .filter((line) => /\b(LIST_VIEW|LIST_PIN|FULL_NAV)_COOKIE\b/.test(line.replace(/displayCookie\(\w+/g, "")))
        .filter((line) => !/^\s*(import |export const |\/\/)|^ {2}FULL_NAV_COOKIE,$/.test(line))
        .map((line) => `${path}: ${line.trim()}`)
    );
    expect(bare).toEqual([]);
  });
});

describe("what the person sees", () => {
  it("names the window KOPIA, in the server and in the browser", async () => {
    const { windowTitle } = await load<typeof import("../../web/lib/windowTitle.js")>(undefined, "../../web/lib/windowTitle.js");
    expect(windowTitle("gawd | ERP", true)).toBe("KOPIA · gawd | ERP");
    expect(windowTitle("gawd | ERP", false)).toBe("gawd | ERP");
    for (const marked of [true, false]) {
      vi.stubGlobal("document", { documentElement: { hasAttribute: (name: string) => marked && name === "data-old-copy" } });
      expect(windowTitle("KO-1 – gawd | ERP")).toBe(marked ? "KOPIA · KO-1 – gawd | ERP" : "KO-1 – gawd | ERP");
    }
  });

  it("has the frame and the note on every page, but not in a tab's frame or on paper", () => {
    const layout = read("app/layout.tsx");
    expect(layout).toContain("<OldCopyMark />");
    expect(layout).toContain('data-old-copy={OLD_COPY ? "" : undefined}');
    expect(read("components/OldCopyMark.tsx").match(/data-app-chrome=""/g)).toHaveLength(2);
    expect(read("app/globals.css")).toMatch(/html\[data-old-copy\]:not\(\[data-embedded\]\) \{\s*--old-copy-strip: 22px;/);
    const css = read("components/OldCopyMark.module.css");
    expect(css).toMatch(/@media print \{\s*\.frame,\s*\.note \{\s*display: none;/);
    expect(css).toContain("pointer-events: none;");
  });

  // The user 2026-12-27 tried their own account: nothing on the page said that
  // the copy has one of its own.
  it.each([
    ["2026-10-01 02.30", "kopia@gawd.se"],
    [undefined, undefined],
  ])("says on the login page which account the copy has (GAWD_KOPIA %s)", async (value, login) => {
    // The form, a client component, is only looked at from outside.
    vi.doMock("../../web/app/login/LoginForm.js", () => ({ LoginForm: () => null }));
    const { default: LoginPage } = await load<{ default: () => { props: { copyLogin?: string } } }>(value, "../../web/app/login/page.js");
    vi.doUnmock("../../web/app/login/LoginForm.js");
    expect(LoginPage().props.copyLogin).toBe(login);
  });

  it("fills in the account that the api makes and the script shows", async () => {
    const { OLD_COPY_LOGIN } = await oldCopy("1");
    const root = join(web, "../..");
    expect(readFileSync(join(root, "apps/api/src/modules/system/service/database-copy.ts"), "utf8")).toContain(`const VIEWER = { email: "${OLD_COPY_LOGIN}"`);
    expect(readFileSync(join(root, "scripts/lib/titta.sh"), "utf8")).toContain(`E-post    ${OLD_COPY_LOGIN}\\n`);
    expect(read("app/login/LoginForm.tsx")).toContain("Dina vanliga uppgifter gäller inte här.");
  });

  // The one knows only what was true then, the other the api refuses.
  it("shows neither of the backup cards", () => {
    const page = read("app/system/sakerhetskopiering/page.tsx");
    for (const card of ["OffsiteBackupSection", "BackupSection"]) expect(page).toMatch(new RegExp(`\\{!OLD_COPY && <${card} `));
  });

  // A page that sets document.title itself would drop KOPIA.
  it("gives every window its name through windowTitle", () => {
    const setters = sources().filter(({ text }) => /document\.title\s*=[^=]/.test(text));
    expect(setters.length).toBeGreaterThan(1);
    for (const { path, text } of setters) expect({ path, named: text.includes("windowTitle(") }).toEqual({ path, named: true });
    for (const { path, text } of sources().filter(({ text }) => /export const metadata\b/.test(text))) {
      expect({ path, named: /title: windowTitle\(/.test(text) }).toEqual({ path, named: true });
    }
  });

  it("reads GAWD_KOPIA in one place, that no client component imports", () => {
    expect(sources().filter(({ text }) => text.includes("process.env.GAWD_KOPIA")).map(({ path }) => path)).toEqual(["lib/oldCopy.ts"]);
    const clients = sources().filter(({ text }) => /^\s*["']use client["']/.test(text) && /from ["'][^"']*\/oldCopy["']/.test(text));
    expect(clients.map(({ path }) => path)).toEqual([]);
  });
});

function sources(): { path: string; text: string }[] {
  const files = ["app", "components", "lib"].flatMap((dir) =>
    readdirSync(join(web, dir), { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => join(dir, file))
  );
  return [...files, "proxy.ts"].map((path) => ({ path, text: read(path) }));
}
