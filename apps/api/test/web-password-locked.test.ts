import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Får byta sitt lösenord (2026-12-16): an account several people share (the
// demo's visitor account) gets no Byt lösenord. The API refuses it (403
// password-change-not-allowed, me-password.route.test.ts); every page that
// renders the form asks the flag first and shows PASSWORD_LOCKED_TEXT
// instead, so a new place for the form can't forget it.
const WEB = fileURLToPath(new URL("../../web/", import.meta.url));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === ".next") return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.tsx$/.test(name) ? [path] : [];
  });
}

describe("Byt lösenord on an account that may not change it", () => {
  const renderers = ["app", "components"]
    .flatMap((d) => walk(join(WEB, d)))
    .filter((file) => !file.endsWith("components/settings/PasswordForm.tsx"))
    .filter((file) => /<PasswordForm\b/.test(readFileSync(file, "utf8")));

  it("is rendered by the desktop and the mobile Mina inställningar", () => {
    expect(renderers.map((f) => relative(WEB, f)).sort()).toEqual([
      "app/mina-installningar/page.tsx",
      "app/mobil/installningar/page.tsx",
    ]);
  });

  it("asks mayChangePassword on every page that renders the form, and shows the shared text instead", () => {
    for (const file of renderers) {
      const source = readFileSync(file, "utf8");
      expect(source, relative(WEB, file)).toMatch(/mayChangePassword === false \?/);
      expect(source, relative(WEB, file)).toContain("{PASSWORD_LOCKED_TEXT}");
    }
  });

  it("uses the API error's own text, so the page and the 403 say the same", () => {
    const messages = readFileSync(join(WEB, "lib/errorMessages.ts"), "utf8");
    expect(messages).toContain('"password-change-not-allowed": PASSWORD_LOCKED_TEXT,');
  });
});
