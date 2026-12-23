"use client";

import { Download } from "lucide-react";
import { HelpLink } from "../../ui/HelpLink";
import { RowMenu } from "../../ui/RowMenu";
import { FormHint, FormNotice } from "../../ui/Form";
import { formatStockholmDateTime } from "../../../lib/date";
import { importConfig, importTypeLabel } from "../../../lib/importCatalog";
import { resultHeadline } from "../../../lib/importReview";
import { unfinishedText, type ImportLogDetail } from "../../../lib/importLog";
import buttonStyles from "../../ui/Button.module.css";
import shellStyles from "../../AppShell.module.css";
import { ReviewTable } from "./ReviewTable";
import styles from "./ImportHub.module.css";

// One import in the log: what each record was before and after.
export function ImportLogDetailView({ entry }: { entry: ImportLogDetail }) {
  const config = importConfig(entry.entity);
  const summary = {
    created: entry.createdCount,
    changed: entry.changedCount,
    removed: entry.removedCount,
    unchanged: entry.unchangedCount,
  };
  return (
    <>
      <div className={shellStyles.topbar}>
        <div>
          <div className={shellStyles.title}>{entry.fileName ?? "Import via API"}</div>
          <div className={shellStyles.meta}>
            {importTypeLabel(entry.entity)} · {formatStockholmDateTime(entry.createdAt)} · {entry.createdByName ?? "Borttagen användare"}
          </div>
        </div>
        <div className={shellStyles.topbarActions}>
          {entry.changes && (
            <RowMenu
              label="Exportera"
              button={{ text: "Exportera", className: `${buttonStyles.button} ${buttonStyles.ghost}`, icon: <Download size={15} aria-hidden /> }}
              items={[
                { label: "CSV", href: `/api/v1/imports/log/${entry.id}/changes?format=csv`, download: true },
                { label: "Excel", href: `/api/v1/imports/log/${entry.id}/changes?format=xlsx`, download: true },
              ]}
            />
          )}
          <HelpLink chapter="importera" anchor="logg" label="Hjälp om importloggen" />
        </div>
      </div>
      <section className={styles.body} aria-label="Ändringar">
        {unfinishedText(entry) !== null && (
          <FormNotice>
            {unfinishedText(entry)}. Har importen stannat läser du in samma fil igen, så fortsätter den med resten.
          </FormNotice>
        )}
        <p className={styles.headline}>{resultHeadline(summary, entry.skippedCount)}</p>
        {entry.changes === null ? (
          <FormHint>Ändringarna sparas i 12 månader och är borttagna.</FormHint>
        ) : (
          config && (
            <ReviewTable
              rows={[]}
              done
              changes={entry.changes}
              summary={summary}
              keyField={config.fields.find((f) => f.required) ?? config.fields[0]!}
            />
          )
        )}
      </section>
    </>
  );
}
