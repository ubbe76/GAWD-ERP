// The sidebar's modules in its order, each with its hub page and sections
// from lib/moduleNav.ts — read by the palette (lib/commandPalette.ts) and
// Översikten's Favoriter card (lib/favoriteGroups.ts), so neither keeps its
// own copy. Its own file: hub-icons.test.ts and module-nav-routes.test.ts
// read moduleNav.ts as text and take every `href` there for a hub row.
import {
  ARTIKLAR_SECTIONS,
  EKONOMI_SECTIONS,
  FORSALJNING_SECTIONS,
  INKOP_SECTIONS,
  SYSTEM_SECTIONS,
  TILLVERKNING_SECTIONS,
  type ModuleNavSection,
} from "./moduleNav";
import type { PluginPageModule } from "./plugins";

// `key` names the module's colour, --module-<key> in tokens.css (the rail
// icon, the tab's top line, the panel's marker; 2026-12-03).
export type ModuleKey = "articles" | "purchase" | "sales" | "manufacturing" | "finance" | "system";

export interface NavModule {
  key: ModuleKey;
  title: string;
  // The module's own page (its Översikt in the panel) — also its key in the menu.
  href: string;
  // The address prefixes that belong to the module: its own, and the pages of
  // the modules it took over on 2026-12-18 (the user's choice — seven icons
  // in the menu instead of fourteen). Those old module pages forward to
  // `href`; the pages under them kept their addresses.
  paths: readonly string[];
  // The plugin pages it shows (a plugin page names a module of its own —
  // PLUGIN_PAGE_MODULES, unchanged so installed plugins keep working).
  pluginModules: readonly PluginPageModule[];
  sections: ModuleNavSection[];
}

export const NAV_MODULES: readonly NavModule[] = [
  {
    key: "articles",
    title: "Artiklar & lager",
    href: "/artiklar",
    paths: ["/artiklar", "/lager"],
    pluginModules: ["artiklar", "lager"],
    sections: ARTIKLAR_SECTIONS,
  },
  { key: "purchase", title: "Inköp", href: "/inkop", paths: ["/inkop"], pluginModules: ["inkop"], sections: INKOP_SECTIONS },
  {
    key: "sales",
    title: "Försäljning",
    href: "/forsaljning",
    paths: ["/forsaljning"],
    pluginModules: ["forsaljning"],
    sections: FORSALJNING_SECTIONS,
  },
  {
    key: "manufacturing",
    title: "Tillverkning",
    href: "/tillverkning",
    paths: ["/tillverkning", "/kvalitet"],
    pluginModules: ["tillverkning"],
    sections: TILLVERKNING_SECTIONS,
  },
  {
    key: "finance",
    title: "Ekonomi & lön",
    href: "/ekonomi",
    paths: ["/ekonomi", "/personal"],
    // A plugin's report page (module "rapporter") lands here: the menu has no
    // Rapporter of its own any more.
    pluginModules: ["ekonomi", "personal", "rapporter"],
    sections: EKONOMI_SECTIONS,
  },
  { key: "system", title: "System", href: "/system", paths: ["/system"], pluginModules: [], sections: SYSTEM_SECTIONS },
];

function under(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`);
}

// The module whose addresses a path lies under (/lager/saldon is Artiklar &
// lager's), or undefined.
export function moduleOfPath(path: string): NavModule | undefined {
  return NAV_MODULES.find((m) => m.paths.some((base) => under(path, base)));
}

// The module a plugin page is shown in.
export function moduleOfPluginPage(module: PluginPageModule): NavModule | undefined {
  return NAV_MODULES.find((m) => m.pluginModules.includes(module));
}
