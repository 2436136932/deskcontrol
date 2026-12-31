import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { platform } from 'process';

import {
  app,
  BrowserWindow,
  clipboard,
  desktopCapturer,
  dialog,
  ipcMain,
  Menu,
  net,
  powerMonitor,
  powerSaveBlocker,
  screen,
  shell,
  Tray,
  nativeImage,
} from 'electron';

import { IPC_EVENT } from '../src/event';
import { WINDOW_ID_ENUM } from '../src/pure-constant';

import type { nutjsTs } from './types';
import type { IIpcRendererData } from '../src/pure-interface';

const nutjs: nutjsTs = require('@nut-tree-fork/nut-js');

// 该版本electron所对应的node版本
console.log('process.version', process.version);
// electron版本
console.log('process.versions.electron', process.versions.electron);
// abi版本
console.log('process.versions.modules', process.versions.modules);

if (platform === 'darwin') {
  console.log('运行在 macOS 上');
} else if (platform === 'linux') {
  console.log('运行在 Linux 上');
} else if (platform === 'win32') {
  console.log('运行在 Windows 上');
} else {
  console.log(`运行在: ${platform}上`);
}

// https://www.electronjs.org/zh/docs/latest/tutorial/security#%E9%9A%94%E7%A6%BB%E4%B8%8D%E5%8F%97%E4%BF%A1%E4%BB%BB%E7%9A%84%E5%86%85%E5%AE%B9
process.env['ELECTRON_DISABLE_SECURITY_WARNINGS'] = 'true';

process.env.DIST = path.join(__dirname, '../dist');
process.env.VITE_PUBLIC = app.isPackaged
  ? process.env.DIST
  : path.join(process.env.DIST, '../public');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const windowNormalParams = { width: 1100, height: 720 };

function showMainWindow(win: BrowserWindow) {
  if (!win || win.isDestroyed()) return;
  win.setSkipTaskbar(false);
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createAppTray(mainWindow: BrowserWindow) {
  if (appTray) return true;
  try {
    const iconCandidates = [
      path.join(process.env.DIST as string, 'favicon.ico'),
      path.join(__dirname, '../public/favicon.ico'),
      path.join(__dirname, '../build/icons/icon.ico'),
    ];
    let icon = nativeImage.createEmpty();
    for (const iconPath of iconCandidates) {
      const candidate = nativeImage.createFromPath(iconPath);
      if (!candidate.isEmpty()) {
        icon = candidate;
        break;
      }
    }
    if (icon.isEmpty()) throw new Error('托盘图标资源缺失');
    appTray = new Tray(icon);
    appTray.setToolTip('DeskControl');
    appTray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: '打开 DeskControl',
          click: () => showMainWindow(mainWindow),
        },
        { type: 'separator' },
        {
          label: '退出 DeskControl',
          click: () => {
            appTray?.destroy();
            appTray = null;
            app.quit();
          },
        },
      ])
    );
    appTray.on('click', () => showMainWindow(mainWindow));
    appTray.on('double-click', () => showMainWindow(mainWindow));
    return true;
  } catch (error) {
    console.log('创建系统托盘失败', error);
    appTray = null;
    return false;
  }
}

function readAutoStartState() {
  if (platform !== 'win32') return false;
  const executable = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  // 便携版解压后的进程路径与注册表 Run 项写入的外层 exe 路径不同，
  // 查询时必须传入同一路径和参数，否则会误判为未开启。
  const settings = app.getLoginItemSettings({ path: executable, args: [] });
  return Boolean(
    settings.openAtLogin && settings.executableWillLaunchAtLogin !== false
  );
}

try {
  // 远程输入不再需要 nut-js 默认的 300ms 按键延迟。
  nutjs.keyboard.config.autoDelayMs = 0;
  (nutjs.keyboard as any).providerRegistry?.getKeyboard()?.setKeyboardDelay(0);
} catch (error) {
  console.log('设置键盘输入延迟失败', error);
}

let keyboardTaskQueue: Promise<void> = Promise.resolve();
let textPasteSequence = 0;

function enqueueKeyboardTask(task: () => Promise<unknown>) {
  const run = keyboardTaskQueue.then(
    async () => {
      await task();
    },
    async () => {
      await task();
    }
  );
  keyboardTaskQueue = run.catch(() => undefined);
  return run;
}

async function pasteTextToHost(text: string) {
  if (!text) return;
  const sequence = ++textPasteSequence;
  const previous = clipboard.readText();
  clipboard.writeText(text);
  // 使用剪贴板粘贴整段文本，兼容中文、表情和手机输入法提交的整词内容。
  // 数值与 @nut-tree-fork/shared 的 Key.LeftControl / Key.V 一致；
  // 直接使用数值避免把整个 shared 运行时打进主进程包。
  await nutjs.keyboard.type(103 as any, 90 as any);
  await new Promise((resolve) => setTimeout(resolve, 60));
  if (sequence === textPasteSequence && clipboard.readText() === text) {
    clipboard.writeText(previous);
  }
}

let winBounds: Electron.Rectangle | null;
const mainWindowId = WINDOW_ID_ENUM.remote;
const windowMap = new Map<number, BrowserWindow>();
let appTray: Tray | null = null;
const appName = app.getName();
const RELEASE_API_URL =
  'https://api.github.com/repos/2436136932/deskcontrol/releases/latest';
const RELEASES_PAGE =
  'https://github.com/2436136932/deskcontrol/releases/latest';
let appUpdateCheck: Promise<Record<string, unknown>> | null = null;
type AppUpdateProgress = {
  status: 'idle' | 'downloading' | 'installing' | 'error';
  version?: string;
  receivedBytes?: number;
  totalBytes?: number;
  percent?: number | null;
  message?: string;
};
let currentAppUpdateProgress: AppUpdateProgress = { status: 'idle' };

function emitAppUpdateProgress(win: BrowserWindow | undefined, progress: AppUpdateProgress) {
  currentAppUpdateProgress = progress;
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
    win.webContents.send(IPC_EVENT.updateProgress, progress);
  }
}

if (!app.isPackaged) {
  // 本地开发时把 Electron 配置、缓存与设备信息一并留在项目目录内。
  const localUserData = path.join(
    __dirname,
    '..',
    '.selfhost',
    'data',
    'client-profile'
  );
  fs.mkdirSync(localUserData, { recursive: true });
  app.setPath('userData', localUserData);
} else if (process.env.PORTABLE_EXECUTABLE_DIR) {
  // 便携版把配置、缓存和日志放在 exe 同级目录，避免写入系统盘用户目录。
  try {
    const portableUserData = path.join(
      process.env.PORTABLE_EXECUTABLE_DIR,
      'DeskControl-data'
    );
    fs.mkdirSync(portableUserData, { recursive: true });
    app.setPath('userData', portableUserData);
  } catch (error) {
    console.log('便携数据目录不可写，使用系统默认目录', error);
  }
}

// 安装身份独立于便携数据目录和 WebView 缓存，使用系统级应用数据目录，
// 这样移动便携 EXE、清理 EXE 同级缓存或退出账号都不会改变这台设备的身份。
const deviceIdentityDir = app.isPackaged
  ? path.join(app.getPath('appData'), 'DeskControl')
  : path.join(__dirname, '..', '.selfhost', 'data', 'client-profile');
const deviceIdentityFile = path.join(deviceIdentityDir, 'device-identity.json');

function readOrCreateInstallationId(reset = false) {
  let current = '';
  if (!reset) {
    try {
      const parsed = JSON.parse(fs.readFileSync(deviceIdentityFile, 'utf8'));
      const value = String(parsed?.installationId || '').trim().toLowerCase();
      if (/^[a-f0-9]{64}$/.test(value)) current = value;
    } catch (error) {
      // 首次启动或文件损坏时重新生成。
    }
  }
  if (!current) {
    current = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(deviceIdentityDir, { recursive: true });
    const tempFile = `${deviceIdentityFile}.${process.pid}.tmp`;
    fs.writeFileSync(
      tempFile,
      JSON.stringify({ installationId: current, updatedAt: new Date().toISOString() }),
      { mode: 0o600 }
    );
    fs.renameSync(tempFile, deviceIdentityFile);
  }
  return current;
}

function normalizeVersion(version: string) {
  return String(version || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0];
}

function compareVersions(left: string, right: string) {
  const a = normalizeVersion(left)
    .split('.')
    .map((item) => {
      const value = parseInt(item.replace(/[^0-9].*$/, ''), 10);
      return Number.isFinite(value) ? value : 0;
    });
  const b = normalizeVersion(right)
    .split('.')
    .map((item) => {
      const value = parseInt(item.replace(/[^0-9].*$/, ''), 10);
      return Number.isFinite(value) ? value : 0;
    });
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const av = a[index] || 0;
    const bv = b[index] || 0;
    if (av !== bv) return av > bv ? 1 : -1;
  }
  return 0;
}

async function downloadAppUpdate(
  downloadUrl: string,
  targetPath: string,
  version: string,
  win?: BrowserWindow
) {
  const sendProgress = (
    receivedBytes: number,
    totalBytes: number
  ) => {
    const percent =
      totalBytes > 0
        ? Math.min(100, Math.max(0, (receivedBytes / totalBytes) * 100))
        : null;
    emitAppUpdateProgress(win, {
      status: 'downloading',
      version,
      receivedBytes,
      totalBytes: Math.max(0, totalBytes),
      percent,
      message: totalBytes > 0 ? '正在下载更新包…' : '正在下载更新包（等待服务器返回总大小）…',
    });
  };
  emitAppUpdateProgress(win, {
    status: 'downloading',
    version,
    receivedBytes: 0,
    totalBytes: 0,
    percent: null,
    message: '正在连接更新服务器…',
  });
  const response = await net.fetch(downloadUrl, {
    headers: { 'User-Agent': `DeskControl/${app.getVersion()}` },
    cache: 'no-store',
  });
  if (!response.ok || !response.body) throw new Error(`下载更新 HTTP ${response.status}`);
  const total = Number(response.headers.get('content-length') || 0);
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let received = 0;
  let lastSentAt = 0;
  let lastPercent = -1;
  sendProgress(0, total);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
    received += value.length;
    if (total > 0 && win && !win.isDestroyed()) win.setProgressBar(Math.min(1, received / total));
    const percent = total > 0 ? Math.min(100, (received / total) * 100) : null;
    const now = Date.now();
    if (now - lastSentAt >= 90 || (percent !== null && Math.abs(percent - lastPercent) >= 1)) {
      sendProgress(received, total);
      lastSentAt = now;
      lastPercent = percent ?? -1;
    }
  }
  const buffer = Buffer.concat(chunks);
  if (buffer.length < 1024 * 1024) throw new Error('下载的更新包不完整');
  await fs.promises.writeFile(targetPath, buffer);
  if (win && !win.isDestroyed()) win.setProgressBar(1);
  emitAppUpdateProgress(win, {
    status: 'installing',
    version,
    receivedBytes: buffer.length,
    totalBytes: total > 0 ? total : buffer.length,
    percent: 100,
    message: '下载完成，正在准备安装并重新启动…',
  });
  return buffer.length;
}

function schedulePortableReplacement(updatePath: string, oldPath: string, newPath: string, oldPid: number) {
  const quote = (value: string) => value.replace(/'/g, "''");
  const script = [
    `$oldPid = ${oldPid}`,
    `while (Get-Process -Id $oldPid -ErrorAction SilentlyContinue) { Start-Sleep -Milliseconds 300 }`,
    'Start-Sleep -Milliseconds 800',
    `$oldPath = '${quote(oldPath)}'`,
    `$newPath = '${quote(newPath)}'`,
    `$updatePath = '${quote(updatePath)}'`,
    'if (Test-Path -LiteralPath $oldPath) { Remove-Item -LiteralPath $oldPath -Force -ErrorAction SilentlyContinue }',
    'if (Test-Path -LiteralPath $newPath) { Remove-Item -LiteralPath $newPath -Force -ErrorAction SilentlyContinue }',
    'Move-Item -LiteralPath $updatePath -Destination $newPath -Force',
    'Start-Process -FilePath $newPath',
  ].join('; ');
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
}

async function installAppUpdate(downloadUrl: string, latestVersion: string) {
  if (!app.isPackaged || platform !== 'win32' || !/\.exe(?:\?|$)/i.test(downloadUrl)) {
    await shell.openExternal(downloadUrl);
    return { ok: true, external: true };
  }
  const win = windowMap.get(mainWindowId);
  const oldPath = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  const version = latestVersion.replace(/[^0-9A-Za-z._-]/g, '');
  const newPath = path.join(path.dirname(oldPath), `DeskControl-${version}-portable.exe`);
  const updatePath = path.join(os.tmpdir(), `DeskControl-update-${version}-${Date.now()}.exe`);
  emitAppUpdateProgress(win, {
    status: 'downloading',
    version,
    receivedBytes: 0,
    totalBytes: 0,
    percent: null,
    message: '正在连接更新服务器…',
  });
  try {
    await downloadAppUpdate(downloadUrl, updatePath, version, win);
    schedulePortableReplacement(updatePath, oldPath, newPath, process.pid);
    // 留出短暂时间让用户看到 100% 下载完成和即将重启的状态。
    setTimeout(() => app.quit(), 1200);
    return { ok: true, updating: true, version };
  } catch (error: any) {
    if (win && !win.isDestroyed()) win.setProgressBar(-1);
    console.log('下载并安装更新失败', error?.message || error);
    emitAppUpdateProgress(win, {
      status: 'error',
      version,
      message: error?.message || String(error),
    });
    await dialog.showMessageBox({
      type: 'error',
      title: '软件内更新失败',
      message: '更新包下载或安装失败',
      detail: `${error?.message || error}\n\n请检查网络后重试。`,
      buttons: ['确定'],
      noLink: true,
    });
    emitAppUpdateProgress(win, { status: 'idle' });
    return { ok: false, error: error?.message || String(error) };
  }
}

function checkForAppUpdate(userInitiated: boolean) {
  if (appUpdateCheck) return appUpdateCheck;
  appUpdateCheck = (async () => {
    try {
      const response = await net.fetch(RELEASE_API_URL, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `DeskControl/${app.getVersion()}`,
        },
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error(`GitHub Releases API HTTP ${response.status}`);
      }
      const release = await response.json();
      const current = normalizeVersion(app.getVersion());
      const latest = normalizeVersion(release.tag_name || '');
      if (!latest) throw new Error('发布版本号缺失');
      const hasUpdate = compareVersions(latest, current) > 0;
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const portableAsset =
        assets.find(
          (item: any) =>
            /portable.*\.exe$/i.test(item.name || '') ||
            /\.exe$/i.test(item.name || '')
        ) || null;
      const downloadUrl =
        portableAsset?.browser_download_url ||
        release.html_url ||
        RELEASES_PAGE;
      const result = {
        ok: true,
        hasUpdate,
        currentVersion: current,
        latestVersion: latest,
        tagName: release.tag_name || `v${latest}`,
        notes: String(release.body || '').trim(),
        downloadUrl,
        releaseUrl: release.html_url || RELEASES_PAGE,
      };
      if (hasUpdate) {
        const notes =
          result.notes.length > 1000
            ? `${result.notes.slice(0, 1000)}…`
            : result.notes;
        const { response: action } = await dialog.showMessageBox({
          type: 'info',
          title: 'DeskControl 有可用更新',
          message: `发现新版本 ${result.tagName}`,
          detail: `当前版本 v${current}\n最新版本 v${latest}${
            notes ? `\n\n${notes}` : ''
          }\n\n是否立即在软件内下载并安装？安装完成后会自动重启。`,
          buttons: ['立即更新', '稍后'],
          defaultId: 0,
          cancelId: 1,
          noLink: true,
        });
        if (action === 0) {
          const updateResult = await installAppUpdate(downloadUrl, latest);
          return { ...result, ...updateResult };
        }
      } else if (userInitiated) {
        await dialog.showMessageBox({
          type: 'info',
          title: '检查更新',
          message: `当前已是最新版本 v${current}`,
          buttons: ['确定'],
          noLink: true,
        });
      }
      return result;
    } catch (error: any) {
      console.log('检查更新失败', error?.message || error);
      if (userInitiated) {
        await dialog.showMessageBox({
          type: 'warning',
          title: '检查更新失败',
          message: '暂时无法连接到 GitHub Releases',
          detail: '请检查网络连接后重试。',
          buttons: ['确定'],
          noLink: true,
        });
      }
      return {
        ok: false,
        hasUpdate: false,
        currentVersion: normalizeVersion(app.getVersion()),
        error: error?.message || String(error),
      };
    } finally {
      appUpdateCheck = null;
    }
  })();
  return appUpdateCheck;
}

ipcMain.handle(
  IPC_EVENT.checkAppUpdate,
  (_event, reqData: IIpcRendererData & { data?: any }) =>
    checkForAppUpdate(Boolean(reqData?.data?.userInitiated))
);
ipcMain.handle(IPC_EVENT.getAppUpdateProgress, () => ({
  code: 0,
  data: currentAppUpdateProgress,
}));

// 再次双击启动入口时，恢复已有主窗口，而不是留下一个看不见的后台进程。
app.on('second-instance', () => {
  const win =
    windowMap.get(mainWindowId) || Array.from(windowMap.values()).at(-1);
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
});

async function createWindow({
  windowId,
  width,
  height,
  minWidth,
  minHeight,
  route,
  query,
  x,
  y,
  useWorkAreaSize,
  frame,
}) {
  let w = width || windowNormalParams.width;
  let h = height || windowNormalParams.height;
  const workAreaSize = screen.getPrimaryDisplay().workAreaSize;

  if (useWorkAreaSize) {
    w = workAreaSize.width;
    h = workAreaSize.height;
  }
  let xx = x;
  let yy = y;
  if (x === undefined && y === undefined) {
    // 计算居中位置
    xx = Math.round((workAreaSize.width - w) / 2);
    yy = Math.round((workAreaSize.height - h) / 2);
  }
  const win = new BrowserWindow({
    width: w,
    height: h,
    minWidth: minWidth || w,
    minHeight: minHeight || h,
    autoHideMenuBar: true,
    x: xx,
    y: yy,
    icon: path.join(__dirname, '../public/favicon.ico'),
    webPreferences: {
      devTools: true,
      // 最小化到任务栏时保持信令心跳和远程控制能力。
      backgroundThrottling: false,
      // nodeIntegration: true, // 在网页中集成Node
      preload: path.join(__dirname, 'preload.mjs'),
    },
    frame,
  });

  windowMap.set(windowId, win);
  let url = '';
  const params = `${(route ? route : '') as string}${handleUrlQuery({
    windowId: `${windowId as number}`,
    ...query,
  })}`;
  if (process.env.VITE_DEV_SERVER_URL) {
    url = `${process.env.VITE_DEV_SERVER_URL as string}#/${params}`;
    await win.loadURL(url);
  } else {
    url = `${path.join(process.env.DIST as string, 'index.html')}#/${params}`;
    await win.loadFile(
      `${path.join(process.env.DIST as string, 'index.html')}`,
      {
        hash: route
          ? `${route as string}${handleUrlQuery({
              windowId: `${windowId as number}`,
              ...query,
            })}`
          : undefined,
      }
    );
  }
  win.on('close', () => {
    console.log('close', windowId);
    winWebContentsSend({
      windowId,
      channel: IPC_EVENT.response_closeWindow,
      requestId: '',
      data: { windowId },
      code: 0,
    });
  });
  win.on('closed', () => {
    console.log('closed', windowId);
    win.removeAllListeners();
    windowMap.delete(windowId);
    winWebContentsSend({
      windowId,
      channel: IPC_EVENT.response_closeWindowed,
      requestId: '',
      data: { windowId },
      code: 0,
    });
  });
}

function winWebContentsSend(data: IIpcRendererData) {
  const win = windowMap.get(data.windowId);
  if (win && !win?.isDestroyed()) {
    win.webContents.send(data.channel, data);
  }
}

function handleUrlQuery(obj: Record<string, string>) {
  let res = '';
  Object.keys(obj).forEach((item) => {
    res += `${item}=${obj[item]}&`;
  });
  if (res.length > 0) {
    return `?${res.slice(0, -1)}`;
  } else {
    return res;
  }
}

function main() {
  const mainWindow = new BrowserWindow({
    width: windowNormalParams.width,
    height: windowNormalParams.height,
    minWidth: 760,
    minHeight: 560,
    resizable: true,
    maximizable: true,
    fullscreenable: true,
    // 隐藏菜单栏
    autoHideMenuBar: true,
    webPreferences: {
      // devTools: true,
      // nodeIntegration: true, // 在网页中集成Node
      // 主窗口负责维持被控端在线映射；最小化到后台时也不能节流心跳。
      backgroundThrottling: false,
      preload: path.join(__dirname, 'preload.mjs'),
    },
    frame: false,
  });

  // 开发期把渲染进程的报错转发到启动终端，便于定位白屏、接口或运行环境问题。
  mainWindow.webContents.on(
    'console-message',
    (_event, level, message, line, sourceId) => {
      console.log(`[renderer:${level}] ${message} (${sourceId}:${line})`);
    }
  );
  mainWindow.webContents.on('did-fail-load', (_event, code, desc, url) => {
    console.log(`[renderer] 页面加载失败 ${code} ${desc} ${url}`);
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL as string);
  } else {
    mainWindow.loadFile(path.join(process.env.DIST as string, 'index.html'));
  }
  // 后台脚本启动时 Windows 可能把首个窗口按隐藏状态创建，这里显式显示主界面。
  mainWindow.show();
  mainWindow.focus();

  windowMap.set(mainWindowId, mainWindow);
  createAppTray(mainWindow);

  mainWindow.on('close', () => {
    console.log('mainWindow-close');
    windowMap.forEach((item) => {
      if (!item?.isDestroyed()) {
        item.removeAllListeners();
        item.close();
      }
    });
    windowMap.clear();
  });
  mainWindow.on('closed', () => {
    console.log('mainWindow-closed');
    windowMap.forEach((item) => {
      if (!item?.isDestroyed()) {
        item.removeAllListeners();
        item.close();
      }
    });
    windowMap.clear();
  });

  // 创建菜单
  const menu = Menu.buildFromTemplate([
    {
      label: '文件',
      submenu: [
        {
          label: `关于${appName}`,
          click: () => {
            winWebContentsSend({
              windowId: mainWindowId,
              channel: IPC_EVENT.response_open_about,
              requestId: '',
              data: {},
              code: 0,
            });
          },
        },
        { type: 'separator' }, // 分隔线
        {
          label: '检查更新',
          click: () => {
            winWebContentsSend({
              windowId: mainWindowId,
              channel: IPC_EVENT.response_open_version,
              requestId: '',
              data: {},
              code: 0,
            });
          },
        },

        { type: 'separator' }, // 分隔线
        {
          label: '重新启动',
          role: 'forceReload',
        },
        { role: 'quit', label: `退出${appName}` },
      ],
    },
    {
      label: '编辑',
      role: 'editMenu',
      submenu: [
        {
          label: '撤销',
          role: 'undo',
        },
        {
          label: '恢复',
          role: 'redo',
        },
        { type: 'separator' }, // 分隔线
        {
          label: '剪切',
          role: 'cut',
        },
        {
          label: '复制',
          role: 'copy',
        },
        {
          label: '粘贴',
          role: 'paste',
        },
        {
          label: '全选',
          role: 'selectAll',
        },
      ],
    },
  ]);

  Menu.setApplicationMenu(menu);

  winBounds = mainWindow.getBounds();

  ipcMain.handle(IPC_EVENT.getPlatform, (_event, reqData: IIpcRendererData) => {
    console.log(`electron收到${IPC_EVENT.getPlatform}`, reqData);
    const { requestId } = reqData;
    const res = {
      requestId,
      data: { platform },
      code: 0,
    };

    return res;
  });

  ipcMain.handle(
    IPC_EVENT.getHostName,
    (_event, reqData: IIpcRendererData) => {
      let hostname = '';
      try {
        hostname = require('os').hostname();
      } catch (error) {
        console.log(error);
      }
      return { requestId: reqData?.requestId, data: { hostname }, code: 0 };
    }
  );

  ipcMain.handle(
    IPC_EVENT.getDeviceInstallationId,
    (_event, reqData: IIpcRendererData) => {
      try {
        return {
          requestId: reqData?.requestId,
          data: { installationId: readOrCreateInstallationId(false) },
          code: 0,
        };
      } catch (error: any) {
        return {
          requestId: reqData?.requestId,
          data: {},
          msg: error?.message || '读取本机设备身份失败',
          code: 1,
        };
      }
    }
  );

  ipcMain.handle(
    IPC_EVENT.resetDeviceInstallationId,
    (_event, reqData: IIpcRendererData) => {
      try {
        return {
          requestId: reqData?.requestId,
          data: { installationId: readOrCreateInstallationId(true) },
          code: 0,
        };
      } catch (error: any) {
        return {
          requestId: reqData?.requestId,
          data: {},
          msg: error?.message || '重置本机设备身份失败',
          code: 1,
        };
      }
    }
  );

  ipcMain.handle(
    IPC_EVENT.getAutoStart,
    (_event, reqData: IIpcRendererData) => {
      try {
        return { requestId: reqData?.requestId, data: { enabled: readAutoStartState() }, code: 0 };
      } catch (error: any) {
        return { requestId: reqData?.requestId, data: { enabled: false }, msg: error?.message, code: 1 };
      }
    }
  );

  ipcMain.handle(
    IPC_EVENT.setAutoStart,
    (_event, reqData: IIpcRendererData) => {
      try {
        const enabled = Boolean(reqData?.data?.enabled);
        if (!app.isPackaged || platform !== 'win32') {
          return { requestId: reqData?.requestId, data: { enabled: false }, msg: '仅打包后的 Windows 程序支持开机自启动', code: 1 };
        }
        const executable = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
        app.setLoginItemSettings({ openAtLogin: enabled, path: executable, args: [] });
        const actual = readAutoStartState();
        return { requestId: reqData?.requestId, data: { enabled: actual }, code: 0 };
      } catch (error: any) {
        return { requestId: reqData?.requestId, data: { enabled: false }, msg: error?.message, code: 1 };
      }
    }
  );

  ipcMain.handle(
    IPC_EVENT.shellOpenExternal,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.shellOpenExternal}`, reqData);
      const { requestId, data } = reqData;
      const { url } = data;
      const res = {
        requestId,
        data: {},
        code: 0,
      };
      try {
        await shell.openExternal(url);
      } catch (error) {
        console.log(error);
        res.code = 1;
      }
      return res;
    }
  );

  ipcMain.on(
    IPC_EVENT.commonTest,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.commonTest}`, reqData);
      const { requestId, data } = reqData;
      const { windowId, x, y } = data;
      try {
        await nutjs.mouse.move([{ x, y }]);
        winWebContentsSend({
          windowId,
          channel: IPC_EVENT.commonTest,
          requestId,
          data: {},
          code: 0,
        });
      } catch (error) {
        winWebContentsSend({
          windowId,
          channel: IPC_EVENT.commonTest,
          requestId,
          data,
          code: 1,
          msg: JSON.stringify(error),
        });
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.powerSaveBlockerStart,
    (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.powerSaveBlockerStart}`, reqData);
      const { requestId, data } = reqData;
      const { windowId } = data;
      try {
        powerSaveBlocker.start('prevent-display-sleep');
        winWebContentsSend({
          windowId,
          channel: IPC_EVENT.response_powerSaveBlockerStart,
          requestId,
          data: {},
          code: 0,
        });
      } catch (error) {
        console.log('powerSaveBlockerStart失败');
        console.log(error);
        winWebContentsSend({
          windowId,
          channel: IPC_EVENT.response_powerSaveBlockerStart,
          requestId,
          data,
          code: 1,
          msg: JSON.stringify(error),
        });
      }
    }
  );

  ipcMain.on(IPC_EVENT.closeAllWindow, (_event, reqData: IIpcRendererData) => {
    console.log(`electron收到${IPC_EVENT.closeAllWindow}`, reqData);
    windowMap.forEach((item) => {
      if (!item?.isDestroyed()) {
        item.removeAllListeners();
        item.close();
      }
    });
    windowMap.clear();
  });

  ipcMain.on(IPC_EVENT.closeWindow, (_event, reqData: IIpcRendererData) => {
    console.log(`electron收到${IPC_EVENT.closeWindow}`, reqData);
    const { data } = reqData;
    const { windowId } = data;
    const win = windowMap.get(windowId);
    win?.close();
  });

  ipcMain.on(IPC_EVENT.windowMinimize, (_event, reqData: IIpcRendererData) => {
    console.log(`electron收到${IPC_EVENT.windowMinimize}`, reqData);
    const { data } = reqData;
    const { windowId } = data;
    const win = windowMap.get(windowId);
    win?.minimize();
  });

  ipcMain.on(
    IPC_EVENT.windowHideToTray,
    (_event, reqData: IIpcRendererData) => {
      const { data } = reqData;
      const win = windowMap.get(data.windowId);
      if (win && !win.isDestroyed()) {
        if (!createAppTray(win)) {
          // 托盘不可用时退化为普通最小化，避免窗口消失后无法恢复。
          win.minimize();
          return;
        }
        win.hide();
      }
    }
  );

  ipcMain.on(IPC_EVENT.windowMaximize, (_event, reqData: IIpcRendererData) => {
    console.log(`electron收到${IPC_EVENT.windowMaximize}`, reqData);
    const { data } = reqData;
    const { windowId } = data;
    const win = windowMap.get(windowId);
    if (!win || win.isDestroyed()) return;
    if (data.maximized === true) {
      win.maximize();
    } else {
      win.unmaximize();
      if (win.isMaximized()) win.restore();
    }
  });

  ipcMain.on(
    IPC_EVENT.handleOpenDevTools,
    (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.handleOpenDevTools}`, reqData);
      const { requestId, data } = reqData;
      const { windowId } = data;
      const win = windowMap.get(Number(windowId || 1));
      win?.webContents.openDevTools({
        mode: 'detach',
        activate: true,
      });
      winWebContentsSend({
        windowId,
        channel: IPC_EVENT.response_handleOpenDevTools,
        requestId,
        data,
        code: 0,
      });
    }
  );

  ipcMain.on(
    IPC_EVENT.handleMoveScreenRightBottom,
    (_event, reqData: IIpcRendererData) => {
      console.log(
        `electron收到${IPC_EVENT.handleMoveScreenRightBottom}`,
        reqData
      );
      const { requestId, data } = reqData;
      const { windowId } = data;
      const win = windowMap.get(windowId);
      if (win) {
        const { width, height, y } = screen.getPrimaryDisplay().workArea;
        // 窗口的高度和宽度
        const bounds = win.getBounds();
        const windowWidth = bounds.width;
        const windowHeight = bounds.height;
        // const [windowWidth, windowHeight] = win?.getContentSize() ;
        // 计算新位置
        const newX = width - windowWidth; // 屏幕左下角的 X 坐标是 0
        const newY = height - windowHeight; // 需要减去窗口本身的高度
        // 移动窗口
        win.setPosition(newX, newY + y);
        winWebContentsSend({
          windowId,
          channel: IPC_EVENT.response_handleMoveScreenRightBottom,
          requestId,
          data: {},
          code: 0,
        });
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.mouseScrollDown,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.mouseScrollDown}`, reqData);
      const { requestId, data } = reqData;
      const { windowId, amount } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await nutjs.mouse.scrollDown(amount);
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseScrollDown,
            requestId,
            data: { amount },
            code: 0,
          });
        } catch (error) {
          console.log(error);
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseScrollDown,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.mouseScrollUp,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.mouseScrollUp}`, reqData);
      const { requestId, data } = reqData;
      const { windowId, amount } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await nutjs.mouse.scrollUp(amount);
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseScrollUp,
            requestId,
            data: { amount },
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseScrollUp,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.mouseScrollLeft,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.mouseScrollLeft}`, reqData);
      const { requestId, data } = reqData;
      const { windowId, amount } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await nutjs.mouse.scrollLeft(amount);
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseScrollLeft,
            requestId,
            data: { amount },
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseScrollLeft,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.mouseScrollRight,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.mouseScrollRight}`, reqData);
      const { requestId, data } = reqData;
      const { windowId, amount } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await nutjs.mouse.scrollRight(amount);
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseScrollRight,
            requestId,
            data: { amount },
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseScrollRight,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.mouseSetPosition,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.mouseSetPosition}`, reqData);
      const { requestId, data } = reqData;
      const { windowId, x, y } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await nutjs.mouse.setPosition({ x, y });
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseSetPosition,
            requestId,
            data: { x, y },
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseSetPosition,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  ipcMain.on(IPC_EVENT.mouseMove, async (_event, reqData: IIpcRendererData) => {
    console.log(`electron收到${IPC_EVENT.mouseMove}`, reqData);
    const { requestId, data } = reqData;
    const { windowId, x, y } = data;
    const win = windowMap.get(windowId);
    if (win) {
      try {
        await nutjs.mouse.move([{ x, y }]);
        winWebContentsSend({
          windowId,
          channel: IPC_EVENT.response_mouseMove,
          requestId,
          data: { x, y },
          code: 0,
        });
      } catch (error) {
        winWebContentsSend({
          windowId,
          channel: IPC_EVENT.response_mouseMove,
          requestId,
          data,
          code: 1,
          msg: JSON.stringify(error),
        });
      }
    }
  });

  ipcMain.on(IPC_EVENT.mouseDrag, async (_event, reqData: IIpcRendererData) => {
    console.log(`electron收到${IPC_EVENT.mouseDrag}`, reqData);
    const { requestId, data } = reqData;
    const { windowId, x, y } = data;
    const win = windowMap.get(windowId);
    if (win) {
      try {
        await nutjs.mouse.drag([{ x, y }]);
        winWebContentsSend({
          windowId,
          channel: IPC_EVENT.response_mouseDrag,
          requestId,
          data: { x, y },
          code: 0,
        });
      } catch (error) {
        winWebContentsSend({
          windowId,
          channel: IPC_EVENT.response_mouseDrag,
          requestId,
          data,
          code: 1,
          msg: JSON.stringify(error),
        });
      }
    }
  });

  // 输入字符串或按键
  ipcMain.on(
    IPC_EVENT.keyboardType,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.keyboardType}`, reqData);
      const { requestId, data } = reqData;
      const { windowId, key } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await enqueueKeyboardTask(() =>
            pasteTextToHost(String(key ?? ''))
          );
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_keyboardType,
            requestId,
            data: { key },
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_keyboardType,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  // 输入按键
  ipcMain.on(
    IPC_EVENT.keyboardPressKey,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.keyboardPressKey}`, reqData);
      const { requestId, data } = reqData;
      const { windowId, key } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await enqueueKeyboardTask(() => nutjs.keyboard.pressKey(...key));
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_keyboardPressKey,
            requestId,
            data: { key },
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_keyboardPressKey,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  // 释放按键
  ipcMain.on(
    IPC_EVENT.keyboardReleaseKey,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.keyboardReleaseKey}`, reqData);
      const { requestId, data } = reqData;
      const { windowId, key } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await enqueueKeyboardTask(() => nutjs.keyboard.releaseKey(...key));
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_keyboardReleaseKey,
            requestId,
            data: { key },
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_keyboardReleaseKey,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  // 输入完整快捷键（如 Ctrl+C、Ctrl+V、Alt+Tab），一次完成按下与释放。
  ipcMain.on(
    IPC_EVENT.keyboardShortcut,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.keyboardShortcut}`, reqData);
      const { requestId, data } = reqData;
      const { windowId, key } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          const keys = Array.isArray(key) ? key : [key];
          await enqueueKeyboardTask(() => nutjs.keyboard.type(...keys));
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_keyboardShortcut,
            requestId,
            data: { key },
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_keyboardShortcut,
            requestId,
            data: { key },
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.mousePressButtonLeft,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.mousePressButtonLeft}`, reqData);
      const { requestId, data } = reqData;
      const { windowId } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await nutjs.mouse.pressButton(nutjs.Button.LEFT);
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mousePressButtonLeft,
            requestId,
            data: {},
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mousePressButtonLeft,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.mouseReleaseButtonLeft,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.mouseReleaseButtonLeft}`, reqData);
      const { requestId, data } = reqData;
      const { windowId } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await nutjs.mouse.releaseButton(nutjs.Button.LEFT);
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseReleaseButtonLeft,
            requestId,
            data: {},
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseReleaseButtonLeft,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.mouseDoubleClick,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.mouseDoubleClick}`, reqData);
      const { requestId, data } = reqData;
      const { windowId } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await nutjs.mouse.doubleClick(nutjs.Button.LEFT);
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseDoubleClick,
            requestId,
            data: {},
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseDoubleClick,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.mouseLeftClick,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.mouseLeftClick}`, reqData);
      const { requestId, data } = reqData;
      const { windowId } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await nutjs.mouse.click(nutjs.Button.LEFT);
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseLeftClick,
            requestId,
            data: {},
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseLeftClick,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.mouseRightClick,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.mouseRightClick}`, reqData);
      const { requestId, data } = reqData;
      const { windowId } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          await nutjs.mouse.click(nutjs.Button.RIGHT);
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseRightClick,
            requestId,
            data: {},
            code: 0,
          });
        } catch (error) {
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_mouseRightClick,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.getMousePosition,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.getMousePosition}`, reqData);
      const { requestId, data } = reqData;
      const { windowId } = data;
      const win = windowMap.get(windowId);
      if (win) {
        try {
          const point = await nutjs.mouse.getPosition();
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_getMousePosition,
            requestId,
            data: { point },
            code: 0,
          });
        } catch (error) {
          console.log(error);
          winWebContentsSend({
            windowId,
            channel: IPC_EVENT.response_getMousePosition,
            requestId,
            data,
            code: 1,
            msg: JSON.stringify(error),
          });
        }
      }
    }
  );

  ipcMain.on(IPC_EVENT.setWindowBounds, (_event, reqData: IIpcRendererData) => {
    console.log(`electron收到${IPC_EVENT.setWindowBounds}`, reqData);
    const { requestId, data } = reqData;
    const { windowId, width, height } = data;
    const win = windowMap.get(windowId);
    if (win) {
      if (!win?.isDestroyed()) {
        win.setBounds({ width, height });
      }
      winWebContentsSend({
        windowId,
        channel: IPC_EVENT.response_setWindowBounds,
        requestId,
        data,
        code: 0,
      });
    }
  });

  ipcMain.handle(
    IPC_EVENT.getWindowTitlebarHeight,
    (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.getWindowTitlebarHeight}`, reqData);
      const { requestId, data } = reqData;
      const { windowId } = data;
      const win = windowMap.get(Number(windowId));
      const res = {
        windowId,
        requestId,
        data: { height: 0 },
        code: 0,
      };
      if (win) {
        const contentBounds = win.getContentBounds();
        const windowBounds = win.getBounds();
        const borderWidth = (windowBounds.width - contentBounds.width) / 2;
        res.data.height =
          windowBounds.height - contentBounds.height - borderWidth;
      } else {
        res.code = 1;
      }
      return res;
    }
  );

  ipcMain.handle(
    IPC_EVENT.setWindowPosition,
    (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.setWindowPosition}`, reqData);
      const { requestId, data } = reqData;
      const { x, y, windowId } = data;
      const win = windowMap.get(windowId);
      const res = {
        windowId,
        requestId,
        data: {},
        code: 0,
      };
      if (win) {
        if (winBounds) {
          // electron无边框窗口在Windows下拖拽导致窗口放大（Windows系统缩放不为100%时）
          // https://github.com/electron/electron/issues/20320
          // https://github.com/electron/electron/issues/10862
          if (!win?.isDestroyed()) {
            win.setBounds(winBounds);
          }
        }
        win?.setPosition(x, y);
      } else {
        res.code = 1;
      }
      return res;
    }
  );

  ipcMain.on(
    IPC_EVENT.setWindowPosition,
    (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.setWindowPosition}`, reqData);
      const { requestId, data } = reqData;
      const { x, y, windowId } = data;
      const win = windowMap.get(Number(windowId));
      if (win) {
        if (winBounds) {
          // electron无边框窗口在Windows下拖拽导致窗口放大（Windows系统缩放不为100%时）
          // https://github.com/electron/electron/issues/20320
          // https://github.com/electron/electron/issues/10862
          if (!win?.isDestroyed()) {
            win.setBounds(winBounds);
          }
        }
        win?.setPosition(x, y);
        winWebContentsSend({
          windowId,
          channel: IPC_EVENT.response_setWindowPosition,
          requestId,
          data: {},
          code: 0,
        });
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.getWindowPosition,
    (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.getWindowPosition}`, reqData);
      const { requestId, data } = reqData;
      const { windowId } = data;
      const win = windowMap.get(Number(windowId));
      if (win) {
        const point = win.getPosition();
        winWebContentsSend({
          windowId,
          channel: IPC_EVENT.response_getWindowPosition,
          requestId,
          data: { position: { x: point[0], y: point[1] } },
          code: 0,
        });
      }
    }
  );

  ipcMain.on(
    IPC_EVENT.getScreenStream,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.getScreenStream}`, reqData);
      const { requestId, data } = reqData;
      const { windowId } = data;
      const win = windowMap.get(Number(windowId));
      if (win) {
        const inputSources = await desktopCapturer.getSources({
          types: ['screen'],
        });
        const res: any[] = [];
        Object.keys(inputSources).forEach((key) => {
          const source = inputSources[key];
          if (!res.length) {
            res.push(source);
          }
        });
        winWebContentsSend({
          windowId,
          channel: IPC_EVENT.response_getScreenStream,
          requestId,
          data: { stream: res[0] },
          code: 0,
        });
      }
    }
  );

  ipcMain.on(IPC_EVENT.setAlwaysOnTop, (_event, reqData: IIpcRendererData) => {
    console.log(`electron收到${IPC_EVENT.setAlwaysOnTop}`, reqData);
    const { requestId, data } = reqData;
    const { flag } = data;
    const { windowId } = data;
    const win = windowMap.get(Number(windowId));
    if (win) {
      win.setAlwaysOnTop(flag);
      winWebContentsSend({
        windowId,
        channel: IPC_EVENT.response_setAlwaysOnTop,
        requestId,
        data,
        code: 0,
      });
    }
  });

  ipcMain.handle(IPC_EVENT.scaleFactor, (_event, reqData: IIpcRendererData) => {
    console.log(`electron收到${IPC_EVENT.scaleFactor}`, reqData);
    const { requestId, data } = reqData;
    const { windowId } = data;
    const win = windowMap.get(Number(windowId));
    const res = {
      windowId,
      requestId,
      data: { scaleFactor: 0, platform: '' },
      code: 0,
    };
    if (win) {
      const scaleFactor = screen.getPrimaryDisplay().scaleFactor;
      res.data.scaleFactor = scaleFactor;
      res.data.platform = platform;
    } else {
      res.code = 1;
    }
    return res;
  });

  ipcMain.on(IPC_EVENT.workAreaSize, (_event, reqData: IIpcRendererData) => {
    console.log(`electron收到${IPC_EVENT.workAreaSize}`, reqData);
    const { requestId, data } = reqData;
    const { windowId } = data;
    const win = windowMap.get(Number(windowId));
    if (win) {
      const { width, height } = screen.getPrimaryDisplay().workAreaSize;
      winWebContentsSend({
        windowId,
        channel: IPC_EVENT.response_workAreaSize,
        requestId,
        data: { width, height },
        code: 0,
      });
    }
  });

  ipcMain.handle(
    IPC_EVENT.getPrimaryDisplaySize,
    (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.getPrimaryDisplaySize}`, reqData);
      const { requestId, data } = reqData;
      const { windowId } = data;
      const win = windowMap.get(Number(windowId));
      const res = {
        windowId,
        requestId,
        data: { width: 0, height: 0 },
        code: 0,
      };
      if (win) {
        const { width, height } = screen.getPrimaryDisplay().size;
        res.data.width = width;
        res.data.height = height;
      } else {
        res.code = 1;
      }
      return res;
    }
  );

  ipcMain.on(
    IPC_EVENT.createWindow,
    async (_event, reqData: IIpcRendererData) => {
      console.log(`electron收到${IPC_EVENT.createWindow}`, reqData);
      const { data } = reqData;
      const {
        windowId,
        width,
        height,
        minWidth,
        minHeight,
        route,
        query,
        x,
        y,
        useWorkAreaSize,
        frame,
      } = data;
      try {
        await createWindow({
          windowId,
          width,
          height,
          minWidth,
          minHeight,
          route,
          query,
          x,
          y,
          useWorkAreaSize,
          frame,
        });
        console.log('createWindow成功');
      } catch (error) {
        console.log('createWindow失败');
        console.log(error);
      }
    }
  );
}

app.on('ready', () => {
  powerMonitor.on('suspend', () => {
    windowMap.forEach((item) => {
      const windowId = item.id;
      winWebContentsSend({
        windowId,
        channel: IPC_EVENT.response_powerMonitorSuspend,
        requestId: '',
        data: { windowId: item.id },
        code: 0,
      });
    });
  });
  powerMonitor.on('resume', () => {
    windowMap.forEach((item) => {
      const windowId = item.id;
      winWebContentsSend({
        windowId,
        channel: IPC_EVENT.response_powerMonitorResume,
        requestId: '',
        data: { windowId: item.id },
        code: 0,
      });
    });
  });
  main();
  setTimeout(() => {
    checkForAppUpdate(false);
  }, 5000);
});

app.on('window-all-closed', () => {
  app.quit();
  windowMap.clear();
});

// app.whenReady().then(main);
