import { headers } from "next/headers";
import { AppShell } from "../../../components/AppShell";
import { BackupSection } from "../../../components/system/BackupSection";
import { OffsiteBackupSection } from "../../../components/system/OffsiteBackupSection";
import { StorageSection } from "../../../components/system/StorageSection";
import { apiGet, getCurrentUser } from "../../../lib/api";
import { OLD_COPY } from "../../../lib/oldCopy";
import type { OffsiteBackupStatus, StorageUsage } from "../../../lib/types";
import shellStyles from "../../../components/AppShell.module.css";
import { HelpLink } from "../../../components/ui/HelpLink";

export default async function BackupPage() {
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);

  // Admin-only, matching the rest of System.
  if (!user || user.role !== "admin") {
    return (
      <AppShell>
        <p>Endast administratörer har åtkomst till den här sidan.</p>
      </AppShell>
    );
  }

  const [offsite, usage] = await Promise.all([
    apiGet<OffsiteBackupStatus>("/api/v1/backup/offsite", cookieHeader),
    apiGet<StorageUsage>("/api/v1/storage", cookieHeader),
  ]);

  return (
    <AppShell>
      <div className={shellStyles.topbar}>
        <div>
          <div className={shellStyles.title}>Säkerhetskopiering</div>
          <div className={shellStyles.meta}>
            {OLD_COPY ? "Lagringsutrymme" : "Kopian utanför servern, lagringsutrymme och en komplett kopia av databasen"}
          </div>
        </div>
        <HelpLink chapter="system" anchor="sakerhetskopiering" label="Hjälp om säkerhetskopiering" />
      </div>

      {/* Not in an old copy: what it knows is from then, and would say of
          today's backups that they have stopped. */}
      {!OLD_COPY && <OffsiteBackupSection status={offsite} />}
      <StorageSection usage={usage} />
      {/* The api refuses it in an old copy: its file would have today's date. */}
      {!OLD_COPY && <BackupSection />}
    </AppShell>
  );
}
