import { headers } from "next/headers";
import { AppShell } from "../../../../components/AppShell";
import { NewPriceAdjustmentPageClient } from "../../../../components/price-adjustment/NewPriceAdjustmentPageClient";
import { HelpLink } from "../../../../components/ui/HelpLink";
import shellStyles from "../../../../components/AppShell.module.css";
import { apiGet, getCurrentUser } from "../../../../lib/api";
import { stockholmToday } from "../../../../lib/date";
import { canOpen } from "../../../../lib/pageAccess";
import {
  emptyPriceAdjustmentForm,
  formFromAdjustment,
  writablePriceKinds,
  type PriceAdjustmentDetail,
} from "../../../../lib/priceAdjustment";
import type { ArticleGroup, Customer, Paged, PriceList, RegisterEntry, Supplier } from "../../../../lib/types";

// Prisjustering i bulk — a new adjustment: the price kind, the selection, the
// change, a preview with the rows to tick, then Genomför (today) or Planera.
// ?from=<id> (Ny med samma urval on a card) starts from that adjustment's
// selection and change.
export default async function NewPriceAdjustmentPage(props: { searchParams: Promise<{ from?: string | string[] }> }) {
  const { from } = await props.searchParams;
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);
  const kinds = user ? writablePriceKinds(user) : [];

  if (!user || !canOpen(user, "/artiklar/prisjustering/ny") || kinds.length === 0) {
    return (
      <AppShell>
        <p>Du saknar behörighet till den här sidan.</p>
      </AppShell>
    );
  }

  const fromId = typeof from === "string" ? from : null;
  const [suppliers, groups, codes, priceLists, customers, source] = await Promise.all([
    apiGet<Paged<Supplier>>("/api/v1/suppliers?limit=1000", cookieHeader).then((p) => p.rows).catch(() => []),
    apiGet<ArticleGroup[]>("/api/v1/article-groups", cookieHeader).catch(() => []),
    apiGet<RegisterEntry[]>("/api/v1/article-codes", cookieHeader).catch(() => []),
    apiGet<Paged<PriceList>>("/api/v1/price-lists?limit=1000", cookieHeader).then((p) => p.rows).catch(() => []),
    apiGet<Paged<Customer>>("/api/v1/customers?limit=1000", cookieHeader).then((p) => p.rows).catch(() => []),
    fromId ? apiGet<PriceAdjustmentDetail>(`/api/v1/price-adjustments/${fromId}`, cookieHeader).catch(() => null) : null,
  ]);

  const today = stockholmToday();
  const ids = (rows: { id: string }[]) => new Set(rows.map((r) => r.id));
  // A kind the user may not write (the card's link is hidden then, but the
  // address can be typed) starts as an empty form of a kind they may.
  const initial =
    source && kinds.includes(source.kind)
      ? formFromAdjustment(source, today, {
          suppliers: ids(suppliers),
          articleGroups: ids(groups),
          articleCodes: ids(codes),
          priceLists: ids(priceLists),
          customers: ids(customers),
        })
      : emptyPriceAdjustmentForm(kinds[0]!, today);

  return (
    <AppShell>
      <div className={shellStyles.topbar}>
        <div>
          <div className={shellStyles.title}>Ny prisjustering</div>
          <div className={shellStyles.meta}>
            {source && kinds.includes(source.kind)
              ? `Samma urval som ${source.number}`
              : "Välj pristyp och urval, förhandsgranska och genomför eller planera"}
          </div>
        </div>
        <HelpLink chapter="artiklar" anchor="prisjustering" label="Hjälp om prisjustering" />
      </div>
      <NewPriceAdjustmentPageClient
        kinds={kinds}
        initial={initial}
        today={today}
        suppliers={suppliers.map((s) => ({ id: s.id, label: `${s.supplierNumber} ${s.name}` }))}
        articleGroups={groups.map((g) => ({ id: g.id, label: `${g.code} ${g.name}` }))}
        articleCodes={codes.map((c) => ({ id: c.id, label: `${c.code} ${c.name}` }))}
        priceLists={priceLists.map((p) => ({ id: p.id, label: `${p.code} ${p.name} (${p.currency})` }))}
        customers={customers.map((c) => ({ id: c.id, label: `${c.customerNumber} ${c.name}` }))}
      />
    </AppShell>
  );
}
