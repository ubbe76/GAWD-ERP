import { headers } from "next/headers";
import { AppShell } from "../../components/AppShell";
import { HelpLink } from "../../components/ui/HelpLink";
import { withPluginPages } from "../../lib/pluginHub";
import { HubSections } from "../../components/ui/HubSections";
import { EKONOMI_SECTIONS, sectionsForUser } from "../../lib/moduleNav";
import { getCurrentUser } from "../../lib/api";
import shellStyles from "../../components/AppShell.module.css";
import { canOpen } from "../../lib/pageAccess";
import { NAV_MODULES } from "../../lib/navModules";

// Module menu (TODO2 #14). Ekonomi had no page of its own before — the
// sidebar pointed straight at /ekonomi/verifikat. Ekonomi & lön since
// 2026-12-18: Personal & lön's rows too, so the page opens for either
// permission (pageAccess.ts) and sectionsForUser shows each user their part
// (Personal & lön's rows carry their role guards).
export default async function EconomyPage() {
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);

  if (!user || !canOpen(user, "/ekonomi")) {
    return (
      <AppShell>
        <p>Du saknar behörighet till den här sidan.</p>
      </AppShell>
    );
  }

  const sections = await withPluginPages(
    sectionsForUser(EKONOMI_SECTIONS, user),
    NAV_MODULES.find((m) => m.href === "/ekonomi")!.pluginModules,
    cookieHeader
  );

  return (
    <AppShell>
      <div className={shellStyles.topbar}>
        <div>
          <div className={shellStyles.title}>Ekonomi &amp; lön</div>
          <div className={shellStyles.meta}>Bokföring, rapporter, attestering och löneunderlag</div>
        </div>
        <HelpLink chapter="ekonomi" label="Hjälp om ekonomimodulen" />
      </div>

      <HubSections sections={sections} />
    </AppShell>
  );
}
