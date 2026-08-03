import type { BackupManifest } from "../types.js";

/**
 * Picks the backup to restore from: the most recent one taken strictly
 * before the incident. Anything taken after the incident could already be
 * corrupted (in a real ransomware scenario, backups running after the
 * infection can encrypt right alongside production data), so this
 * deliberately never considers those.
 */
export function selectRestoreCandidate(
  backups: BackupManifest[],
  incidentAt: Date,
): BackupManifest | null {
  const eligible = backups.filter((b) => new Date(b.takenAt).getTime() < incidentAt.getTime());
  if (eligible.length === 0) return null;

  return eligible.reduce((latest, current) =>
    new Date(current.takenAt).getTime() > new Date(latest.takenAt).getTime() ? current : latest,
  );
}

/** RPO: how much time (and therefore how much data) was lost, in seconds. */
export function calculateRpoSeconds(incidentAt: Date, backupTakenAt: Date): number {
  return Math.max(0, (incidentAt.getTime() - backupTakenAt.getTime()) / 1000);
}
