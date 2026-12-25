// Secure on the session cookie: the browser then only sends it over https —
// and drops it without a word when it is set over plain http, so the login
// seems to fail with no error.
//
// COOKIE_SECURE decides when it is filled in: "true" gives Secure, anything
// else does not (the installers write "false" for the local network). Empty
// or unset it follows the page the person signed in from. A browser always
// sends Origin with a POST/PATCH, so an https address gets a Secure cookie
// and http://<server>:3000 on the LAN still works, also when the same
// installation is opened both ways. Without a usable Origin (a script)
// WEB_ORIGIN, the address users open, decides.
//
// docker-compose.yml passes an unset variable on as "", so an empty value
// must mean the same as none: until 0.8.57 it was read as "not true" and
// gave a cookie without Secure on https too (found 2026-12-25).
export function sessionCookieSecure(
  origin: string | undefined,
  env: Record<string, string | undefined> = process.env
): boolean {
  const override = env.COOKIE_SECURE?.trim().toLowerCase();
  if (override) return override === "true";
  const page = schemeOf(origin) ?? schemeOf(env.WEB_ORIGIN?.split(",")[0]);
  return page === "https:";
}

// "null" (an opaque origin) and anything that is not an address: undefined.
function schemeOf(address: string | undefined): string | undefined {
  try {
    return address ? new URL(address.trim()).protocol : undefined;
  } catch {
    return undefined;
  }
}
