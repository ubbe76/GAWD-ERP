import { z } from "zod";

// Säkerhetskopian utanför servern (System → Säkerhetskopiering, GET
// /backup/offsite). The server's own script makes the copies and reports how
// it went; everything here is worked out from the latest report when it is read.

// PUT /backup/offsite/elsewhere: how the copy is made when gawd's own script
// does not make it. The same call confirms it again.
export const offsiteElsewhereSchema = z.object({ note: z.string().trim().min(1).max(200) }).strict();
export type OffsiteElsewhereInput = z.infer<typeof offsiteElsewhereSchema>;

export interface OffsiteFinding {
  // Stable for the same matter, so a list can key on it.
  key: string;
  severity: "red" | "yellow";
  title: string;
  // What it means and what to do, in whole sentences.
  text: string;
  // The Stockholm day it is counted from (YYYY-MM-DD), when there is one.
  date: string | null;
}

// Every …At is an ISO instant.
export interface OffsiteBackupStatus {
  mode: "script" | "elsewhere" | "none";
  receivedAt: string | null;
  // null also when the script could not read its own settings.
  keep: { days: number; months: number } | null;
  targets: { name: string; lastCopyAt: string | null; lastAttemptAt: string; error: string | null }[];
  test: { at: string; ok: boolean; text: string } | null;
  // The closed fiscal years, oldest first; empty but in "script". archivedAt is
  // the latest archive made after the closing. missingOn names every target
  // without one, also the night before gawd has had time to make it.
  years: { label: string; closedAt: string; archivedAt: string | null; missingOn: string[] }[];
  elsewhere: { note: string; checkedAt: string; checkedBy: string } | null;
  // Red before yellow.
  findings: OffsiteFinding[];
}
