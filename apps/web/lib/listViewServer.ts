import { cookies } from "next/headers";
import { LIST_PIN_COOKIE, LIST_VIEW_COOKIE, hasListQuery, isListPinned, listViewOf, type ListView } from "./listView";

// Server side of lib/listView.ts: the view a list page draws now.
export async function listPageView(
  path: string,
  searchParams: Record<string, string | string[] | undefined>
): Promise<ListView> {
  if (hasListQuery(searchParams)) return "table";
  return listViewOf((await cookies()).get(LIST_VIEW_COOKIE)?.value, path);
}

// Whether the list is pinned beside its card (Lås listan).
export async function listPinned(path: string): Promise<boolean> {
  return isListPinned((await cookies()).get(LIST_PIN_COOKIE)?.value, path);
}
