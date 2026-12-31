import { IPC_EVENT } from '@/event';
import { ipcRenderer, ipcRendererInvoke } from '@/utils';

const FALLBACK_KEY = 'deskcontrol.installationId';
const HEX64 = /^[a-f0-9]{64}$/;

function normalize(value: unknown) {
  const text = String(value || '').trim().toLowerCase();
  return HEX64.test(text) ? text : '';
}

function randomHex64() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (item) => item.toString(16).padStart(2, '0')).join('');
}

function requestId() {
  return `device-identity-${Date.now()}`;
}

async function invokeElectron(channel: string) {
  const res: any = await ipcRendererInvoke({
    windowId: 0,
    channel,
    requestId: requestId(),
    data: {},
  });
  if (res?.code !== 0) throw new Error(res?.msg || '本机设备身份存储失败');
  const value = normalize(res?.data?.installationId);
  if (!value) throw new Error('本机设备身份存储返回无效');
  return value;
}

/** 获取原生持久化的安装身份；只有 Electron/Android 原生存储不可用时才退回浏览器本地存储。 */
export async function getInstallationId(): Promise<string> {
  const android = (window as any).DeskControlApp;
  if (android?.getInstallationId) {
    const value = normalize(android.getInstallationId());
    if (!value) throw new Error('Android 本机设备身份存储返回无效');
    return value;
  }
  if (ipcRenderer) return invokeElectron(IPC_EVENT.getDeviceInstallationId);
  let value = normalize(localStorage.getItem(FALLBACK_KEY));
  if (!value) {
    value = randomHex64();
    localStorage.setItem(FALLBACK_KEY, value);
  }
  return value;
}

/** 仅在用户显式重置设备身份时调用，生成新的安装身份。 */
export async function resetInstallationId(): Promise<string> {
  const android = (window as any).DeskControlApp;
  if (android?.resetInstallationId) {
    const value = normalize(android.resetInstallationId());
    if (!value) throw new Error('Android 本机设备身份重置失败');
    return value;
  }
  if (ipcRenderer) return invokeElectron(IPC_EVENT.resetDeviceInstallationId);
  const value = randomHex64();
  localStorage.setItem(FALLBACK_KEY, value);
  return value;
}

export function serverIdentityKey(profile?: { origin?: string; serverId?: string } | null) {
  if (!profile?.origin || !profile?.serverId) return '';
  return `${profile.origin}|${profile.serverId}`;
}
