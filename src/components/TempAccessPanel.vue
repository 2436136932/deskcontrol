<template>
  <section
    v-if="visible"
    class="temp-panel"
  >
    <div class="temp-head">
      <div>
        <div class="temp-title">临时协助规则</div>
        <div class="temp-sub">设备代码和临时密码可供未登录账号的主控端直接连接；连接权限与自有设备一致。</div>
      </div>
      <div class="current-pill">
        当前密码：<b>{{ cacheStore.hidePwd ? '********' : cacheStore.deskUserPassword }}</b>
      </div>
    </div>
    <div class="temp-grid">
      <label>
        <span>更新方式</span>
        <select
          v-model="rule"
          class="temp-control"
          @change="dirty = true"
        >
          <option value="manual">手动更新</option>
          <option value="after_connect">每次成功连接后自动更新</option>
          <option value="timed">定时自动更新</option>
        </select>
      </label>
      <label v-if="rule === 'timed'">
        <span>刷新间隔（分钟）</span>
        <input
          v-model.number="intervalMinutes"
          class="temp-control"
          type="number"
          min="1"
          max="1440"
          @input="dirty = true"
        />
      </label>
      <label>
        <span>自定义密码（恰好 8 位，留空则不修改）</span>
        <input
          v-model="customPassword"
          class="temp-control"
          :type="showCustom ? 'text' : 'password'"
          maxlength="8"
          autocomplete="off"
          placeholder="8 位字符，无空格"
          @input="dirty = true"
        />
      </label>
    </div>
    <div class="temp-actions">
      <button
        class="tp-btn primary"
        :disabled="busy"
        @click="saveConfig(false)"
      >保存规则{{ customPassword ? '与自定义密码' : '' }}</button>
      <button
        v-if="customPassword"
        class="tp-btn"
        @click="showCustom = !showCustom"
      >{{ showCustom ? '隐藏输入' : '显示输入' }}</button>
      <button
        class="tp-btn"
        :disabled="busy"
        @click="saveConfig(true)"
      >随机刷新并应用</button>
      <span
        v-if="message"
        :class="['temp-message', { error: isError }]"
      >{{ message }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';

import { accountRequest } from '@/api/account';
import { useAccountStore } from '@/store/account';
import { usePiniaCacheStore } from '@/store/cache';
import { ipcRenderer } from '@/utils';

const cacheStore = usePiniaCacheStore();
const accountStore = useAccountStore();
const rule = ref<'manual' | 'after_connect' | 'timed'>('manual');
const intervalMinutes = ref(10);
const customPassword = ref('');
const showCustom = ref(false);
const busy = ref(false);
const message = ref('');
const isError = ref(false);
const dirty = ref(false);
let timer: ReturnType<typeof setInterval> | null = null;
let loadingInitial = false;

const visible = computed(() => {
  const android = Boolean((window as any).DeskControlApp);
  return Boolean(cacheStore.deskUserUuid && cacheStore.deviceHostToken)
    && (Boolean(ipcRenderer) || (android && cacheStore.androidHostEnabled));
});

function origin() {
  return accountStore.active?.origin || '';
}

function setMessage(text: string, error = false) {
  message.value = text;
  isError.value = error;
}

async function loadStatus(silent = true) {
  if (!visible.value || !origin() || loadingInitial) return;
  loadingInitial = true;
  try {
    const data = await accountRequest(
      origin(),
      `/dc/temp/status?uuid=${encodeURIComponent(cacheStore.deskUserUuid)}`,
      { headers: { 'X-DeskControl-Host': cacheStore.deviceHostToken } }
    );
    if (data.password && data.password !== cacheStore.deskUserPassword) {
      cacheStore.deskUserPassword = data.password;
    }
    if (!dirty.value) {
      rule.value = data.rule || 'manual';
      if (Number(data.intervalMinutes) > 0) intervalMinutes.value = Number(data.intervalMinutes);
    }
    if (!silent) setMessage('规则已同步');
  } catch (e: any) {
    if (!silent) setMessage(e?.message || '临时密码设置同步失败', true);
  } finally {
    loadingInitial = false;
  }
}

async function saveConfig(random: boolean) {
  if (!visible.value || busy.value) return;
  if (!origin()) {
    setMessage('请先保存云服务器地址', true);
    return;
  }
  if (rule.value === 'timed' && (!Number.isInteger(intervalMinutes.value) || intervalMinutes.value < 1 || intervalMinutes.value > 1440)) {
    setMessage('定时刷新间隔需为 1-1440 的整数分钟', true);
    return;
  }
  if (customPassword.value && (customPassword.value.length !== 8 || /\s/.test(customPassword.value))) {
    setMessage('自定义临时密码必须恰好 8 位，且不能包含空白字符', true);
    return;
  }
  busy.value = true;
  setMessage('');
  try {
    const payload: any = {
      uuid: cacheStore.deskUserUuid,
      rule: rule.value,
      intervalMinutes: rule.value === 'timed' ? intervalMinutes.value : 0,
      refresh: random,
    };
    if (!random && customPassword.value) payload.customPassword = customPassword.value;
    const data = await accountRequest(origin(), '/dc/temp/config', {
      method: 'PUT',
      headers: { 'X-DeskControl-Host': cacheStore.deviceHostToken },
      body: payload,
    });
    cacheStore.deskUserPassword = data.password;
    rule.value = data.rule || rule.value;
    if (Number(data.intervalMinutes) > 0) intervalMinutes.value = Number(data.intervalMinutes);
    customPassword.value = '';
    dirty.value = false;
    setMessage(random ? '已随机生成新的 8 位临时密码' : '临时协助规则已保存，新连接立即按新设置验证');
  } catch (e: any) {
    setMessage(e?.message || '保存失败', true);
  } finally {
    busy.value = false;
  }
}

watch(
  () => [cacheStore.deskUserUuid, cacheStore.deviceHostToken, origin(), visible.value],
  () => {
    if (visible.value) {
      rule.value = 'manual';
      intervalMinutes.value = 10;
      dirty.value = false;
      loadStatus(true);
    }
  }
);

onMounted(() => {
  loadStatus(true);
  timer = setInterval(() => loadStatus(true), 2500);
});

onUnmounted(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped lang="scss">
.temp-panel {
  margin-top: 14px;
  padding: 14px 16px;
  border: 1px solid rgba(110, 96, 49, 0.16);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.72);
  color: #3b372c;
}
.temp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.temp-title { font-size: 15px; font-weight: 700; }
.temp-sub { margin-top: 2px; color: #8a8371; font-size: 12px; line-height: 1.5; }
.current-pill { padding: 5px 9px; border-radius: 6px; background: #fff7d9; color: #6d5407; font-size: 12px; user-select: text; }
.temp-grid { display: flex; gap: 10px; margin-top: 10px; flex-wrap: wrap; }
.temp-grid label { display: flex; flex-direction: column; gap: 3px; min-width: 190px; flex: 1; }
.temp-grid label > span { color: #746d5d; font-size: 11px; }
.temp-control { box-sizing: border-box; display: block; width: 100%; height: 42px; padding: 0 11px; border: 1px solid rgba(110, 96, 49, 0.22); border-radius: 8px; outline: none; background: #fff; color: #332f25; font-size: 14px; line-height: normal; appearance: none; -webkit-appearance: none; }
select.temp-control { padding-right: 32px; appearance: auto; -webkit-appearance: menulist; }
.temp-control:focus { border-color: #d8a820; }
.temp-actions { display: flex; align-items: center; gap: 7px; margin-top: 10px; flex-wrap: wrap; }
.tp-btn { height: 38px; padding: 0 13px; border: 1px solid rgba(110, 96, 49, 0.22); border-radius: 8px; background: #fff; color: #4d4738; font-size: 13px; cursor: pointer; }
.tp-btn.primary { border-color: #e5b82d; background: #ffe06a; color: #3f3105; font-weight: 700; }
.tp-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.temp-message { margin-left: 3px; color: #237c47; font-size: 12px; }
.temp-message.error { color: #b43620; }
@media (max-width: 760px) {
  .temp-grid { flex-direction: column; }
  .temp-control { height: 48px; font-size: 16px; }
  .tp-btn { height: 44px; font-size: 14px; }
}
</style>
