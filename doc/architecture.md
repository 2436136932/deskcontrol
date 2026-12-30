# DeskControl 架构

```mermaid
flowchart LR
  subgraph Phone[Android 主控端]
    UI[Vue 远控界面<br/>虚拟鼠标 / 手机键盘 / 快捷键]
    WRTC1[WebRTC 发送输入]
  end
  subgraph PC[Windows 被控端 / 主控端]
    EMain[Electron 主进程<br/>nut-js 输入注入 / 托盘 / 软件内更新]
    Renderer[Vue 远控窗口]
  end
  subgraph Cloud[自托管服务端 Linux/Docker]
    Koa[Koa API<br/>account / deskVersion]
    WS[Socket.IO 信令]
    DB[(MySQL)]
    Redis[(Redis<br/>会话 / 设备在线 / 频控 / 登录锁定)]
    TURN[coturn<br/>use-auth-secret]
    Web[Web 管理员后台]
  end
  UI --> WRTC1
  WRTC1 -- "信令: Socket.IO" --> WS
  Renderer -- "HTTPS API" --> Koa
  Renderer -- "offer/answer/candidate" --> WS
  WS --> DB
  WS --> Redis
  Koa --> DB
  Koa --> Redis
  Koa -- "HMAC 临时凭据" --> TURN
  WRTC1 -- "打洞或中继 WebRTC 音视频/DataChannel" --> Renderer
  Renderer -- "IPC 输入事件" --> EMain
  Web --> Koa
```

## 组件说明

- **客户端**：Vue 3 渲染远控窗口；Electron 主进程负责屏幕采集、WebRTC、nut-js 键鼠注入、托盘、开机自启动和软件内更新。Android 使用 WebView 渲染同一套移动端 UI，原生层负责屏幕采集与无障碍手势输入。
- **服务端**：显式注册 `account`、`deskUser` 兼容路由与 `deskVersion`。账户 API 包含用户登录、设备归属、设备配额、临时密码、管理员登录与设置；`deskUser` 仅保留临时密码校验、在线 socket 查询等远控兼容接口；版本 API 提供客户端版本检查。
- **信令**：Socket.IO 只转发远控所需的 `billdDeskJoin`、`billdDeskUpdateUser`、`billdDeskStartRemote`、`billdDeskBehavior` 以及 native WebRTC offer/answer/candidate，不再携带直播业务。
- **存储**：MySQL 保存账号、管理员、设备归属、会话摘要和版本配置；Redis 保存设备在线 socket 映射、登录失败计数、锁定标记与接口频控。
- **TURN**：客户端从 `/dc/server/info` 获取短期用户名与 HMAC 凭据，中继服务不接收固定静态密码。
- **安全边界**：所有服务器地址由用户输入并保存；客户端不内置云端 IP、证书指纹或入口令牌。生产部署通过 HTTPS、防火墙和独立随机密钥隔离实例。
