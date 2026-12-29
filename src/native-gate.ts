// Electron 主进程与渲染器共享的构建时入口令牌；不要写入公开 H5 构建。
const clientEnv =
  (import.meta as ImportMeta & { env?: Record<string, string | undefined> })
    .env || {};

export const NATIVE_GATE_TOKEN = clientEnv.VITE_PUBLIC_NATIVE_GATE_TOKEN || '';
