"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, X } from "lucide-react";
import { Button } from "../ui/Button";
import {
  BESIDE_DEFAULT_SHARE,
  BESIDE_LEFT_MIN,
  BESIDE_MIN_WINDOW,
  BESIDE_RIGHT_MIN,
  besideOpen,
  besideParam,
  besideWidth,
  manufacturingOrderHref,
  manufacturingOrderIdOf,
  nextRowWithoutOrder,
  parseShare,
  rowOfOrder,
  withBesideParam,
  type BesideChoice,
} from "../../lib/beside";
import { confirmDialog } from "../../lib/confirm";
import { isBesideFrame, isEmbedded, type TabMessage } from "../../lib/documentTabs";
import { isPageStatusMessage, publishPageStatus } from "../../lib/pageStatus";
import { postToFrame, registerBesideOpener } from "../../lib/tabNavigation";
import { frameHasDrafts, useFramedDraftsGuard } from "../../lib/unsavedGuard";
import styles from "./Beside.module.css";

const SHARE_KEY = "nav-erp-beside-share";
// The frame is shown at its page's load, or after this at the latest.
const FRAME_SHOW_FALLBACK_MS = 3000;
// The kundorder is read again this long after the last save in the TO: a
// save that makes several calls gives one read.
const REFRESH_AFTER_MS = 400;
// A page the frame was sent to but never says it reached.
const GO_GIVE_UP_MS = 10000;
const DRAFTS_MESSAGE = "Tillverkningsordern till höger har osparade ändringar — fortsätt ändå?";

// Room for two cards: inside a tab, in a wide enough window — and never in
// the right half itself.
function hasRoom(): boolean {
  if (!isEmbedded() || isBesideFrame()) return false;
  try {
    return window.parent.innerWidth >= BESIDE_MIN_WINDOW;
  } catch {
    return false;
  }
}

function readShare(): number {
  try {
    return parseShare(window.localStorage.getItem(SHARE_KEY));
  } catch {
    return BESIDE_DEFAULT_SHARE;
  }
}

function storeShare(share: number) {
  try {
    window.localStorage.setItem(SHARE_KEY, share.toFixed(4));
  } catch {
    // Blocked storage: the width just isn't remembered.
  }
}

export interface Beside {
  // Whether a TO can be shown beside the card at all (else everything is as
  // without delad vy: a TO opens in its own tab, Skapa TO in a dialog).
  available: boolean;
  open: boolean;
  // The TO shown, and the row Skapa TO is open for (over the TO, which stays).
  orderId: string | null;
  creatingRowId: string | null;
  leftWidth: number;
  showOrder: (id: string) => Promise<void>;
  // The first of the orders an action made — never over unsaved changes.
  showNewOrder: (id: string | undefined) => void;
  create: (rowId: string) => Promise<void>;
  cancelCreate: () => void;
  close: () => Promise<void>;
  // The TO's page is read again: the kundorder changed what it shows.
  refreshOrder: () => void;
  // The panel's own.
  panel: {
    frame: RefObject<HTMLIFrameElement | null>;
    source: { key: number; id: string } | null;
    title: string;
    elsewhere: boolean;
    width: number;
    total: number;
    setShare: (share: number) => void;
  };
}

// Delad vy on the kundorder card: which TO is beside it (?to= in the card's
// address, so a reload and the saved tabs give the same view) and the frame
// it is shown in. The frame speaks the tabs' messages (EmbeddedBridge) with
// this page in the place of the tabs' frame.
export function useBeside(): Beside {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const orderId = besideParam(searchParams.get("to"));

  const [available, setAvailable] = useState(false);
  const [total, setTotal] = useState(0);
  const [share, setShareState] = useState(BESIDE_DEFAULT_SHARE);
  const [creatingRowId, setCreatingRowId] = useState<string | null>(null);
  const open = available && (orderId !== null || creatingRowId !== null);

  const frame = useRef<HTMLIFrameElement | null>(null);
  // The frame's address when it was drawn — its src never changes after that
  // (it would load the page again); `key` draws a new one.
  const [source, setSource] = useState<{ key: number; id: string } | null>(null);
  const sourceKey = useRef(0);
  // The TO whose page the frame is on (null: another page, or no frame),
  // whether its page has answered, and where it has been sent.
  const frameAt = useRef<string | null>(null);
  const ready = useRef(false);
  const goingTo = useRef<{ id: string; timer: number } | null>(null);
  const [title, setTitle] = useState("");
  const [elsewhere, setElsewhere] = useState(false);
  const orderNow = useRef(orderId);
  orderNow.current = orderId;

  useEffect(() => {
    const update = () => {
      // A window made narrower never drops what is being written in the TO.
      setAvailable(hasRoom() || frameHasDrafts(frame.current?.contentWindow));
      setTotal(window.innerWidth);
    };
    setShareState(readShare());
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const setParam = useCallback((id: string | null) => {
    // As CardTabs' ?flik=: the address follows, nothing is fetched.
    window.history.replaceState(null, "", withBesideParam(window.location.pathname, window.location.search, id));
  }, []);

  const arrived = useCallback(() => {
    if (goingTo.current) window.clearTimeout(goingTo.current.timer);
    goingTo.current = null;
  }, []);

  const dropFrame = useCallback(() => {
    arrived();
    frameAt.current = null;
    ready.current = false;
    setSource(null);
    setTitle("");
    setElsewhere(false);
  }, [arrived]);

  // The frame to this TO: nothing when it is there, a navigation inside it
  // when its page answers, else a new frame (also over unsaved changes — the
  // user has been asked by then, and the page would ask once more).
  const goFrame = useCallback(
    (id: string) => {
      if (goingTo.current ? goingTo.current.id === id : frameAt.current === id) return;
      const page = frame.current?.contentWindow;
      if (page && ready.current && !frameHasDrafts(page)) {
        arrived();
        goingTo.current = { id, timer: window.setTimeout(arrived, GO_GIVE_UP_MS) };
        page.postMessage({ type: "nav-tab-go", href: manufacturingOrderHref(id) } satisfies TabMessage, window.location.origin);
        return;
      }
      dropFrame();
      frameAt.current = id;
      setSource({ key: ++sourceKey.current, id });
    },
    [arrived, dropFrame]
  );

  // The address decides: the first load, ← → and a link to this card.
  useEffect(() => {
    if (!available || orderId === null) {
      if (frameAt.current !== null || source !== null) dropFrame();
      return;
    }
    goFrame(orderId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available, orderId]);

  const hasDrafts = useCallback(() => frameHasDrafts(frame.current?.contentWindow), []);
  useFramedDraftsGuard(() => frame.current?.contentWindow);

  const mayDrop = useCallback(async () => {
    if (!hasDrafts()) return true;
    return confirmDialog(DRAFTS_MESSAGE, { confirmLabel: "Fortsätt utan att spara" });
  }, [hasDrafts]);

  const showOrder = useCallback(
    async (id: string) => {
      if (frameAt.current !== id && !(await mayDrop())) return;
      setCreatingRowId(null);
      setParam(id);
      goFrame(id);
    },
    [mayDrop, setParam, goFrame]
  );

  const showNewOrder = useCallback(
    (id: string | undefined) => {
      if (available && id && !hasDrafts()) void showOrder(id);
    },
    [available, hasDrafts, showOrder]
  );

  const create = useCallback(
    async (rowId: string) => {
      const drafts = hasDrafts();
      if (!(await mayDrop())) return;
      // Asked once, here: the new TO then takes the frame without a question.
      if (drafts) dropFrame();
      setCreatingRowId(rowId);
    },
    [hasDrafts, mayDrop, dropFrame]
  );

  const cancelCreate = useCallback(() => {
    setCreatingRowId(null);
    if (orderNow.current !== null) goFrame(orderNow.current);
  }, [goFrame]);

  const close = useCallback(async () => {
    if (!(await mayDrop())) return;
    setCreatingRowId(null);
    setParam(null);
    dropFrame();
  }, [mayDrop, setParam, dropFrame]);

  const refreshOrder = useCallback(() => {
    if (!ready.current) return;
    frame.current?.contentWindow?.postMessage({ type: "nav-beside-refresh" } satisfies TabMessage, window.location.origin);
  }, []);

  // A TO's link on this card, and a TO an action on it made (openDocument).
  useEffect(() => {
    if (!available) return;
    registerBesideOpener((href) => {
      const id = manufacturingOrderIdOf(href);
      if (id) void showOrder(id);
      return id !== null;
    });
    return () => registerBesideOpener(null);
  }, [available, showOrder]);

  // What the page in the frame says. This page answers for the TOs; the rest
  // (another document, 1–9, a changed setting) goes on to the tabs' frame.
  useEffect(() => {
    let timer = 0;
    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin || !e.source || e.source !== frame.current?.contentWindow) return;
      if (isPageStatusMessage(e.data)) {
        if (e.data.status.savedAt) publishPageStatus({ savedAt: e.data.status.savedAt });
        return;
      }
      const message = e.data as TabMessage | null;
      if (!message || typeof message !== "object" || typeof message.type !== "string") return;
      if (message.type === "nav-tab-state") {
        ready.current = true;
        const id = manufacturingOrderIdOf(message.href);
        // A page it was already leaving: what it was sent to counts.
        if (goingTo.current && goingTo.current.id !== id) return;
        arrived();
        frameAt.current = id;
        if (message.title) setTitle(message.title);
        setElsewhere(id === null);
        if (id !== null && id !== orderNow.current) setParam(id);
      } else if (message.type === "nav-tab-stayed") {
        arrived();
        if (frameAt.current !== null) setParam(frameAt.current);
      } else if (message.type === "nav-tab-open") {
        const target = besideOpen(message, window.location.pathname);
        if (target === "tabs") postToFrame(message);
        else if (target !== "here") void showOrder(target.show);
      } else if (message.type === "nav-tab-activate" || message.type === "nav-labels") {
        postToFrame(message);
      } else if (message.type === "nav-beside-saved") {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => router.refresh(), REFRESH_AFTER_MS);
      }
    }
    window.addEventListener("message", onMessage);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
  }, [arrived, setParam, showOrder, router]);

  // The card's half scrolls on its own beside the TO's (SplitView.module.css,
  // html[data-beside-open]); the place in the order is kept both ways. The
  // tabs' frame folds the menu's panel meanwhile.
  useLayoutEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const half = document.querySelector<HTMLElement>("[data-split-detail]");
    const y = window.scrollY;
    root.setAttribute("data-beside-open", "");
    if (half) half.scrollTop = y;
    postToFrame({ type: "nav-tab-wide", wide: true });
    return () => {
      const back = half?.scrollTop ?? 0;
      root.removeAttribute("data-beside-open");
      window.scrollTo(0, back);
      postToFrame({ type: "nav-tab-wide", wide: false });
    };
  }, [open]);

  const width = besideWidth(total, share);
  useLayoutEffect(() => {
    if (!open) return;
    document.documentElement.style.setProperty("--beside-width", `${width}px`);
    return () => {
      document.documentElement.style.removeProperty("--beside-width");
    };
  }, [open, width]);

  const setShare = useCallback((next: number) => {
    setShareState(next);
    storeShare(next);
  }, []);

  // Another card in the same place starts without a half-made TO.
  useEffect(() => setCreatingRowId(null), [pathname]);

  return useMemo(
    () => ({
      available,
      open,
      orderId,
      creatingRowId,
      leftWidth: total - width,
      showOrder,
      showNewOrder,
      create,
      cancelCreate,
      close,
      refreshOrder,
      panel: { frame, source, title, elsewhere, width, total, setShare },
    }),
    [available, open, orderId, creatingRowId, total, width, showOrder, showNewOrder, create, cancelCreate, close, refreshOrder, source, title, elsewhere, setShare]
  );
}

// The right half: a button per TO (and per row that still has none), the TO's
// page — or Skapa tillverkningsorder (`children`) in its place.
export function BesidePanel({
  beside,
  choices,
  children,
}: {
  beside: Beside;
  choices: readonly BesideChoice[];
  // The create form, while beside.creatingRowId is set.
  children?: ReactNode;
}) {
  const { frame, source, title, elsewhere } = beside.panel;
  const { orderId, creatingRowId } = beside;
  const creating = creatingRowId !== null;
  const [loadedKey, setLoadedKey] = useState<number | null>(null);
  const strip = useRef<HTMLDivElement>(null);

  // A TO that is not the kundorder's own (a halvfabrikat's, opened from one
  // of them): the way back is the own one shown last.
  const ownRowId = rowOfOrder(choices, orderId);
  const lastOwn = useRef<string | null>(null);
  if (ownRowId !== null) lastOwn.current = orderId;
  const away = !creating && orderId !== null && (ownRowId === null || elsewhere);
  const back = away ? choices.find((c) => c.kind === "order" && c.id === lastOwn.current) : undefined;
  const next = nextRowWithoutOrder(choices, creatingRowId ?? ownRowId);

  useEffect(() => {
    if (!source) return;
    const timer = window.setTimeout(() => setLoadedKey(source.key), FRAME_SHOW_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [source]);

  // The button of what is shown, in view among the others.
  useEffect(() => {
    strip.current?.querySelector("[aria-pressed='true']")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [orderId, creatingRowId, choices.length]);

  return (
    <aside className={styles.panel} aria-label="Tillverkningsordrar bredvid kundordern" data-beside-panel="">
      <Divider beside={beside} />
      <div className={styles.bar}>
        {back && back.kind === "order" && (
          <Button type="button" size="small" variant="ghost" onClick={() => void beside.showOrder(back.id)}>
            ← {back.orderNumber}
          </Button>
        )}
        <div className={styles.choices} ref={strip} role="group" aria-label="Kundorderns tillverkningsordrar">
          {away && (
            <button type="button" className={styles.choice} aria-pressed="true">
              {title || "Tillverkningsorder"}
            </button>
          )}
          {choices.map((choice) =>
            choice.kind === "order" ? (
              <button
                key={choice.id}
                type="button"
                className={styles.choice}
                aria-pressed={!creating && !away && choice.id === orderId}
                data-cancelled={choice.cancelled || undefined}
                title={choice.cancelled ? `${choice.orderNumber} är makulerad` : undefined}
                onClick={() => void beside.showOrder(choice.id)}
              >
                {choice.orderNumber} <span className={styles.article}>· {choice.articleNumber}</span>
              </button>
            ) : (
              <button
                key={choice.rowId}
                type="button"
                className={styles.choice}
                data-missing=""
                aria-pressed={choice.rowId === creatingRowId}
                title={`Skapa tillverkningsorder för ${choice.articleNumber}`}
                onClick={() => void beside.create(choice.rowId)}
              >
                {choice.articleNumber} <span className={styles.article}>· saknar TO</span>
              </button>
            )
          )}
        </div>
        {next && (
          <Button type="button" size="small" variant="secondary" onClick={() => void beside.create(next.rowId)}>
            Nästa: {next.articleNumber} →
          </Button>
        )}
        {!creating && orderId !== null && (
          <button
            type="button"
            className={styles.icon}
            title="Öppna i egen flik"
            aria-label="Öppna i egen flik"
            onClick={() =>
              postToFrame({ type: "nav-tab-open", href: manufacturingOrderHref(orderId), title: title || "Dokument", own: true, newTab: true })
            }
          >
            <ExternalLink size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className={styles.icon}
          title="Stäng – visa bara kundordern"
          aria-label="Stäng tillverkningsordern"
          onClick={() => void beside.close()}
        >
          <X size={17} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.body}>
        {creating && <div className={styles.create}>{children}</div>}
        {source && !creating && loadedKey !== source.key && <p className={styles.wait}>Hämtar tillverkningsordern …</p>}
        {source && (
          <iframe
            key={source.key}
            ref={frame}
            // The mark the page inside reads (isBesideFrame).
            data-beside=""
            className={styles.frame}
            src={manufacturingOrderHref(source.id)}
            title="Tillverkningsorder"
            hidden={creating}
            data-loading={loadedKey === source.key ? undefined : ""}
            onLoad={(e) => {
              try {
                if (e.currentTarget.contentWindow?.location.href === "about:blank") return;
              } catch {
                // another origin: loaded all the same
              }
              setLoadedKey(source.key);
            }}
          />
        )}
      </div>
    </aside>
  );
}

// The line between the halves: dragged, or moved with ← → from the keyboard;
// a double-click gives the first width back. During the drag only the CSS
// variable moves — the card is drawn again when it is let go.
function Divider({ beside }: { beside: Beside }) {
  const { width, total, setShare } = beside.panel;
  const dragged = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const max = Math.max(BESIDE_RIGHT_MIN, total - BESIDE_LEFT_MIN);

  function move(e: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    dragged.current = besideWidth(total, (total - e.clientX) / total);
    document.documentElement.style.setProperty("--beside-width", `${dragged.current}px`);
  }
  function drop() {
    setDragging(false);
    if (dragged.current !== null) setShare(dragged.current / total);
    dragged.current = null;
  }
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === "ArrowLeft" ? 24 : e.key === "ArrowRight" ? -24 : 0;
    if (step === 0 || total === 0) return;
    e.preventDefault();
    setShare(besideWidth(total, (width + step) / total) / total);
  }

  return (
    <div
      className={styles.divider}
      role="separator"
      aria-orientation="vertical"
      aria-label="Bredden på tillverkningsordern"
      aria-valuemin={BESIDE_RIGHT_MIN}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      title="Dra för att ändra bredden, dubbelklicka för att återställa"
      data-dragging={dragging || undefined}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
      }}
      onPointerMove={move}
      onPointerUp={drop}
      onPointerCancel={drop}
      onDoubleClick={() => setShare(BESIDE_DEFAULT_SHARE)}
      onKeyDown={onKeyDown}
    />
  );
}
