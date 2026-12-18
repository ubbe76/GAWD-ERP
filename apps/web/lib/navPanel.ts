// Programramen: what the module panel lists, per module, for the signed-in
// user — the module structure (lib/moduleNav.ts through NAV_MODULES and
// sectionsForUser, the same rules as the module pages) plus the pages the
// active plugins put under the module (GET /plugin-ui, as withPluginPages
// adds them to the hub). Read server-side by AppShell; a failing plugin
// lookup only leaves the Tillägg sections out. Descriptions stay on the
// module pages — the panel shows names.
import { apiGet } from "./api";
import { canOpen } from "./pageAccess";
import { sectionsForUser } from "./moduleNav";
import { NAV_MODULES, type ModuleKey } from "./navModules";
import { pluginPageHref, type PluginUi } from "./plugins";
import type { Permission } from "./permissions";

export interface NavPanelItem {
  href: string;
  title: string;
}

export interface NavPanelModule {
  // The module page's address — also the module's key.
  href: string;
  // Its colour (--module-<color>, tokens.css).
  color: ModuleKey;
  title: string;
  sections: { title: string; items: NavPanelItem[] }[];
}

export async function loadNavPanel(
  user: { role: string; permissions: readonly Permission[] },
  cookieHeader: string | undefined
): Promise<NavPanelModule[]> {
  let pluginPages: PluginUi["pages"] = [];
  try {
    pluginPages = (await apiGet<PluginUi>("/api/v1/plugin-ui", cookieHeader)).pages;
  } catch {
    // No Tillägg sections.
  }
  return navPanelModules(user, pluginPages);
}

// Pure (web-nav-panel.test.ts): the modules and rows for the user — a module
// is there when the user may open its page, as it always was. A merged
// module's page opens for each part's permission (pageAccess.ts), so a
// Lager-only user has Artiklar & lager with Lager's rows; a row's own rule
// never brings a module (Prisjustering, open to the whole office, would put
// Inköp and Försäljning in everyone's menu).
export function navPanelModules(
  user: { role: string; permissions: readonly Permission[] },
  pluginPages: PluginUi["pages"]
): NavPanelModule[] {
  const role = user.role as "admin" | "supervisor" | "user";
  return NAV_MODULES.filter((m) => canOpen({ role, permissions: user.permissions }, m.href)).map((m) => {
    const sections = sectionsForUser(m.sections, user).map((s) => ({
      title: s.title,
      items: s.items.map((i) => ({ href: i.href, title: i.title })),
    }));
    const plugins = pluginPages
      .filter((page) => m.pluginModules.includes(page.module))
      .map((page) => ({ href: pluginPageHref(page.pluginKey, page.key), title: page.title }));
    return {
      href: m.href,
      color: m.key,
      title: m.title,
      sections: plugins.length > 0 ? [...sections, { title: "Tillägg", items: plugins }] : sections,
    };
  });
}
