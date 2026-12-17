import { redirect } from "next/navigation";

// The article register's summary beside the list (Programramen steg 3) gave
// way on 2026-12-17 to the whole card at once (the user: "öppnas som
// artikelkort direkt"). The address stays for saved tabs, favourites and
// bookmarks, and sends on to the card.
export default async function ArticleSummaryRedirect(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  redirect(`/artiklar/${id}`);
}
