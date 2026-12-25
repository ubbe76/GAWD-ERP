import { describe, expect, it } from "vitest";
import { backupFilename } from "../src/modules/system/service/backup.js";

// pg_dump isn't available in the vitest environment, so the streaming dump is
// verified end-to-end against the running api container instead. Here we only
// pin the pure, deterministic filename builder. The suite runs in UTC, so a
// name in the process's zone would show.
describe("backupFilename", () => {
  it("builds a timestamped .sql.gz name in Swedish time, dropping seconds", () => {
    expect(backupFilename(new Date("2026-07-24T09:05:12.345Z"))).toBe("erp-2026-07-24_1105.sql.gz");
    expect(backupFilename(new Date("2026-12-24T12:05:00Z"))).toBe("erp-2026-12-24_1305.sql.gz");
  });

  it("zero-pads month/day/hour/minute, and midnight is 00", () => {
    expect(backupFilename(new Date("2026-01-02T02:03:00Z"))).toBe("erp-2026-01-02_0303.sql.gz");
    expect(backupFilename(new Date("2026-01-01T23:03:00Z"))).toBe("erp-2026-01-02_0003.sql.gz");
  });

  // The day too: near midnight UTC has another one.
  it("has the Swedish day", () => {
    expect(backupFilename(new Date("2026-07-24T22:30:00Z"))).toBe("erp-2026-07-25_0030.sql.gz");
  });

  it("says whose copy it is, in the form the scripts read", () => {
    const name = backupFilename(new Date("2026-07-24T09:05:00Z"), "foretag_b2");
    expect(name).toBe("foretag_b2-2026-07-24_1105.sql.gz");
    expect(name).toMatch(/^[A-Za-z0-9_-]+-\d{4}-\d{2}-\d{2}_\d{4}\.sql\.gz$/);
  });
});
