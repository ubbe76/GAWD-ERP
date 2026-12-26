import { NextResponse } from "next/server";
import { displayCookie } from "../../../lib/displayCookie";
import { FULL_NAV_COOKIE, MOBILE_ROOT } from "../../../lib/mobile";
import { OLD_COPY } from "../../../lib/oldCopy";

// Mobilvyn (the user menu on a phone or tablet): forgets Öppna hela Nav and
// opens the mobile part. A relative Location, as in /mobil/hela: the
// request's own URL is the server's behind the proxy.
export function GET() {
  const res = new NextResponse(null, { status: 307, headers: { Location: MOBILE_ROOT } });
  res.cookies.delete(displayCookie(FULL_NAV_COOKIE, OLD_COPY));
  return res;
}
