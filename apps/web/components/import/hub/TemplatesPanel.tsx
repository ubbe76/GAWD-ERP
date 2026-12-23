"use client";

import { useEffect, useState } from "react";
import { Button } from "../../ui/Button";
import { CardSection } from "../../ui/CardSection";
import { Checkbox, Field, Input, Select } from "../../ui/Field";
import { FormError, FormHint } from "../../ui/Form";
import { API_URL, apiErrorFromBody, apiFetch } from "../../../lib/api";
import { fetchCopiedCount } from "../../../lib/copiedArticles";
import { saveResponse } from "../../../lib/downloadResponse";
import { apiErrorMessage } from "../../../lib/errorMessages";
import { IMPORT_CATALOG, importOrderOf, isImportType } from "../../../lib/importCatalog";
import { ARTICLE_BOUND_EXPORT_ENTITIES, IMPORT_TEMPLATE_FILES } from "../../../lib/importEntities";
import { ARTICLE_TYPE_LABELS, type ArticleGroup, type ArticleType } from "../../../lib/types";
import buttonStyles from "../../ui/Button.module.css";
import styles from "./ImportHub.module.css";

type Format = "xlsx" | "csv";
// Alla = the whole register; Kopierat = the user's own list; Urval = the
// article register's filters.
type Source = "all" | "copied" | "filter";

const FALLBACK_ERROR = "Exporten kunde inte skapas";

export function TemplatesPanel({ typ }: { typ?: string }) {
  const [marked, setMarked] = useState<ReadonlySet<string>>(() => new Set(isImportType(typ) ? [typ] : []));
  const [format, setFormat] = useState<Format>("xlsx");
  const [source, setSource] = useState<Source>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [groupId, setGroupId] = useState("");
  const [type, setType] = useState<ArticleType | "">("");
  const [activeOnly, setActiveOnly] = useState(false);
  const [copiedCount, setCopiedCount] = useState<number | null>(null);
  const [groups, setGroups] = useState<ArticleGroup[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const articleBound = [...marked].some((entity) => ARTICLE_BOUND_EXPORT_ENTITIES.includes(entity));
  const copiedEmpty = copiedCount === 0;

  // The article selection's registers, once it is shown.
  useEffect(() => {
    if (!articleBound) return;
    let current = true;
    fetchCopiedCount()
      .then((n) => {
        if (!current) return;
        setCopiedCount(n);
        if (n === 0) setSource((s) => (s === "copied" ? "all" : s));
      })
      // Unknown, not empty: Kopierat stays selectable.
      .catch(() => current && setCopiedCount(null));
    apiFetch<ArticleGroup[]>("/api/v1/article-groups")
      .then((rows) => current && setGroups(rows))
      .catch(() => current && setGroups([]));
    return () => {
      current = false;
    };
  }, [articleBound]);

  function toggle(entities: string[], on: boolean) {
    setMarked((current) => {
      const next = new Set(current);
      for (const entity of entities) {
        if (on) next.add(entity);
        else next.delete(entity);
      }
      return next;
    });
  }

  async function onExport() {
    setError(null);
    setPending(true);
    try {
      const entities = [...marked].sort((a, b) => importOrderOf(a) - importOrderOf(b));
      const params = new URLSearchParams({ entities: entities.join(","), format });
      if (articleBound && source === "copied") params.set("copied", "true");
      if (articleBound && source === "filter") {
        if (from.trim()) params.set("articleNumberFrom", from.trim());
        if (to.trim()) params.set("articleNumberTo", to.trim());
        if (groupId) params.set("groupId", groupId);
        if (type) params.set("type", type);
      }
      if (activeOnly) params.set("activeOnly", "true");
      const res = await fetch(`${API_URL}/api/v1/imports/export?${params.toString()}`, { credentials: "include" });
      if (!res.ok) throw apiErrorFromBody(res.status, await res.json().catch(() => ({})), FALLBACK_ERROR);
      await saveResponse(res, "export");
    } catch (err) {
      setError(apiErrorMessage(err, FALLBACK_ERROR));
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-label="Mallar och export" className={styles.body}>
      <FormHint style={{ margin: 0 }}>
        Börjar du från början: ladda ned mallen och fyll i den. Ska du ändra det som redan finns: exportera, ändra i Excel
        och läs in filen igen. Exporten har samma kolumner som mallen.
      </FormHint>

      <div className={styles.catalog}>
        {IMPORT_CATALOG.map((group) => {
          const entities = group.types.map((t) => t.entity);
          const all = entities.every((entity) => marked.has(entity));
          return (
            <CardSection
              key={group.title}
              id={`import-${entities[0]}`}
              title={group.title}
              actions={
                <Button
                  type="button"
                  size="small"
                  variant="ghost"
                  aria-label={`${all ? "Avmarkera alla" : "Markera alla"} i ${group.title}`}
                  onClick={() => toggle(entities, !all)}
                >
                  {all ? "Avmarkera alla" : "Markera alla"}
                </Button>
              }
            >
              <div className={styles.group}>
                {group.types.map((t) => (
                  <div key={t.entity} className={styles.type}>
                    <Checkbox
                      id={`export-${t.entity}`}
                      checked={marked.has(t.entity)}
                      onChange={(e) => toggle([t.entity], e.target.checked)}
                    />
                    <label htmlFor={`export-${t.entity}`} className={styles.typeText}>
                      <span className={styles.typeLabel}>{t.label}</span>
                      <span className={styles.meta}>{t.about}</span>
                    </label>
                    {IMPORT_TEMPLATE_FILES[t.entity] && (
                      <a
                        href={`/importmallar/${IMPORT_TEMPLATE_FILES[t.entity]}`}
                        download
                        aria-label={`Ladda ned mall för ${t.label}`}
                        className={`${buttonStyles.button} ${buttonStyles.ghost} ${buttonStyles.small}`}
                      >
                        Ladda ned mall
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </CardSection>
          );
        })}
      </div>

      <div className={styles.exportBar} role="group" aria-label="Exportera det markerade">
        {marked.size === 0 ? (
          <FormHint style={{ margin: 0 }}>Kryssa i det du vill exportera.</FormHint>
        ) : (
          <>
            {articleBound && source === "filter" && (
              <div className={styles.fields}>
                <Field label="Artikelnummer från" htmlFor="export-from">
                  <Input id="export-from" value={from} maxLength={50} onChange={(e) => setFrom(e.target.value)} />
                </Field>
                <Field label="Artikelnummer till" htmlFor="export-to">
                  <Input id="export-to" value={to} maxLength={50} onChange={(e) => setTo(e.target.value)} />
                </Field>
                <Field label="Varugrupp" htmlFor="export-group">
                  <Select id="export-group" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                    <option value="">Alla</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Typ" htmlFor="export-type">
                  <Select id="export-type" value={type} onChange={(e) => setType(e.target.value as ArticleType | "")}>
                    <option value="">Alla</option>
                    {(Object.keys(ARTICLE_TYPE_LABELS) as ArticleType[]).map((t) => (
                      <option key={t} value={t}>
                        {ARTICLE_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            )}
            <div className={styles.exportRow}>
              <Field label="Format" htmlFor="export-format">
                <Select id="export-format" value={format} onChange={(e) => setFormat(e.target.value as Format)}>
                  <option value="xlsx">Excel (.xlsx)</option>
                  <option value="csv">CSV</option>
                </Select>
              </Field>
              {articleBound && (
                <Field label="Artiklar" htmlFor="export-source">
                  <Select id="export-source" value={source} onChange={(e) => setSource(e.target.value as Source)}>
                    <option value="all">Alla artiklar</option>
                    <option value="copied" disabled={copiedEmpty}>
                      Kopierat{copiedCount !== null ? ` (${copiedCount.toLocaleString("sv-SE")})` : ""}
                    </option>
                    <option value="filter">Urval</option>
                  </Select>
                </Field>
              )}
              <label className={styles.choice}>
                <Checkbox checked={activeOnly} onChange={(e) => setActiveOnly(e.target.checked)} />
                Bara aktiva
              </label>
              <Button type="button" disabled={pending} onClick={() => void onExport()}>
                {pending ? "Exporterar …" : `Exportera markerade (${marked.size})`}
              </Button>
            </div>
            <FormError>{error}</FormError>
            {marked.size > 1 && <FormHint style={{ margin: 0 }}>Du får en zip-fil med en fil per typ.</FormHint>}
          </>
        )}
      </div>
    </section>
  );
}
