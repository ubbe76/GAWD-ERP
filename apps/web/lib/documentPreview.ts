// The preview's PDF: files=none, since the mail attaches the articles' files
// one by one while a printout has them last in the PDF. (A lego row's
// drawings follow every printout, this one too.) showPrices null = the order
// has no configured rows.
export function previewHref(href: string, showPrices: boolean | null): string {
  const query = [...(showPrices === null ? [] : [`showConfigurationPrices=${showPrices}`]), "files=none"].join("&");
  return `${href}${href.includes("?") ? "&" : "?"}${query}`;
}
