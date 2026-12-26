// Whether the page in the browser is an old copy's (`gawd titta`):
// app/layout.tsx has said so on <html>. Always false on the server, which says
// it itself (OLD_COPY in lib/oldCopy.ts).
export function onOldCopyPage(): boolean {
  return typeof document !== "undefined" && document.documentElement.hasAttribute("data-old-copy");
}

// The window's name. An old copy's begins with KOPIA: it is what tells two
// windows apart in the browser's tabs and in the computer's list of windows.
// The server passes OLD_COPY.
export function windowTitle(name: string, oldCopy: boolean = onOldCopyPage()): string {
  return oldCopy ? `KOPIA · ${name}` : name;
}
