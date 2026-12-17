import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { PriceAdjustmentCard } from "../../../../components/price-adjustment/PriceAdjustmentCard";
import { HelpLink } from "../../../../components/ui/HelpLink";
import { ApiError, apiGet, getCurrentUser } from "../../../../lib/api";
import { stockholmToday } from "../../../../lib/date";
import { canOpen } from "../../../../lib/pageAccess";
import type { PriceAdjustmentDetail } from "../../../../lib/priceAdjustment";

// Prisjustering i bulk — one adjustment: what was changed, for which
// selection, and what became of every price.
export default async function PriceAdjustmentPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);

  if (!user || !canOpen(user, "/artiklar/prisjustering")) {
    return (
      <AppShell>
        <p>Du saknar behörighet till den här sidan.</p>
      </AppShell>
    );
  }

  // Only a missing adjustment (or a malformed id) is "not found" — a server
  // or network error goes to the error page instead of pretending.
  const adjustment = await apiGet<PriceAdjustmentDetail>(`/api/v1/price-adjustments/${params.id}`, cookieHeader).catch((err) => {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  });
  if (!adjustment) notFound();

  return (
    <AppShell>
      <PriceAdjustmentCard
        adjustment={adjustment}
        today={stockholmToday()}
        help={<HelpLink chapter="artiklar" anchor="prisjustering" label="Hjälp om prisjustering" />}
      />
    </AppShell>
  );
}
