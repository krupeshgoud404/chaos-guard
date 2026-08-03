#!/usr/bin/env bash
# The actual DR runbook: find the last good backup, restore it, wait for
# the service to come back healthy, verify the data, and report RTO/RPO.
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
API_URL="${API_URL:-http://localhost:3002}"
CONTAINER_NAME="chaosguard-postgres"
MAX_POLL_ATTEMPTS=60
POLL_INTERVAL_SECONDS=1

if [ ! -f "$BACKUP_DIR/incident.json" ]; then
  echo "No incident.json found in $BACKUP_DIR. Run ./scripts/chaos.sh first."
  exit 1
fi

INCIDENT_AT=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$BACKUP_DIR/incident.json','utf-8')).incidentAt)")
echo "Recovering from incident at $INCIDENT_AT"
echo ""

echo "Selecting the most recent backup taken before the incident..."
eval "$(npx tsx src/scripts/selectBackup.cli.ts "$INCIDENT_AT" "$BACKUP_DIR")"
echo "  chosen backup: $BACKUP_FILE (taken $BACKUP_TAKEN_AT, $BACKUP_ROW_COUNT rows)"
echo "  RPO: ${RPO_SECONDS}s of data since that backup will not be recovered"
echo ""

echo "Restoring $BACKUP_FILE into the database..."
docker exec "$CONTAINER_NAME" psql -U chaosguard -d chaosguard -c "DROP TABLE IF EXISTS patients;" > /dev/null
cat "$BACKUP_DIR/$BACKUP_FILE" | docker exec -i "$CONTAINER_NAME" psql -U chaosguard -d chaosguard > /dev/null
echo "  restore command complete"
echo ""

echo "Waiting for the API to report the service healthy again..."
attempt=0
recovered=false
while [ "$attempt" -lt "$MAX_POLL_ATTEMPTS" ]; do
  count=$(curl -s "$API_URL/patients/count" 2>/dev/null | grep -o '"count":[0-9]*' | grep -o '[0-9]*' || echo "")
  if [ -n "$count" ] && [ "$count" -gt 0 ]; then
    recovered=true
    break
  fi
  attempt=$((attempt + 1))
  sleep "$POLL_INTERVAL_SECONDS"
done

RECOVERY_COMPLETE_AT=$(node -e "console.log(new Date().toISOString())")

if [ "$recovered" != "true" ]; then
  echo "  Service did not come back healthy after $((MAX_POLL_ATTEMPTS * POLL_INTERVAL_SECONDS))s."
  exit 1
fi
echo "  service healthy again at $RECOVERY_COMPLETE_AT ($count rows visible via API)"
echo ""

echo "Verifying restored data integrity against the backup manifest..."
eval "$(npx tsx src/scripts/verify.cli.ts "$BACKUP_ROW_COUNT" "$BACKUP_CHECKSUM")"
echo "  integrity check passed: $PASSED"
echo ""

RTO_SECONDS=$(node -e "console.log(((new Date('$RECOVERY_COMPLETE_AT')) - (new Date('$INCIDENT_AT'))) / 1000)")

echo "================ RECOVERY REPORT ================"
echo "Incident detected at:     $INCIDENT_AT"
echo "Restored from backup:     $BACKUP_FILE (taken $BACKUP_TAKEN_AT)"
echo "Service healthy at:       $RECOVERY_COMPLETE_AT"
echo "RTO (recovery time):      ${RTO_SECONDS}s"
echo "RPO (data loss window):   ${RPO_SECONDS}s"
echo "Integrity check:          $([ "$PASSED" = "true" ] && echo PASSED || echo FAILED)"
echo "==================================================="
