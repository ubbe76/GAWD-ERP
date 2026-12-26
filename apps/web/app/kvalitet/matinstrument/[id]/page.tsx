import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { InstrumentCard } from "../../../../components/quality/InstrumentCard";
import { ApiError, apiGet, getCurrentUser } from "../../../../lib/api";
import type { MeasuringInstrumentDetail, MeasuringInstrumentSuggestions } from "../../../../lib/measuringInstrument";
import { canOpen } from "../../../../lib/pageAccess";
import type { EmployeeDirectoryEntry } from "../../../../lib/types";

export default async function MeasuringInstrumentPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const cookieHeader = (await headers()).get("cookie") ?? undefined;
  const user = await getCurrentUser(cookieHeader);

  if (!user || !canOpen(user, "/kvalitet/matinstrument")) {
    return (
      <AppShell>
        <p>Du saknar behörighet till den här sidan.</p>
      </AppShell>
    );
  }

  // Only a missing instrument (or a malformed id) is "not found" — a server
  // or network error goes to the error page instead of pretending.
  const instrument = await apiGet<MeasuringInstrumentDetail>(`/api/v1/measuring-instruments/${params.id}`, cookieHeader).catch((err) => {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  });
  if (!instrument) notFound();

  const [suggestions, employees] = await Promise.all([
    apiGet<MeasuringInstrumentSuggestions>("/api/v1/measuring-instruments/suggestions", cookieHeader),
    apiGet<EmployeeDirectoryEntry[]>("/api/v1/employees/directory", cookieHeader),
  ]);

  return (
    <AppShell>
      <InstrumentCard key={instrument.id} instrument={instrument} suggestions={suggestions} employees={employees} />
    </AppShell>
  );
}
