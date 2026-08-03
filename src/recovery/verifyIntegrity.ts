export interface IntegrityCheck {
  passed: boolean;
  expectedRowCount: number;
  actualRowCount: number;
  expectedChecksum: string;
  actualChecksum: string;
}

/**
 * Confirms a restore actually worked: row counts and a checksum (see
 * backupAgent.ts for how the checksum is computed) both have to match what
 * was recorded in the backup manifest at snapshot time. Matching row counts
 * alone isn't enough. It's possible to restore the right number of rows
 * with wrong content, so the checksum is what actually catches that.
 */
export function verifyIntegrity(
  expectedRowCount: number,
  actualRowCount: number,
  expectedChecksum: string,
  actualChecksum: string,
): IntegrityCheck {
  return {
    passed: expectedRowCount === actualRowCount && expectedChecksum === actualChecksum,
    expectedRowCount,
    actualRowCount,
    expectedChecksum,
    actualChecksum,
  };
}
