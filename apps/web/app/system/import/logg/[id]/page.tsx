import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AppShell } from "../../../../../components/AppShell";
import { ImportLogDetailView } from "../../../../../components/import/hub/ImportLogDetailView";
import { ApiError, apiGet, getCurrentUser } from "../../../../../lib/api";
import type { ImportLogDetail } from "../../../../../lib/importLog";

export default async function ImportLogDetailPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);
  if (!user || user.role !== "admin") {
    return (
      <AppShell>
        <p>Endast administratörer har åtkomst till den här sidan.</p>
      </AppShell>
    );
  }
  const entry = await apiGet<ImportLogDetail>(`/api/v1/imports/log/${id}`, cookieHeader).catch((err: unknown) => {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  });
  if (!entry) notFound();
  return (
    <AppShell>
      <ImportLogDetailView entry={entry} />
    </AppShell>
  );
}
