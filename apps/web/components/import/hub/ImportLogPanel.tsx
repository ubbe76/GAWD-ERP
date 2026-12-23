"use client";

import Link from "next/link";
import { ListFilterSelect, ListToolbar } from "../../ui/ListControls";
import { ListMore, useListRows } from "../../ui/ListRows";
import { Table } from "../../ui/Table";
import { formatStockholmDateTime } from "../../../lib/date";
import { IMPORT_CATALOG, importTypeLabel } from "../../../lib/importCatalog";
import { unfinishedText, type ImportLogEntry } from "../../../lib/importLog";
import type { Paged } from "../../../lib/types";

const n = (value: number) => (value === 0 ? "–" : value.toLocaleString("sv-SE"));

export function ImportLogPanel({ log, source, pageSize }: { log: Paged<ImportLogEntry>; source: string; pageSize: number }) {
  const list = useListRows(log, source);
  return (
    <>
      <ListToolbar placeholder="Sök på filnamn…">
        <ListFilterSelect
          param="entity"
          allLabel="Alla typer"
          ariaLabel="Filtrera på typ"
          options={IMPORT_CATALOG.flatMap((g) => g.types).map((t) => ({ value: t.entity, label: t.label }))}
        />
      </ListToolbar>
      <Table<ImportLogEntry>
        columns={[
          { key: "createdAt", label: "Tid", width: "130px" },
          { key: "createdByName", label: "Användare", width: "minmax(110px, 1fr)" },
          { key: "fileName", label: "Fil", width: "minmax(160px, 2fr)" },
          { key: "entity", label: "Typ", width: "minmax(130px, 1fr)" },
          { key: "createdCount", label: "Nya", width: "64px", align: "right" },
          { key: "changedCount", label: "Ändrade", width: "64px", align: "right" },
          { key: "removedCount", label: "Borttagna", width: "74px", align: "right" },
          { key: "unchangedCount", label: "Oförändrade", width: "88px", align: "right" },
          { key: "skippedCount", label: "Överhoppade", width: "92px", align: "right" },
        ]}
        rows={list.rows}
        emptyText="Inga importer än"
        renderCell={(row, key) => {
          switch (key) {
            case "createdAt":
              return formatStockholmDateTime(row.createdAt);
            case "createdByName":
              return row.createdByName ?? "Borttagen användare";
            case "fileName":
              return (
                <>
                  <Link href={`/system/import/logg/${row.id}`}>{row.fileName ?? "Via API"}</Link>
                  {unfinishedText(row) !== null && ` · ${unfinishedText(row)}`}
                </>
              );
            case "entity":
              return importTypeLabel(row.entity);
            default:
              return n(row[key as "createdCount"]);
          }
        }}
      />
      <ListMore list={list} pageSize={pageSize} />
    </>
  );
}
