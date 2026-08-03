import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { selectRestoreCandidate, calculateRpoSeconds } from "../recovery/selectBackup.js";
import type { BackupManifest } from "../types.js";

/**
 * CLI wrapper around selectRestoreCandidate so the recovery shell script
 * uses the exact same (unit-tested) selection logic as everything else,
 * instead of a second implementation living in bash.
 *
 * Usage: tsx selectBackup.cli.ts <incidentAtIso> <backupDir>
 * Prints shell-sourceable `KEY=value` lines on success.
 */
async function main() {
  const [incidentAtArg, backupDirArg] = process.argv.slice(2);
  if (!incidentAtArg || !backupDirArg) {
    console.error("Usage: selectBackup.cli.ts <incidentAtIso> <backupDir>");
    process.exit(1);
  }

  const incidentAt = new Date(incidentAtArg);
  const files = await readdir(backupDirArg);
  const manifestFiles = files.filter((f) => f.endsWith(".manifest.json"));

  const manifests: BackupManifest[] = await Promise.all(
    manifestFiles.map(async (f) => JSON.parse(await readFile(path.join(backupDirArg, f), "utf-8"))),
  );

  const chosen = selectRestoreCandidate(manifests, incidentAt);
  if (!chosen) {
    console.error(`No backup found before incident time ${incidentAtArg}`);
    process.exit(1);
  }

  const rpoSeconds = calculateRpoSeconds(incidentAt, new Date(chosen.takenAt));

  console.log(`BACKUP_FILE=${chosen.fileName}`);
  console.log(`BACKUP_TAKEN_AT=${chosen.takenAt}`);
  console.log(`BACKUP_ROW_COUNT=${chosen.rowCount}`);
  console.log(`BACKUP_CHECKSUM=${chosen.checksum}`);
  console.log(`RPO_SECONDS=${rpoSeconds.toFixed(3)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
