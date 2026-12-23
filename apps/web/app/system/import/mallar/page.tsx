import { headers } from "next/headers";
import { AppShell } from "../../../../components/AppShell";
import { ImportHubHeader } from "../../../../components/import/hub/ImportHubHeader";
import { TemplatesPanel } from "../../../../components/import/hub/TemplatesPanel";
import { getCurrentUser } from "../../../../lib/api";
import type { PageSearchParams } from "../../../../lib/listQuery";

export default async function ImportTemplatesPage(props: { searchParams: Promise<PageSearchParams> }) {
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
      <ImportHubHeader active="mallar" meta="Tomma mallar, och filer med det som redan finns" typ={from} />
      <TemplatesPanel typ={from} />
    </AppShell>
  );
}
