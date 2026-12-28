// A file the API answers with, saved under the name it gave
// (Content-Disposition — not readable across origins in development, hence
// the fallback name with the extension taken from the answer's type).
// Answers the name it was saved under.
export async function saveResponse(res: Response, fallbackStem: string): Promise<string> {
  const named = dispositionFileName(res.headers.get("Content-Disposition") ?? "");
  const type = res.headers.get("Content-Type") ?? "";
  const extension = type.includes("zip") ? "zip" : type.includes("csv") ? "csv" : type.includes("rfc822") ? "eml" : "xlsx";
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  const name = named ?? `${fallbackStem}.${extension}`;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return name;
}

// filename* carries the name as it is (å, ä and ö); filename is its ASCII
// fallback.
export function dispositionFileName(header: string): string | null {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded.trim());
    } catch {
      // Not readable: the fallback below.
    }
  }
  return /filename="([^"]+)"/.exec(header)?.[1] ?? null;
}
