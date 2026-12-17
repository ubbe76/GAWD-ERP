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
  // null = the register could not be read.
  const [supplierPage, groupList, codeList, priceListPage, customerPage, source] = await Promise.all([
    apiGet<Paged<Supplier>>("/api/v1/suppliers?limit=1000", cookieHeader).catch(() => null),
    apiGet<ArticleGroup[]>("/api/v1/article-groups", cookieHeader).catch(() => null),
    apiGet<RegisterEntry[]>("/api/v1/article-codes", cookieHeader).catch(() => null),
    apiGet<Paged<PriceList>>("/api/v1/price-lists?limit=1000", cookieHeader).catch(() => null),
    apiGet<Paged<Customer>>("/api/v1/customers?limit=1000", cookieHeader).catch(() => null),
    fromId ? apiGet<PriceAdjustmentDetail>(`/api/v1/price-adjustments/${fromId}`, cookieHeader).catch(() => null) : null,
  ]);
  const suppliers = supplierPage?.rows ?? [];
  const groups = groupList ?? [];
  const codes = codeList ?? [];
  const priceLists = priceListPage?.rows ?? [];
  const customers = customerPage?.rows ?? [];

  const today = stockholmToday();
  // The ids a register is KNOWN to hold — only when it was read whole. An id
  // missing from a register read in part (past the first 1 000, or a failed
  // read) is kept, never dropped: dropping it would widen the selection to
  // Alla while the page says Samma urval som PJ-….
  const ids = (rows: { id: string }[] | null) => (rows ? new Set(rows.map((r) => r.id)) : undefined);
  const whole = <T extends { id: string }>(page: Paged<T> | null) => (page && page.total <= page.rows.length ? ids(page.rows) : undefined);
  // A kind the user may not write (the card's link is hidden then, but the
  // address can be typed) starts as an empty form of a kind they may.
  const initial =
    source && kinds.includes(source.kind)
      ? formFromAdjustment(source, today, {
          suppliers: whole(supplierPage),
          articleGroups: ids(groupList),
          articleCodes: ids(codeList),
          priceLists: whole(priceListPage),
          customers: whole(customerPage),
        })
      : emptyPriceAdjustmentForm(kinds[0]!, today);
  // A kept id the dropdown does not hold gets an option of its own, named
  // as the adjustment names it, so the field shows the choice rather than Alla.
  const withKept = (options: { id: string; label: string }[], id: string, name: string | null | undefined) =>
    id && !options.some((o) => o.id === id) ? [...options, { id, label: name ?? "(vald tidigare)" }] : options;
  const names = source?.selectionNames;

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
        suppliers={withKept(
          suppliers.map((s) => ({ id: s.id, label: `${s.supplierNumber} ${s.name}` })),
          initial.supplierId,
          names?.supplier
        )}
        articleGroups={groups.map((g) => ({ id: g.id, label: `${g.code} ${g.name}` }))}
        articleCodes={withKept(
          codes.map((c) => ({ id: c.id, label: `${c.code} ${c.name}` })),
          initial.articleCodeId,
          names?.articleCode
        )}
        priceLists={withKept(
          priceLists.map((p) => ({ id: p.id, label: `${p.code} ${p.name} (${p.currency})` })),
          initial.priceListId,
          names?.priceList
        )}
        customers={withKept(
          customers.map((c) => ({ id: c.id, label: `${c.customerNumber} ${c.name}` })),
          initial.customerId,
          names?.customer
        )}
      />
    </AppShell>
  );
}
