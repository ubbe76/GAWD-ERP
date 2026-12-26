import { eq, inArray } from "drizzle-orm";
import { measuringInstruments, numberSeries, type Tx } from "@navet/db";
import { formatSeriesNumber, NumberSeriesNotConfiguredError, SeriesExhaustedError } from "../../system/service/number-series.js";

// MI-serien. Instruments are often marked with a number of their own, and
// those numbers are never reserved in the series — so a number is issued as
// the first FREE one at or after the series' next number, and the counter
// jumps past it (as the article series does). Unlike the article series it
// runs in the instrument's own transaction: the FOR UPDATE on the series row
// queues two creates, and a create that fails gives its number back.
//
// What the lock cannot see is another transaction that has inserted the same
// number by hand and not committed: the unique index answers that one, and
// the caller tries again (createInstrument in measuring-instrument.service.ts).

export const INSTRUMENT_SERIES_KEY = "measuring_instrument";
const SCAN_BATCH = 200;
const SCAN_ROUNDS = 50;

export async function issueInstrumentNumber(tx: Tx): Promise<string> {
  const [series] = await tx.select().from(numberSeries).where(eq(numberSeries.key, INSTRUMENT_SERIES_KEY)).for("update");
  if (!series) throw new NumberSeriesNotConfiguredError(INSTRUMENT_SERIES_KEY);
  for (let round = 0; round < SCAN_ROUNDS; round++) {
    const start = series.nextNumber + round * SCAN_BATCH;
    const candidates = Array.from({ length: SCAN_BATCH }, (_, i) => formatSeriesNumber(series.prefix, start + i, series.digits));
    const rows = await tx.select({ number: measuringInstruments.number }).from(measuringInstruments).where(inArray(measuringInstruments.number, candidates));
    const taken = new Set(rows.map((r) => r.number));
    const index = candidates.findIndex((c) => !taken.has(c));
    if (index < 0) continue;
    await tx.update(numberSeries).set({ nextNumber: start + index + 1 }).where(eq(numberSeries.key, INSTRUMENT_SERIES_KEY));
    return candidates[index]!;
  }
  throw new SeriesExhaustedError(INSTRUMENT_SERIES_KEY);
}
