// GAWD_KOPIA: this gawd shows an old security copy beside the real one (`gawd
// titta`, scripts/lib/titta.sh). The value is the copy's time, "2026-10-01
// 02.30", or "1" when it is not known. The only place the web reads it, and
// only on the server: in the browser it is always empty, so no client
// component may import this file (web-old-copy.test.ts). There <html
// data-old-copy> says the same.
const value = process.env.GAWD_KOPIA ?? "";

export const OLD_COPY = value !== "";

// The copy's only account: VIEWER in
// apps/api/src/modules/system/service/database-copy.ts.
export const OLD_COPY_LOGIN = "kopia@gawd.se";

// Must match SESSION_COOKIE in apps/api/src/modules/auth/middleware/auth.middleware.ts
export const SESSION_COOKIE = OLD_COPY ? "gawd_kopia" : "session";

const [, day, clock] = /^(\d{4}-\d{2}-\d{2}) (\d{2}\.\d{2})$/.exec(value) ?? [];

export const OLD_COPY_NOTE = ["Gammal kopia", ...(day ? [`${day} kl. ${clock}`] : []), "bara att titta i"].join(" · ");
