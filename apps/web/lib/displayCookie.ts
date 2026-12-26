import { onOldCopyPage } from "./windowTitle";

// The name of a cookie that remembers how something is shown (a list as a
// table, Lås listan, Öppna hela gawd). It has a name of its own in an old copy
// (`gawd titta`): cookies do not know of ports, so a click in the copy would
// otherwise change gawd in the same browser. The server passes OLD_COPY.
export function displayCookie(name: string, oldCopy: boolean = onOldCopyPage()): string {
  return oldCopy ? `${name}-kopia` : name;
}
