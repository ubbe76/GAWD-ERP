"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "../../lib/api";
import type { DocumentFile } from "../../lib/documentFiles";

export type DocumentFilesState =
  | { status: "loading"; files: null }
  | { status: "ready"; files: DocumentFile[] }
  | { status: "error"; files: null };

// The files that can follow a document (GET …/document-files), read when the
// component appears and again when the address or `version` changes. No
// address = a document that carries none.
export function useDocumentFiles(href: string | undefined, version = ""): DocumentFilesState {
  const [state, setState] = useState<DocumentFilesState>(
    href ? { status: "loading", files: null } : { status: "ready", files: [] }
  );
  useEffect(() => {
    if (!href) return;
    let cancelled = false;
    apiFetch<DocumentFile[]>(href)
      .then((files) => {
        if (!cancelled) setState({ status: "ready", files });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error", files: null });
      });
    return () => {
      cancelled = true;
    };
  }, [href, version]);
  return state;
}
