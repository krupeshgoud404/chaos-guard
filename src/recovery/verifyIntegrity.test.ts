import { describe, it, expect } from "vitest";
import { verifyIntegrity } from "./verifyIntegrity.js";

describe("verifyIntegrity", () => {
  it("passes when row count and checksum both match", () => {
    const result = verifyIntegrity(2000, 2000, "abc123", "abc123");
    expect(result.passed).toBe(true);
  });

  it("fails when row counts match but the checksum doesn't", () => {
    // Catches the case where the restore has the right number of rows
    // but wrong content, e.g. a truncated or wrong-version backup.
    const result = verifyIntegrity(2000, 2000, "abc123", "def456");
    expect(result.passed).toBe(false);
  });

  it("fails when the checksum matches but row counts don't", () => {
    const result = verifyIntegrity(2000, 1999, "abc123", "abc123");
    expect(result.passed).toBe(false);
  });

  it("reports the expected and actual values for debugging", () => {
    const result = verifyIntegrity(2000, 1999, "abc123", "def456");
    expect(result).toEqual({
      passed: false,
      expectedRowCount: 2000,
      actualRowCount: 1999,
      expectedChecksum: "abc123",
      actualChecksum: "def456",
    });
  });
});
