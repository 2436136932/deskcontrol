# DeskControl

**自托管、跨终端的远程桌面控制项目 · v1.0.1**

DeskControl 将桌面被控端、手机 App、浏览器 H5、信令后端和 TURN 中继整合为一套可自行部署的远程办公方案。当前版本已部署为**全量云端架构**：公司电脑只运行被控端并主动外连，不需要开放入站端口，也不依赖 frp 或公司 VPN。

[下载最新版本](https://github.com/2436136932/deskcontrol/releases/latest) · [查看源码](https://github.com/2436136932/deskcontrol) · [问题反馈](https://github.com/2436136932/deskcontrol/issues)

## 下载

| 平台 | 文件 | 说明 |
| --- | --- | --- |
| Windows 10/11 x64 | [DeskControl-1.0.1-portable.exe](https://github.com/2436136932/deskcontrol/releases/latest) | 单文件便携版，无需安装，数据保存在 exe 同级目录 |
| Android 8.0+ | [DeskControl-1.0.1-android.apk](https://github.com/2436136932/deskcontrol/releases/latest) | 原生 WebView 壳，内置个人云端入口证书和更新检查 |
| 浏览器 H5 | `https://47.103.81.212:8443/` | 由云端 Caddy 直接提供，适合临时使用 |

> Windows 便携版未购买商业代码签名证书，首次运行可能出现 SmartScreen 提示。Android APK 使用项目自有的个人发布密钥签名，升级新版本时必须继续使用同一密钥。

## 当前版本能力

- Windows Electron 被控端：桌面采集、WebRTC 推流、键鼠指令执行。
- Android 原生壳：WebView 加载云端 H5，支持 JavaScript、DOM Storage、WebRTC、DataChannel。
- 手机浏览器 H5：输入设备代码和临时密码后查看桌面并发送鼠标点击。
- 全量云端服务：Caddy、Node/Koa2 后端、MySQL 8、Redis 7、Coturn。
- 设备注册、设备代码、临时密码校验、Socket.IO 信令、WebRTC 媒体中继。
- 公网入口 HTTP Basic 认证、TLS 加密、HSTS、防嗅探、防点击劫持响应头。
- 原生客户端入口令牌：Electron 通过独立高熵请求头访问 API/WSS，不携带手机网页入口密码。
- 应用内更新检查：启动后后台检查 GitHub Releases，发现新版本弹窗提示；设置页“检查更新”可手动触发。
- Android 更新：发现更高版本时提示并打开 APK 下载；桌面便携版提示并打开 GitHub Release 下载页。

### v1.0.1 手机端专项适配

- **响应式布局**：屏幕宽度不超过 `768px` 时，桌面左侧栏变为底部三栏导航（远程控制、设备列表、高级设置），内容占满视口且兼容 Android 15 edge-to-edge 安全区。
- **远程控制首页**：设备代码和临时密码改为独立信息卡，图标触控区域不小于 `40px`；连接输入框和按钮高度 `48px`；码率、帧率、分辨率等单选组自动换行，不再横向溢出。
- **设备列表与设置**：最近连接、接口配置、客户端下载、版本信息改为适合单手操作的圆角卡片；接口地址自动换行，三大下载入口直接打开 GitHub Releases。
- **独立远控页**：桌面画面全屏显示，底部仅保留“详情”“拖拽”“右键”悬浮按钮；“连接详情”从底部向上展开为可滚动抽屉，所有配置项在 412px 宽度内完整显示。
- **触控手势**：触控模式下轻点发送左键点击、单指移动更新鼠标位置、长按约 620ms 发送右键、双指上下/左右滑动发送滚轮；点击“拖拽”进入按住拖动模式，再点一次退出。
- **原生桥接**：Android 设置页“检查更新”调用原生 GitHub 更新检查；客户端下载按钮通过原生 `openExternal` 交给系统浏览器。
- Windows 桌面窗口宽度大于 `768px` 时继续使用原来的桌面布局与鼠标事件，不影响键鼠远控。

### 当前限制

- 手机端已支持点击、双指滚动和显式拖拽模式；惯性滚动、多指手势、软键盘快捷键与输入法组合仍属于后续增强项。
- Windows 便携版不是静默自替换更新：检测到新版本后由用户确认并前往下载新 EXE。
- 未提供 Docker Compose 一键部署和图形化运维面板。
- 当前为个人单用户部署，未实现多租户、组织管理和第三方登录。

## 全量云端架构

```text
┌─────────────────────┐       HTTPS / WSS / TURN       ┌──────────────────────────────┐
│ Android App / H5     │ ─────────────────────────────▶ │ 云服务器 47.103.81.212       │
│ Windows 便携版       │ ◀───────────────────────────── │ Caddy :8443 HTTPS + Basic     │
└─────────────────────┘                                │ Node 后端 127.0.0.1:4300      │
           ▲                                           │ MySQL 127.0.0.1:3307          │
           │ DTLS-SRTP / DataChannel                   │ Redis 127.0.0.1:6380          │
           └──────────── Coturn TURN 中继 ──────────────│ Coturn :3478 / :5349          │
                                                       └──────────────────────────────┘
```

### 公网入口

| 协议 | 端口 | 用途 |
| --- | --- | --- |
| TCP | `8443` | HTTPS 页面、API、Socket.IO WebSocket |
| TCP/UDP | `3478` | Coturn TURN |
| TCP | `5349` | Coturn TURN over TLS |
| UDP | `49200` | Coturn 当前单端口中继（云安全组只放行此端口） |

服务器上的 MySQL、Redis、Node 后端只监听 `127.0.0.1`，不会直接暴露公网。云安全组只需要开放上表端口；原有 `8090` SharkVideo 和 `8091` Sonisle 实例不受影响。

### 请求路径

- 手机 App 首次访问 `https://47.103.81.212:8443/`，由 Caddy 要求入口认证。
- Android App 使用原生对话框接收入口用户名和密码，并通过 `HttpAuthHandler.proceed` 交给 WebView；不把入口密码硬编码进 APK。
- Electron 被控端请求头携带 `X-DeskControl-Gate`，Caddy 只对 `/api`、`/socket.io` 放行该高熵令牌；静态页面仍需 Basic 认证。
- `/api/*` 去掉 `/api` 前缀后反向代理到云端 Node 后端，`/socket.io/*` 原样代理并支持 WebSocket 升级。
- 手机和电脑都向 Coturn 申请中继候选，媒体与 DataChannel 经 DTLS-SRTP 加密后由 TURN 转发。

## Windows 便携版

### 使用

1. 从 GitHub Releases 下载 `DeskControl-1.0.1-portable.exe`。
2. 放入可写目录运行，建议单独建立 `DeskControl` 文件夹。
3. 首次启动会在 exe 同级目录创建 `DeskControl-data`，用于 Chromium 缓存、本地存储和日志。
4. 程序使用 `asInvoker`，普通用户即可运行，不需要安装或写入 Program Files。
5. 在界面查看本机设备代码和临时密码，用手机 App 输入二者建立连接。

便携版生产资源使用相对路径从 `app.asar/dist` 加载。Electron 主进程通过 `setCertificateVerifyProc` 仅固定个人云端叶证书的 SHA-256（`EC:51:AD:D2:4A:7B:35:7E:EB:37:18:01:B1:AA:DD:9D:2D:86:A5:96:29:78:DA:00:2A:44:9D:1C:60:6E:96:DA`），不要求 Windows 系统预装私有根证书；其他域名仍按系统信任链校验。服务器证书更换时必须同步更新主进程中的固定值并重新发版。

### 更新

- 应用启动约 5 秒后请求 `https://api.github.com/repos/2436136932/deskcontrol/releases/latest`。
- 远端 `tag_name` 的语义版本高于当前应用版本时，弹出“DeskControl 有可用更新”，显示更新说明。
- 点击“立即更新”用系统默认浏览器打开 Release 中匹配的 `.exe` 资产或发布页。
- 高级设置 → 关于/检查更新 可手动调用同一逻辑；没有新版本时提示“当前已是最新版本”。
- 检查失败只记录日志；手动检查失败会弹窗提示网络问题，不阻塞远控功能。

### 数据位置

- 便携版：`<exe 所在目录>\DeskControl-data`。
- 开发模式：项目目录 `.selfhost/data/client-profile`。
- 临时解包目录由 electron-builder portable 运行时在系统 TEMP 创建，退出后自动清理。

## Android App

- 包名：`com.deskcontrol.app`。
- 版本：`versionName 1.0.1`，`versionCode 2`。
- `minSdk 26`，`targetSdk 35`。
- 权限仅 `INTERNET` 和 `ACCESS_NETWORK_STATE`，不申请相机、麦克风、通讯录、定位或存储权限。
- 使用系统 WebView，开启 JavaScript、DOM Storage、硬件加速和无手势自动播放媒体；禁用文件访问、混合内容和远程调试。
- 只允许 `https://47.103.81.212:8443` 在 WebView 内打开，其他链接交给外部浏览器。
- 内置个人根证书 `res/raw/deskcontrol_root_ca.pem`，通过 `network_security_config` 仅信任该服务器的私有 CA；不要求用户手动安装系统 CA。
- 首次连接弹出原生“DeskControl 入口认证”对话框，用户名和密码不落盘。
- 启动约 3.5 秒后检查 GitHub Releases；新版本 APK 可用时弹出更新说明，点击“立即更新”打开 APK 下载。
- H5 设置页的“检查更新”会通过 `window.DeskControlApp.checkForUpdates()` 调用原生检查。
- Android 15 强制 edge-to-edge 时，通过系统栏和刘海 Insets 为 WebView 自动留出上下安全区。
- 设置页下载客户端通过 window.DeskControlApp.openExternal() 打开系统浏览器，网页 H5 则使用普通新窗口跳转。
- 支持屏幕旋转并保留 WebView 状态；返回键优先网页后退，否则最小化到后台。

### 安装

1. 下载 `DeskControl-1.0.1-android.apk`。
2. 在手机设置中允许当前浏览器或文件管理器“安装未知应用”。
3. 安装并打开 DeskControl，输入云端入口用户名和密码。
4. 输入电脑被控端显示的设备代码和临时密码。

签名证书 SHA-256：

```text
E8:98:FA:34:9C:BA:44:19:7B:2A:D5:E2:89:89:B6:03:58:0B:8D:B1:AA:96:59:3F:4F:68:7E:14:9C:A2:85:0F
```

发布签名密钥保存在部署者本地私有目录，未提交到仓库。后续 APK 必须使用同一密钥签名，才能覆盖安装旧版本。

## 自托管后端

`server/` 为清理后的云端后端源码，基于 Node.js、Koa2、Sequelize、Socket.IO、MySQL 8 与 Redis 7。

### 云端部署结构

| 组件 | 容器/服务 | 监听 | 持久化 |
| --- | --- | --- | --- |
| HTTPS 入口 | `caddy:2.11.9-alpine` | `0.0.0.0:8443` | `/opt/deskcontrol/logs/caddy` |
| 后端 | systemd `deskcontrol-backend.service` | `127.0.0.1:4300` | `/opt/deskcontrol/backend` |
| MySQL | `mysql:8.0.40` | `127.0.0.1:3307→3306` | `/opt/deskcontrol/mysql/data` |
| Redis | `redis:7-alpine` | `127.0.0.1:6380→6379` | `/opt/deskcontrol/redis/data` |
| TURN | `coturn/coturn:4.7.0` | `3478`、`5349`、`49200` | 无状态中继 |

- MySQL 容器限制 `420M`，关闭 performance schema 与 binlog，缓冲池 `128M`。
- Redis 容器限制 `96M`，`maxmemory 80mb`，AOF 持久化。
- 后端服务内存上限 `450M`，实测常驻约 `75MB`。
- 云主机原有 `6GB` Swap 作为峰值缓冲，不替代内存限额。
- 首次部署使用 `NODE_APP_INIT_MYSQL=true` 初始化 38 张表，随后写入版本配置并常驻运行。

### 生产配置

后端密钥在 `server/src/secret/secret.example.ts` 中提供占位模板。真实 `secret.ts`、数据库密码、Redis 密码、JWT 密钥、TURN 密码、Basic 入口密码、Electron 原生入口令牌和 Android 签名密钥均未提交。

生产环境必须替换：

```text
JWT_SECRET
MYSQL_CONFIG.password
REDIS_CONFIG.password
COTURN_USERNAME / COTURN_CREDENTIAL
入口 Basic 用户名与 bcrypt 密码哈希
X-DeskControl-Gate 原生客户端令牌
Android 发布签名密钥
```

TURN 当前使用高强度随机静态凭据并由 Caddy Basic 入口保护 H5；面向更多用户时应改为后端签发短期 TURN REST 凭据，并增加 TOTP 或 SSO。

## 从源码构建

### 环境

- Node.js 18+（本地验证使用 18.19.0）与 pnpm 9/10。
- Windows 打包使用 Electron 33.2.1 与 electron-builder 25.1.8。
- Android 构建使用 JDK 17、Android SDK Platform 35、Build-Tools 35.0.0。

### Windows 客户端

```powershell
pnpm install --frozen-lockfile
$env:VITE_PUBLIC_WS_URL='wss://47.103.81.212:8443'
$env:VITE_PUBLIC_API_URL='https://47.103.81.212:8443/api'
$env:VITE_PUBLIC_TURN_URL='turn:47.103.81.212:3478?transport=udp'
$env:VITE_PUBLIC_TURN_USERNAME='<turn-user>'
$env:VITE_PUBLIC_TURN_CREDENTIAL='<turn-password>'
$env:VITE_PUBLIC_NATIVE_GATE_TOKEN='<native-client-token>'
pnpm exec vite build
pnpm exec electron-builder --win portable --x64 --publish never `
  --config.npmRebuild=false --config.win.signAndEditExecutable=false
```

产物位于 `electron-release/1.0.1/DeskControl-1.0.1-portable.exe`。

> `VITE_PUBLIC_NATIVE_GATE_TOKEN` 只用于 Electron 生产构建，不能写进公开 H5 构建。公开 H5 构建时不要设置该变量，并设置 `VITE_APP_RELEASE_PROJECT_ISWEB=true`。

### Android

源码位于 `android/app/src/main`，采用无第三方运行库的原生 Java WebView 壳。仓库不包含 Gradle Wrapper；1.0.1 发布包使用 `aapt2 compile/link → javac → d8 → jar 加入 classes.dex → zipalign → apksigner` 离线工具链编译。重新构建时设置 `ANDROID_HOME` 指向含 Platform 35 与 Build-Tools 35.0.0 的 SDK，并使用 JDK 17。

发布前同步修改：

- `android/app/src/main/AndroidManifest.xml` 的 `versionCode`、`versionName`。
- `MainActivity.java` 中的 `START_URL`、`RELEASE_API`、`RELEASES_PAGE`（如仓库地址变化）。
- `res/raw/deskcontrol_root_ca.pem`（如服务器证书更换）。

签名使用 PKCS12 私钥，签名方案为 APK Signature Scheme v2/v3，目标 API 35。

## 版本发布流程

1. 修改根目录 `package.json` 与 Android Manifest 的版本号，Android `versionCode` 必须递增。
2. 更新本 README 的版本说明。
3. 提交并推送 `main`。
4. 创建 `vX.Y.Z` 标签和 GitHub Release。
5. 上传 `DeskControl-X.Y.Z-portable.exe` 与 `DeskControl-X.Y.Z-android.apk`。
6. GitHub Release 成为 `latest` 后，旧版桌面端和 Android App 启动时会自动提示新版本；用户也可在设置页手动检查。

更新检查读取 Release 的 `tag_name`、`body`、`assets[].browser_download_url`。桌面优先匹配 `.exe`，Android 优先匹配 `.apk`。

## 安全与数据说明

- 所有公网流量经 HTTPS/WSS/TLS；WebRTC 媒体由 DTLS-SRTP 端到端加密，Coturn 只转发加密包。
- Basic 认证与原生令牌保护的是入口，不替代 DeskControl 的设备代码和临时密码鉴权。
- Android App 将个人根证书打包在应用内，不修改系统信任库；根证书私钥仅保存在部署者本地。
- 服务器 TLS 证书为私有 CA 签发并绑定 IP，当前有效期至 2029-04-02；到期前需重新签发并更新 APK 内置根证书/服务器证书。
- 临时密码、入口密码、TURN 密码和签名密钥不得写入 README、Git 历史或公开 Issue。
- 正式对外提供服务前建议增加域名与公开可信证书、TOTP 多因素认证、登录限速、审计告警、短期 TURN 凭据与自动备份。

## 仓库结构

```text
deskcontrol/
├─ android/                 Android 原生 WebView 壳源码与内置 CA
├─ electron-main/           Electron 主进程、键鼠执行、更新检查、便携数据目录
├─ src/                     Vue 3 主控界面、H5、WebRTC、设置页更新入口
├─ server/                  云端后端源码（真实密钥不在仓库）
├─ build/                   DeskControl 应用图标
├─ public/                  favicon
├─ package.json             客户端版本与依赖（v1.0.1）
├─ electron-builder.json5   Windows portable 打包配置
├─ vite.config.ts           渲染器构建与本地开发代理
└─ README.md
```
