#!/usr/bin/env bash
# Operator recovery on the server: set a new temporary admin password and force a change at login.
set -euo pipefail
cd "$(dirname "$0")"
[[ -f .env ]] || { echo "No existing instance."; exit 1; }
NEW_PASSWORD="${1:-}"
[[ ${#NEW_PASSWORD} -ge 8 && ${#NEW_PASSWORD} -le 64 ]] || { echo "Usage: sudo bash reset-admin.sh NEW_PASSWORD (8-64 chars)"; exit 2; }
docker compose exec -T backend node ./reset-admin.js "$NEW_PASSWORD"
echo "Use username admin and the new temporary password. It must be changed after login."
