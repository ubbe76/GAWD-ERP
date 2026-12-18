import { redirect } from "next/navigation";

// Personal & lön's module page until 2026-12-18, when the menu went down to
// seven icons and Personal & lön became part of Ekonomi & lön. Old bookmarks,
// favourites and saved tabs land on that module's page instead; the pages
// under /personal kept their addresses. /ekonomi's page rule lets this module's
// users in (pageAccess.ts).
export default function PersonalPage() {
  redirect("/ekonomi");
}
