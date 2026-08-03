#!/usr/bin/env bash
# Simulates a ransomware-style incident: the patients table gets dropped,
# the same failure mode as data getting encrypted out from under the app.
# Run recover.sh afterward to see the actual DR runbook in action.
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
API_URL="${API_URL:-http://localhost:3002}"
CONTAINER_NAME="chaosguard-postgres"

mkdir -p "$BACKUP_DIR"

echo "Pre-incident state:"
curl -s "$API_URL/patients/count" || echo "(API not reachable)"
echo ""

INCIDENT_AT=$(node -e "console.log(new Date().toISOString())")
echo "{\"incidentAt\": \"$INCIDENT_AT\"}" > "$BACKUP_DIR/incident.json"

echo ""
echo "!! Simulating incident at $INCIDENT_AT: dropping the patients table !!"
docker exec "$CONTAINER_NAME" psql -U chaosguard -d chaosguard -c "DROP TABLE patients;"

echo ""
echo "Incident injected. Confirming outage:"
curl -s "$API_URL/patients/count" || echo "(API returning errors, as expected)"
echo ""
echo ""
echo "Run ./scripts/recover.sh to start the recovery runbook."
