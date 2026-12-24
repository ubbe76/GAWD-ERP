// Mail attachments with the same filename collide in most mail clients —
// later duplicates get " (2)", " (3)" … before the extension. Two articles'
// drawings may share a name, and so may a lego operation's own file and an
// article's (the files themselves are listed once each, by file id).
export function dedupeAttachmentFilenames<T extends { filename: string }>(attachments: T[]): T[] {
  const seen = new Map<string, number>();
  return attachments.map((attachment) => {
    const count = seen.get(attachment.filename) ?? 0;
    seen.set(attachment.filename, count + 1);
    if (count === 0) return attachment;
    const dot = attachment.filename.lastIndexOf(".");
    const renamed =
      dot > 0
        ? `${attachment.filename.slice(0, dot)} (${count + 1})${attachment.filename.slice(dot)}`
        : `${attachment.filename} (${count + 1})`;
    return { ...attachment, filename: renamed };
  });
}
