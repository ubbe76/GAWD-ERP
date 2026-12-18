import { describe, expect, it } from "vitest";
// The main menu (2026-12-18, the user's wish: fewer icons — seven instead of
// fourteen): Start, then six modules. Lager is part of Artiklar & lager,
// Kvalitet a section of Tillverkning, Personal & lön part of Ekonomi & lön,
// and the reports are listed by the modules they are about. The web's pure
// menu files, loaded directly like the other web files.
import { NAV_MODULES, moduleOfPath, moduleOfPluginPage } from "../../web/lib/navModules.js";
import { navPanelModules } from "../../web/lib/navPanel.js";
import { RAPPORTER_SECTIONS } from "../../web/lib/moduleNav.js";
import { PLUGIN_MODULE_LABELS, type PluginPageModule, type PluginUi } from "../../web/lib/plugins.js";
import type { Permission } from "../../web/lib/permissions.js";

const user = (...permissions: Permission[]) => ({ role: "user", permissions });
const titles = (modules: { title: string }[]) => modules.map((m) => m.title);
const rows = (module: { sections: { items: { href: string }[] }[] } | undefined) =>
  module?.sections.flatMap((s) => s.items.map((i) => i.href)) ?? [];

describe("huvudmenyn: sex moduler", () => {
  it("are the merged modules, in the rail's order", () => {
    expect(titles([...NAV_MODULES])).toEqual(["Artiklar & lager", "Inköp", "Försäljning", "Tillverkning", "Ekonomi & lön", "System"]);
  });

  it("keeps every report in a module: each row of the reports page is listed by one", () => {
    const listed = new Set(NAV_MODULES.flatMap((m) => m.sections.flatMap((s) => s.items.map((i) => i.href))));
    for (const section of RAPPORTER_SECTIONS) {
      for (const item of section.items) expect({ href: item.href, listed: listed.has(item.href) }).toEqual({ href: item.href, listed: true });
    }
  });

  it("gives the old module addresses to the modules that took them over", () => {
    expect(moduleOfPath("/lager/saldon")?.title).toBe("Artiklar & lager");
    expect(moduleOfPath("/kvalitet")?.title).toBe("Tillverkning");
    expect(moduleOfPath("/personal/attestering")?.title).toBe("Ekonomi & lön");
    expect(moduleOfPath("/lagerplatser-x")).toBeUndefined();
    // /rapporter went to no module: its reports are spread over several.
    expect(moduleOfPath("/rapporter/marginal")).toBeUndefined();
  });
});

describe("modulpanelen per behörighet", () => {
  it("shows a merged module to each part's users, with only their rows", () => {
    // Lager only: Artiklar & lager, with Lager's rows and none of the register's.
    const stock = navPanelModules(user("lager"), []);
    expect(titles(stock)).toEqual(["Artiklar & lager"]);
    expect(rows(stock[0])).toContain("/lager/saldon");
    expect(rows(stock[0])).not.toContain("/artiklar/register");
    // Kvalitet only: Tillverkning with its Kvalitet section.
    const quality = navPanelModules(user("kvalitet"), []);
    expect(titles(quality)).toEqual(["Tillverkning"]);
    expect(rows(quality[0])).toContain("/kvalitet/avvikelser");
    expect(rows(quality[0])).not.toContain("/tillverkning/ordrar");
    // Personal & lön only (an arbetsledare): Ekonomi & lön without the books.
    const staff = navPanelModules({ role: "supervisor", permissions: ["personal"] as Permission[] }, []);
    expect(titles(staff)).toEqual(["Ekonomi & lön"]);
    expect(rows(staff[0])).toContain("/personal/attestering");
    expect(rows(staff[0])).not.toContain("/ekonomi/verifikat");
  });

  it("finds a report-only user's reports in the modules they are about", () => {
    const reports = navPanelModules(user("rapporter"), []);
    expect(titles(reports)).toEqual(["Artiklar & lager", "Inköp", "Försäljning", "Tillverkning"]);
    const byTitle = (title: string) => reports.find((m) => m.title === title);
    expect(rows(byTitle("Försäljning"))).toContain("/rapporter/orderforteckning-kundorder");
    expect(rows(byTitle("Inköp"))).toContain("/rapporter/inkopsstatistik");
    expect(rows(byTitle("Tillverkning"))).toEqual(expect.arrayContaining(["/rapporter/kalkylutfall", "/rapporter/kassation"]));
    expect(rows(byTitle("Artiklar & lager"))).toContain("/rapporter/marginal");
  });

  it("never brings a module for one row the user may open", () => {
    // Försäljning opens Referensränta under Ekonomi, and every office user
    // Prisjustering under Inköp — neither brings that module.
    expect(titles(navPanelModules(user("forsaljning"), []))).toEqual(["Försäljning"]);
    expect(titles(navPanelModules(user("ekonomi"), []))).toEqual(["Ekonomi & lön"]);
  });

  it("puts a plugin page under the module that took its module over", () => {
    const page = (module: PluginPageModule, key: string): PluginUi["pages"][number] => ({
      pluginId: "11111111-1111-4111-8111-111111111111",
      pluginKey: "prov",
      pluginName: "Prov",
      key,
      title: key,
      description: null,
      module,
    });
    const admin = navPanelModules({ role: "admin", permissions: [] }, [page("lager", "lagerkoll"), page("rapporter", "rapport"), page("personal", "lon")]);
    const tillagg = (title: string) =>
      admin.find((m) => m.title === title)?.sections.find((s) => s.title === "Tillägg")?.items.map((i) => i.title) ?? [];
    expect(tillagg("Artiklar & lager")).toEqual(["lagerkoll"]);
    expect(tillagg("Ekonomi & lön")).toEqual(["rapport", "lon"]);
    // The Tillägg page's "under …" names the same module.
    for (const module of Object.keys(PLUGIN_MODULE_LABELS) as PluginPageModule[]) {
      expect({ module, label: PLUGIN_MODULE_LABELS[module] }).toEqual({ module, label: moduleOfPluginPage(module)?.title });
    }
  });
});
