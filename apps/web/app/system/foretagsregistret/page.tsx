import { headers } from "next/headers";
import { AppShell } from "../../../components/AppShell";
import { CompanyRegisterSettingsForm } from "../../../components/system/CompanyRegisterSettingsForm";
import { HelpLink } from "../../../components/ui/HelpLink";
import shellStyles from "../../../components/AppShell.module.css";
import { apiGet } from "../../../lib/api";

export default async function CompanyRegisterPage() {
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const settings = await apiGet<{ apiKeySet: boolean }>("/api/v1/company-register-settings", cookieHeader).catch(() => null);
  if (settings === null) {
    return (
      <AppShell>
        <p>Endast administratörer har åtkomst till den här sidan.</p>
      </AppShell>
    );
  }
  return (
    <AppShell>
      <div className={shellStyles.topbar}>
        <div>
          <div className={shellStyles.title}>Företagsregistret</div>
          <div className={shellStyles.meta}>Sökning hos SCB på namn och organisationsnummer</div>
        </div>
        <HelpLink chapter="system" anchor="foretagsregistret" label="Hjälp om företagsregistret" />
      </div>
      <CompanyRegisterSettingsForm initial={settings} />
    </AppShell>
  );
}
