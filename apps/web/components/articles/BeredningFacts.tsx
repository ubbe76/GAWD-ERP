"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "../../lib/api";
import { formatMoney, formatQuantity } from "../../lib/format";
import { formatStockholmDate } from "../../lib/date";
import { chainLines } from "../../lib/costChain";
import { activeDrawingsText, latestPreCalculation, usableOnHand } from "../../lib/beredning";
import { ArticleLink } from "./ArticleLink";
import type { ArticleDrawing, CostCalculation, Paged, StockBalance } from "../../lib/types";
import styles from "./Beredning.module.css";

interface BeredningFactsProps {
  articleId: string;
  articleNumber: string;
  name: string;
  isPhantom: boolean;
  // The card's own article: its number is not a link to itself.
  isCardArticle: boolean;
  // From the Ritningar och filer panel underneath, so a new revision there
  // shows here at once. null while the panel loads.
  drawings: ArticleDrawing[] | null;
}

// The selected article's facts over the two tables: Saldo, Ritning and the
// latest Förkalkyl.
export function BeredningFacts({
  articleId,
  articleNumber,
  name,
  isPhantom,
  isCardArticle,
  drawings,
}: BeredningFactsProps) {
  // null while loading, "error" when the fact cannot be read (shown as "—").
  const [balances, setBalances] = useState<StockBalance[] | "error" | null>(null);
  const [calculations, setCalculations] = useState<CostCalculation[] | "error" | null>(null);

  // Saldo and Förkalkyl do not change with the beredning: read once per
  // selected article (the tab keys this component on it).
  useEffect(() => {
    let cancelled = false;
    apiFetch<Paged<StockBalance>>(`/api/v1/stock/balances?articleId=${articleId}&limit=1000`)
      .then((page) => !cancelled && setBalances(page.rows))
      .catch(() => !cancelled && setBalances("error"));
    apiFetch<CostCalculation[]>(`/api/v1/articles/${articleId}/cost-calculations`)
      .then((rows) => !cancelled && setCalculations(rows))
      .catch(() => !cancelled && setCalculations("error"));
    return () => {
      cancelled = true;
    };
  }, [articleId]);

  const onHand = Array.isArray(balances) ? usableOnHand(balances) : null;
  const latestPre = Array.isArray(calculations) ? latestPreCalculation(calculations) : null;
  const selfCostPerUnit = latestPre
    ? chainLines(latestPre).find((l) => l.label === "Självkostnad (SVK)")!.amount / Number(latestPre.quantity)
    : null;
  const drawingText = drawings ? activeDrawingsText(drawings) : null;

  return (
    <section className={styles.facts} aria-label="Artikelns uppgifter">
      <div className={styles.factsTitle}>
        <span className={styles.factsNumber}>
          {isCardArticle ? articleNumber : <ArticleLink articleId={articleId}>{articleNumber}</ArticleLink>}
        </span>
        <span className={styles.factsName}>{name}</span>
        {isPhantom && <span className={styles.kalkylBadge}>Fantom</span>}
      </div>
      <dl className={styles.factsList}>
        <div className={styles.fact}>
          <dt>Saldo</dt>
          <dd title="Utan spärrade lagerplatser">
            {isPhantom
              ? "Lagerhålls inte"
              : balances === "error"
                ? "—"
                : onHand === null
                  ? "…"
                  : `${formatQuantity(onHand.quantity)}${onHand.unitCode ? ` ${onHand.unitCode}` : ""}`}
          </dd>
        </div>
        <div className={styles.fact}>
          <dt>Ritning</dt>
          <dd>{drawings === null ? "…" : (drawingText ?? "Ingen")}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Förkalkyl</dt>
          <dd>
            {calculations === null
              ? "…"
              : calculations === "error"
                ? "—"
                : latestPre
                ? `${formatStockholmDate(latestPre.calculatedAt)} · SVK ${formatMoney(selfCostPerUnit!)} kr/st`
                : "Ingen sparad"}
          </dd>
        </div>
      </dl>
    </section>
  );
}
