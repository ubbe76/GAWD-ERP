import { and, asc, eq, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import { leasingContracts, suppliers, systemSettings, type Db, type Tx } from "@navet/db";
import type { LeasingStatusFilter } from "@navet/shared";
import { ALERT_LEASING_DAYS_KEY, decodeAlertLeasingDays } from "../../system/service/alert-settings.js";
import { addDays } from "../../system/service/delivery-days.js";

// Leasingavtal — the ONE SQL definition of a contract's status, shared by
// the register's status filter (leasing-contract.repository.ts) and the
// avisering Leasingavtal att säga upp eller avsluta (alerts.repository.ts),
// so the list filtered on `attention` is the alert's rows. A leaf (`Db |
// Tx`). The same rule as the pure leasingStatus/leasingAlert in
// leasing-calc.ts, which names each row's status after the query —
// leasing-contracts.route.test.ts holds the two together.
//
//   ended     ended_on is set
//   expired   not ended and end_date < today
//   expiring  not ended, not expired, and the end date or a notice day that
//             is still ahead lies on or before the horizon
//   active    the rest
//
// `horizon` = the Stockholm day `today` + the setting alert_leasing_days.

const day = (value: string) => sql`${value}::date`;

export function leasingStatusCondition(filter: LeasingStatusFilter, today: string, horizon: string): SQL {
  const notEnded = isNull(leasingContracts.endedOn);
  const expired = sql`${leasingContracts.endDate} < ${day(today)}`;
  const inWindow = sql`(${leasingContracts.endDate} <= ${day(horizon)} OR (${leasingContracts.noticeDate} IS NOT NULL AND ${leasingContracts.noticeDate} BETWEEN ${day(today)} AND ${day(horizon)}))`;
  switch (filter) {
    case "ended":
      return isNotNull(leasingContracts.endedOn);
    case "open":
      return notEnded;
    case "expired":
      return and(notEnded, expired)!;
    case "expiring":
      return and(notEnded, sql`NOT (${expired})`, inWindow)!;
    // expiring ∪ expired: an expired contract's end date is before today and
    // so on or before the horizon.
    case "attention":
      return and(notEnded, inWindow)!;
    case "active":
      return and(notEnded, sql`NOT ${inWindow}`)!;
  }
}

// The horizon of the window: the Stockholm day `today` + the setting.
export async function leasingHorizon(db: Db | Tx, today: string): Promise<string> {
  const [row] = await db.select({ value: systemSettings.value }).from(systemSettings).where(eq(systemSettings.key, ALERT_LEASING_DAYS_KEY));
  return addDays(today, decodeAlertLeasingDays(row?.value));
}

export interface LeasingAttentionRow {
  contractId: string;
  contractNumber: string;
  objectName: string;
  supplierName: string | null;
  endDate: string;
  noticeDate: string | null;
}

// The contracts the alert shows — the list's `status=attention`.
export async function listLeasingAttention(db: Db | Tx, today: string, horizon: string): Promise<LeasingAttentionRow[]> {
  const rows = await db
    .select({
      contractId: leasingContracts.id,
      contractNumber: leasingContracts.contractNumber,
      objectName: leasingContracts.objectName,
      supplierName: suppliers.name,
      endDate: leasingContracts.endDate,
      noticeDate: leasingContracts.noticeDate,
    })
    .from(leasingContracts)
    .leftJoin(suppliers, eq(suppliers.id, leasingContracts.supplierId))
    .where(leasingStatusCondition("attention", today, horizon))
    .orderBy(asc(leasingContracts.endDate), asc(leasingContracts.createdAt), asc(leasingContracts.id));
  return rows.map((r) => ({ ...r, endDate: r.endDate! }));
}
