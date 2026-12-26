import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { inDigest, toggledDigestKinds } from "../../web/lib/alertDigest.js";
import type { AlertKind } from "../../web/lib/alerts.js";
import { slugify, splitIntoSections } from "../../web/lib/manualSearch.js";
import { attemptText, copyText, keptText, offsiteWorks, testText, yearText } from "../../web/lib/offsiteBackup.js";
import type { OffsiteBackupStatus } from "../../web/lib/types.js";

const ROOT = join(import.meta.dirname, "../../..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

const TARGET = { name: "lager:Nav-ERP", lastCopyAt: "2026-12-25T23:30:00.000Z", lastAttemptAt: "2026-12-25T23:30:00.000Z", error: null };
const WORKS: OffsiteBackupStatus = {
  mode: "script",
  receivedAt: "2026-12-25T23:31:00.000Z",
  findings: [],
  targets: [TARGET],
  test: { at: "2026-12-01T04:12:00.000Z", ok: true, text: "Kopian har 1 234 artiklar." },
  years: [],
  keep: { days: 30, months: 12 },
  elsewhere: null,
};
const finding = (key: string): OffsiteBackupStatus["findings"][number] => ({ key, severity: "red", title: "Fel", text: "Gör så här", date: null });

const YEAR = { label: "2026", closedAt: "2027-04-14T08:00:00.000Z" };

describe("kortet Utanför servern", () => {
  it("säger Fungerar bara när gawd själv vet det", () => {
    expect(offsiteWorks(WORKS)).toBe(true);
    expect(offsiteWorks({ ...WORKS, findings: [finding("test")] })).toBe(false);
    // One failed night is not a warning yet, but not "Fungerar" either.
    expect(offsiteWorks({ ...WORKS, targets: [TARGET, { ...TARGET, name: "nas:Nav-ERP", error: "Kopian gick inte att ladda upp" }] })).toBe(false);
    expect(offsiteWorks({ ...WORKS, mode: "elsewhere", targets: [] })).toBe(false);
    expect(offsiteWorks({ ...WORKS, mode: "none", targets: [] })).toBe(false);
  });

  it("visar kopians tid i svensk tid, också när servern går i UTC", () => {
    expect(copyText(TARGET)).toBe("2026-12-26 00:30");
    expect(copyText({ ...TARGET, lastCopyAt: null })).toBe("Ingen än");
  });

  it("berättar om ett misslyckat försök, men inte när varningen redan gör det", () => {
    const failed = { ...TARGET, error: "Kopian gick inte att ladda upp" };
    expect(attemptText(TARGET, [])).toBeNull();
    expect(attemptText(failed, [finding("target:nas:Nav-ERP")])).toBe("Vid senaste försöket, 2026-12-26 00:30: Kopian gick inte att ladda upp.");
    expect(attemptText(failed, [finding("target:lager:Nav-ERP")])).toBeNull();
    expect(attemptText(failed, [finding("month:lager:Nav-ERP")])).toBeNull();
  });

  it("visar provet, och upprepar inte varningens text när det gick fel", () => {
    expect(testText(WORKS.test)).toEqual({ value: "2026-12-01 05:12, godkänt", more: "Kopian har 1 234 artiklar." });
    expect(testText({ ...WORKS.test!, ok: false, text: "Kopian är skadad." })).toEqual({ value: "2026-12-01 05:12, inte godkänt", more: null });
    expect(testText(null).value).toBe("Inte gjort än");
  });

  it("säger hur mycket som sparas, i rätt numerus", () => {
    expect(keptText({ days: 30, months: 12 })).toBe("30 dagar, 12 månader och ett årsarkiv per stängt år");
    expect(keptText({ days: 1, months: 1 })).toBe("1 dag, 1 månad och ett årsarkiv per stängt år");
    expect(keptText(null)).toBeNull();
  });

  it("säger vilka lagringar som saknar ett årsarkiv", () => {
    expect(yearText({ ...YEAR, archivedAt: "2027-04-15T01:15:00.000Z", missingOn: [] })).toBe("gjort 2027-04-15");
    expect(yearText({ ...YEAR, archivedAt: "2027-04-15T01:15:00.000Z", missingOn: ["nas:Nav-ERP"] })).toBe("gjort 2027-04-15, men inte på nas:Nav-ERP");
    expect(yearText({ ...YEAR, archivedAt: null, missingOn: ["lager:Nav-ERP"] })).toBe("inte gjort än");
  });
});

describe("Ta med i den dagliga sammanställningen", () => {
  const VISIBLE: AlertKind[] = ["sales_order_late", "email_failed", "offsite_backup"];

  it("har alltid med säkerhetskopian, även i en lista som sparades innan den fanns", () => {
    expect(inDigest("offsite_backup", ["sales_order_late"])).toBe(true);
    expect(inDigest("email_failed", ["sales_order_late"])).toBe(false);
    expect(inDigest("email_failed", null)).toBe(true);
  });

  it("sparar den tillsammans med valet, och null när allt är ikryssat", () => {
    expect(toggledDigestKinds("sales_order_late", ["sales_order_late"], VISIBLE)).toEqual(["offsite_backup"]);
    expect(toggledDigestKinds("sales_order_late", null, VISIBLE)).toEqual(["email_failed", "offsite_backup"]);
    // null goes on following kinds that come later.
    expect(toggledDigestKinds("email_failed", ["sales_order_late"], VISIBLE)).toBeNull();
  });
});

describe("manualens länkar", () => {
  const MANUAL = "docs/manual";
  const chapters = new Map(
    readdirSync(join(ROOT, MANUAL))
      .filter((f) => f.endsWith(".md"))
      .map((f) => {
        const slug = f.replace(/\.md$/, "");
        return [slug, new Set(splitIntoSections(slug, slug, read(`${MANUAL}/${f}`)).map((s) => s.id))] as const;
      }),
  );
  const missing = (chapter: string, anchor: string | undefined) => !chapters.has(chapter) || (anchor !== undefined && !chapters.get(chapter)!.has(anchor));

  it("leder till en rubrik som finns", () => {
    const broken: string[] = [];
    for (const slug of chapters.keys()) {
      for (const m of read(`${MANUAL}/${slug}.md`).matchAll(/\]\((?:\/hjalp\/([a-z0-9-]+))?(?:#([^)\s]+))?\)/g)) {
        if (missing(m[1] ?? slug, m[2])) broken.push(`${slug}: ${m[0]}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("från sidan Säkerhetskopiering leder rätt", () => {
    const sources = ["apps/web/components/system/OffsiteBackupSection.tsx", "apps/web/app/system/sakerhetskopiering/page.tsx"].map(read).join("\n");
    const manual = /const MANUAL = "([^"]+)"/.exec(sources)![1]!;
    const links = [...sources.replaceAll("${MANUAL}", manual).matchAll(/\/hjalp\/([a-z0-9-]+)#([a-z0-9-]+)/g)].map((m) => [m[1]!, m[2]!]);
    for (const m of sources.matchAll(/<HelpLink chapter="([^"]+)" anchor="([^"]+)"/g)) links.push([m[1]!, m[2]!]);
    expect(links.map(([, anchor]) => anchor)).toEqual(expect.arrayContaining(["krypterad-extern-backup-bokforingslagen", "nodbladet", "sakerhetskopiering"]));
    expect(links.filter(([chapter, anchor]) => missing(chapter!, anchor))).toEqual([]);
    expect(slugify("Krypterad extern backup (bokföringslagen)")).toBe("krypterad-extern-backup-bokforingslagen");
  });
});
