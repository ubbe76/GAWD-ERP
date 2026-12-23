import { headers } from "next/headers";
import { AppShell } from "../../../components/AppShell";
import { ImportHubHeader } from "../../../components/import/hub/ImportHubHeader";
import { ImportPanel } from "../../../components/import/hub/ImportPanel";
import { getCurrentUser } from "../../../lib/api";
import type { PageSearchParams } from "../../../lib/listQuery";

// Admin-only, like the import endpoints. ?typ= is the register the user came
// from (its Importera button).
export default async function ImportPage(props: { searchParams: Promise<PageSearchParams> }) {
  const { typ } = await props.searchParams;
  const user = await getCurrentUser((await headers()).get("cookie") ?? undefined);
  if (!user || user.role !== "admin") {
    return (
      <AppShell>
        <p>Endast administratörer har åtkomst till den här sidan.</p>
      </AppShell>
    );
  }
  const from = typeof typ === "string" ? typ : undefined;
  return (
    <AppShell>
      <ImportHubHeader active="importera" meta="Läs in filer från Excel eller ett annat system" typ={from} />
      <ImportPanel typ={from} />
    </AppShell>
  );
}
