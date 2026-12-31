# Changelog

## v1.2.2 - 2026-12-31

### Reference-style virtual mouse

- Rebuilt the mobile virtual mouse to match the translucent reference design: a 144×200px white glass capsule, a centered green vertical scroll pill with up/down triangles, and a 2×4 grid of eight translucent drag dots.
- Tapping/holding the area left of the wheel is the left mouse button; dragging while holding it sends a normal left-button drag (selection, moving icons/windows). A short tap clicks and two quick taps double-click.
- Tapping the area right of the wheel triggers the right mouse button.
- Dragging the eight-dot area moves the floating mouse and the remote cursor together by the same screen delta, without pressing any mouse button.
- The scroll wheel scrolls one notch on tap and scrolls continuously while held.
- The floating mouse can be dragged anywhere in the viewport, including across the right toolbar.

### Pinch zoom on remote screen

- Two-finger pinch zooms the remote screen around the pinch center, from 1× (original size) up to 3×; zoom cannot go below original size.
- Zoom remains after the fingers lift. Pinching back down to 1× resets the view to original size.
- When zoomed above 1×, a single-finger drag pans the enlarged view; a single tap still left-clicks at the mapped remote position and a long press still right-clicks. Moving the remote pointer is still available through the floating mouse.
- Zoom is applied only to the mobile remote view and does not change the remote display resolution or the Windows desktop view.

### Versions

- Android versionCode 16 / versionName 1.2.2; Windows and Web UI bumped to 1.2.2 for consistency.
- Server upgraded to v1.2.2 for the new admin memory-management APIs; older v1.2.0 server deployments continue to support v1.2.2 clients.

### Admin memory management

- Added a new “内存管理” tab in the admin Web console.
- Shows host memory/Swap/load, backend Node process RSS and heap, Docker container memory, Redis memory/fragmentation/keys/clients, MySQL connections, Buffer Pool, sessions and table sizes.
- Added safe actions: Redis `MEMORY PURGE`, Redis transient presence/rate-limit key cleanup, MySQL expired/revoked session cleanup, DeskControl table `OPTIMIZE TABLE`, and bounded systemd journal vacuum.
- Added log viewer for backend journald, Caddy files and Docker containers (coturn/MySQL/Redis), with graceful capability detection for non-Docker or non-systemd deployments.

## v1.2.1 - 2026-12-30

### Compact virtual mouse

- Placed dedicated left-click and right-click buttons directly beside the scroll wheel.
- Kept the wheel's upper half for scrolling up and lower half for scrolling down.
- Removed the bottom "鼠标按键" expandable menu and its extra buttons.
- Replaced the dense 12-dot grid with a compact translucent "拖动光标" touch area; dragging moves the remote cursor, while tap still left-clicks, double-tap double-clicks, and long-press right-clicks.
- Reduced the floating panel size and opacity and kept it draggable from the top grip.
- Android versionCode 15 / versionName 1.2.1; server remains compatible with v1.2.0 deployments.

## v1.2.0 - 2026-12-30

### License

- Added the upstream MIT license text (`Copyright (c) 2023-PRESENT shuisheng`).
- Set root and server package licenses to MIT and added the README attribution to `galaxy-s10/billd-desk`.

### Legacy module cleanup

- Removed live streaming, wallet, order, Qiniu, SRS, third-party login, role/permission, FFmpeg scheduling and related legacy server modules.
- Replaced directory-scanning route loading with explicit `account` and `deskVersion` route registration.
- Restored the minimal `/desk_user/*` compatibility routes required by v1.2.0 clients for one-time password verification, online receiver lookup and device-session signaling; no legacy live/payment modules were restored.
- Removed the MySQL relation loader and legacy FFmpeg/Bilibili/task startup hooks.
- Reduced server secrets to JWT, MySQL and Redis and regenerated the server dependency lockfile without legacy packages.

### Security hardening

- TURN now uses `use-auth-secret` with short-lived HMAC-SHA1 credentials and coturn peer-address restrictions.
- Added Redis rate limiting for `/dc/server/info`.
- Added Redis login failure counters and lockouts for user login, admin login and temporary device password verification; Web admins can configure thresholds and duration.
- Removed hardcoded server IP, certificate fingerprint, custom root CA and native gate headers/tokens from clients.
- Android keeps system trust and additionally accepts a CA explicitly installed by the device owner for private/self-hosted HTTPS endpoints; no CA is bundled in the APK (hotfix build versionCode 14).
- PC client now downloads and installs updates inside the app, then replaces the old portable EXE and relaunches.

### Engineering

- Added unit tests for login lockout, temporary password rotation, device quota and TURN credential generation.
- Added GitHub Actions CI for typecheck, lint, tests and web/mobile builds.
- Added SECURITY, CHANGELOG, architecture docs, build docs and UI screenshots.
- Added conditional Windows code-signing support through CI secrets.

## v1.1.8

- Draggable translucent virtual mouse with scroll wheel, 3x4 touch pad and expandable mouse buttons.
- Clipboard-based phone text input for Chinese/English/emoji and fallback IME composition commit.
- Fixed Ctrl+C/V/A/Z and other mobile shortcuts by sending complete key combos.
- Fixed portable Windows auto-start status detection.

## v1.1.7

- New Android full-screen remote desktop UI with right toolbar, operation drawer, keyboard and mouse panels.
- Web admin can change its own username/password from Settings.
- Fixed Windows minimize-to-taskbar and hide-to-tray behavior.

## v1.1.6

- Web admin device roles, account-owned devices, delayed remote video negotiation fix.
