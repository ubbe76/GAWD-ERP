import { headers } from "next/headers";
import { AppShell } from "../../../components/AppShell";
import { LeasingPageClient } from "../../../components/economy/LeasingPageClient";
import { apiGet, getCurrentUser } from "../../../lib/api";
import type { PageSearchParams } from "../../../lib/listQuery";
import { listRequest } from "../../../lib/listPageSize";
import { leasingListStatus, type LeasingContractList } from "../../../lib/leasing";
import type { Paged, Supplier } from "../../../lib/types";
import { canOpen } from "../../../lib/pageAccess";

export default async function LeasingPage(props: { searchParams: Promise<PageSearchParams> }) {
  const searchParams = await props.searchParams;
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);

  if (!user || !canOpen(user, "/ekonomi/leasingavtal")) {
    return (
      <AppShell>
        <p>Du saknar behörighet till den här sidan.</p>
      </AppShell>
    );
  }

  // Ej avslutade som förval (ingen parameter); status=all betyder alla.
  const params = { ...searchParams, status: leasingListStatus(searchParams.status) };
  const { source, pageSize } = await listRequest("/ekonomi/leasingavtal", "/api/v1/leasing-contracts", params, ["status", "objectType"]);
  const [contracts, suppliers] = await Promise.all([
    apiGet<LeasingContractList>(source, cookieHeader),
    apiGet<Paged<Supplier>>("/api/v1/suppliers?limit=1000", cookieHeader),
  ]);

  return (
    <AppShell>
      <LeasingPageClient contracts={contracts} source={source} suppliers={suppliers.rows} pageSize={pageSize} />
    </AppShell>
  );
}
