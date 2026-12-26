import { cookies } from "next/headers";
import { displayCookie } from "./displayCookie";
import { LIST_PIN_COOKIE, LIST_VIEW_COOKIE, hasListQuery, isListPinned, listViewOf, type ListView } from "./listView";
import { OLD_COPY } from "./oldCopy";

// Server side of lib/listView.ts: the view a list page draws now.
export async function listPageView(
  path: string,
  searchParams: Record<string, string | string[] | undefined>
): Promise<ListView> {
  if (hasListQuery(searchParams)) return "table";
  return listViewOf((await cookies()).get(displayCookie(LIST_VIEW_COOKIE, OLD_COPY))?.value, path);
}

// Whether the list is pinned beside its card (Lås listan).
export async function listPinned(path: string): Promise<boolean> {
  return isListPinned((await cookies()).get(displayCookie(LIST_PIN_COOKIE, OLD_COPY))?.value, path);
}
