<template>
  <section class="dc-account">
    <div
      v-if="!profile"
      class="setup"
    >
      <div class="dc-title">连接云服务器</div>
      <div class="dc-sub">首次使用需要手动填写并保存云服务器地址，不会连接任何预置服务器。</div>
      <div class="dc-form-row">
        <input
          v-model.trim="serverInput"
          class="dc-input"
          aria-label="云服务器地址"
          autocomplete="off"
          @keyup.enter="addServer"
        />
        <button
          class="dc-btn primary"
          :disabled="busy"
          @click="addServer"
        >
          {{ busy ? '连接中…' : '保存并连接' }}
        </button>
      </div>
      <div
        v-if="error"
        class="dc-error"
      >{{ error }}</div>
    </div>

    <template v-else>
      <div class="dc-head">
        <div>
          <div class="dc-title">{{ profile.name }}</div>
          <div class="dc-sub server-line">{{ profile.origin }} · {{ profile.serverId.slice(0, 8) }}</div>
        </div>
        <button
          class="dc-btn ghost"
          @click="showServers = !showServers"
        >
          {{ showServers ? '收起服务器' : '服务器管理' }}
        </button>
      </div>

      <div
        v-if="showServers"
        class="server-manager"
      >
        <div
          v-for="item in store.servers"
          :key="item.origin"
          class="server-item"
          :class="{ active: item.origin === profile.origin }"
        >
          <div class="server-main">
            <strong>{{ item.name }}</strong>
            <span>{{ item.origin }}</span>
            <em>{{ item.origin === profile.origin ? '当前' : item.token ? `已登录 ${item.username}` : '未登录' }}</em>
          </div>
          <div class="server-actions">
            <button
              v-if="item.origin !== profile.origin"
              class="dc-btn mini"
              @click="switchServer(item.origin)"
            >切换</button>
            <button
              class="dc-btn mini danger"
              @click="removeServer(item.origin)"
            >删除</button>
          </div>
        </div>
        <div class="dc-form-row add-row">
          <input
            v-model.trim="serverInput"
            class="dc-input"
            placeholder="服务器地址"
            autocomplete="off"
            @keyup.enter="addServer"
          />
          <button
            class="dc-btn primary"
            :disabled="busy"
            @click="addServer"
          >添加</button>
        </div>
        <div
          v-if="notice"
          class="dc-ok"
        >{{ notice }}</div>
      </div>

      <div
        v-if="error"
        class="dc-error"
      >{{ error }}</div>

      <div
        v-if="!profile.token"
        class="auth-box"
      >
        <div class="auth-tabs">
          <button
            :class="{ active: mode === 'login' }"
            @click="selectAuthMode('login')"
          >登录账号</button>
          <button
            :class="{ active: mode === 'register' }"
            @click="selectAuthMode('register')"
          >注册账号</button>
        </div>
        <div
          v-if="mode === 'register' && !profile.registrationEnabled"
          class="dc-hint"
        >当前服务器关闭了自助注册，请联系管理员创建账号。</div>
        <div
          v-if="mode === 'login' || profile.registrationEnabled"
          class="auth-form"
        >
          <input
            v-model.trim="authForm.username"
            class="dc-input"
            autocomplete="off"
            placeholder="用户名"
            maxlength="32"
          />
          <input
            v-model="authForm.password"
            class="dc-input"
            type="password"
            autocomplete="off"
            placeholder="密码"
            maxlength="64"
            @keyup.enter="submitAuth"
          />
          <input
            v-if="mode === 'register'"
            v-model="authForm.confirm"
            class="dc-input"
            type="password"
            autocomplete="off"
            placeholder="再次输入密码"
            maxlength="64"
            @keyup.enter="submitAuth"
          />
          <button
            class="dc-btn primary wide"
            :disabled="busy"
            @click="submitAuth"
          >{{ busy ? '请稍候…' : mode === 'login' ? '登录' : '注册并登录' }}</button>
        </div>
        <div class="dc-sub guest-tip">不登录账号也可以使用下方设备代码和临时密码直接连接；登录账号后可自动同步自己的设备。</div>
      </div>

      <div
        v-else-if="profile.mustChangePassword || passwordMode"
        class="auth-box"
      >
        <div class="auth-tabs">
          <button class="active">{{ profile.mustChangePassword ? '首次登录需修改密码' : '修改登录密码' }}</button>
        </div>
        <div
          v-if="profile.mustChangePassword"
          class="dc-hint"
        >管理员创建或重置了密码，修改后才能使用设备同步功能。</div>
        <div class="auth-form">
          <input
            v-model="pwdForm.currentPassword"
            class="dc-input"
            type="password"
            autocomplete="current-password"
            placeholder="当前密码"
          />
          <input
            v-model="pwdForm.newPassword"
            class="dc-input"
            type="password"
            autocomplete="new-password"
            placeholder="新密码（8-64 位）"
          />
          <input
            v-model="pwdForm.confirm"
            class="dc-input"
            type="password"
            autocomplete="new-password"
            placeholder="再次输入新密码"
            @keyup.enter="submitPassword"
          />
          <div class="inline-actions">
            <button
              class="dc-btn primary"
              :disabled="busy"
              @click="submitPassword"
            >保存新密码</button>
            <button
              v-if="!profile.mustChangePassword"
              class="dc-btn ghost"
              @click="passwordMode = false"
            >取消</button>
          </div>
        </div>
      </div>

      <div
        v-else
        class="signed-in"
      >
        <div class="user-line">
          <div>
            <b>{{ profile.username }}</b>
            <span class="dc-sub">已登录 · {{ devices.length }} / {{ currentLimit }} 台设备</span>
          </div>
          <div class="inline-actions">
            <button
              class="dc-btn mini"
              @click="openPasswordChange"
            >修改密码</button>
            <button
              class="dc-btn mini danger"
              @click="logout"
            >退出登录</button>
          </div>
        </div>

        <div
          v-if="bindError"
          class="bind-warning"
        >{{ bindError }}</div>

        <div class="my-head">
          <strong>我的设备</strong>
          <span class="dc-sub">Android / Windows 登录账号后会自动登记；在线设备可直接连接</span>
        </div>
        <div
          v-if="loadingDevices && !devices.length"
          class="dc-empty"
        >正在读取设备…</div>
        <div
          v-else-if="!devices.length"
          class="dc-empty"
          >当前账号还没有设备。Android 或 Windows 端登录同一账号并保持程序运行后会自动出现在这里。</div>
        <div class="device-grid">
          <div
            v-for="dev in devices"
            :key="dev.uuid"
            class="device-card"
            :class="{ offline: !dev.online || !dev.enabled }"
          >
            <div class="device-icon">{{ dev.platform === 'android' ? 'A' : 'W' }}</div>
            <div class="device-info">
              <template v-if="editingUuid === dev.uuid">
                <input
                  v-model.trim="editingName"
                  class="dc-input small"
                  maxlength="32"
                  @keyup.enter="saveRename(dev.uuid)"
                />
                <div class="inline-actions">
                  <button class="dc-btn mini primary" @click="saveRename(dev.uuid)">保存</button>
                  <button class="dc-btn mini" @click="editingUuid = ''">取消</button>
                </div>
              </template>
              <template v-else>
                <div class="device-name">{{ dev.name }}</div>
                <div class="device-meta">
                  {{ dev.platform === 'android' ? 'Android 手机' : 'Windows 电脑' }}
                  <span v-if="dev.appVersion"> · {{ dev.appVersion }}</span>
                  · <i :class="{ on: dev.online && dev.enabled }">{{ !dev.enabled ? '已停用' : dev.online ? '在线' : '离线' }}</i>
                </div>
              </template>
            </div>
            <div class="device-actions">
              <button
                class="dc-btn primary"
                :disabled="!dev.online || !dev.enabled || connectingUuid === dev.uuid"
                @click="connectDevice(dev)"
              >{{ connectingUuid === dev.uuid ? '连接中…' : '连接' }}</button>
              <button
                v-if="editingUuid !== dev.uuid"
                class="dc-btn mini"
                @click="startRename(dev)"
              >重命名</button>
              <button
                class="dc-btn mini danger"
                @click="unlinkDevice(dev)"
              >移除</button>
            </div>
          </div>
        </div>
        <div class="dc-hint limit-hint">账号设备配额由服务器管理员设置；移除设备后才会释放配额。当前设备被移除后不会自动重新登记。</div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';

import {
  AccountApiError,
  accountRequest,
  discoverServer,
  normalizeServerUrl,
} from '@/api/account';
import { APP_BUILD_INFO, LS_KEY_PREFIX } from '@/constant';
import { useAccountStore } from '@/store/account';
import { usePiniaCacheStore } from '@/store/cache';
import { ipcRenderer, ipcRendererInvoke } from '@/utils';

const emit = defineEmits<{
  (e: 'connect', value: { uuid: string; password: string; platform?: string; name?: string }): void;
  (e: 'account-changed'): void;
  (e: 'server-activated'): void;
  (e: 'server-cleared'): void;
}>();

const store = useAccountStore();
const cacheStore = usePiniaCacheStore();
const profile = computed(() => store.active);
const serverInput = ref('');
const busy = ref(false);
const error = ref('');
const notice = ref('');
const showServers = ref(false);
const mode = ref<'login' | 'register'>('login');
const passwordMode = ref(false);
const authForm = reactive({ username: '', password: '', confirm: '' });
const pwdForm = reactive({ currentPassword: '', newPassword: '', confirm: '' });
const devices = ref<any[]>([]);
const loadingDevices = ref(false);
const bindError = ref('');
const editingUuid = ref('');
const editingName = ref('');
const connectingUuid = ref('');
const boundUuid = ref('');
const currentLimit = computed(() => Number(profile.value?.deviceLimit || 0));
let deviceTimer: ReturnType<typeof setInterval> | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let registrationTimer: ReturnType<typeof setInterval> | null = null;
let registrationRefreshing = false;
let lastBindKey = '';
let localHostName = '';

const isAndroid = Boolean((window as any).DeskControlApp);
// Web 是管理员后台，不登记为普通用户的设备。Android 手机与 Windows
// 电脑登录账号后都会登记为当前账号的自有设备，即使暂未开启屏幕共享。
const canRegisterDevice = computed(() => Boolean(ipcRenderer) || isAndroid);
const clientPlatform = computed<'windows' | 'android'>(() => {
  if (isAndroid) return 'android';
  return 'windows';
});
const appVersion = computed(() => {
  try {
    return String((window as any).__DC_APP_VERSION__ || APP_BUILD_INFO?.pkgVersion || '1.3.0');
  } catch (error) {
    return '1.3.0';
  }
});

function showError(e: any) {
  error.value = e instanceof Error ? e.message : String(e || '操作失败');
  if (e instanceof AccountApiError && e.status === 401) {
    store.clearSession();
    stopTimers();
  }
}

function selectAuthMode(target: 'login' | 'register') {
  error.value = '';
  mode.value = target;
  if (target === 'register') void refreshRegistrationState();
}

async function refreshRegistrationState() {
  const current = profile.value;
  if (!current || registrationRefreshing || document.visibilityState === 'hidden') return;
  registrationRefreshing = true;
  try {
    const info = await discoverServer(current.origin);
    if (info.serverId !== current.serverId) {
      store.saveDiscovered(current.origin, info);
      return;
    }
    current.registrationEnabled = Boolean(info.registrationEnabled);
    current.name = info.name;
    current.apiVersion = info.apiVersion;
    current.accountDevices = info.accountDevices;
    const nextIce = info.iceServers || [];
    const iceChanged =
      JSON.stringify(current.iceServers || []) !== JSON.stringify(nextIce);
    current.iceServers = nextIce;
    if (iceChanged && store.activeOrigin === current.origin) {
      store.activate(current.origin);
    }
  } catch (e) {
    // 保留上次已知状态；网络恢复后下一次轮询或点击注册时会重新获取。
  } finally {
    registrationRefreshing = false;
  }
}

async function addServer() {
  error.value = '';
  busy.value = true;
  let origin = '';
  try {
    origin = normalizeServerUrl(serverInput.value);
    const info = await discoverServer(origin);
    if (info.apiVersion !== '1.1.0') {
      throw new AccountApiError('该服务器协议版本与当前客户端不匹配，请使用配套版本');
    }
    store.saveDiscovered(origin, info);
    store.activate(origin);
    serverInput.value = '';
    applyServerActivated();
  } catch (e) {
    showError(e);
  } finally {
    busy.value = false;
  }
}

function switchServer(origin: string) {
  store.activate(origin);
  applyServerActivated();
}

function applyServerActivated() {
  if (isAndroid) emit('server-activated');
  else window.location.reload();
}

function removeServer(origin: string) {
  store.remove(origin);
  if (!store.activeOrigin) {
    cacheStore.$reset();
    localStorage.removeItem(`${LS_KEY_PREFIX}pinia-cache`);
    if (isAndroid) emit('server-cleared');
    else window.location.reload();
    return;
  }
  store.activate(store.activeOrigin);
  applyServerActivated();
}

async function submitAuth() {
  if (!profile.value) return;
  error.value = '';
  if (mode.value === 'register' && authForm.password !== authForm.confirm) {
    error.value = '两次输入的密码不一致';
    return;
  }
  busy.value = true;
  try {
    const data = await accountRequest(profile.value.origin, `/dc/auth/${mode.value}`, {
      method: 'POST',
      body: { username: authForm.username, password: authForm.password },
    });
    store.setSession(data);
    authForm.username = '';
    authForm.password = '';
    authForm.confirm = '';
    passwordMode.value = false;
    lastBindKey = '';
    emit('account-changed');
    await startAuthenticated();
  } catch (e) {
    showError(e);
  } finally {
    busy.value = false;
  }
}

function openPasswordChange() {
  pwdForm.currentPassword = '';
  pwdForm.newPassword = '';
  pwdForm.confirm = '';
  error.value = '';
  passwordMode.value = true;
}

async function submitPassword() {
  if (!profile.value) return;
  error.value = '';
  if (pwdForm.newPassword !== pwdForm.confirm) {
    error.value = '两次输入的新密码不一致';
    return;
  }
  busy.value = true;
  try {
    const data = await accountRequest(profile.value.origin, '/dc/auth/password', {
      method: 'PUT',
      token: profile.value.token,
      body: { currentPassword: pwdForm.currentPassword, newPassword: pwdForm.newPassword },
    });
    store.setSession(data);
    passwordMode.value = false;
    pwdForm.currentPassword = '';
    pwdForm.newPassword = '';
    pwdForm.confirm = '';
    window.$message.success('密码已修改');
    await startAuthenticated();
  } catch (e) {
    showError(e);
  } finally {
    busy.value = false;
  }
}

async function logout() {
  const p = profile.value;
  if (!p) return;
  const uuid = boundUuid.value;
  try {
    if (uuid) {
      await accountRequest(p.origin, `/dc/devices/${encodeURIComponent(uuid)}/presence`, {
        method: 'DELETE',
        token: p.token,
      });
    }
  } catch (e) {
    // 过期令牌或已断网时，清除本地会话仍然有效。
  }
  try {
    await accountRequest(p.origin, '/dc/auth/logout', { method: 'POST', token: p.token, body: {} });
  } catch (e) {
    // 会话过期按已退出处理。
  }
  store.clearSession();
  authForm.username = '';
  authForm.password = '';
  authForm.confirm = '';
  devices.value = [];
  boundUuid.value = '';
  lastBindKey = '';
  bindError.value = '';
  stopTimers();
  emit('account-changed');
  window.$message.success('已退出账号；本机仍可使用设备代码和临时密码进行临时协助');
}

function handleAuthError(e: any) {
  if (e instanceof AccountApiError && e.status === 401) {
    stopTimers();
    store.clearSession();
    error.value = '登录已过期，请重新登录';
    devices.value = [];
    boundUuid.value = '';
    return true;
  }
  return false;
}

async function fetchDevices(silent = false) {
  const p = profile.value;
  if (!p?.token) return;
  if (!silent) loadingDevices.value = true;
  try {
    const data = await accountRequest(p.origin, '/dc/devices', { token: p.token });
    devices.value = data.devices || [];
    if (profile.value) profile.value.deviceLimit = data.deviceLimit;
  } catch (e) {
    if (!handleAuthError(e) && !silent) error.value = e instanceof Error ? e.message : '读取设备失败';
  } finally {
    loadingDevices.value = false;
  }
}

async function tryBindLocalDevice() {
  const p = profile.value;
  if (!p?.token || !canRegisterDevice.value) return;
  const uuid = cacheStore.deskUserUuid;
  const password = cacheStore.deskUserPassword;
  const hostToken = cacheStore.deviceHostToken;
  if (!uuid || !password || !hostToken) return;
  const key = `${p.origin}|${p.token}|${uuid}|${hostToken}|${password}`;
  if (key === lastBindKey) return;
  lastBindKey = key;
  try {
    const dev = await accountRequest(p.origin, '/dc/devices/bind', {
      method: 'POST',
      token: p.token,
      body: {
        uuid,
        password,
        name: localHostName || undefined,
        platform: clientPlatform.value,
        appVersion: appVersion.value,
      },
    });
    boundUuid.value = dev.uuid;
    cacheStore.ownerBound = true;
    bindError.value = '';
    startPing();
    await fetchDevices(true);
    emit('account-changed');
  } catch (e) {
    if (handleAuthError(e)) return;
    if (e instanceof AccountApiError && e.status === 409) {
      // 临时密码刚更新后等下一次同步；配额或归属冲突直接展示。
      if (String(e.message).includes('临时密码')) {
        lastBindKey = '';
        return;
      }
    }
    boundUuid.value = '';
    bindError.value = e instanceof Error ? e.message : '登记设备失败';
  }
}

async function pingOnce() {
  const p = profile.value;
  const uuid = boundUuid.value;
  if (!p?.token || !uuid) return;
  try {
    await accountRequest(p.origin, `/dc/devices/${encodeURIComponent(uuid)}/presence`, {
      method: 'POST',
      token: p.token,
      body: { appVersion: appVersion.value, platform: clientPlatform.value },
    });
  } catch (e) {
    handleAuthError(e);
  }
}

function startPing() {
  if (pingTimer) return;
  pingOnce();
  pingTimer = setInterval(pingOnce, 2000);
}

function stopTimers() {
  if (deviceTimer) clearInterval(deviceTimer);
  if (pingTimer) clearInterval(pingTimer);
  deviceTimer = null;
  pingTimer = null;
}

async function startAuthenticated() {
  stopTimers();
  await fetchDevices();
  await tryBindLocalDevice();
  deviceTimer = setInterval(() => fetchDevices(true), 4000);
}

async function connectDevice(dev: any) {
  const p = profile.value;
  if (!p?.token) return;
  connectingUuid.value = dev.uuid;
  error.value = '';
  try {
    const credential = await accountRequest(p.origin, `/dc/devices/${encodeURIComponent(dev.uuid)}/connect`, {
      method: 'POST',
      token: p.token,
      body: {},
    });
    emit('connect', { ...credential, platform: dev.platform, name: dev.name });
  } catch (e) {
    if (!handleAuthError(e)) error.value = e instanceof Error ? e.message : '连接失败';
    await fetchDevices(true);
  } finally {
    setTimeout(() => {
      connectingUuid.value = '';
    }, 600);
  }
}

function startRename(dev: any) {
  editingUuid.value = dev.uuid;
  editingName.value = dev.name;
}

async function saveRename(uuid: string) {
  const p = profile.value;
  if (!p?.token) return;
  if (!editingName.value.trim()) {
    error.value = '设备名称不能为空';
    return;
  }
  try {
    await accountRequest(p.origin, `/dc/devices/${encodeURIComponent(uuid)}`, {
      method: 'PUT',
      token: p.token,
      body: { name: editingName.value },
    });
    editingUuid.value = '';
    await fetchDevices(true);
  } catch (e) {
    showError(e);
  }
}

async function unlinkDevice(dev: any) {
  const p = profile.value;
  if (!p?.token) return;
  if (!window.confirm(`从账号“${p.username}”中移除设备“${dev.name}”？移除后会释放一个配额，电脑仍可使用设备代码和临时密码。`)) return;
  try {
    await accountRequest(p.origin, `/dc/devices/${encodeURIComponent(dev.uuid)}`, {
      method: 'DELETE',
      token: p.token,
    });
    if (boundUuid.value === dev.uuid) {
      boundUuid.value = '';
      cacheStore.ownerBound = false;
      lastBindKey = '';
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = null;
    }
    await fetchDevices(true);
    window.$message.success('设备已移除');
  } catch (e) {
    showError(e);
  }
}

watch(
  () => [
    cacheStore.deskUserUuid,
    cacheStore.deskUserPassword,
    cacheStore.deviceHostToken,
    cacheStore.androidHostEnabled,
    profile.value?.token,
  ],
  () => {
    if (profile.value?.token && !profile.value.mustChangePassword) tryBindLocalDevice();
  }
);

watch(
  () => profile.value?.token,
  (token) => {
    if (!token) {
      stopTimers();
      devices.value = [];
      boundUuid.value = '';
    }
  }
);

onMounted(async () => {
  if (profile.value) store.activate(profile.value.origin);
  void refreshRegistrationState();
  registrationTimer = setInterval(() => void refreshRegistrationState(), 3000);
  window.addEventListener('focus', refreshRegistrationState);
  document.addEventListener('visibilitychange', refreshRegistrationState);
  if (ipcRenderer) {
    try {
      const res = await ipcRendererInvoke({
        windowId: 0,
        channel: 'getHostName',
        requestId: 'account-init',
        data: {},
      } as any);
      if (res?.code === 0 && res.data?.hostname) localHostName = String(res.data.hostname).slice(0, 32);
    } catch (e) {
      localHostName = '';
    }
  }
  if (profile.value?.token && !profile.value.mustChangePassword) await startAuthenticated();
});

onUnmounted(() => {
  stopTimers();
  if (registrationTimer) clearInterval(registrationTimer);
  registrationTimer = null;
  window.removeEventListener('focus', refreshRegistrationState);
  document.removeEventListener('visibilitychange', refreshRegistrationState);
});
</script>

<style scoped lang="scss">
.dc-account {
  margin: 14px 0 8px;
  padding: 18px 20px;
  border: 1px solid rgba(180, 144, 34, 0.22);
  border-radius: 12px;
  background: linear-gradient(135deg, rgba(255, 248, 222, 0.72), rgba(255, 255, 255, 0.94));
  color: #34322c;
}
.dc-title { font-size: 20px; font-weight: 700; color: #2d2a21; }
.dc-sub { margin-top: 3px; color: #8a8371; font-size: 12px; line-height: 1.55; }
.dc-error { margin-top: 8px; padding: 8px 10px; border-radius: 7px; background: #fff0ed; color: #b43620; font-size: 13px; word-break: break-word; }
.dc-ok { margin-top: 6px; color: #27834b; font-size: 12px; }
.dc-hint { margin-top: 8px; color: #8b6b16; font-size: 12px; line-height: 1.55; }
.dc-form-row { display: flex; gap: 8px; margin-top: 12px; }
.dc-input { box-sizing: border-box; display: block; flex: 0 0 auto; width: 100%; min-width: 0; height: 46px; padding: 0 14px; border: 1px solid rgba(110, 96, 49, 0.24); border-radius: 9px; outline: none; background: #fff; color: #302d25; font-size: 15px; line-height: normal; user-select: text; appearance: none; -webkit-appearance: none; }
.dc-form-row > .dc-input { flex: 1 1 auto; width: auto; }
.dc-input:focus { border-color: #d8a820; box-shadow: 0 0 0 2px rgba(216, 168, 32, 0.12); }
.dc-input.small { height: 30px; font-size: 13px; }
.dc-btn { box-sizing: border-box; flex-shrink: 0; height: 44px; padding: 0 17px; border: 1px solid rgba(110, 96, 49, 0.2); border-radius: 9px; background: #fff; color: #514b3e; font-size: 14px; cursor: pointer; transition: filter 0.15s, opacity 0.15s; }
.dc-btn:hover:not(:disabled) { filter: brightness(0.96); }
.dc-btn:disabled { cursor: not-allowed; opacity: 0.48; }
.dc-btn.primary { border-color: #e5b82d; background: linear-gradient(180deg, #ffe066, #f6c934); color: #372d0b; font-weight: 700; }
.dc-btn.ghost { background: transparent; }
.dc-btn.mini { height: 34px; padding: 0 11px; font-size: 13px; }
.dc-btn.wide { width: 100%; height: 48px; font-size: 15px; }
.dc-btn.danger { color: #b23928; }
.dc-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.server-line { user-select: text; }
.server-manager { margin-top: 10px; padding: 10px; border-radius: 8px; background: rgba(255, 255, 255, 0.72); }
.server-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 0; border-bottom: 1px solid rgba(110, 96, 49, 0.1); }
.server-main { display: flex; flex-direction: column; min-width: 0; gap: 2px; }
.server-main span { overflow: hidden; color: #8a8371; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.server-main em { color: #80601a; font-size: 11px; font-style: normal; }
.server-actions { display: flex; gap: 5px; }
.server-item.active strong { color: #9c7100; }
.add-row { margin-top: 10px; }
.auth-box { margin-top: 12px; }
.auth-tabs { display: flex; gap: 6px; margin-bottom: 8px; }
.auth-tabs button { padding: 5px 12px; border: 0; border-radius: 6px; background: transparent; color: #8a8371; font-size: 13px; cursor: pointer; }
.auth-tabs button.active { background: #2c2b26; color: #ffe06a; }
.auth-tabs button:disabled { opacity: 0.35; cursor: not-allowed; }
.auth-form { display: flex; flex-direction: column; gap: 10px; max-width: 430px; }
.guest-tip { margin-top: 10px; }
.inline-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.signed-in { margin-top: 12px; }
.user-line { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.user-line .dc-sub { display: block; }
.bind-warning { margin-top: 8px; padding: 8px 10px; border-radius: 7px; background: #fff3d6; color: #865b00; font-size: 13px; line-height: 1.5; }
.my-head { display: flex; align-items: baseline; gap: 10px; margin-top: 14px; flex-wrap: wrap; }
.dc-empty { margin-top: 8px; padding: 14px; border: 1px dashed rgba(110, 96, 49, 0.25); border-radius: 8px; color: #8a8371; font-size: 13px; text-align: center; }
.device-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 8px; }
.device-card { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 10px; border: 1px solid rgba(110, 96, 49, 0.14); border-radius: 9px; background: rgba(255, 255, 255, 0.78); }
.device-card.offline { opacity: 0.68; }
.device-icon { display: grid; flex-shrink: 0; width: 34px; height: 34px; place-items: center; border-radius: 8px; background: #2d2c28; color: #ffdc57; font-weight: 800; }
.device-info { flex: 1; min-width: 0; }
.device-name { overflow: hidden; font-size: 14px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.device-meta { margin-top: 2px; color: #8a8371; font-size: 11px; }
.device-meta i { color: #999182; font-style: normal; }
.device-meta i.on { color: #168342; font-weight: 700; }
.device-actions { display: flex; align-items: center; flex-wrap: wrap; justify-content: flex-end; gap: 4px; max-width: 112px; }
.limit-hint { padding-bottom: 2px; }
@media (max-width: 900px) {
  .dc-account { margin: 8px 0; padding: 13px 12px; }
  .dc-title { font-size: 18px; }
  .device-grid { grid-template-columns: 1fr; }
  .device-actions { max-width: 124px; }
  .dc-input { height: 50px; padding: 0 14px; font-size: 16px; }
  .dc-btn { height: 46px; padding: 0 15px; font-size: 15px; }
  .dc-btn.mini { height: 38px; padding: 0 11px; font-size: 13px; }
  .dc-btn.wide { height: 50px; }
  .dc-form-row { flex-direction: column; }
  .dc-form-row .dc-btn { width: 100%; }
  .server-item { align-items: flex-start; }
}
</style>
