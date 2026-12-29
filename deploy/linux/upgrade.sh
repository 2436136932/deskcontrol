#!/usr/bin/env bash
# Rebuild application images and preserve the existing database, serverId, users and devices.
set -euo pipefail
cd "$(dirname "$0")"
[[ -f .env ]] || { echo "No existing instance. Run install.sh first."; exit 1; }
docker compose up -d --build --remove-orphans
docker compose ps
echo "Upgrade completed. MySQL/Redis/Caddy persistent volumes were preserved."
