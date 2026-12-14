import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { LeasingCard } from "../../../../components/economy/LeasingCard";
import { HelpLink } from "../../../../components/ui/HelpLink";
import { ApiError, apiGet, getCurrentUser } from "../../../../lib/api";
import type { Paged, Supplier } from "../../../../lib/types";
import shellStyles from "../../../../components/AppShell.module.css";
import { canOpen } from "../../../../lib/pageAccess";
import { LEASING_STATUS_LABELS, type LeasingContractDetail, type LeasingRecurringOption } from "../../../../lib/leasing";

export default async function LeasingContractPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);

  if (!user || !canOpen(user, "/ekonomi/leasingavtal")) {
    return (
      <AppShell>
        <p>Du saknar behörighet till den här sidan.</p>
      </AppShell>
    );
  }

  // Only a missing contract (or a malformed id) is "not found" — a server or
  // network error goes to the error page instead of pretending.
  const contract = await apiGet<LeasingContractDetail>(`/api/v1/leasing-contracts/${params.id}`, cookieHeader).catch((err) => {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  });
  if (!contract) notFound();

  const [suppliers, options] = await Promise.all([
    apiGet<Paged<Supplier>>("/api/v1/suppliers?limit=1000", cookieHeader),
    apiGet<LeasingRecurringOption[]>("/api/v1/leasing-contracts/recurring-options", cookieHeader),
  ]);

  return (
    <AppShell>
      <div className={shellStyles.topbar}>
        <div>
          <div className={shellStyles.title}>
            {contract.contractNumber} · {contract.objectName}
          </div>
          <div className={shellStyles.meta}>{LEASING_STATUS_LABELS[contract.status]}</div>
        </div>
        <HelpLink chapter="ekonomi" anchor="leasingavtal" label="Hjälp om leasingavtal" />
      </div>
      <LeasingCard contract={contract} suppliers={suppliers.rows} recurringOptions={options} />
    </AppShell>
  );
}
