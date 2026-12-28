"use client";

import { useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "../../lib/errorMessages";
import { fetchPdf, showsPdfInline } from "../../lib/printPdf";
import { previewHref } from "../../lib/documentPreview";
import { hasUnsavedDrafts } from "../../lib/unsavedGuard";
import { FormError, FormHint, FormNotice } from "../ui/Form";
import { useCardTabActive } from "./CardTabs";
import { PdfActions } from "./PdfActions";
import styles from "./DocumentPreview.module.css";

// Fliken Förhandsvisning on the offert, kundorder, förfrågan and inköpsorder:
// the PDF as the mail attaches it. Read when the tab is shown and again when
// the card has been read again (version) — never while the tab is hidden, so
// opening a card renders no PDF.
export function DocumentPreview({
  href,
  title,
  version,
  configurationPrices,
}: {
  href: string;
  // The frame's name, e.g. "offert OF-1024".
  title: string;
  // Changes with every reading of the card (router.refresh after a save).
  version: string;
  // Set when the order has configured rows: offers Visa tilläggspriser.
  configurationPrices?: { defaultChecked: boolean };
}) {
  const active = useCardTabActive();
  const [showPrices, setShowPrices] = useState(configurationPrices?.defaultChecked ?? false);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // null until the browser has been asked (after hydration).
  const [inline, setInline] = useState<boolean | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  // Picked just now (not a reload, nor a refresh after a save): the PDF is
  // scrolled up to where it can be read, since the head takes most of the page.
  const wrapRef = useRef<HTMLDivElement>(null);
  const wasActive = useRef(active);
  const scrollDue = useRef(false);
  const pdfHref = previewHref(href, configurationPrices ? showPrices : null);

  useEffect(() => {
    if (active && !wasActive.current) scrollDue.current = true;
    wasActive.current = active;
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const canShow = showsPdfInline(navigator.userAgent, navigator.maxTouchPoints ?? 0, navigator.pdfViewerEnabled);
    setInline(canShow);
    if (!canShow) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchPdf(pdfHref, "Kunde inte visa PDF:en", controller.signal)
      .then((blob) => {
        if (!controller.signal.aborted) setUrl(URL.createObjectURL(blob));
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        // Never the old document under a message that the new one failed.
        setUrl(null);
        setError(apiErrorMessage(err, "Kunde inte visa PDF:en"));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [active, pdfHref, version]);

  useEffect(() => {
    if (!url) return;
    if (scrollDue.current) wrapRef.current?.scrollIntoView({ block: "start" });
    scrollDue.current = false;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  // The head above the tabs can be edited while the preview is shown, and
  // the drafts are not this tab's state: asked for, as MailSection does.
  useEffect(() => {
    if (!active) return;
    const check = () => setUnsaved(hasUnsavedDrafts());
    check();
    const timer = setInterval(check, 1000);
    return () => clearInterval(timer);
  }, [active]);

  return (
    <div ref={wrapRef} className={styles.wrap}>
      <div className={styles.tools}>
        <PdfActions href={pdfHref} />
        {configurationPrices && (
          <label className={styles.prices}>
            <input type="checkbox" checked={showPrices} onChange={(e) => setShowPrices(e.target.checked)} />
            Visa tilläggspriser
          </label>
        )}
        {loading && <span role="status">Hämtar PDF:en…</span>}
      </div>
      {unsaved && <FormNotice>Du har osparade ändringar. De syns i förhandsvisningen när du har sparat.</FormNotice>}
      <FormError>{error}</FormError>
      {inline === false && (
        <FormHint>Den här webbläsaren kan inte visa PDF:en på sidan. Öppna den med Ladda ner PDF eller Skriv ut.</FormHint>
      )}
      {url && (
        <div className={styles.viewer}>
          <iframe className={styles.frame} src={`${url}#navpanes=0&view=FitH`} title={`Förhandsvisning av ${title}`} />
        </div>
      )}
    </div>
  );
}
