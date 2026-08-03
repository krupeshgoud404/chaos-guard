# ChaosGuard

Automated disaster recovery for a Postgres-backed API. It takes scheduled backups, survives a simulated ransomware-style incident, and recovers itself, while measuring real RTO (recovery time) and RPO (data loss window) instead of just claiming them.

This is modeled directly on a real scenario: recovering a healthcare environment after a ransomware incident, restoring from backups, and cutting recovery time. The app here is a small patient-records API (all data is synthetic) because that's the actual shape of the problem, a stateful service that absolutely cannot stay down or lose data silently.

## The problem

"We have backups" is not the same as "we know our RTO and RPO." A backup you've never actually restored from is a guess, not a plan. This project exists to answer three questions with real numbers instead of assumptions:

1. If the database got wiped right now, how long until the service is back up? (RTO)
2. How much data between the last backup and the incident would be gone for good? (RPO)
3. How do you know the restored data is actually correct, and not just present? (integrity verification)

## Architecture

```mermaid
flowchart LR
    API[Express API] --> PG[(Postgres)]
    Agent[Backup agent] -->|pg_dump every N seconds| PG
    Agent --> Manifest[Write manifest.json:<br/>rowCount + checksum + timestamp]
    Chaos[chaos.sh] -->|simulates incident| PG
    Recover[recover.sh] -->|1. select last good backup| Manifest
    Recover -->|2. restore| PG
    Recover -->|3. poll until healthy| API
    Recover -->|4. verify checksum| PG
    Recover --> Report[RTO / RPO / integrity report]
```

**Backup agent** (`src/backupAgent.ts`): on an interval, shells out to `docker exec ... pg_dump` (no Postgres client install needed on the host) and writes a timestamped `.sql` file plus a `.manifest.json` sidecar recording the row count and a checksum computed inside Postgres itself (not a hash of the dump file, since `pg_dump` embeds a generation timestamp that would make identical data produce different file hashes).

**Chaos script** (`scripts/chaos.sh`): simulates the incident by dropping the `patients` table entirely, the same failure mode as data getting encrypted out from under the app. Records the incident timestamp.

**Recovery script** (`scripts/recover.sh`): the actual runbook. Finds the most recent backup taken strictly before the incident (never one taken after, since a backup running after the infection could already be corrupted), restores it, polls the API until it reports real data again, and verifies the restored data against the backup's manifest with a checksum, not just a row count.

The selection and verification logic (`src/recovery/selectBackup.ts`, `src/recovery/verifyIntegrity.ts`) are plain, unit-tested TypeScript functions that the bash scripts call into via small CLI wrappers, so the code path that's tested is the exact code path that runs during a real recovery, not a second implementation living in bash.

## A real run

This is an actual measured run, not a projection. Setup: seeded 2,000 synthetic patient records, took a backup, inserted 5 more records (simulating real activity after that backup), then triggered the incident before the next scheduled backup.

```
Recovering from incident at 2026-08-03T21:25:30.080Z

Selecting the most recent backup taken before the incident...
  chosen backup: 2026-08-03T21-25-12-012Z.sql (taken 2026-08-03T21:25:12.012Z, 2000 rows)
  RPO: 18.068s of data since that backup will not be recovered

Restoring 2026-08-03T21-25-12-012Z.sql into the database...
  restore command complete

Waiting for the API to report the service healthy again...
  service healthy again at 2026-08-03T21:25:46.729Z (2000 rows visible via API)

Verifying restored data integrity against the backup manifest...
  integrity check passed: true

================ RECOVERY REPORT ================
Incident detected at:     2026-08-03T21:25:30.080Z
Restored from backup:     2026-08-03T21-25-12-012Z.sql (taken 2026-08-03T21:25:12.012Z)
Service healthy at:       2026-08-03T21:25:46.729Z
RTO (recovery time):      16.649s
RPO (data loss window):   18.068s
Integrity check:          PASSED
===================================================
```

The 5 records inserted after the last backup were genuinely gone after recovery (confirmed directly: `GET /patients/MRN-900001` returned 404 post-recovery), while all 2,000 original records were intact and correct. That's the honest tradeoff a backup-based recovery makes: RPO isn't a theoretical number, it's exactly the data written in that window, and this run proves the mechanism actually enforces that boundary rather than just reporting it.

RTO and RPO here are a function of the backup interval and how fast the recovery script polls and restores, both configurable. A production setup with more frequent backups and warmer standby infrastructure would tighten both numbers; this project is about proving the recovery mechanism and measurement actually work, not about hitting a specific SLA.

## Run it yourself

Requires Docker and Node 20+.

```bash
npm install
cp .env.example .env
npm run db:up          # postgres:16-alpine on localhost:5433
npm run seed            # migrates schema + seeds 2,000 synthetic patients
npm run dev              # API on http://localhost:3002
```

In a second terminal, start the backup agent (default: every 30s):

```bash
npm run backup-agent
```

Once at least one backup has run, simulate an incident and recover from it:

```bash
./scripts/chaos.sh
./scripts/recover.sh
```

## Tests

```bash
npm test   # vitest: backup selection logic, RPO calculation, integrity verification
```

These are pure-function unit tests with no database required. The database-dependent code (`backupAgent.ts`, the CLI wrappers) is exercised by actually running the scripts against a live Postgres instance, the same "test the real thing" approach as the other projects in this account: [karu-ai](https://github.com/krupeshgoud404/karu-ai), [battery-iq](https://github.com/krupeshgoud404/battery-iq).

## Project layout

```
src/
  index.ts                    Express API (health check + patient records)
  backupAgent.ts               Scheduled pg_dump + manifest writer
  recovery/selectBackup.ts      Pure logic: pick the right backup, calculate RPO
  recovery/verifyIntegrity.ts   Pure logic: verify a restore against its manifest
  scripts/selectBackup.cli.ts   CLI wrapper used by recover.sh
  scripts/verify.cli.ts         CLI wrapper used by recover.sh
  db/                          Schema + synthetic data seeding
scripts/
  chaos.sh                     Simulates the incident
  recover.sh                    The actual recovery runbook
```

## Stack

TypeScript, Express, PostgreSQL, Docker, Bash, Zod, Vitest

## License

MIT
