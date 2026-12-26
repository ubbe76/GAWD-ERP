import { headers } from "next/headers";
import { AppShell } from "../../../components/AppShell";
import { InstrumentsPageClient } from "../../../components/quality/InstrumentsPageClient";
import { apiGet, getCurrentUser } from "../../../lib/api";
import { listRequest } from "../../../lib/listPageSize";
import type { PageSearchParams } from "../../../lib/listQuery";
import {
  instrumentListSource,
  type MeasuringInstrumentList,
  type MeasuringInstrumentSuggestions,
} from "../../../lib/measuringInstrument";
import { canOpen } from "../../../lib/pageAccess";
import type { EmployeeDirectoryEntry } from "../../../lib/types";

export default async function MeasuringInstrumentsPage(props: { searchParams: Promise<PageSearchParams> }) {
  const searchParams = await props.searchParams;
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);

  if (!user || !canOpen(user, "/kvalitet/matinstrument")) {
    return (
      <AppShell>
        <p>Du saknar behörighet till den här sidan.</p>
      </AppShell>
    );
  }

  const request = await listRequest("/kvalitet/matinstrument", "/api/v1/measuring-instruments", searchParams, ["status", "type", "employeeId"]);
  const source = instrumentListSource(request.source);
  const [instruments, suggestions, employees] = await Promise.all([
    apiGet<MeasuringInstrumentList>(source, cookieHeader),
    apiGet<MeasuringInstrumentSuggestions>("/api/v1/measuring-instruments/suggestions", cookieHeader),
    apiGet<EmployeeDirectoryEntry[]>("/api/v1/employees/directory", cookieHeader),
  ]);

  return (
    <AppShell>
      <InstrumentsPageClient
        instruments={instruments}
        source={source}
        pageSize={request.pageSize}
        types={suggestions.types}
        employees={employees}
        employeeId={typeof searchParams.employeeId === "string" && searchParams.employeeId ? searchParams.employeeId : null}
      />
    </AppShell>
  );
}
