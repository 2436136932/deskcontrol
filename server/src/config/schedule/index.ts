export const initSchedule = () => {
  // DeskControl 不使用旧版 SRS/腾讯云直播功能。这些定时任务在缺少 SRS 地址时
  // 会产生未处理的 Promise 拒绝并导致进程退出，从而中断 WebSocket 信令。
  // 保留空实现，避免旧任务在桌面远控实例上运行。
};
