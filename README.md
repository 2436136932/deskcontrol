# DeskControl

DeskControl 是一套可自托管的远程桌面系统。Windows 电脑既可被控也可主控；Android 手机可作为主控端，也可在 Android 10 及以上系统中手动开启“被控模式”。

每个部署实例拥有独立的服务器身份、用户数据库、密钥和 TURN 服务，客户端不内置公共服务器。项目采用 MIT 许可证开源。

## 功能概览

- **自托管服务器**：每个实例独立存储用户、设备归属、登录会话和版本配置；支持 HTTPS、TURN 中继与管理员 Web 后台。
- **账号设备协作**：同一账号下的 Windows / Android 设备自动登记，在线设备可直接发起远程连接。
- **临时协助**：无需登录账号，输入设备代码和临时密码即可发起连接；临时密码支持手动、连接后自动或定时刷新。
- **Windows 客户端**：支持被控与主控、系统托盘、最小化到托盘、开机自启动、多服务器配置、软件内检查和下载更新。
- **Android 客户端**：支持主控屏幕、虚拟鼠标、手机输入法文字、快捷键与电脑键盘、软件内更新；另提供 Android 被控模式。
- **移动端手势**：远程画面支持二指捏合缩放（1× 原始大小至 3×）和平移；轻点左键、长按右键；提供半透明悬浮虚拟鼠标、固定在鼠标左上角的手机端独立光标，以及拖动到屏幕边缘时自动平移画面的寻边能力。
- **管理员 Web 控制台**：管理用户、设备、注册开关、服务器名称、登录失败锁定策略，以及查看内存、MySQL、Redis、日志并执行安全清理。

## 技术栈

| 模块 | 主要技术 |
| --- | --- |
| 客户端前端 | Vue 3、TypeScript、Vite、Pinia、Naive UI、socket.io-client、WebRTC |
| Windows 客户端 | Electron 33、Vite 多入口构建、nut.js、原生托盘/自启动/剪贴板/更新逻辑 |
| Android 客户端 | Java WebView 容器、离线打包的 Vue SPA、MediaProjection、AccessibilityService、DownloadManager |
| 服务端 | Node.js、TypeScript、Koa、koa-router、Sequelize、mysql2、Redis、Socket.IO |
| 实时通信 | WebRTC 屏幕采集与传输、DataChannel 输入事件、Socket.IO 信令、coturn TURN 中继 |
| 数据存储 | MySQL 8（账号、会话、设备、版本、服务器配置）、Redis 7（在线状态、限流、登录失败计数与锁定） |
| 部署与运维 | Docker Compose、Caddy、coturn、systemd、systemd-journald、Bash 安装/升级脚本 |
| 工程化 | pnpm、vue-tsc、ESLint（CI 正确性规则集）、tsx 单元测试、GitHub Actions、Windows 代码签名配置 |

## 架构概览

```text
Android / Windows 主控端                               Windows / Android 被控端
Vue 远控界面 + WebRTC                                 远端屏幕采集 + 输入注入
        │  HTTPS API（账户、设备、临时密码）              ▲
        │  Socket.IO 信令（offer/answer/candidate）        │ WebRTC 媒体 / DataChannel（P2P 或 TURN 中继）
        ▼                                                 │
             Caddy（HTTPS、静态 Web、反向代理 127.0.0.1:4300）
                                  │
                                  ▼
                     Koa + Socket.IO 后端
                      ├─ /dc/*          账户、设备、管理员与内存管理 API
                      ├─ /desk_user/*   旧客户端临时密码与在线设备兼容接口
                      ├─ /desk_version/* 版本检查
                      ├─ MySQL          用户、管理员、会话、设备、配置
                      └─ Redis          在线映射、频控、失败计数、锁定

管理员浏览器 ── HTTPS / Web 管理台 ──► Caddy ──► Web 静态资源 + /dc/admin/* API
```

- 屏幕画面和输入事件通过 WebRTC 在通信双方之间传输；后端只负责信令、账户和设备协调，不存储屏幕内容。
- TURN 使用临时 HMAC 凭据，客户端在 `/api/dc/server/info` 动态获取；跨 NAT 失败时由自托管 coturn 中继。
- 详细架构图与组件职责见 [doc/architecture.md](doc/architecture.md)。

## 部署指南

### 全新 Linux 云服务器

推荐使用常见 x86_64 Linux 发行版（如 Ubuntu / Debian）。发布包位于 [GitHub Releases](https://github.com/2436136932/deskcontrol/releases/latest)。

```bash
tar -xzf DeskControl-Server-*-linux-x64.tar.gz
cd DeskControl-Server-*/deploy/linux

# 推荐：使用公网域名，Caddy 自动申请并续期 Let's Encrypt 证书
sudo bash install.sh --domain desk.example.com --email admin@example.com --name "我的 DeskControl"

# 或只有公网 IP：部署脚本生成独立自签根证书
sudo bash install.sh --ip 203.0.113.10 --name "测试服务器"
```

安装脚本会安装/使用 Docker 与 Compose，启动隔离的 MySQL、Redis、后端、Caddy 和 coturn 容器，并为该实例生成独立的数据库密码、JWT 密钥、TURN 静态密钥与服务器 ID。

**云安全组 / 防火墙需按需放行：**

| 端口 | 协议 | 用途 |
| --- | --- | --- |
| 80 | TCP | Caddy HTTP 入口与 ACME 证书验证（域名模式） |
| 443 | TCP | 域名模式 HTTPS 与 WebSocket |
| 8443 | TCP | IP 模式 HTTPS、客户端及管理台入口 |
| 3478 | UDP/TCP | coturn STUN/TURN |
| 49200–49250 | UDP/TCP | coturn 中继端口范围 |

安装完成后按脚本输出访问管理台。全新实例默认管理员为 `admin / 123456`，首次登录强制修改为 8–64 位新密码；初始密码只在全新实例首次引导时有效。

#### 域名模式与 IP 模式

- **域名模式（推荐）**：将域名解析到服务器公网 IP，Caddy 自动申请受公网信任的 HTTPS 证书，Windows / Android 无需安装自签根证书。
- **IP 模式**：服务器生成实例专属根证书，浏览器首次访问可能提示证书不受系统信任；需要在使用的设备上信任该实例根证书。客户端不再内置固定 IP、固定证书指纹或固定 CA。

#### 服务器连接地址如何确定

管理台顶部显示并复制的“客户端连接地址”，就是部署时确定的规范公网地址，优先来自后端环境的 `DC_PUBLIC_URL`；新安装脚本会根据 `--domain` 或 `--ip` 自动设置它。客户端“添加服务器”时直接填写管理台复制的地址即可。

| 新服务器部署方式 | 安装命令示例 | 管理台显示 / 客户端填写 |
| --- | --- | --- |
| 自有域名 | `sudo bash install.sh --domain desk.example.com --email admin@example.com` | `https://desk.example.com` |
| 使用 sslip.io 泛解析域名 | `sudo bash install.sh --domain 97.94.11.42.sslip.io --email admin@example.com` | `https://97.94.11.42.sslip.io` |
| 仅公网 IP（自签证书） | `sudo bash install.sh --ip 97.94.11.42 --name "测试服务器"` | `https://97.94.11.42:8443` |

以上示例中的 `97.94.11.42` 应替换为新服务器的真实公网 IPv4（四段均在 0–255 范围内）。不同服务器的 IP 不同，不能用旧服务器的 IP 或旧服务器专属的 sslip.io 域名连接新服务器；迁移时若继续使用原自有域名，需要把该域名的 DNS 记录改到新服务器 IP。

关于 `sslip.io`：

- 它是第三方提供的通配 DNS 服务，不是本项目自带或运营的域名。域名中的 IPv4 部分会被解析成对应服务器 IP，例如 `97.94.11.42.sslip.io` 解析到 `97.94.11.42`。
- 只有安装时明确使用 `--domain 97.94.11.42.sslip.io`，项目才会按域名模式为该地址申请 HTTPS 证书并显示它。只写 `--ip 97.94.11.42` 时，规范地址仍是 `https://97.94.11.42:8443`，安装脚本不会擅自选择 sslip.io。
- 使用 sslip.io 域名模式要求该公网 IP 的 TCP 80、443 可从公网访问，以便 Caddy 完成域名验证和 HTTPS 证书签发。该方式依赖第三方 DNS 的可用性，仅建议测试或临时使用；长期使用推荐自己的域名。

如果前面还有自己的反向代理或云负载均衡终止 HTTPS，则把后端环境变量 `DC_PUBLIC_URL` 设置为用户最终访问的源站，例如 `https://desktop.example.com` 或自建 443 反代的 `https://97.94.11.42`。管理台不会自行猜测端口或域名；配置了该变量就显示它，未配置的旧部署才回退显示管理员当前打开管理台所用的源站。当前部署使用的 `https://47.103.81.212.sslip.io` 就是显式配置的结果。

可使用自己的反向代理或云负载均衡终止 HTTPS，只需转发到后端 `127.0.0.1:4300`，并确保 `/api` 前缀被剥离、`/socket.io` 支持 WebSocket 升级、保留 `X-Real-IP` / `X-Forwarded-Proto` 请求头。Web 管理台静态文件位于部署包的 `deploy/linux/web/`。

#### 升级、重置与运维

- 常规升级：`sudo bash upgrade.sh`，保留数据库与实例密钥。升级前建议备份 MySQL 数据卷、`.env`、证书和 `runtime/` 下的 TURN/Caddy 配置。
- 重置实例：`sudo bash reset-instance.sh --yes` 会清空账号、设备和会话，属于破坏性操作。
- 重置管理员密码：`sudo bash reset-admin.sh '新的临时密码'`。
- 容器式部署中，内存管理的 `docker stats`、systemd journald 日志和日志压缩能力取决于后端是否可访问宿主机 Docker / journald；不可用时会明确显示能力不可用，不影响账户与远控功能。

更详细的部署、环境变量和流程见 [deploy/linux/README.md](deploy/linux/README.md) 与 [doc/README.md](doc/README.md)。

### 选择客户端

从 [GitHub Releases](https://github.com/2436136932/deskcontrol/releases/latest) 下载：

- Windows 便携版：`DeskControl-<version>-portable.exe`，可主控也可被控。
- Android 客户端：`DeskControl-<version>-android.apk`，包含主控端与 Android 被控模式。
- 服务端部署包：`DeskControl-Server-<version>-linux-x64.tar.gz`。

Android 客户端可直接使用公网受信任的 HTTPS 地址（如域名模式）。若使用实例自签 IP 证书，需要由设备所有者手动安装服务器根证书；Android 仅在系统安全设置中安装为 CA 证书后生效，应用不内置任何固定 CA。

### 源码构建

要求 Node.js 22、pnpm 9+。根项目负责客户端、Web 管理台和 Electron 主进程；`server/` 为独立后端包。

```bash
# 客户端 / Web 管理台
pnpm install
pnpm run typecheck
pnpm run lint:ci
pnpm run build:admin     # 输出 dist-admin
pnpm run build:mobile    # 输出 dist-mobile
pnpm run build:prod      # 输出 dist（Windows 渲染资源与 Electron 主进程）

# 服务端
cd server
pnpm install --ignore-scripts --frozen-lockfile
pnpm run typecheck
pnpm test
pnpm run build           # 输出 server/dist
```

- Android APK 使用 JDK 17、Android SDK Platform 35 与 Build-Tools 35.0.0 构建，源码位于 `android/`，离线前端资源来自 `dist-mobile/`。
- Windows 打包使用 `electron-builder`。受信任发布可在环境或 CI secrets 中提供 `CSC_LINK` / `WIN_CSC_LINK` 与 `CSC_KEY_PASSWORD` / `WIN_CSC_KEY_PASSWORD`。本地自签证书签名的包只在信任该证书的设备上有效，不等同于商业 CA 签名。
- 服务端通过进程环境变量读取 `DC_JWT_SECRET`、`DC_MYSQL_*`、`DC_REDIS_*`、`DC_TURN_URLS`、`DC_TURN_STATIC_SECRET`、`DC_TURN_TTL` 与 `DC_PUBLIC_URL`（Docker Compose 部署时由部署目录的 `.env` 注入容器）。旧固定 `DC_TURN_USERNAME` / `DC_TURN_CREDENTIAL` 已废弃。安装脚本会根据域名或 IP 模式自动写入规范地址：域名模式为 `https://你的域名`，IP 模式为 `https://公网IP:8443`；旧部署可手动在环境文件中配置 `DC_PUBLIC_URL`。
- 仓库不包含任何真实部署密钥、服务器私钥或管理员密码。

## 使用说明

### 首次连接服务器

客户端不预置云服务器。首次启动手动填写并保存自己的服务器地址，例如：

```text
https://desk.example.com
https://203.0.113.10:8443
```

可以保存并切换多个服务器；各服务器独立保存登录状态。若同一网址部署了全新服务器实例，客户端通过新的服务器 ID 识别并清除旧登录状态。

### 方式一：使用自己的账号设备

1. 管理员在 Web 管理台开放注册，或直接创建普通用户。
2. Windows / Android 客户端使用用户名和密码登录，不需要邮箱、手机号或验证码。
3. 登录后设备自动登记到当前账号，并出现在同账号的“我的设备”列表。
4. 在线设备可直接点击“连接”，无需设备代码和临时密码。
5. 每个普通账号默认最多 5 台设备，管理员可逐账号调整为 1–100 台。
6. 退出登录不删除设备；只有用户或管理员明确移除设备才释放配额。

### 方式二：临时协助（不登录账号）

在客户端手动保存服务器地址，输入目标设备的设备代码和临时密码即可直接连接，权限与正常远控一致，没有额外的被控端二次确认。

被控端使用者可在“临时协助规则”中管理 8 位临时密码：

- 手动随机刷新或自定义恰好 8 位的密码；
- 手动更新、每次成功连接后自动更新、每 N 分钟定时更新；
- 刷新只影响后续新连接，不中断已经建立的会话；
- 目标设备被停用、删除或离线时，自有设备连接与临时协助均不可用。

### Windows 客户端

- 登录后本机自动登记为当前账号设备并保持在线；退出账号只切换账号视角，本机设备代码与临时密码仍可用于临时协助。
- 设置中可配置开机自启动（默认关闭）、临时密码与刷新规则、连接参数。
- 默认最小化或关闭窗口时隐藏到右下角系统托盘并保持在线；单击托盘图标恢复窗口，托盘菜单可真正退出。
- 软件内检查更新：发现新版本后可下载并在任务栏显示进度，完成后替换旧便携版并重启到新版本。

### Android 客户端

- 主控端可保存多个服务器、登录账号查看同账号设备，也可用设备代码和临时密码连接。
- 远控界面左侧为完整远程桌面，右侧为固定操作栏：返回、操作、键盘、鼠标。操作面板提供画质、连接参数、结束控制等；输入面板提供手机键盘、快捷键和电脑键盘。
- **远程画面手势**：未放大时轻点左键、长按右键、单指移动远端光标；二指捏合缩放（1×–3×，最小为原尺寸，松手保持倍率，捏回 1× 复位）；放大后单指拖动平移画面，轻点/长按仍左键/右键。
- **悬浮虚拟鼠标**：点击右侧栏“鼠标”打开半透明白色大鼠标。它是一个只在手机端显示的独立虚拟鼠标：黄色小箭头光标固定在大鼠标外框的左上角外侧，箭头与半透明外框之间保留约 8px 的可见间隙，不会贴在一起；光标随大鼠标一起移动，热点就是箭头尖端。被控电脑自己的白色光标不会因拖动大鼠标而实时移动。
  - 拖住下方 2×4 共 8 个点可拖动整个大鼠标。大鼠标可在手机屏幕内任意移动（可覆盖右侧栏）；这是手机端虚拟鼠标的位置，不是远端电脑光标位置。八点拖动全程不向远端发送 `mouseMove`，也不按任何键。
  - **边缘平移寻边**：当大鼠标被手机屏幕边界挡住、手指仍继续向右拖时，远端画面向左平移，把更靠右的远端内容送到左上角光标下；向左/上/下拖到边界后同理，分别把画面向右/下/上平移。因此无论 1× 全览还是放大后的局部视图，都能透过左上角光标指到远端桌面的最右、最下边缘及四个角落；反向拖离边界时大鼠标先正常移回。画面放大后，贴边平移会按倍率适度加速，减少反复滑动次数。
  - 轻点或双击滚轮左侧区域时，才把真实远端光标定位到手机端虚拟鼠标左上角箭头指向的坐标并执行单击或双击。按住左侧区域再拖动时，整个大鼠标随手指移动、左上角光标固定不变，真实远端光标在按住期间同步移动并在松开时释放，可正常框选或拖窗口。
  - 滚轮右侧为右键：按下时先将远端光标定位到左上角箭头所指位置，再发送右键。滚轮上半上滑、下半下滑，点按滚动一格，长按连续滚动，松手停止；滚动同样发生在箭头指向的位置。
  - 关闭虚拟鼠标（再次点击右侧栏“鼠标”、点击返回或切换到其他面板）会移除手机端虚拟鼠标与黄色光标，并自动恢复打开鼠标之前的缩放倍率与平移位置；鼠标模式内自动寻边以及手动双指缩放/平移造成的全部画面变化都会一并还原。
- 文字输入支持手机输入法 Unicode 文本及退格/回车；快捷键使用完整组合键事件。
- 内置更新：应用内通过系统 DownloadManager 下载新版 APK 并拉起系统安装器；首次可能需授权“安装未知应用”。

#### Android 被控模式

适用于 Android 10 及以上的手机，手动开启，不提供开机自启，不需要 Root：

1. 添加并保存服务器后，点击“去开启”，在系统设置 → 无障碍中手动启用 DeskControl 无障碍服务。
2. 返回应用点击“开始共享”，确认系统屏幕共享授权；Android 前台服务会持续显示共享通知。
3. 保持手机解锁和前台服务运行；可在应用内随时“停止共享”。进程结束或重启后需重新手动开启。

实现使用官方 `MediaProjection` 采集屏幕、`AccessibilityService` 分发手势与文本。受 `FLAG_SECURE` 保护的页面（如部分银行页面）、系统安全弹窗和锁屏密码界面无法显示或操作。当前不包含声音和文件传输。

## Web 管理台

管理台由每个服务器直接提供，地址为服务器根地址，仅管理员可登录。默认只有设备管理、用户管理、内存管理、服务器设置四个页签，管理员登录后全部请求使用 Bearer 令牌。

- **用户管理**：新建、搜索、启用/停用、逐账号设备配额、重置密码、删除。
- **连接地址**：管理员登录后，页面顶部显示服务器规范的公网客户端连接地址，点击“复制地址”即可复制给客户端使用。地址优先取部署时写入的 `DC_PUBLIC_URL`：域名模式为 `https://你的域名`（默认 HTTPS 443 端口，不写 `:8443`），IP 模式为 `https://公网IP:8443`；因此即使管理员从旧 IP 入口登录，也会显示并复制安装时确定的推荐地址。若旧部署没有配置 `DC_PUBLIC_URL`，则回退显示当前管理台的访问源站。不同服务器按各自部署的域名或 IP 显示。
- **设备管理**：查看全部已归属与匿名临时设备，重命名、停用/启用、踢下线、删除身份；停用或踢下线会让连接立即失效，踢下线默认冷却 30 秒。
- **服务器设置**：注册开关、服务器显示名称、登录失败锁定策略、查看服务器 ID/协议版本；管理员可修改自己的用户名和密码，修改后保留当前会话、撤销其他管理会话。
- **登录失败保护**：普通用户登录、管理员登录、临时设备密码校验均有 Redis 连续失败计数与定时锁定；管理员可在“服务器设置”配置连续输错次数（1–20）与锁定时长（1–1440 分钟）。登录成功或锁定期结束后自动清零。
- **内存管理**：
  - 查看主机内存/Swap/缓存/负载/磁盘、后端 Node 进程 RSS/Heap、Docker 容器内存与 CPU、Redis 内存/碎片率/Key/连接数、MySQL 连接/Buffer Pool/会话/数据表大小、日志占用。
  - Redis：`MEMORY PURGE` 释放空闲碎片；清理限流、在线状态等临时键（不删除账号、会话、登录失败计数和锁定策略）。
  - MySQL：清理过期或已撤销会话；对 `dc_` / `desk_` 业务表执行 `OPTIMIZE TABLE` 整理碎片。
  - 日志：在线查看后端 journald、Caddy 访问日志和 coturn/MySQL/Redis 容器日志；按指定保留上限（16–2048MB）轮转清理系统 journald 日志。Caddy 访问日志由自身按 5MB 自动轮转。
  - 所有清理操作都需要管理员确认，系统命令通过固定程序与参数数组执行，不接受任意 shell 输入。

## 安全设计

- **账号密码**：用户与管理员密码使用随机盐 `scrypt` 哈希存储，不保存明文。
- **登录会话**：随机不透明令牌，数据库仅保存 SHA-256 摘要，带有效期且可撤销；退出、停用账号、重置密码或修改管理员凭据会使相关旧会话失效。
- **临时密码**：被控端本地保存管理凭据散列；远程临时密码为 8 位随机值，支持到期自动轮换；旧的无鉴权改密接口已禁用。
- **防暴力破解**：登录失败计数与锁定存于 Redis；临时设备密码校验纳入同一策略。
- **接口与公开信息**：`/dc/server/info` 按 IP 频控；TURN 密钥只在服务端，客户端只收到短期凭据。
- **TURN 隔离**：coturn 使用 `use-auth-secret`，默认 1 小时 HMAC-SHA1 临时凭据，并配置 `denied-peer-ip` 禁止中继到回环、私网、链路本地、多播和保留地址。
- **客户端信任**：客户端不硬编码服务器 IP、证书指纹、固定 CA 或网关入口令牌；只信任用户配置的服务器与系统信任链。
- **内存管理权限**：管理接口全部验证管理员会话；清理动作有固定白名单，不暴露 Redis `FLUSHALL`、任意 SQL 或任意命令执行。
- **依赖与构建**：服务端依赖精简，保留最小安全单元测试与 CI；上游许可证和归属见下文。

漏洞报告与安全策略见 [SECURITY.md](SECURITY.md)。

## 数据、隐私与使用合规

- **自托管与数据位置**：账号、设备名称/代码、归属关系、会话摘要、临时密码规则保存在你部署的 MySQL；在线状态、限流和登录失败计数保存在你的 Redis。项目不向项目作者或第三方运营服务器上传遥测、账号或屏幕数据。
- **远程画面与输入**：屏幕媒体和输入事件通过 WebRTC 在设备间传输，必要时经你自托管 TURN 中继；业务后端不保存屏幕内容。被控端会执行主控端发来的键鼠、文本和触控输入。
- **日志中的信息**：服务日志可能包含访问 IP、时间、接口路径、设备标识等运行数据；管理员可在“内存管理”查看和清理日志。部署者应配置合理的日志保留周期、主机访问权限与备份策略，避免泄露或无限增长。
- **合法授权使用**：远程控制功能仅用于你拥有或已获明确授权的设备与账号。临时密码等同于连接该设备的权限，请勿泄露给未授权人员。远程查看可能接触他人隐私、商业秘密或受保护数据，部署者和使用者应遵守所在地区法律法规、组织安全制度及数据保护要求。
- **Android 敏感权限**：屏幕共享仅在用户每次手动确认后启用，前台服务持续通知；无障碍服务仅用于把已授权会话中的点击、手势、按键和文本注入当前界面。用户可随时停止共享或撤销权限。Android 系统限制区域、受保护页面和锁屏内容可能无法采集或操作。
- **第三方组件与商标**：Windows、Android、Electron、Docker、MySQL、Redis、Caddy、coturn 等名称与技术归各自权利人所有；使用前请遵守对应开源许可证或服务条款。本项目不绕过系统安全机制，不提供隐藏运行或绕过系统授权确认的能力。

## 开源许可与致谢

本项目采用 [MIT License](LICENSE) 开源。

本项目基于 `galaxy-s10/billd-desk`（MIT）以及其他开源项目改造；上游版权声明保留在 [LICENSE](LICENSE) 中。第三方依赖遵循各自许可证，详见依赖清单及对应项目仓库。

版本变更记录统一保存在 [CHANGELOG.md](CHANGELOG.md)；本 README 只说明当前项目的部署、使用、技术与合规信息。

## 目录结构

```text
src/                  Vue 客户端、Web 管理台、移动端远控界面
electron-main/        Electron 主进程：托盘、输入注入、屏幕采集、软件内更新
android/              Android Java 容器、MediaProjection / AccessibilityService
server/               Koa 后端、Socket.IO、Sequelize、Redis 与安全单测
deploy/linux/         Docker Compose、Caddy、coturn、安装/升级/重置脚本与 Web 构建
doc/                  架构图、构建说明与界面截图
.github/workflows/    CI 与 Windows 签名构建工作流
```
