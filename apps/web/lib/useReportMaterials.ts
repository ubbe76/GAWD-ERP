"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "./api";
import { apiErrorMessage } from "./errorMessages";
import { reportMaterials, type ReportMaterialDraw } from "./operationReport";
import type { MOMaterialConsumption } from "./types";

// The material Rapportera shows beside the form, on the computer and in the
// mobile part (the user 2026-12-16): the order's rows read once per order
// (MO_READ — the page rules tillverkning meet it), then reportMaterials picks
// the operation's own and the order's Vid slutrapportering. Only read, never
// written from the form. rows is null while the read is on its way; a failed
// read gives error and leaves the report itself alone.
export function useReportMaterials(
  orderId: string,
  operationId: string,
): { rows: { material: MOMaterialConsumption; draw: ReportMaterialDraw }[] | null; error: string | null } {
  const [materials, setMaterials] = useState<MOMaterialConsumption[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setMaterials(null);
    setError(null);
    apiFetch<MOMaterialConsumption[]>(`/api/v1/manufacturing-orders/${orderId}/materials`)
      .then((rows) => {
        if (current) setMaterials(rows);
      })
      .catch((err) => {
        if (current) setError(apiErrorMessage(err, "Kunde inte läsa materialet"));
      });
    return () => {
      current = false;
    };
  }, [orderId]);

  return { rows: materials ? reportMaterials(materials, operationId) : null, error };
}
