"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { displayCookie } from "../lib/displayCookie";
import {
  FULL_NAV_COOKIE,
  MOBILE_ROOT,
  deviceLandingFor,
  deviceMayOpen,
  deviceOfScreen,
  fullNavChosenIn,
  isPhoneScreen,
  linkOpensOn,
  type Device,
  type DeviceAccount,
} from "../lib/mobile";
import { useCanOpen } from "./PermissionsProvider";

function onPhoneScreen(): boolean {
  return isPhoneScreen(window.screen, window.matchMedia("(pointer: coarse)").matches);
}

function screenDevice(): Device {
  return deviceOfScreen(window.screen, window.matchMedia("(pointer: coarse)").matches);
}

// Mobildelen (lib/mobile.ts): the proxy sends a phone or tablet to /mobil by
// its user agent before the page renders; this catches the device that sends
// a desktop user agent (an iPad's Safari by default, a phone's Begär
// datorwebbplats) by its screen, after load. Same rules as the proxy: the
// rest of Nav only with the device's Får öppna hela Nav and Öppna hela Nav
// chosen; the stamp terminal for a terminal account on a tablet. Renders
// nothing.
export function DeviceGuard({
  fullNavOnPhone,
  fullNavOnTablet,
  terminalOnPhone,
  terminalAccount,
}: {
  fullNavOnPhone: boolean;
  fullNavOnTablet: boolean;
  terminalOnPhone: boolean;
  terminalAccount: boolean;
}) {
  const pathname = usePathname();
  const canOpen = useCanOpen();
  useEffect(() => {
    const device = screenDevice();
    if (device === "desktop") return;
    const account = { fullNavOnPhone, fullNavOnTablet, terminalOnPhone, fullNavChosen: fullNavChosenIn(document.cookie, displayCookie(FULL_NAV_COOKIE)) };
    if (deviceMayOpen(device, pathname, account)) return;
    const target = deviceLandingFor(device, pathname, { terminalAccount });
    // A full load: the mobile part has its own frame, nothing of AppShell stays.
    window.location.replace(canOpen(target) ? target : MOBILE_ROOT);
    // canOpen is a new function every render; the account's rules are the props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, fullNavOnPhone, fullNavOnTablet, terminalOnPhone, terminalAccount]);
  return null;
}

// The device by its screen, after the first effect (`initial` until then —
// a server page passes the user agent's guess). For what a screen shows,
// not for guarding: DeviceGuard and the proxy do that.
export function useDevice(initial: Device = "desktop"): Device {
  const [device, setDevice] = useState<Device>(initial);
  useEffect(() => setDevice(screenDevice()), []);
  return device;
}

// Whether a link on the page takes this device where it says (linkOpensOn),
// so a phone or tablet isn't offered a page the guards turn back to /mobil.
// `userAgent` is the server's reading of the request. False until the first
// effect has read the screen — never a link that might mislead. The Öppna
// hela Nav cookie is read at render, not once: a terminal stays open for
// days, and Öppna hela Nav or Mobilvyn in another tab changes it.
export function useLinkOpens(userAgent: Device, account: Omit<DeviceAccount, "fullNavChosen">): (path: string) => boolean {
  const [screen, setScreen] = useState<Device | null>(null);
  useEffect(() => setScreen(screenDevice()), []);
  if (screen === null) return () => false;
  const fullNavChosen = fullNavChosenIn(document.cookie, displayCookie(FULL_NAV_COOKIE));
  return (path) => linkOpensOn({ userAgent, screen }, path, { ...account, fullNavChosen });
}

// The stamp terminal (decision 1: no närvaro on a phone), whatever user agent
// the phone sends: on a phone screen a message instead of the terminal, with
// the way to the mobile part's Stämpla (work only) — unless the account has
// Får stämpla närvaro på telefonen (`allowedOnPhone`). The server
// can't see the screen, so the terminal waits for the first effect.
export function PhoneTerminalBlock({ allowedOnPhone, children }: { allowedOnPhone: boolean; children: ReactNode }) {
  const [phone, setPhone] = useState<boolean | null>(null);
  useEffect(() => setPhone(onPhoneScreen()), []);
  if (phone === null) return null;
  if (!phone || allowedOnPhone) return <>{children}</>;
  return (
    <div style={{ padding: 24, maxWidth: 420, margin: "48px auto", textAlign: "center", lineHeight: 1.5 }}>
      <h1 style={{ fontSize: 20, margin: "0 0 12px" }}>Stämpelterminalen kan inte användas på en telefon</h1>
      <p style={{ margin: "0 0 20px" }}>
        Närvaro stämplas på terminalen i verkstaden. Arbeten stämplar du in och ut på under Stämpla i mobildelen.
      </p>
      <Link href={`${MOBILE_ROOT}/stampla`}>Till Stämpla</Link>
    </div>
  );
}
