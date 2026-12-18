import { redirect } from "next/navigation";

// Lager's module page until 2026-12-18, when the menu went down to seven
// icons and Lager became part of Artiklar & lager. Old bookmarks,
// favourites and saved tabs land on that module's page instead; the pages
// under /lager kept their addresses. /artiklar's page rule lets this module's
// users in (pageAccess.ts).
export default function StockPage() {
  redirect("/artiklar");
}
