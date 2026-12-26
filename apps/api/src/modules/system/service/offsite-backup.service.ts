import type { Db } from "@navet/db";
import type { OffsiteBackupStatus } from "@navet/shared";
import type { AuditWriter } from "../repository/audit.repository.js";
import { changeOffsiteState, readOffsiteFacts } from "../repository/offsite-backup.repository.js";
import { offsiteStatus } from "./offsite-backup.js";

// System → Säkerhetskopiering, Utanför servern. The copies themselves are the
// server's business (scripts/offsite-backup.sh); here a person can only say
// that they are made in another way.

export class OffsiteNotElsewhereError extends Error {
  constructor() {
    super("Det är inte angivet att säkerhetskopian sköts på annat sätt.");
    this.name = "OffsiteNotElsewhereError";
  }
}

export function createOffsiteBackupService(deps: { db: Db; audit: AuditWriter; now?: () => Date }) {
  const { db, audit } = deps;
  const now = deps.now ?? (() => new Date());
  const status = async (): Promise<OffsiteBackupStatus> => offsiteStatus(await readOffsiteFacts(db), now());
  const log = (action: string, detail: unknown, userId: string) =>
    audit.log({ entityType: "offsite_backup", entityId: null, action, detail, userId });

  return {
    status,

    // Den sköts på annat sätt…, Ändra… and Jag har kontrollerat den.
    async setElsewhere(note: string, user: { id: string; name: string }): Promise<OffsiteBackupStatus> {
      await changeOffsiteState(db, () => ({ mode: "elsewhere", note, checkedAt: now().toISOString(), checkedBy: user.name }));
      await log("handled_elsewhere", { note }, user.id);
      return status();
    },

    // Never the script's report: that would silence what it says until the
    // next night.
    async removeElsewhere(user: { id: string }): Promise<OffsiteBackupStatus> {
      let note = "";
      const removed = await changeOffsiteState(db, (current) => {
        if (current?.mode !== "elsewhere") return "keep";
        note = current.note;
        return null;
      });
      if (!removed) throw new OffsiteNotElsewhereError();
      await log("handled_elsewhere_removed", { note }, user.id);
      return status();
    },
  };
}

export type OffsiteBackupService = ReturnType<typeof createOffsiteBackupService>;
