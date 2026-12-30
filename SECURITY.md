# Security Policy

## Supported versions

Security fixes are provided for the latest released minor version. Please upgrade clients and self-hosted servers together after a security release.

## Reporting a vulnerability

Do not create a public issue for a suspected vulnerability. Send a private report through GitHub Security Advisories for `2436136932/deskcontrol` with:

- affected version and platform;
- reproduction steps or proof of concept;
- expected impact and any suggested mitigation.

Please avoid attaching real credentials, private keys, cookies or personal data. We aim to acknowledge reports within 3 business days and provide a remediation plan after triage.

## Security model

- Passwords are stored as salted `scrypt` hashes. Session tokens are random opaque tokens and only their SHA-256 digests are stored.
- User, administrator and temporary-device password verification use Redis-based failure counters and timed lockouts. Limits are configurable by the administrator in the Web console.
- TURN uses coturn `use-auth-secret`. The server derives short-lived HMAC-SHA1 credentials per request and never returns the static shared secret to clients.
- The public `/dc/server/info` endpoint is rate limited per client IP.
- Clients do not embed a production server address, TLS certificate fingerprint, fixed custom CA or native gateway token. Each user selects and trusts their own HTTPS endpoint.
- Self-hosted deployment secrets belong in the deployment environment or `.env`; never commit them to the repository or include them in release artifacts.

## Operational recommendations

- Run the server behind HTTPS and restrict TCP/UDP firewall rules to the ports actually needed.
- Keep Docker images, Node.js, Electron and reverse-proxy components updated; subscribe to advisories for Electron, Socket.IO, Koa, Sequelize and coturn.
- Rotate `JWT_SECRET`, database/Redis passwords and `TURN_STATIC_SECRET` after suspected exposure, then restart the backend and coturn.
- Back up the Android release keystore and its password offline; losing it prevents signing updates that can be installed over existing releases.

## Windows code signing

Signed builds use the standard electron-builder environment variables `CSC_LINK`/`WIN_CSC_LINK` and `CSC_KEY_PASSWORD`/`WIN_CSC_KEY_PASSWORD`. Certificate files and passwords are CI secrets and must never be committed. Builds without a trusted certificate are unsigned and should be clearly identified as such.
