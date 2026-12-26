import { NextResponse } from "next/server";
import { displayCookie } from "../../../lib/displayCookie";
import { FULL_NAV_COOKIE } from "../../../lib/mobile";
import { OLD_COPY } from "../../../lib/oldCopy";

// Öppna hela Nav (mobile part): remembers the choice for this browser
// session and opens Nav's start. The proxy lets a phone or tablet through
// only when the account also has the device's Får öppna hela Nav — without
// it the device lands on /mobil again, so the cookie alone opens nothing.
// A relative Location: behind the proxy (Nginx Proxy Manager, Caddy) the
// request's own URL is the server's, http(s)://localhost:3000 — an absolute
// redirect built from it sent the phone there (the user, 2026-12-06).
export function GET() {
  const res = new NextResponse(null, { status: 307, headers: { Location: "/" } });
  // A session cookie (no maxAge): a new start opens the mobile part again.
  // Not httpOnly — AppShell's DeviceGuard reads it (lib/mobile.ts).
  res.cookies.set(displayCookie(FULL_NAV_COOKIE, OLD_COPY), "1", { path: "/", sameSite: "lax" });
  return res;
}
