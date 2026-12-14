import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser, apiGet } from "../../../lib/api";
import { canOpen } from "../../../lib/pageAccess";
import { suggestsRest } from "../../../lib/restSuggestion";
import { terminalPrintWorkOrderOf } from "../../../lib/terminalPrint";
import { StampTerminal } from "../../../components/timereport/StampTerminal";
import { ConfirmDialogHost } from "../../../components/ui/ConfirmDialogHost";
import { PermissionsProvider } from "../../../components/PermissionsProvider";
import { ReadOnlyBanner } from "../../../components/ReadOnlyBanner";
import { PhoneTerminalBlock } from "../../../components/PhoneGuard";
import { deviceOfUserAgent } from "../../../lib/mobile";
import type {
  AttendanceSession,
  EmployeeDirectoryEntry,
  StampSession,
  TerminalStation,
} from "../../../lib/types";

// Fullscreen stamp terminal (stämpelterminal) for a shared shop-floor device —
// deliberately rendered without AppShell/sidebar. The device runs under a
// normal logged-in session; personnel identify per action by employee number.
export default async function StampTerminalPage() {
  const requestHeaders = await headers();
  const cookieHeader = requestHeaders.get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);
  if (!user) redirect("/login");
  // proxy.ts already guards the page; this keeps a direct render honest too.
  if (!canOpen(user, "/tillverkning/terminal")) redirect("/ingen-behorighet");

  const [employees, openSessions, openAttendance, stations, settings] = await Promise.all([
    apiGet<EmployeeDirectoryEntry[]>("/api/v1/employees/directory", cookieHeader),
    apiGet<StampSession[]>("/api/v1/stamp-sessions?open=true", cookieHeader),
    apiGet<AttendanceSession[]>("/api/v1/attendance-sessions?open=true", cookieHeader),
    apiGet<TerminalStation[]>("/api/v1/terminal/stations", cookieHeader),
    apiGet<{
      allowMultipleStamps: boolean;
      timeKindSplit?: boolean;
      restSuggestStamp?: boolean;
      terminalPinRequired?: boolean;
      terminalPrintWorkOrder?: string;
    }>("/api/v1/settings/terminal", cookieHeader),
  ]);

  // The terminal has no AppShell, so it mounts the app's confirmation dialog
  // itself — otherwise confirmDialog ("Rapportera ändå?" on a material
  // shortage) falls back to window.confirm, which Safari on iPhone can stop
  // showing and then silently answers Avbryt.
  // No AppShell here either, so the permissions provider (useCanOpen for the
  // Körplan link) is mounted by the page itself. The Körplan and Dagplan links
  // also ask the device (`device`): on a phone or tablet without Öppna hela
  // Nav they would land on /mobil, so they aren't shown.
  return (
    <PermissionsProvider role={user.role} permissions={user.permissions}>
      <ReadOnlyBanner readOnly={user.readOnly} flush />
      {/* Mobildelen: not on a phone (no närvaro there) without the account's Får öppna stämpelterminalen på telefonen, whatever user agent it sends (lib/mobile.ts). */}
      <PhoneTerminalBlock allowedOnPhone={user.terminalOnPhone === true}>
        <StampTerminal
          employees={employees.filter((e) => e.active)}
          initialOpenSessions={openSessions}
          initialOpenAttendance={openAttendance}
          stations={stations}
          allowMultipleStamps={settings.allowMultipleStamps}
          timeKindSplit={settings.timeKindSplit === true}
          restSuggestStamp={suggestsRest(settings, "stamp")}
          pinRequired={settings.terminalPinRequired === true}
          printWorkOrder={terminalPrintWorkOrderOf(settings.terminalPrintWorkOrder)}
          device={{
            userAgent: deviceOfUserAgent(requestHeaders.get("user-agent")),
            account: {
              fullNavOnPhone: user.fullNavOnPhone === true,
              fullNavOnTablet: user.fullNavOnTablet === true,
              terminalOnPhone: user.terminalOnPhone === true,
            },
          }}
        />
      </PhoneTerminalBlock>
      <ConfirmDialogHost />
    </PermissionsProvider>
  );
}
