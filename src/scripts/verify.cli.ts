import "dotenv/config";
import { pool } from "../db/pool.js";
import { verifyIntegrity } from "../recovery/verifyIntegrity.js";

/**
 * Usage: tsx verify.cli.ts <expectedRowCount> <expectedChecksum>
 * Queries the live database the same way backupAgent.ts does, then checks
 * the restored data against what the chosen backup's manifest recorded.
 */
async function main() {
  const [expectedRowCountArg, expectedChecksum] = process.argv.slice(2);
  if (!expectedRowCountArg || !expectedChecksum) {
    console.error("Usage: verify.cli.ts <expectedRowCount> <expectedChecksum>");
    process.exit(1);
  }

  const { rows } = await pool.query<{ checksum: string; row_count: number }>(
    `SELECT
       md5(coalesce(string_agg(mrn || full_name || date_of_birth || last_visit || provider, ',' ORDER BY id), '')) AS checksum,
       count(*)::int AS row_count
     FROM patients`,
  );

  const result = verifyIntegrity(Number(expectedRowCountArg), rows[0].row_count, expectedChecksum, rows[0].checksum);

  console.log(`PASSED=${result.passed}`);
  console.log(`ACTUAL_ROW_COUNT=${result.actualRowCount}`);
  console.log(`ACTUAL_CHECKSUM=${result.actualChecksum}`);

  await pool.end();
  process.exit(result.passed ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
