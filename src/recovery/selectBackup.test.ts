import { describe, it, expect } from "vitest";
import { selectRestoreCandidate, calculateRpoSeconds } from "./selectBackup.js";
import type { BackupManifest } from "../types.js";

const manifest = (takenAt: string, rowCount = 100): BackupManifest => ({
  fileName: `${takenAt}.sql`,
  takenAt,
  rowCount,
  checksum: "abc123",
});

describe("selectRestoreCandidate", () => {
  it("picks the most recent backup strictly before the incident", () => {
    const backups = [manifest("2026-01-01T00:00:00.000Z"), manifest("2026-01-02T00:00:00.000Z"), manifest("2026-01-03T00:00:00.000Z")];
    const chosen = selectRestoreCandidate(backups, new Date("2026-01-02T12:00:00.000Z"));
    expect(chosen?.takenAt).toBe("2026-01-02T00:00:00.000Z");
  });

  it("never picks a backup taken after the incident, even if it's closer", () => {
    const backups = [manifest("2026-01-01T00:00:00.000Z"), manifest("2026-01-05T00:00:00.000Z")];
    const chosen = selectRestoreCandidate(backups, new Date("2026-01-02T00:00:00.000Z"));
    expect(chosen?.takenAt).toBe("2026-01-01T00:00:00.000Z");
  });

  it("returns null when every backup is after the incident", () => {
    const backups = [manifest("2026-01-05T00:00:00.000Z")];
    expect(selectRestoreCandidate(backups, new Date("2026-01-01T00:00:00.000Z"))).toBeNull();
  });

  it("returns null when there are no backups at all", () => {
    expect(selectRestoreCandidate([], new Date())).toBeNull();
  });
});

describe("calculateRpoSeconds", () => {
  it("returns the gap between the incident and the backup, in seconds", () => {
    const incidentAt = new Date("2026-01-01T00:05:00.000Z");
    const backupTakenAt = new Date("2026-01-01T00:00:00.000Z");
    expect(calculateRpoSeconds(incidentAt, backupTakenAt)).toBe(300);
  });

  it("never returns a negative number", () => {
    const incidentAt = new Date("2026-01-01T00:00:00.000Z");
    const backupTakenAt = new Date("2026-01-01T00:05:00.000Z");
    expect(calculateRpoSeconds(incidentAt, backupTakenAt)).toBe(0);
  });
});
