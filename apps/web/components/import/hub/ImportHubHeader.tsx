"use client";

import { useRouter } from "next/navigation";
import { HelpLink } from "../../ui/HelpLink";
import { ListTabs } from "../../ui/ListTabs";
import { confirmLeave } from "../../../lib/unsavedGuard";
import shellStyles from "../../AppShell.module.css";

export type ImportHubTab = "importera" | "mallar" | "logg";

const TABS: { key: ImportHubTab; label: string; href: string }[] = [
  { key: "importera", label: "Importera", href: "/system/import" },
  { key: "mallar", label: "Mallar och export", href: "/system/import/mallar" },
  { key: "logg", label: "Logg", href: "/system/import/logg" },
];

// The page's head and its three tabs, each with an address of its own, so a
// register's Importera button and the manual can point at one.
export function ImportHubHeader({ active, meta, typ }: { active: ImportHubTab; meta: string; typ?: string }) {
  const router = useRouter();
  async function select(key: string) {
    const tab = TABS.find((t) => t.key === key)!;
    if (key === active || !(await confirmLeave())) return;
    router.push(typ && key !== "logg" ? `${tab.href}?typ=${typ}` : tab.href);
  }
  return (
    <>
      {/* data-doc-crumbs: the tabs say where the page is, and the head stands
          still between them (AutoCrumbs would push two of the three down). */}
      <div className={shellStyles.topbar} data-doc-crumbs="">
        <div>
          <div className={shellStyles.title}>Importera och exportera</div>
          <div className={shellStyles.meta}>{meta}</div>
        </div>
        <HelpLink chapter="importera" label="Hjälp om import och export" />
      </div>
      <ListTabs tabs={TABS} active={active} onSelect={(key) => void select(key)} ariaLabel="Importera och exportera" />
    </>
  );
}
