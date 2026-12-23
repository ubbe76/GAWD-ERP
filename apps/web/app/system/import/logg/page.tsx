import { headers } from "next/headers";
import { AppShell } from "../../../../components/AppShell";
import { ImportHubHeader } from "../../../../components/import/hub/ImportHubHeader";
import { ImportLogPanel } from "../../../../components/import/hub/ImportLogPanel";
import { apiGet, getCurrentUser } from "../../../../lib/api";
import type { ImportLogEntry } from "../../../../lib/importLog";
import { listRequest } from "../../../../lib/listPageSize";
import type { PageSearchParams } from "../../../../lib/listQuery";
import type { Paged } from "../../../../lib/types";

export default async function ImportLogPage(props: { searchParams: Promise<PageSearchParams> }) {
  const searchParams = await props.searchParams;
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);
  if (!user || user.role !== "admin") {
    return (
      <AppShell>
        <p>Endast administratörer har åtkomst till den här sidan.</p>
      </AppShell>
    );
  }
  const { source, pageSize } = await listRequest("/system/import/logg", "/api/v1/imports/log", searchParams, ["entity"]);
  const log = await apiGet<Paged<ImportLogEntry>>(source, cookieHeader);
  return (
    <AppShell>
      <ImportHubHeader active="logg" meta={`${log.total.toLocaleString("sv-SE")} importerade filer`} />
      <ImportLogPanel log={log} source={source} pageSize={pageSize} />
    </AppShell>
  );
}
