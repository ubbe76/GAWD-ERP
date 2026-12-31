export function withoutQuery(entry: unknown): unknown {
  return typeof entry === "string" && entry.startsWith("Failed to proxy ") ? entry.replace(/\?.*$/s, "") : entry;
}
