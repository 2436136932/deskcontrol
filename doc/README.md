# DeskControl 构建与开发文档

## 环境

- Node.js 22
- pnpm 9+
- Windows 打包需要 Electron 33 与 electron-builder
- Android APK 打包需要 JDK 17、Android SDK Platform 35 与 Build-Tools 35.0.0

## 常用命令

```bash
pnpm install
pnpm run typecheck
pnpm run lint
pnpm run build:admin
pnpm run build:mobile
pnpm run build:prod
```

服务端：

```bash
cd server
pnpm install --ignore-scripts
pnpm run typecheck
pnpm test
pnpm run build
```

## 配置

- 客户端不预设公共服务器，用户在登录页填写自己的 HTTPS 地址。
- 服务端只需要 `DC_JWT_SECRET`、`DC_MYSQL_*`、`DC_REDIS_*` 三项运行密钥。
- TURN 部署使用 `DC_TURN_URLS`、`DC_TURN_STATIC_SECRET` 与可选的 `DC_TURN_TTL`；服务端在 `/dc/server/info` 请求时签发临时用户名和 HMAC 凭据。
- 旧的固定 `DC_TURN_USERNAME`/`DC_TURN_CREDENTIAL` 配置已废弃。升级旧部署时请重新生成 `runtime/turnserver.conf`，改用 `use-auth-secret` 和 `static-auth-secret`。

## 目录

- `src/`：Vue 客户端、Web 管理端、Android WebView 前端。
- `electron-main/`：Windows 主进程、系统托盘、输入注入、软件内更新。
- `android/`：Android 壳、MediaProjection 采集与 AccessibilityService 输入。
- `server/`：Koa + Sequelize + Socket.IO 服务端。
- `deploy/linux/`：Docker Compose、Caddy、coturn、安装与重置脚本。
- `doc/`：架构与构建文档。
- `doc/screenshots/`：移动端界面截图。

## Windows 代码签名

electron-builder 读取以下 CI secrets：

```text
CSC_LINK / WIN_CSC_LINK           Base64 PFX 或证书地址
CSC_KEY_PASSWORD / WIN_CSC_KEY_PASSWORD
```

在受信任证书可用时，构建步骤开启签名；没有证书的本地测试包会保持未签名状态。
