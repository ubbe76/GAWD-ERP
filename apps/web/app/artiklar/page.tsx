import { headers } from "next/headers";
import { AppShell } from "../../components/AppShell";
import { HelpLink } from "../../components/ui/HelpLink";
import { withPluginPages } from "../../lib/pluginHub";
import { HubSections } from "../../components/ui/HubSections";
import { ARTIKLAR_SECTIONS, sectionsForUser } from "../../lib/moduleNav";
import { NAV_MODULES } from "../../lib/navModules";
import { apiGet, getCurrentUser } from "../../lib/api";
import shellStyles from "../../components/AppShell.module.css";

// Module menu (TODO2 #14). The article register moved to /artiklar/register;
// the article card stays at /artiklar/[id], and the static "register"
// sibling wins over the dynamic segment (same routing rule the legacy
// /forsaljning/[id] redirect stub relies on).
export default async function ArticlesPage() {
  // Some routines in this module are admin-only (see the roles flags in
  // moduleNav.ts). The module itself is open to everyone, so the filtering
  // has to happen here — an unfiltered card would be the only visible route
  // to a page that just answers "Endast administratörer …".
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);
  // Spårbarhet is hidden until the company uses batch numbers (Använd batch-
  // och serienummer in Systeminställningar); the page itself stays reachable.
  // (Lager's own page did this before it became part of Artiklar & lager.)
  const settings = await apiGet<{ batchTrackingEnabled?: boolean }>("/api/v1/settings", cookieHeader).catch(() => null);
  const visible = sectionsForUser(ARTIKLAR_SECTIONS, user ?? { role: "user", permissions: [] })
    .map((section) => ({
      ...section,
      items: settings?.batchTrackingEnabled ? section.items : section.items.filter((item) => item.href !== "/lager/sparbarhet"),
    }))
    .filter((section) => section.items.length > 0);
  const sections = await withPluginPages(visible, NAV_MODULES.find((m) => m.href === "/artiklar")!.pluginModules, cookieHeader);

  return (
    <AppShell>
      <div className={shellStyles.topbar}>
        <div>
          <div className={shellStyles.title}>Artiklar &amp; lager</div>
          <div className={shellStyles.meta}>Artikelregister, saldon, lagerplatser och inventering</div>
        </div>
        <HelpLink chapter="artiklar" label="Hjälp om artikelmodulen" />
      </div>

      <HubSections sections={sections} />
    </AppShell>
  );
}
