import { redirect } from "next/navigation";

// Kvalitet's module page until 2026-12-18, when the menu went down to seven
// icons and Kvalitet became a section of Tillverkning. Old bookmarks,
// favourites and saved tabs land on that module's page instead; the pages
// under /kvalitet kept their addresses. /tillverkning's page rule lets this module's
// users in (pageAccess.ts).
export default function QualityPage() {
  redirect("/tillverkning");
}
