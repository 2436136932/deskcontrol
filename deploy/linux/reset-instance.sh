#!/usr/bin/env bash
# DESTRUCTIVE: drop this instance's users/devices/sessions and start a brand-new empty serverId.
set -euo pipefail
cd "$(dirname "$0")"
[[ -f .env ]] || { echo "No existing instance."; exit 1; }
if [[ "${1:-}" != "--yes" ]]; then
  echo "This permanently deletes all users, devices and sessions on THIS server."
  echo "Run again with --yes to create a brand-new empty instance (admin / 123456 again)."
  exit 2
fi
docker compose down -v --remove-orphans
docker compose up -d --build
echo "A new empty instance is starting. The new serverId will be generated automatically."
