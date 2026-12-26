import { StatusPill } from "../ui/StatusPill";
import {
  INSTRUMENT_PILL,
  MEASURING_INSTRUMENT_STATUS_LABELS,
  needsAttention,
  type MeasuringInstrumentStatus,
} from "../../lib/measuringInstrument";

// In a list only what needs a calibration is a filled pill; the rest is a
// dot and plain text.
export function InstrumentStatusPill({ status }: { status: MeasuringInstrumentStatus }) {
  return <StatusPill status={INSTRUMENT_PILL[status]} label={MEASURING_INSTRUMENT_STATUS_LABELS[status]} compact quiet={!needsAttention(status)} />;
}
