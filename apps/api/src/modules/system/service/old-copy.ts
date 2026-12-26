// GAWD_KOPIA: this gawd shows an old security copy beside the real one
// (`gawd titta`, scripts/lib/titta.sh). The value is the copy's time,
// "2026-10-01 02.30", or "1" when it is not known; the api only asks whether
// there is one. Read here and nowhere else in the api. No imports: the session
// cookie's name depends on it.
export const OLD_COPY = Boolean(process.env.GAWD_KOPIA);

// 403 old-copy-read-only. Swedish, like the read-only account's: it reaches
// screens that show the raw message.
export class OldCopyReadOnlyError extends Error {
  constructor() {
    super("Det här är en gammal kopia. Här går det bara att titta.");
    this.name = "OldCopyReadOnlyError";
  }
}
