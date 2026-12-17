import { headers } from "next/headers";
import { AppShell } from "../../../components/AppShell";
import { PriceAdjustmentsPageClient } from "../../../components/price-adjustment/PriceAdjustmentsPageClient";
import { apiGet, getCurrentUser } from "../../../lib/api";
import type { PageSearchParams } from "../../../lib/listQuery";
import { listRequest } from "../../../lib/listPageSize";
import { stockholmToday } from "../../../lib/date";
import { canOpen } from "../../../lib/pageAccess";
import type { PriceAdjustmentListRow } from "../../../lib/priceAdjustment";
import type { Paged } from "../../../lib/types";

// Prisjustering i bulk — the log: every adjustment, planned, applied,
// cancelled or undone.
export default async function PriceAdjustmentsPage(props: { searchParams: Promise<PageSearchParams> }) {
  const searchParams = await props.searchParams;
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);

  if (!user || !canOpen(user, "/artiklar/prisjustering")) {
    return (
      <AppShell>
        <p>Du saknar behörighet till den här sidan.</p>
      </AppShell>
    );
  }

  const { source, pageSize } = await listRequest("/artiklar/prisjustering", "/api/v1/price-adjustments", searchParams, ["status", "kind"]);
  const adjustments = await apiGet<Paged<PriceAdjustmentListRow>>(source, cookieHeader);

  return (
    <AppShell>
      <PriceAdjustmentsPageClient adjustments={adjustments} source={source} pageSize={pageSize} today={stockholmToday()} />
    </AppShell>
  );
}
