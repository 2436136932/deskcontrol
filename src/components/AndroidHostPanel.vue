<template>
  <section class="android-host">
    <div class="ah-head">
      <div>
        <div class="ah-title">Android 被控模式</div>
        <div class="ah-sub">允许 Windows 或其他 Android 设备远程查看并操作这台手机</div>
      </div>
      <span class="ah-pill" :class="{ on: status.screenActive }">{{ status.screenActive ? '正在共享' : '未开启' }}</span>
    </div>
    <div v-if="!configured" class="ah-warn">请先添加并保存云服务器，再开启 Android 被控模式。</div>
    <div class="ah-checks">
      <div class="ah-check">
        <span class="dot" :class="{ on: status.accessibilityEnabled }"></span>
        <div><b>无障碍触控权限</b><small>{{ status.accessibilityEnabled ? '已开启，可接收远程手势与文字输入' : '需要在系统设置中手动启用 DeskControl 无障碍服务' }}</small></div>
        <button class="ah-btn" @click="openAccessibility">去开启</button>
      </div>
      <div class="ah-check">
        <span class="dot" :class="{ on: status.screenActive }"></span>
        <div><b>屏幕共享授权</b><small>{{ status.screenActive ? `正在采集屏幕 ${status.width}×${status.height}` : '每次开始采集都由手机使用者确认，重启后需要重新授权' }}</small></div>
        <button v-if="!status.screenActive" class="ah-btn primary" :disabled="!configured || busy" @click="startCapture">开始共享</button>
        <button v-else class="ah-btn danger" @click="stopCapture">停止共享</button>
      </div>
    </div>
    <div class="ah-note">
      Android 10 及以上支持被控端。未 Root；锁屏密码、系统安全弹窗和银行等设置了 FLAG_SECURE 的界面可能无法显示或操作。Android 被控端不提供开机自启，需要手动打开软件并开启共享。
    </div>
    <div v-if="error" class="ah-error">{{ error }}</div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref } from 'vue';

import { useAccountStore } from '@/store/account';
import { usePiniaCacheStore } from '@/store/cache';

const accountStore = useAccountStore();
const cacheStore = usePiniaCacheStore();
const busy = ref(false);
const error = ref('');
const configured = ref(Boolean(accountStore.active?.origin));
const status = reactive({
  sdk: 0,
  screenActive: false,
  accessibilityEnabled: false,
  width: 0,
  height: 0,
  frames: 0,
});
let timer: ReturnType<typeof setInterval> | null = null;

function bridge(): any {
  return (window as any).DeskControlAndroidHost;
}

function syncStatus() {
  try {
    const raw = bridge()?.getStatus?.();
    if (!raw) return;
    const next = typeof raw === 'string' ? JSON.parse(raw) : raw;
    Object.assign(status, next);
    const active = Boolean(next.screenActive);
    if (cacheStore.androidHostEnabled !== active) cacheStore.androidHostEnabled = active;
  } catch (e) {
    error.value = '读取 Android 被控状态失败';
  }
}

function openAccessibility() {
  error.value = '';
  try {
    bridge()?.openAccessibilitySettings?.();
  } catch (e) {
    error.value = '无法打开无障碍设置，请手动进入系统设置 → 无障碍 → DeskControl';
  }
}

async function startCapture() {
  error.value = '';
  if (!accountStore.active?.origin) {
    error.value = '请先保存云服务器地址';
    return;
  }
  if (!status.accessibilityEnabled) {
    error.value = '请先开启 DeskControl 无障碍服务，再开始屏幕共享';
    return;
  }
  busy.value = true;
  try {
    bridge()?.requestScreenCapture?.();
    setTimeout(syncStatus, 700);
    setTimeout(syncStatus, 1800);
  } catch (e) {
    error.value = '无法发起屏幕共享授权';
  } finally {
    setTimeout(() => {
      busy.value = false;
    }, 400);
  }
}

function stopCapture() {
  error.value = '';
  try {
    bridge()?.stopScreenCapture?.();
    cacheStore.androidHostEnabled = false;
    setTimeout(syncStatus, 300);
  } catch (e) {
    error.value = '停止屏幕共享失败';
  }
}

onMounted(() => {
  syncStatus();
  timer = setInterval(() => {
    configured.value = Boolean(accountStore.active?.origin);
    syncStatus();
  }, 800);
});

onUnmounted(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped lang="scss">
.android-host { margin: 8px 0 12px; padding: 15px 16px; border: 1px solid rgba(110,96,49,.2); border-radius: 11px; background: rgba(255,250,231,.9); color: #332f25; }
.ah-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.ah-title { font-size: 16px; font-weight: 700; }
.ah-sub { margin-top: 3px; color: #837c6c; font-size: 12px; }
.ah-pill { flex-shrink: 0; padding: 4px 8px; border-radius: 99px; background: #ece9df; color: #817b6c; font-size: 11px; }
.ah-pill.on { background: #d9f4e2; color: #16733d; }
.ah-warn { margin-top: 8px; padding: 7px 9px; border-radius: 6px; background: #fff1ce; color: #835c08; font-size: 12px; }
.ah-checks { margin-top: 9px; }
.ah-check { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid rgba(110,96,49,.1); }
.ah-check:last-child { border-bottom: 0; }
.dot { flex-shrink: 0; width: 8px; height: 8px; border-radius: 50%; background: #b9b5a9; }
.dot.on { background: #23a153; box-shadow: 0 0 0 3px rgba(35,161,83,.12); }
.ah-check > div { flex: 1; min-width: 0; }
.ah-check b { display: block; font-size: 13px; }
.ah-check small { display: block; margin-top: 2px; color: #8b8474; font-size: 11px; line-height: 1.45; }
.ah-btn { flex-shrink: 0; height: 38px; padding: 0 13px; border: 1px solid rgba(110,96,49,.22); border-radius: 8px; background: #fff; color: #4c4638; font-size: 13px; cursor: pointer; }
.ah-btn.primary { border-color: #e2b52a; background: #ffe06a; color: #3c2e04; font-weight: 700; }
.ah-btn.danger { color: #ad3727; }
.ah-btn:disabled { opacity: .45; }
.ah-note { margin-top: 6px; color: #8b8474; font-size: 11px; line-height: 1.65; }
.ah-error { margin-top: 7px; color: #aa3421; font-size: 12px; }
@media (max-width: 480px) { .ah-check { align-items: flex-start; flex-wrap: wrap; } .ah-check > div { flex-basis: calc(100% - 20px); } .ah-btn { margin-left: 16px; height: 44px; font-size: 14px; } }
</style>
