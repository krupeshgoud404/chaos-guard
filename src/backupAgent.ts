import "dotenv/config";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pool } from "./db/pool.js";
import type { BackupManifest } from "./types.js";

const execFileAsync = promisify(execFile);

const BACKUP_DIR = process.env.BACKUP_DIR ?? "./backups";
const INTERVAL_SECONDS = Number(process.env.BACKUP_INTERVAL_SECONDS) || 30;
const CONTAINER_NAME = "chaosguard-postgres";

/**
 * Shells out to `docker exec ... pg_dump` rather than requiring a Postgres
 * client install on the host: the container already has pg_dump, and this
 * is the same "exec into the box that has the tool" pattern used for a lot
 * of real ops scripts.
 */
async function dumpDatabase(filePath: string): Promise<void> {
  const { stdout } = await execFileAsync("docker", [
    "exec",
    CONTAINER_NAME,
    "pg_dump",
    "-U",
    "chaosguard",
    "--no-owner",
    "--no-privileges",
    "chaosguard",
  ]);
  await writeFile(filePath, stdout, "utf-8");
}

/**
 * Checksum is computed inside Postgres, not by hashing the dump file.
 * pg_dump output embeds a generation timestamp, so two dumps of identical
 * data won't have identical file bytes. Hashing the actual row content
 * (ordered, so it's deterministic) is what makes the checksum meaningful
 * for verifying a restore later.
 */
async function computeChecksum(): Promise<{ rowCount: number; checksum: string }> {
  const { rows } = await pool.query<{ checksum: string; row_count: number }>(
    `SELECT
       md5(coalesce(string_agg(mrn || full_name || date_of_birth || last_visit || provider, ',' ORDER BY id), '')) AS checksum,
       count(*)::int AS row_count
     FROM patients`,
  );
  return { checksum: rows[0].checksum, rowCount: rows[0].row_count };
}

export async function runBackupOnce(): Promise<BackupManifest> {
  await mkdir(BACKUP_DIR, { recursive: true });

  const takenAt = new Date().toISOString();
  const fileName = `${takenAt.replace(/[:.]/g, "-")}.sql`;
  const filePath = path.join(BACKUP_DIR, fileName);

  await dumpDatabase(filePath);
  const { rowCount, checksum } = await computeChecksum();

  const manifest: BackupManifest = { fileName, takenAt, rowCount, checksum };
  await writeFile(path.join(BACKUP_DIR, `${fileName}.manifest.json`), JSON.stringify(manifest, null, 2));

  console.log(`[backup] ${takenAt}: ${rowCount} rows, checksum ${checksum.slice(0, 12)}... -> ${fileName}`);
  return manifest;
}

async function main() {
  console.log(`Backup agent running. Interval: ${INTERVAL_SECONDS}s. Target: ${BACKUP_DIR}`);
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      await runBackupOnce();
    } catch (err) {
      console.error("[backup] failed:", err);
    }
    await new Promise((resolve) => setTimeout(resolve, INTERVAL_SECONDS * 1000));
  }
}

main();
