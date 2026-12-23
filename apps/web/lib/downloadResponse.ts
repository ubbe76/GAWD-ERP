// A file the API answers with, saved under the name it gave
// (Content-Disposition — not readable across origins in development, hence
// the fallback name with the extension taken from the answer's type).
export async function saveResponse(res: Response, fallbackStem: string): Promise<void> {
  const named = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1];
  const type = res.headers.get("Content-Type") ?? "";
  const extension = type.includes("zip") ? "zip" : type.includes("csv") ? "csv" : "xlsx";
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = named ?? `${fallbackStem}.${extension}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
