# DeskControl v1.1.4 一键部署

适用于全新 Linux x86_64 云服务器。默认以 Docker Compose 运行 MySQL、Redis、后端、Caddy 和 Coturn。

## 新服务器安装

推荐有公网域名的服务器，Caddy 会自动签发并续期 HTTPS 证书：

```bash
sudo bash install.sh --domain desk.example.com --email admin@example.com --name "我的 DeskControl"
```

只有公网 IP 时：

```bash
sudo bash install.sh --ip 203.0.113.10 --name "测试服务器"
```

安装后：

- 客户端/管理端地址：`https://desk.example.com`，或 IP 模式的 `https://203.0.113.10:8443`
- 管理员：`admin` / `123456`
- 首次登录只允许修改密码，新密码至少 8 位
- 注册默认关闭，改密后到“服务器设置”自行开放
- 云安全组需放行 TCP 80、443、8443，TCP/UDP 3478，UDP/TCP 49200–49250

每台新服务器会生成独立 `serverId`、数据库密码、Redis 密码、会话密钥和 TURN 凭据。数据库初始为空，不导入任何旧服务器数据。

## IP 模式证书

IP 模式为当前服务器生成独立私有 CA。下载 `https://IP:8443/deskcontrol-root-ca.crt`，在需要连接的 Windows/Android 设备上作为受信任根证书安装一次。公网域名模式直接使用系统信任，无需安装。

## 日常运维

```bash
sudo bash upgrade.sh
sudo bash reset-admin.sh '新的临时密码'
```

普通重启和升级保留数据。只有明确执行 `sudo bash reset-instance.sh --yes` 才会清空本服务器所有用户、设备和会话，并生成新的 `serverId`，管理员也会恢复为 `admin / 123456`。
