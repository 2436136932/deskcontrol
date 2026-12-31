# Changelog

## v1.3.0 - 2026-12-31

### TURN 动态凭据与内存、安全加固

- 服务端 `/dc/server/info` 不再下发内嵌静态密码的 `iceServers`（返回空数组），避免静态 TURN 凭据随公开接口扩散。
- 新增 `POST /dc/turn/credentials`：支持账号 Bearer Token、`X-DeskControl-Host` 本机管理凭据、设备 `uuid + 临时密码` 三种鉴权方式；按 `DC_TURN_TTL`（默认建议 900 秒，现网已设 900）签发短时 HMAC 凭据，带按 IP 限流（`DC_TURN_RATE_LIMIT`，默认 120 次/60 秒）。TURN 共享密钥仅由服务端从环境变量 `DC_TURN_STATIC_SECRET` 读取，不通过接口下发。
- 客户端 WebRTC 创建改为异步就绪（`waitReady()`）：先通过 `/dc/turn/credentials` 拉取短时 TURN 凭据，再构造 `RTCPeerConnection`；拉取失败时回退到本地配置的 TURN 地址或空 ICE 列表。远控、会议、SRS 推流与原生 WebRTC offer/answer/candidate 处理均适配异步 RTC 实例，ICE 候选在实例就绪后再注入。`rtcMap` 改为保存带 `waitReady()` 的句柄。设备身份初始化把本机已保存的临时密码一并提交，减少重复轮换。

### 临时密码哈希化

- 临时密码不再以明文长期落库：`desk_user` 新增 `temp_password_hash CHAR(64)`，使用 HMAC-SHA256 + 服务端 Pepper（环境变量 `DC_TEMP_PASSWORD_PEPPER`）哈希存储；校验命中旧明文 `password` 时自动迁移为哈希并清空明文列，历史数据懒迁移、无需手工 SQL。
- 为满足管理端/本机“查看当前临时密码”的需求，对已知哈希的当前密码做带 TTL 的内存缓存（按进程内存存放，重启后未知密码自动轮换生成新密码）；`POST /desk_user/create` 幂等返回设备身份时同时带回当前临时密码，`temp/status`、`temp/config` 同步返回明文与轮换信息。修改密码/刷新密码统一写哈希并更新缓存。

### 服务端与信令安全加固

- WebSocket 信令转发校验房间成员资格：只有已加入对应 `roomId` 房间的 socket 才允许向房间内其他连接转发 `nativeWebRtc*`、`billdDesk*` 信令；Socket.IO `maxHttpBufferSize` 由 100MB 收紧到 1MB。
- Sequelize 连接池 `max` 由 5 调整为 10。
- 新增/扩充 `server/test/security.test.ts` 覆盖临时密码哈希、轮换与校验逻辑。

### Android 修复

- 修复 Android WebView 在主页面加载失败时“重新连接”按钮触发 `location.href=file://...`（`START_URL` 为本地 file 路径）导致跳转异常的问题：改为调用原生桥接 `DeskControlApp.reloadApp()` 重新加载应用入口地址；`loadDataWithBaseURL` 基准地址改为应用 URL。
- `shouldOverrideUrlLoading` 仅放行 `http/https` 外链到系统浏览器，`file/content/about/javascript` 留在 WebView 内处理；`openExternal` 只处理 `http/https` 并捕获非 ActivityNotFound 异常，避免 `FileUriExposedException`。

### 版本

- Android versionCode 24 / versionName 1.3.0；Windows 客户端、Web 管理台与服务端同步为 1.3.0。


## v1.2.9 - 2026-12-31

### 设备身份稳定化与重复记录清理

- 设备身份改为“安装身份 + 服务器映射”：首次启动由原生层生成 32 字节随机安装密钥（SHA-256 十六进制），Windows 保存在 `%APPDATA%\DeskControl\device-identity.json`（不随便携 EXE 目录移动或 WebView 缓存清理丢失），Android 保存在应用私有 SharedPreferences；不使用 MAC/IMEI/Android ID 等硬件标识。
- 每个服务器按 `origin + serverId` 分别保存 `uuid / password / hostToken / ownerBound`。同一服务器重新添加、切换服务器、退出登录、重进应用都复用原设备身份；仅点击设备代码旁的“重置”按钮并确认后才作废旧身份并更换安装身份。
- 服务端 `desk_user` 新增 `installation_id_hash CHAR(64) NULL` 唯一索引；`POST /desk_user/create` 支持 `installationId`，同一安装身份幂等返回同一条设备记录并刷新临时密码（保留已设置的临时密码规则）。旧客户端不传 `installationId` 时保持原行为；旧版客户端升级后首次请求会携带本地 `uuid + hostToken`，服务端校验通过后把原记录迁移绑定到安装身份，不新增记录。
- 新增 `POST /desk_user/delete_identity`（需 `X-DeskControl-Host` 本机密钥）供客户端显式重置时作废旧身份；管理员删除设备时同时清空安装身份哈希。
- 管理台“设备管理”新增在线/离线/旧版离线匿名身份筛选、身份类型显示与“清理旧版离线身份”按钮（仅清理无安装身份标识、未归属账号且当前离线的旧记录，需二次确认）；“删除身份”确认提示同步更新。

### 版本

- Android versionCode 23 / versionName 1.2.9；Windows 客户端、Web 管理台与服务端同步为 1.2.9。

## v1.2.8 - 2026-12-31

### 手机端虚拟鼠标滚轮速度设置

- 手机远控“操作”面板新增“滚轮速度”按钮，位于“画质”与“设置”之间，点击循环切换五档：慢（0.5×）、标准（1×，默认）、较快（1.5×）、快（2×）、极速（3×），按钮右侧显示当前档位，切换时弹出提示。
- 档位保存在本机 `localStorage`（键 `deskcontrol.mobileWheelSpeed`），下次进入远控自动恢复；无存储环境时仅在当前会话生效。
- 滚轮单格点按和长按连续滚动统一使用档位换算后的步数（标准 6 步 → 3 / 6 / 9 / 12 / 18 步），滚动仍定位在虚拟鼠标左上角光标所指坐标。
- Windows 被控端 `nutjs.mouse.scrollUp/scrollDown` 直接按步数滚动；Android 被控端 AccessibilityService 依据 `amount`（1–18 步映射为 0.5×–3×）缩放滑动手势距离并反向调整手势时长，旧协议或桌面端原始增量（如 100）仍按 1× 处理，保持原行为。
- 虚拟鼠标触摸手势滚动与桌面端鼠标滚轮逻辑保持不变。

### 版本

- Android versionCode 22 / versionName 1.2.8；Windows 客户端、Web 管理台与服务端同步为 1.2.8。

## v1.2.7 - 2026-12-31

### Android 手机远控体验

- 右侧“返回”：有操作/键盘/鼠标面板时保持先收起面板；无面板时改为**仅结束远程控制并返回应用内设备列表**，不再调用 `windowReload()` 重载 WebView。使用 `router.replace` 离开远控路由，清理 WebRTC、WebSocket、轮询与缩放状态，应用进程保持前台运行。
- 操作面板“结束远程控制”复用同一应用内离开流程；桌面 Electron 的关闭逻辑保持原有行为。
- Android 原生新增 `DeskControlApp.setRemoteImmersiveEnabled(boolean)` 桥接方法。远控页面挂载后隐藏系统状态栏，使用 `WindowInsetsController.hide(statusBars)` + `BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`（Android 11+）或 `SYSTEM_UI_FLAG_FULLSCREEN | SYSTEM_UI_FLAG_IMMERSIVE_STICKY`（旧版）；普通查看不隐藏底部导航区域。
- 从顶部边缘下滑可临时唤出状态栏，之后自动隐藏；应用从后台、系统弹窗或输入法恢复且重新获得焦点时，如仍处于远控页面会再次进入沉浸式。返回设备列表或组件卸载时恢复系统状态栏。

### 版本

- Android versionCode 21 / versionName 1.2.7；Windows 客户端、Web 管理台与服务端同步为 1.2.7。

## v1.2.6 - 2026-12-31

### 电脑端软件内更新进度

- Electron 主进程下载更新时，在保留任务栏 `setProgressBar` 的同时，通过 IPC 向主窗口推送 `downloading / installing / error / idle` 状态。
- 下载流按时间/百分比节流上报已下载字节、总字节和完成百分比；下载前显示“正在连接更新服务器…”，服务器未提供总大小时显示不定进度动画。
- 根布局新增应用内更新进度遮罩：深色卡片、彩色进度条、百分比、已下载/总大小和当前阶段说明；下载完成转为“正在准备安装并重新启动…”并短暂停留后退出替换旧便携版。
- 下载失败显示错误信息，错误弹窗关闭后清除进度状态；渲染进程重载/晚挂载时可通过 `getAppUpdateProgress` 读取当前进度。

### Android 应用内更新进度

- 应用内更新启动后显示原生 `AlertDialog` + 水平 `ProgressBar`，每 250ms 查询系统 DownloadManager 的 `COLUMN_BYTES_DOWNLOADED_SO_FAR` 与 `COLUMN_TOTAL_SIZE_BYTES`。
- 实时显示已下载 MB / 总 MB、整数百分比与进度条；总大小未知时显示不确定进度和已下载大小；等待网络时提示。
- 支持“后台下载”收起对话框，系统 DownloadManager 通知栏继续显示进度；返回应用时恢复进度对话框。下载完成或失败自动收起并进入现有安装/错误提示流程。

### 版本

- Android versionCode 20 / versionName 1.2.6；Windows 客户端、Web 管理台与服务端同步为 1.2.6。
- 无数据库迁移；手机端虚拟鼠标继续保留左上角外侧约 8px 间隙的固定光标和贴边平移画面行为。

## v1.2.5 - 2026-12-31

### 虚拟鼠标光标固定左上角与全倍率边缘平移

- 手机端黄色虚拟光标不再独立移动，而是固定在半透明大鼠标外框左上角外侧，箭头与外框之间保留约 8px 的可见间隙，不贴在一起；光标随整个大鼠标一起移动，热点为箭头尖端；仍不向远端实时发送八点拖动的鼠标移动。
- 八点拖动移动整个大鼠标；被手机屏幕边界挡住后，多余拖动位移改为平移远端画面：向右/下拖时画面向左/上移动，向左/上拖时画面向右/下移动，使远端最右、最下边缘和四角都能滑到光标下方。
- 1× 视图也允许鼠标模式临时平移画面，不再只在放大后生效；放大后的边缘平移按 `倍率 × 1.75` 加速，减少到达角落所需的滑动次数。
- 按住左键拖动时整个大鼠标随手指移动，真实远端光标在按住期间同步移动；松开时释放。单击、双击、右键、滚轮在动作发生时才将真实远端光标定位到左上角箭头所指坐标。
- 关闭虚拟鼠标或切换面板时恢复打开前视图快照，包括自动边缘平移与鼠标模式内手动缩放/平移的变化。
- 手机端虚拟光标与远端真实光标仍彼此独立；修正后的动画逻辑仅作用于手机端布局/显示变换，不改变被控电脑分辨率。

### 版本

- Android versionCode 19 / versionName 1.2.5；Windows 客户端、Web 管理台与服务端版本同步为 1.2.5。
- 服务端功能与 v1.2.4 兼容，无数据库迁移。

## v1.2.4 - 2026-12-31

### 管理员连接地址改为部署配置的规范公网地址

- 修复管理台可能把管理员当前访问入口（例如旧的 `https://IP:8443`）当作客户端连接地址显示的问题。
- 后端 `/dc/server/info` 与管理员设置新增 `publicUrl`；部署环境通过 `DC_PUBLIC_URL` 注入规范地址，Docker Compose 的 `PUBLIC_URL` 自动传入。
- 新安装脚本：域名模式写入 `https://域名`（默认 443，不带 `:8443`）；IP 模式写入 `https://公网IP:8443`。
- 管理台连接地址优先显示并复制 `publicUrl`；未配置该变量的旧部署才回退到当前访问源站。
- 当前云服务器配置 `DC_PUBLIC_URL=https://47.103.81.212.sslip.io`，即推荐客户端使用的受信任域名地址；旧 `https://47.103.81.212:8443` 自签入口仅保留兼容。

### 版本

- Android versionCode 18 / versionName 1.2.4；Windows 客户端、Web 管理台与服务端版本同步。
- 仅新增可选公开地址配置与返回字段，无数据库迁移，旧客户端兼容。

## v1.2.3 - 2026-12-31

### 手机端独立虚拟光标

- 虚拟鼠标模式新增手机端独立的黄色箭头光标，仅在手机远控且打开鼠标面板时显示；远端视频里的被控电脑光标不再跟随八点区域拖动实时移动。
- 拖动八点只移动手机端虚拟光标和作为控制器的大鼠标；大鼠标碰到手机屏幕边缘后停下，虚拟光标继续按手指的原始位移移动，支持多次滑动逐步到达屏幕四角。
- 左键单击、双击、右键、滚轮操作发生时才把真实远端光标定位到手机端光标所在坐标并执行操作；按住左键拖动期间远端光标实时跟随，松开时释放左键。
- 虚拟光标按远端画面真实显示区域（排除 object-fit 黑边）定位，靠近手机视口右/下边缘时自动翻转箭身方向以保持可见。
- 远程画面已放大（>1×）时，手机端虚拟光标移动到视口边缘会自动横向/纵向平移放大后的画面，使其能继续移动到远端桌面边缘和四角。
- 打开虚拟鼠标时记录当前缩放/平移快照；关闭鼠标、返回或切换到其他面板时恢复该快照，包括自动平移及鼠标模式内手动捏合/平移产生的全部变化。

### 管理员 Web 连接地址

- 管理员登录 Web 管理台后，页面顶部显示当前部署实例的客户端连接地址，并提供一键复制按钮。
- 地址取自当前管理页面访问的 HTTPS 源站，因此域名模式、IP 模式及不同服务器部署都会自动显示各自正确地址。

### 版本

- Android versionCode 17 / versionName 1.2.3；Windows 客户端与 Web 管理台版本同步为 1.2.3。
- 服务端接口与 v1.2.2 兼容，无新增数据库迁移。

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
