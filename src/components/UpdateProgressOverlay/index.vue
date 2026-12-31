<template>
  <Transition name="update-progress-fade">
    <div
      v-if="isActive"
      class="update-progress-overlay"
      :class="`is-${progress.status}`"
    >
      <div
        class="update-progress-card"
        role="dialog"
        aria-modal="true"
        :aria-label="titleText"
      >
        <div class="update-progress-head">
          <div class="update-progress-mark">
            <svg
              v-if="progress.status === 'installing'"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="m5 12.5 4.2 4.2L19 7" />
            </svg>
            <svg
              v-else-if="progress.status === 'error'"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M12 7v6M12 16.5v.2" />
            </svg>
            <svg
              v-else
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M12 3v11m0 0 4-4m-4 4-4-4M5 17v3h14v-3" />
            </svg>
          </div>
          <div class="update-progress-heading">
            <strong>{{ titleText }}</strong>
            <span v-if="progress.version">新版本 v{{ progress.version }}</span>
          </div>
        </div>
        <div class="update-progress-stage">{{ stageText }}</div>
        <div
          class="update-progress-track"
          :class="{ indeterminate: isIndeterminate }"
          role="progressbar"
          aria-label="更新下载进度"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="isIndeterminate ? undefined : percent"
        >
          <div
            class="update-progress-fill"
            :style="{ width: isIndeterminate ? '36%' : `${percent}%` }"
          ></div>
        </div>
        <div class="update-progress-meta">
          <span>{{ sizeText }}</span>
          <strong>{{ percentText }}</strong>
        </div>
        <div
          v-if="progress.status === 'error'"
          class="update-progress-error"
        >
          <span>{{ errorText }}</span>
          <button type="button" @click="progress.status = 'idle'">关闭</button>
        </div>
        <div
          v-else
          class="update-progress-hint"
        >
          {{ hintText }}
        </div>
      </div>
    </div>
  </Transition>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';

import { IPC_EVENT } from '@/event';
import { WINDOW_ID_ENUM } from '@/constant';
import {
  ipcRenderer,
  ipcRendererInvoke,
  ipcRendererOff,
  ipcRendererOn,
} from '@/utils';

type UpdateProgress = {
  status: 'idle' | 'downloading' | 'installing' | 'error';
  version?: string;
  receivedBytes?: number;
  totalBytes?: number;
  percent?: number | null;
  message?: string;
};

const progress = ref<UpdateProgress>({ status: 'idle' });

const isActive = computed(() => progress.value.status !== 'idle');
const isIndeterminate = computed(
  () =>
    progress.value.status === 'downloading' &&
    (!Number(progress.value.totalBytes) || progress.value.percent == null)
);

const percent = computed(() => {
  if (progress.value.status === 'installing') return 100;
  if (isIndeterminate.value) return 0;
  const raw = Number(progress.value.percent) || 0;
  return Math.max(0, Math.min(100, Math.round(raw)));
});

const percentText = computed(() =>
  isIndeterminate.value ? '计算中…' : `${percent.value}%`
);

const titleText = computed(() => {
  if (progress.value.status === 'error') return 'DeskControl 更新未完成';
  if (progress.value.status === 'installing') return 'DeskControl 更新已下载完成';
  return 'DeskControl 正在下载更新';
});

const stageText = computed(() => {
  if (progress.value.status === 'installing') return '下载完成，正在准备安装并重新启动…';
  if (progress.value.status === 'error') return '下载或准备更新时出现问题';
  return progress.value.message || '正在下载更新包…';
});

const formatBytes = (value: unknown) => {
  const bytes = Math.max(0, Number(value) || 0);
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB'];
  let size = bytes / 1024;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(size >= 100 ? 1 : 2)} ${units[index]}`;
};

const sizeText = computed(() => {
  const received = Number(progress.value.receivedBytes) || 0;
  const total = Number(progress.value.totalBytes) || 0;
  if (progress.value.status === 'installing') {
    return `更新包 ${formatBytes(progress.value.receivedBytes || total)} 已准备完成`;
  }
  if (progress.value.status === 'error') return '未完成下载';
  if (total > 0) {
    return `已下载 ${formatBytes(received)} / ${formatBytes(total)}`;
  }
  return received > 0 ? `已下载 ${formatBytes(received)}` : '正在建立下载连接';
});

const hintText = computed(() =>
  progress.value.status === 'installing'
    ? '应用将自动退出并启动新版本，请稍候…'
    : '请保持网络连接和应用开启；下载完成后会自动进入安装。'
);

const errorText = computed(() => progress.value.message || '请检查网络连接后重试。');

function handleProgress(_event: unknown, payload: UpdateProgress) {
  if (!payload?.status) return;
  progress.value = { ...payload };
}

onMounted(async () => {
  if (!ipcRenderer) return;
  ipcRendererOn(IPC_EVENT.updateProgress, handleProgress);
  try {
    const result = await ipcRendererInvoke({
      windowId: WINDOW_ID_ENUM.remote,
      channel: IPC_EVENT.getAppUpdateProgress,
      requestId: 'app-update-progress-init',
      data: {},
    });
    if (result?.code === 0 && result.data?.status && result.data.status !== 'idle') {
      progress.value = { ...result.data };
    }
  } catch (error) {
    console.log(error);
  }
});

onUnmounted(() => {
  ipcRendererOff(IPC_EVENT.updateProgress, handleProgress);
});
</script>

<style lang="scss" scoped>
.update-progress-overlay {
  position: fixed;
  inset: 0;
  z-index: 100000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  box-sizing: border-box;
  background: rgba(5, 8, 12, 0.76);
  backdrop-filter: blur(6px);
  -webkit-app-region: no-drag;
}

.update-progress-card {
  box-sizing: border-box;
  width: min(460px, calc(100vw - 36px));
  padding: 26px 28px 24px;
  border: 1px solid rgba(255, 218, 91, 0.24);
  border-radius: 16px;
  background: linear-gradient(150deg, #22252b 0%, #15171b 100%);
  box-shadow:
    0 28px 80px rgba(0, 0, 0, 0.55),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
  color: #f5f2e8;
  font-family: Inter, 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.update-progress-head {
  display: flex;
  align-items: center;
  gap: 15px;
}

.update-progress-mark {
  display: grid;
  flex: 0 0 48px;
  width: 48px;
  height: 48px;
  place-items: center;
  border: 1px solid rgba(255, 218, 91, 0.3);
  border-radius: 14px;
  background: rgba(255, 218, 91, 0.1);

  svg {
    width: 25px;
    height: 25px;
    fill: none;
    stroke: #ffda5b;
    stroke-width: 1.9;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}

.is-installing .update-progress-mark {
  border-color: rgba(90, 214, 150, 0.35);
  background: rgba(90, 214, 150, 0.11);

  svg {
    stroke: #69dda0;
  }
}

.is-error .update-progress-mark {
  border-color: rgba(255, 128, 111, 0.38);
  background: rgba(255, 128, 111, 0.1);

  svg {
    stroke: #ff9a8c;
  }
}

.update-progress-heading {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 4px;

  strong {
    color: #fff6d9;
    font-size: 19px;
    font-weight: 600;
    letter-spacing: 0.2px;
  }

  span {
    color: #a5a99e;
    font-size: 12px;
  }
}

.update-progress-stage {
  margin-top: 21px;
  overflow: hidden;
  color: #d7d6cd;
  font-size: 14px;
  line-height: 1.6;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.update-progress-track {
  position: relative;
  height: 10px;
  margin-top: 13px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.09);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.32);
}

.update-progress-fill {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #f0b929 0%, #ffe27a 100%);
  box-shadow: 0 0 14px rgba(255, 218, 91, 0.35);
  transition: width 0.18s ease;
}

.is-installing .update-progress-fill {
  background: linear-gradient(90deg, #31b879 0%, #75e5aa 100%);
  box-shadow: 0 0 14px rgba(90, 214, 150, 0.35);
}

.is-error .update-progress-fill {
  background: linear-gradient(90deg, #d56a5c 0%, #ff9b8e 100%);
  box-shadow: none;
}

.update-progress-track.indeterminate .update-progress-fill {
  position: absolute;
  left: 0;
  width: 36%;
  animation: update-progress-slide 1.15s ease-in-out infinite;
}

.update-progress-meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 14px;
  margin-top: 11px;
  color: #989d94;
  font-size: 12px;

  strong {
    color: #ffe280;
    font-size: 15px;
    font-weight: 600;
    white-space: nowrap;
  }
}

.is-installing .update-progress-meta strong {
  color: #7de5ae;
}

.is-error .update-progress-meta strong {
  color: #ff9b8e;
}

.update-progress-hint {
  margin-top: 18px;
  padding-top: 15px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  color: #838980;
  font-size: 12px;
  line-height: 1.65;
}

.update-progress-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 17px;
  padding-top: 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  color: #ff9b8e;
  font-size: 12px;
  line-height: 1.6;

  button {
    flex: 0 0 auto;
    height: 32px;
    padding: 0 14px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 8px;
    background: #282b2f;
    color: #f0ede4;
    font-size: 12px;
    cursor: pointer;
  }
}

.update-progress-fade-enter-active,
.update-progress-fade-leave-active {
  transition: opacity 0.18s ease;
}

.update-progress-fade-enter-from,
.update-progress-fade-leave-to {
  opacity: 0;
}

@keyframes update-progress-slide {
  0% {
    left: -38%;
  }

  100% {
    left: 102%;
  }
}
</style>
