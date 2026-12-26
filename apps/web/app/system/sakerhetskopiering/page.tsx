import { headers } from "next/headers";
import { AppShell } from "../../../components/AppShell";
import { BackupSection } from "../../../components/system/BackupSection";
import { OffsiteBackupSection } from "../../../components/system/OffsiteBackupSection";
import { StorageSection } from "../../../components/system/StorageSection";
import { apiGet, getCurrentUser } from "../../../lib/api";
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
          <div className={shellStyles.meta}>Kopian utanför servern, lagringsutrymme och en komplett kopia av databasen</div>
        </div>
        <HelpLink chapter="system" anchor="sakerhetskopiering" label="Hjälp om säkerhetskopiering" />
      </div>

      <OffsiteBackupSection status={offsite} />
      <StorageSection usage={usage} />
      <BackupSection />
    </AppShell>
  );
}
