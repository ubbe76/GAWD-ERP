"use client";

import Link from "next/link";
import type { ComponentType } from "react";
import { ArrowDownToLine, ArrowLeftRight, ClipboardList, Clock, Factory, FileText, Package, Tablet, Timer, Truck, type LucideProps } from "lucide-react";
import { useCanOpen } from "../PermissionsProvider";
import { useDevice } from "../PhoneGuard";
import { STAMP_TERMINAL, fullNavAllowedOn, type Device } from "../../lib/mobile";
import { MobileAccount } from "./MobileAccount";
import { MobileScanLookup } from "./MobileScanLookup";
import { MobileList, MobileRow, MobileScreen } from "./MobileScreen";
import { StatusPill } from "../ui/StatusPill";
import { Wordmark } from "../ui/Wordmark";
import styles from "./Mobile.module.css";

type ModuleKey = "articles" | "purchase" | "sales" | "manufacturing" | "stock";

// The routines of the mobile part, in the order the start shows them. Each
// is shown only when the account can open its screen (lib/pageAccess.ts).
// Stämpla first and larger, across the whole row (the user 2026-12-13): it is
// what a phone in the workshop is opened for, several times a day.
interface Tile {
  href: string;
  label: string;
  module: ModuleKey;
  icon: ComponentType<LucideProps>;
  // The featured tile: what it does, under the label.
  hint?: string;
}

const STAMP_TILE: Tile = { href: "/mobil/stampla", label: "Stämpla", module: "manufacturing", icon: Clock, hint: "In och ut på arbeten" };

const TILES: readonly Tile[] = [
  STAMP_TILE,
  { href: "/mobil/inleverans", label: "Inleverans", module: "purchase", icon: ArrowDownToLine },
  { href: "/mobil/utleverans", label: "Utleverans", module: "sales", icon: Truck },
  { href: "/mobil/inkopsorder", label: "Inköpsorder", module: "purchase", icon: FileText },
  { href: "/mobil/kundorder", label: "Kundorder", module: "sales", icon: ClipboardList },
  { href: "/mobil/tillverkningsorder", label: "Tillverkningsorder", module: "manufacturing", icon: Factory },
  { href: "/mobil/artikel", label: "Artikel och saldo", module: "articles", icon: Package },
  { href: "/mobil/flytta", label: "Flytta", module: "stock", icon: ArrowLeftRight },
  { href: "/mobil/rapportera", label: "Rapportera", module: "manufacturing", icon: Timer },
];

// On a tablet the stamp terminal takes Stämpla's place, first and featured.
const TERMINAL_TILE: Tile = { href: STAMP_TERMINAL, label: "Stämpelterminal", module: "manufacturing", icon: Clock, hint: "Närvaro och arbeten" };

// On a phone with Får stämpla närvaro på telefonen (the user's choice
// 2026-12-13): a plain tile right under Stämpla, which stays first and
// featured. The menu's icon for the terminal.
const PHONE_TERMINAL_TILE: Tile = { href: STAMP_TERMINAL, label: "Stämpelterminal", module: "manufacturing", icon: Tablet };

function tilesFor(device: Device, terminalOnPhone: boolean): readonly Tile[] {
  if (device === "tablet") return TILES.map((t) => (t === STAMP_TILE ? TERMINAL_TILE : t));
  if (device === "phone" && terminalOnPhone) return TILES.flatMap((t) => (t === STAMP_TILE ? [t, PHONE_TERMINAL_TILE] : [t]));
  return TILES;
}

// The day at a glance: counts read by the page (null = not read — no access
// or the read failed; the row is left out).
export interface MobileTodayCounts {
  receiptsDue: number | null;
  deliveriesDue: number | null;
  latePurchaseOrders: number | null;
}

export function MobileStart({
  user,
  today,
  dateLabel,
  initialDevice,
}: {
  user: { name: string; role: string; fullNavOnPhone: boolean; fullNavOnTablet: boolean; terminalOnPhone: boolean };
  today: MobileTodayCounts;
  dateLabel: string;
  initialDevice: Device;
}) {
  const canOpen = useCanOpen();
  const device = useDevice(initialDevice);
  // Öppna hela Nav: the device's own setting (a computer always may).
  const fullNav = fullNavAllowedOn(device, user);
  // A tablet opens the stamp terminal itself, närvaro and all (the user's
  // choice) — its tile instead of Stämpla, the work-only screen for a phone;
  // a phone has it under Stämpla only with the account's setting.
  const tiles = tilesFor(device, user.terminalOnPhone).filter((t) => canOpen(t.href));
  const todayRows = [
    today.receiptsDue !== null && (
      <MobileRow key="receipts" href="/mobil/inleverans" title="Inleveranser som väntas" end={<strong>{today.receiptsDue}</strong>} />
    ),
    today.deliveriesDue !== null && (
      <MobileRow key="deliveries" href="/mobil/utleverans" title="Kundorder att leverera" end={<strong>{today.deliveriesDue}</strong>} />
    ),
    today.latePurchaseOrders !== null && (
      <MobileRow
        key="late"
        href="/mobil/inkopsorder?status=late"
        title="Sena inköpsorder"
        end={
          today.latePurchaseOrders > 0 ? (
            <StatusPill status="delayed" label={`${today.latePurchaseOrders} sena`} />
          ) : (
            <strong>0</strong>
          )
        }
      />
    ),
  ].filter(Boolean);

  return (
    <MobileScreen
      header={
        <div className={styles.wordmark}>
          <span className={styles.wordmarkSymbol}>
            <Wordmark symbolOnly decorative height={26.5} />
          </span>
          <span className={styles.wordmarkText}>
            <span className={styles.wordmarkName}>gawd</span>
            <span className={styles.wordmarkMobile}>mobil</span>
          </span>
        </div>
      }
      action={<MobileAccount name={user.name} role={user.role} fullNav={fullNav} />}
    >
      <p className={styles.muted}>{dateLabel}</p>

      <MobileScanLookup />

      {todayRows.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>I dag</h2>
          <MobileList label="I dag">{todayRows}</MobileList>
        </section>
      )}

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Rutiner</h2>
        {tiles.length === 0 ? (
          <p className={styles.muted}>Din behörighetsgrupp ger inga rutiner i mobildelen.</p>
        ) : (
          <div className={styles.tiles}>
            {tiles.map(({ href, label, module, icon: Icon, hint }) =>
              hint ? (
                <Link key={href} href={href} className={`${styles.tile} ${styles.tileFeatured}`}>
                  <span className={styles.tileIcon}>
                    <Icon size={26} strokeWidth={2} aria-hidden="true" />
                  </span>
                  <span className={styles.tileText}>
                    {label}
                    <span className={styles.tileHint}>{hint}</span>
                  </span>
                </Link>
              ) : (
                <Link key={href} href={href} className={styles.tile}>
                  <span className={styles.tileIcon} data-module={module}>
                    <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
                  </span>
                  {label}
                </Link>
              ),
            )}
          </div>
        )}
      </section>

      {fullNav && (
        // A route handler (sets the choice and redirects) — a plain link, not next/link.
        <a href="/mobil/hela" className={styles.secondary} style={{ marginTop: "auto" }}>
          Öppna hela GAWD
        </a>
      )}
    </MobileScreen>
  );
}
