#!/usr/bin/env bash
# DeskControl v1.2.0 fresh Linux cloud instance installer.
# Examples:
#   sudo bash install.sh --domain desk.example.com --email admin@example.com --name "My Desk"
#   sudo bash install.sh --ip 203.0.113.10 --name "Test Server"
set -euo pipefail

BASE_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$BASE_DIR"
MODE=""
DOMAIN=""
PUBLIC_IP=""
ACME_EMAIL=""
SERVER_NAME="DeskControl 云服务器"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain) MODE="domain"; DOMAIN="${2:-}"; shift 2;;
    --ip) MODE="ip"; PUBLIC_IP="${2:-}"; shift 2;;
    --email) ACME_EMAIL="${2:-}"; shift 2;;
    --name) SERVER_NAME="${2:-}"; shift 2;;
    --public-ip) PUBLIC_IP="${2:-}"; shift 2;;
    -h|--help)
      echo "Usage: sudo bash install.sh --domain HOST [--email EMAIL] | --ip PUBLIC_IP [--public-ip IP] [--name NAME]"; exit 0;;
    *) echo "Unknown argument: $1"; exit 2;;
  esac
done

if [[ "$(id -u)" != "0" ]]; then echo "Run as root (sudo)."; exit 1; fi
if [[ "$(uname -s)" != "Linux" || "$(uname -m)" != "x86_64" ]]; then echo "This installer targets Linux x86_64."; exit 1; fi
if [[ "$MODE" == "domain" && -z "$DOMAIN" ]]; then echo "--domain requires a hostname."; exit 1; fi
if [[ "$MODE" == "ip" && -z "$PUBLIC_IP" ]]; then echo "--ip requires the public IPv4 address."; exit 1; fi
if [[ "$MODE" == "" ]]; then echo "Choose --domain HOST (recommended, automatic HTTPS) or --ip PUBLIC_IP."; exit 1; fi
if [[ -f .env ]]; then echo "An instance already exists in this directory. Data was preserved. Use upgrade.sh or reset-instance.sh."; exit 0; fi
command -v curl >/dev/null || { echo "curl is required"; exit 1; }
command -v openssl >/dev/null || { echo "openssl is required"; exit 1; }

if ! command -v docker >/dev/null; then
  echo "[1/5] Installing Docker Engine..."
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null 2>&1 || true
if ! docker compose version >/dev/null 2>&1; then
  echo "[2/5] Installing Docker Compose plugin..."
  mkdir -p /usr/local/lib/docker/cli-plugins
  curl -fL --retry 3 https://github.com/docker/compose/releases/download/v2.29.7/docker-compose-linux-x86_64 \
    -o /usr/local/lib/docker/cli-plugins/docker-compose
  chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
fi

if [[ -z "$PUBLIC_IP" ]]; then
  PUBLIC_IP="$(curl -4fsS --max-time 8 https://api.ipify.org || true)"
fi
if [[ -z "$PUBLIC_IP" ]]; then echo "Could not detect public IP. Pass --public-ip IP."; exit 1; fi
if [[ "$MODE" == "ip" && ! "$PUBLIC_IP" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then echo "Invalid IPv4 address."; exit 1; fi

echo "[3/5] Generating this instance's independent identity and secrets..."
mkdir -p runtime/certs web
MYSQL_ROOT_PASSWORD="$(openssl rand -hex 24)"
MYSQL_PASSWORD="$(openssl rand -hex 24)"
REDIS_PASSWORD="$(openssl rand -hex 24)"
JWT_SECRET="$(openssl rand -hex 48)"
TURN_STATIC_SECRET="$(openssl rand -hex 32)"
TURN_TTL="3600"
MYSQL_DATABASE="deskcontrol"
MYSQL_USER="deskcontrol"
PUBLIC_HOST="$DOMAIN"
PUBLIC_URL="https://$DOMAIN"
if [[ "$MODE" == "ip" ]]; then
  PUBLIC_HOST="$PUBLIC_IP"
  PUBLIC_URL="https://$PUBLIC_IP:8443"
fi
TURN_URLS="turn:$PUBLIC_HOST:3478?transport=udp,turn:$PUBLIC_HOST:3478?transport=tcp"
cat > .env <<EOF
MODE=$MODE
DOMAIN=$DOMAIN
PUBLIC_IP=$PUBLIC_IP
PUBLIC_HOST=$PUBLIC_HOST
PUBLIC_URL=$PUBLIC_URL
ACME_EMAIL=$ACME_EMAIL
SERVER_NAME=$SERVER_NAME
MYSQL_ROOT_PASSWORD=$MYSQL_ROOT_PASSWORD
MYSQL_DATABASE=$MYSQL_DATABASE
MYSQL_USER=$MYSQL_USER
MYSQL_PASSWORD=$MYSQL_PASSWORD
REDIS_PASSWORD=$REDIS_PASSWORD
JWT_SECRET=$JWT_SECRET
TURN_STATIC_SECRET=$TURN_STATIC_SECRET
TURN_TTL=$TURN_TTL
TURN_URLS=$TURN_URLS
EOF
chmod 600 .env
cat > runtime/turnserver.conf <<EOF
listening-port=3478
fingerprint
use-auth-secret
static-auth-secret=$TURN_STATIC_SECRET
realm=deskcontrol
server-name=DeskControl TURN
min-port=49200
max-port=49250
external-ip=$PUBLIC_IP
no-cli
no-tls
no-dtls
no-multicast-peers
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
denied-peer-ip=198.18.0.0-198.19.255.255
denied-peer-ip=224.0.0.0-239.255.255.255
denied-peer-ip=240.0.0.0-255.255.255.255
denied-peer-ip=::1
denied-peer-ip=fe80::-febf:ffff:ffff:ffff:ffff:ffff:ffff
denied-peer-ip=fc00::-fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff
EOF
if [[ "$MODE" == "domain" ]]; then
  cp Caddyfile.domain runtime/Caddyfile
else
  cp Caddyfile.ip runtime/Caddyfile
  if [[ ! -f runtime/certs/server.crt ]]; then
    openssl req -x509 -newkey rsa:3072 -nodes -sha256 -days 3650 \
      -keyout runtime/certs/rootCA.key -out runtime/certs/rootCA.crt \
      -subj "/CN=DeskControl $PUBLIC_IP Root CA/O=DeskControl" >/dev/null 2>&1
    openssl req -newkey rsa:2048 -nodes -sha256 \
      -keyout runtime/certs/server.key -out runtime/certs/server.csr \
      -subj "/CN=$PUBLIC_IP/O=DeskControl" >/dev/null 2>&1
    cat > runtime/certs/server.ext <<EOF
subjectAltName=IP:$PUBLIC_IP
extendedKeyUsage=serverAuth
basicConstraints=CA:FALSE
keyUsage=digitalSignature,keyEncipherment
EOF
    openssl x509 -req -in runtime/certs/server.csr -CA runtime/certs/rootCA.crt -CAkey runtime/certs/rootCA.key \
      -CAcreateserial -out runtime/certs/server.crt -days 825 -sha256 -extfile runtime/certs/server.ext >/dev/null 2>&1
    cp runtime/certs/rootCA.crt runtime/certs/deskcontrol-root-ca.crt
    chmod 600 runtime/certs/rootCA.key runtime/certs/server.key
    rm -f runtime/certs/server.csr runtime/certs/server.ext runtime/certs/rootCA.srl
  fi
fi

echo "[4/5] Building and starting MySQL, Redis, backend, HTTPS proxy and TURN..."
docker compose up -d --build
echo "[5/5] Waiting for this new empty instance to initialize..."
READY=0
for i in $(seq 1 90); do
  if docker compose exec -T backend node -e "fetch('http://127.0.0.1:4300/dc/server/info').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 2
done
if [[ "$READY" != "1" ]]; then
  echo "Backend did not become ready. Inspect: docker compose logs --tail=120 backend mysql redis"
  exit 1
fi
cat <<EOF

DeskControl v1.2.0 fresh instance is ready.

Client / admin URL : $PUBLIC_URL
Admin username     : admin
Initial password   : 123456
First login requires changing this initial password before using the console.
Registration       : closed by default; open it in Server Settings after changing the password.

Open cloud security-group / firewall ports:
  TCP 80, 443 (domain HTTPS), TCP 8443 (IP HTTPS fallback)
  TCP+UDP 3478 (TURN), UDP+TCP 49200 (TURN relay)

Data lives in Docker volumes and survives normal restarts/upgrades.
EOF
if [[ "$MODE" == "ip" ]]; then
  echo "IP mode uses a per-server private CA. Download $PUBLIC_URL/deskcontrol-root-ca.crt and trust it on client devices once."
fi
