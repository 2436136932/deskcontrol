<template>
  <div
    class="webrtc-wrap"
    :class="{ 'is-mobile-ui': isMobileUi }"
  >
    <div
      ref="dragEl"
      class="drag"
      :style="style"
    >
      <span
        class="txt"
        @click="showDetail = !showDetail"
      >
        连接详情
      </span>

      <div
        class="info"
        :class="{ show: showDetail }"
      >
        <div
          class="debug-area"
          @click="handleOpenDebug"
        ></div>
        <div
          v-if="appStore.showDebug"
          class="debug-info"
        >
          <div>
            <span
              class="item"
              @click="windowReload"
              >刷新</span
            >
            <span>，</span>
            <span
              class="item"
              @click="handleOpenDevTools({ windowId })"
              >控制台</span
            >
          </div>

          <div>
            <span>窗口Id：</span>
            <span
              class="link"
              @click="handleCopy(windowId)"
            >
              {{ windowId }}
            </span>
            <span>，</span>
            <span>roomId：</span>
            <span
              class="link"
              @click="handleCopy(roomId)"
            >
              {{ roomId }}
            </span>
          </div>
          <div>
            <span>socketId：</span>
            <span
              class="link"
              @click="handleCopy(mySocketId)"
            >
              {{ mySocketId }}
            </span>
          </div>
        </div>

        <div class="link-config">
          <div class="link-item">
            <n-space>
              <div class="link-label">模式：</div>
              <n-radio
                :checked="!isWatchMode"
                @change="isWatchMode = false"
              >
                控制模式
              </n-radio>
              <n-radio
                :checked="isWatchMode"
                @change="isWatchMode = true"
              >
                观看模式
              </n-radio>
            </n-space>
          </div>
          <div class="link-item">
            <n-space>
              <div class="link-label">鼠标：</div>
              <n-radio
                :checked="showCursor"
                @change="showCursor = true"
              >
                显示
              </n-radio>
              <n-radio
                :checked="!showCursor"
                @change="showCursor = false"
              >
                隐藏
              </n-radio>
            </n-space>
          </div>
          <div class="link-item">
            <n-space>
              <div class="link-label">码率：</div>
              <n-radio-group v-model:value="currentMaxBitrate">
                <n-radio
                  v-for="item in maxBitrate"
                  :key="item.value"
                  :value="item.value"
                >
                  {{ item.label }}
                </n-radio>
              </n-radio-group>
            </n-space>
          </div>
          <div class="link-item">
            <n-space>
              <div class="link-label">帧率：</div>
              <n-radio-group v-model:value="currentMaxFramerate">
                <n-radio
                  v-for="item in maxFramerate"
                  :key="item.value"
                  :value="item.value"
                >
                  {{ item.label }}
                </n-radio>
              </n-radio-group>
            </n-space>
          </div>
          <div class="link-item">
            <n-space>
              <div class="link-label">分辨率：</div>
              <n-radio-group v-model:value="currentResolutionRatio">
                <n-radio
                  v-for="item in resolutionRatio"
                  :key="item.value"
                  :value="item.value"
                >
                  {{ item.label }}
                </n-radio>
              </n-radio-group>
            </n-space>
          </div>
          <div class="link-item">
            <n-space>
              <div class="link-label">视频内容：</div>
              <n-radio-group v-model:value="currentVideoContentHint">
                <n-radio
                  v-for="item in videoContentHint"
                  :key="item.value"
                  :value="item.value"
                >
                  {{ item.label }}
                </n-radio>
              </n-radio-group>
            </n-space>
          </div>
          <div class="link-item">
            <n-space>
              <div class="link-label">音频内容：</div>
              <n-radio-group v-model:value="currentAudioContentHint">
                <n-radio
                  v-for="item in audioContentHint"
                  :key="item.value"
                  :value="item.value"
                >
                  {{ item.label }}
                </n-radio>
              </n-radio-group>
            </n-space>
          </div>
          <div class="link-item">
            <n-space>
              <div class="link-label">分辨率：</div>
              <div class="item">
                {{ videoSettings?.width + 'x' + videoSettings?.height }}
              </div>
            </n-space>
          </div>
          <div class="link-item">
            <n-space>
              <div class="link-label">帧率：</div>
              <div class="item">
                {{ videoSettings?.frameRate?.toFixed(2) }}
              </div>
            </n-space>
          </div>
          <div class="link-item">
            <n-space>
              <div class="link-label">延迟：</div>
              <div class="item">
                {{ rtcRtt }}
              </div>
            </n-space>
          </div>
          <div class="link-item">
            <n-space>
              <div class="link-label">丢包：</div>
              <div class="item">
                {{ rtcLoss }}
              </div>
            </n-space>
          </div>
          <div class="link-item">
            <n-space>
              <div class="link-label"></div>
              <div
                class="item btn"
                @click="handleClose"
              >
                关闭连接
              </div>
            </n-space>
          </div>
        </div>
      </div>
    </div>

    <div
      ref="videoWrapRef"
      class="remote-video"
      :class="{ 'hide-cursor': !showCursor, watch: isWatchMode }"
      @mousedown="handleMouseDown"
      @mousemove="handleMouseMove"
      @mouseup="handleMouseUp"
      @dblclick="handleDoublelclick"
      @contextmenu="handleContextmenu"
      @touchstart="handleTouchStart"
      @touchmove="handleTouchMove"
      @touchend="handleTouchEnd"
      @touchcancel="handleTouchCancel"
    ></div>

    <div
      v-if="showMobileVirtualCursor"
      class="mobile-virtual-cursor"
      :style="mobileVirtualCursorStyle"
      aria-hidden="true"
    >
      <svg viewBox="0 0 20 26">
        <path
          d="M1 1.2v20.4l5.1-4.6 3.5 7.4 3.6-1.7-3.4-7.1h7.4z"
        />
      </svg>
    </div>

    <aside
      v-if="isMobileUi"
      class="mobile-sidebar"
      @touchstart.stop
    >
      <button
        type="button"
        class="mobile-side-btn"
        :class="{ active: mobilePanel !== 'none' }"
        @click.stop="handleMobileBack"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        <span>返回</span>
      </button>
      <button
        type="button"
        class="mobile-side-btn"
        :class="{ active: mobilePanel === 'operation' }"
        @click.stop="toggleMobilePanel('operation')"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="4" width="6" height="6" rx="1.4" />
          <rect x="14" y="4" width="6" height="6" rx="1.4" />
          <rect x="4" y="14" width="6" height="6" rx="1.4" />
          <rect x="14" y="14" width="6" height="6" rx="1.4" />
        </svg>
        <span>操作</span>
      </button>
      <button
        type="button"
        class="mobile-side-btn"
        :class="{ active: mobilePanel === 'keyboard' }"
        @click.stop="toggleMobilePanel('keyboard')"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="6" width="18" height="12" rx="2.2" />
          <path d="M6.5 10h.01M9.5 10h.01M12.5 10h.01M15.5 10h.01M18 10h.01M7 13.5h.01M10 13.5h.01M13 13.5h.01M16 13.5h.01M9 16h6" />
        </svg>
        <span>键盘</span>
      </button>
      <button
        type="button"
        class="mobile-side-btn"
        :class="{ active: mobilePanel === 'mouse' }"
        @click.stop="toggleMobilePanel('mouse')"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="7" y="3" width="10" height="18" rx="5" />
          <path d="M12 3v6" />
        </svg>
        <span>鼠标</span>
      </button>
    </aside>

    <aside
      v-if="isMobileUi && mobilePanel === 'operation'"
      class="mobile-operation-panel"
      @touchstart.stop
    >
      <template v-if="!mobileSettingsOpen">
        <div class="mobile-op-head">
          <div class="mobile-op-device-icon">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="4" width="18" height="13" rx="2" />
              <path d="M8 21h8M12 17v4" />
            </svg>
          </div>
          <div class="mobile-op-device-info">
            <strong>{{ remoteDeviceName }}</strong>
            <span class="mobile-latency">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 18v-3M10 18v-6M15 18V9M20 18V5" />
              </svg>
              网络延时：{{ mobileLatencyText }}
            </span>
          </div>
        </div>
        <div class="mobile-op-menu">
          <button type="button" @click="mobileShowAllWindows">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="4" width="8" height="7" rx="1.4" />
              <rect x="13" y="4" width="8" height="7" rx="1.4" />
              <rect x="3" y="13" width="8" height="7" rx="1.4" />
              <rect x="13" y="13" width="8" height="7" rx="1.4" />
            </svg>
            <span>所有窗口</span>
          </button>
          <button type="button" @click="mobileShowDesktop">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="4" width="18" height="13" rx="2" />
              <path d="M8 21h8M12 17v4" />
            </svg>
            <span>显示桌面</span>
          </button>
          <button type="button" @click="cycleMobileQuality">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2.4" />
              <path d="M7 15l3-3 3 2 4-5" />
            </svg>
            <span>画质</span>
            <em>{{ mobileQualityLabel }}</em>
          </button>
          <button type="button" @click="cycleMobileWheelSpeed">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="8" />
              <path d="M8.5 10.5 12 7l3.5 3.5M8.5 13.5 12 17l3.5-3.5" />
            </svg>
            <span>滚轮速度</span>
            <em>{{ mobileWheelSpeedLabel }}</em>
          </button>
          <button type="button" @click="mobileSettingsOpen = true">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="3.2" />
              <path d="M19 13.5v-3l-2-.7a6.7 6.7 0 0 0-.7-1.7l.9-1.9-2.1-2.1-1.9.9a6.7 6.7 0 0 0-1.7-.7L10.8 2h-3l-.7 2.3a6.7 6.7 0 0 0-1.7.7l-1.9-.9L1.4 6.2l.9 1.9A6.7 6.7 0 0 0 1.6 9.8L0 10.5v3l1.6.7a6.7 6.7 0 0 0 .7 1.7l-.9 1.9 2.1 2.1 1.9-.9a6.7 6.7 0 0 0 1.7.7l.7 2.3h3l.7-2.3a6.7 6.7 0 0 0 1.7-.7l1.9.9 2.1-2.1-.9-1.9a6.7 6.7 0 0 0 .7-1.7z" transform="translate(2.5 0) scale(0.8)" />
            </svg>
            <span>设置</span>
          </button>
        </div>
        <button
          type="button"
          class="mobile-end-session"
          @click="handleClose"
        >
          结束远程控制
        </button>
      </template>
      <template v-else>
        <div class="mobile-op-head mobile-settings-head">
          <button
            type="button"
            class="mobile-op-back"
            @click="mobileSettingsOpen = false"
          >
            ‹
          </button>
          <strong>设置</strong>
        </div>
        <div class="mobile-settings-list">
          <label>
            <span>观看模式</span>
            <input v-model="isWatchMode" type="checkbox" />
          </label>
          <label>
            <span>显示鼠标指针</span>
            <input v-model="showCursor" type="checkbox" />
          </label>
          <div><span>当前画质</span><b>{{ mobileQualityLabel }}</b></div>
          <div><span>分辨率</span><b>{{ videoSettings?.width || '—' }} × {{ videoSettings?.height || '—' }}</b></div>
          <div><span>帧率</span><b>{{ videoSettings?.frameRate ? videoSettings.frameRate.toFixed(1) + ' fps' : '—' }}</b></div>
          <div><span>延迟</span><b>{{ rtcRtt || '—' }}</b></div>
          <div><span>丢包</span><b>{{ rtcLoss || '—' }}</b></div>
        </div>
      </template>
    </aside>

    <section
      v-if="isMobileUi && mobilePanel === 'keyboard'"
      class="mobile-keyboard-panel"
      @touchstart.stop
    >
      <div class="mobile-keyboard-tabs">
        <button
          v-for="tab in mobileKeyboardTabs"
          :key="tab.key"
          type="button"
          :class="{ active: mobileKeyboardTab === tab.key }"
          @click="selectMobileKeyboardTab(tab.key)"
        >
          {{ tab.label }}
        </button>
        <button
          type="button"
          class="mobile-keyboard-collapse"
          aria-label="收起键盘"
          @click="closeMobilePanel"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </div>
      <div
        v-if="mobileKeyboardTab === 'phone'"
        class="mobile-phone-keyboard"
      >
        <input
          ref="mobileImeRef"
          class="mobile-ime-input"
          type="text"
          inputmode="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          aria-label="手机输入法输入到被控端"
          :value="mobileImeText"
          @input="handleMobileImeInput"
          @compositionstart="mobileImeComposing = true"
          @compositionend="handleMobileImeCompositionEnd"
          @keydown.enter.prevent="handleMobileImeEnter"
        />
        <p>使用手机输入法直接输入到被控端</p>
      </div>
      <div
        v-else-if="mobileKeyboardTab === 'shortcuts'"
        class="mobile-shortcuts"
      >
        <button
          v-for="item in mobileShortcutItems"
          :key="item.label"
          type="button"
          :disabled="isWatchMode"
          @click="item.action()"
        >
          {{ item.label }}
        </button>
      </div>
      <div
        v-else
        class="mobile-computer-keyboard"
      >
        <div
          v-for="(row, rowIndex) in mobileKeyboardRows"
          :key="rowIndex"
          class="mobile-key-row"
        >
          <button
            v-for="key in row"
            :key="key.label"
            type="button"
            :class="{ wide: key.wide }"
            :disabled="isWatchMode"
            @click="sendRemoteKeyName(key.value)"
          >
            {{ key.label }}
          </button>
        </div>
      </div>
    </section>

    <aside
      v-if="isMobileUi && mobilePanel === 'mouse'"
      ref="mobileMousePanelRef"
      class="mobile-mouse-panel"
      :class="{
        'is-positioned': mobileMousePos.x >= 0,
        dragging: mobileMouseDragging,
        'left-holding': virtualLeftHeld,
      }"
      :style="mobileMousePanelStyle"
      @touchstart.stop
    >
      <button
        type="button"
        class="mobile-mouse-click-zone mobile-mouse-click-left"
        aria-label="鼠标左键，按住拖动等同正常左键拖动"
        @pointerdown.stop.prevent="startVirtualLeftPress"
        @pointermove.stop.prevent="moveVirtualLeftPress"
        @pointerup.stop.prevent="endVirtualLeftPress"
        @pointercancel.stop.prevent="cancelVirtualLeftPress"
        @lostpointercapture="cancelVirtualLeftPress"
      ></button>
      <button
        type="button"
        class="mobile-mouse-click-zone mobile-mouse-click-right"
        aria-label="鼠标右键"
        @pointerdown.stop.prevent="handleTouchRightClick"
      ></button>
      <div
        class="mobile-mouse-wheel"
        @pointerdown.stop
      >
        <button
          type="button"
          aria-label="向上滚动，点按滚动一格，长按连续滚动"
          @pointerdown.stop.prevent="startMobileScroll('up', $event)"
          @pointerup.stop="finishMobileScroll"
          @pointerleave="finishMobileScroll"
          @pointercancel.stop="stopMobileScroll"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5.8 15.3 12 7.8l6.2 7.5z" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="向下滚动，点按滚动一格，长按连续滚动"
          @pointerdown.stop.prevent="startMobileScroll('down', $event)"
          @pointerup.stop="finishMobileScroll"
          @pointerleave="finishMobileScroll"
          @pointercancel.stop="stopMobileScroll"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5.8 8.7 12 16.2l6.2-7.5z" />
          </svg>
        </button>
      </div>
      <div
        class="mobile-mouse-dots"
        aria-label="按住八个点拖动整个虚拟鼠标，光标固定在左上角；碰到屏幕边缘后继续拖动可平移远端画面"
        @pointerdown.stop.prevent="startVirtualMouseMove"
        @pointermove.stop.prevent="moveVirtualMouseMove"
        @pointerup.stop.prevent="endVirtualMouseMove"
        @pointercancel.stop.prevent="endVirtualMouseMove"
        @lostpointercapture="endVirtualMouseMove"
      >
        <span
          v-for="n in 8"
          :key="n"
          class="mobile-mouse-dot"
        ></span>
      </div>
    </aside>

    <div
      v-if="loading"
      class="loading"
    >
      正在连接...
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useDraggable } from '@vueuse/core';
import {
  computeBox,
  copyToClipBoard,
  getRandomString,
  windowReload,
} from 'billd-utils';
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { ENGLISH_LETTER, NUT_KEY_MAP, WINDOW_ID_ENUM } from '@/constant';
import { IPC_EVENT } from '@/event';
import { useIpcRendererSend } from '@/hooks/use-ipcRendererSend';
import { useRTCParams } from '@/hooks/use-rtcParams';
import { useTip } from '@/hooks/use-tip';
import { useWebsocket } from '@/hooks/use-websocket';
import router, { routerName } from '@/router';
import { useAppStore } from '@/store/app';
import { useNetworkStore } from '@/store/network';
import {
  BilldDeskBehaviorEnum,
  WsBilldDeskBehaviorType,
  WsBilldDeskStartRemote,
  WsBilldDeskStartRemoteResult,
  WsChangeAudioContentHintType,
  WsChangeMaxBitrateType,
  WsChangeMaxFramerateType,
  WsChangeResolutionRatioType,
  WsChangeVideoContentHintType,
  WsConnectStatusEnum,
  WsMsgTypeEnum,
} from '@/types/websocket';
import {
  ipcRenderer,
  ipcRendererInvoke,
  ipcRendererSend,
  videoFullBox,
} from '@/utils';

const route = useRoute();
const appStore = useAppStore();
const networkStore = useNetworkStore();

const {
  initWs,
  remoteDeskUserUuid,
  remoteDeskUserPassword,
  deskUserUuid,
  deskUserPassword,
  connectStatus,
} = useWebsocket();

const {
  maxBitrate,
  maxFramerate,
  resolutionRatio,
  audioContentHint,
  videoContentHint,
} = useRTCParams();

const { handleOpenDevTools } = useIpcRendererSend();

const titlebarHeight = ref(50);
const loading = ref(true);
const isWatchMode = ref(false);
const showCursor = ref(true);
const isAndroidShell = Boolean((window as any).DeskControlApp);
const isMobileUi =
  isAndroidShell ||
  Boolean(window.matchMedia?.('(pointer: coarse)').matches) ||
  window.innerWidth <= 768;
type MobilePanel = 'none' | 'operation' | 'keyboard' | 'mouse';
type MobileKeyboardTab = 'phone' | 'shortcuts' | 'computer';
const mobilePanel = ref<MobilePanel>('none');
const mobileKeyboardTab = ref<MobileKeyboardTab>('phone');
const mobileSettingsOpen = ref(false);
const mobileImeRef = ref<HTMLInputElement>();
const mobileImeText = ref('');
let mobileImeSentText = '';
let mobileImeComposing = false;
let mobileImeCommitTimer: ReturnType<typeof setTimeout> | undefined;
let mobileScrollTimer: ReturnType<typeof setInterval> | undefined;
let mobileScrollHoldTimer: ReturnType<typeof setTimeout> | undefined;
let mobileScrollDirection: 'up' | 'down' | null = null;
let mobileScrollLongPress = false;
const mobileMousePanelRef = ref<HTMLElement>();
const mobileMousePos = reactive({ x: -1, y: -1 });
const mobileMouseDragging = ref(false);
const virtualLeftHeld = ref(false);
let virtualLeftPointer: {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
} | null = null;
let virtualLeftHoldTimer: ReturnType<typeof setTimeout> | undefined;
let virtualLeftTapTimer: ReturnType<typeof setTimeout> | undefined;
let virtualLeftLastTapAt = 0;
let virtualMouseMoveState: {
  pointerId: number;
  lastX: number;
  lastY: number;
} | null = null;
const mobileQualityIndex = ref(1);
const mobileQualityOptions = [
  { label: '流畅', bitrate: 1000, framerate: 20, resolution: 720 },
  { label: '高清', bitrate: 2000, framerate: 30, resolution: 1080 },
  { label: '超清', bitrate: 3000, framerate: 60, resolution: 1080 },
];
const mobileQualityLabel = computed(
  () => mobileQualityOptions[mobileQualityIndex.value]?.label || '高清'
);
type MobileWheelSpeedPreset = { label: string; multiplier: number };
const MOBILE_WHEEL_SPEED_STORAGE_KEY = 'deskcontrol.mobileWheelSpeed';
const MOBILE_WHEEL_BASE_STEPS = 6;
const mobileWheelSpeedPresets: MobileWheelSpeedPreset[] = [
  { label: '慢', multiplier: 0.5 },
  { label: '标准', multiplier: 1 },
  { label: '较快', multiplier: 1.5 },
  { label: '快', multiplier: 2 },
  { label: '极速', multiplier: 3 },
];
function loadMobileWheelSpeedIndex() {
  try {
    const saved = Number(localStorage.getItem(MOBILE_WHEEL_SPEED_STORAGE_KEY));
    const index = mobileWheelSpeedPresets.findIndex(
      (item) => Math.abs(item.multiplier - saved) < 0.001
    );
    return index >= 0 ? index : 1;
  } catch (error) {
    return 1;
  }
}
const mobileWheelSpeedIndex = ref(loadMobileWheelSpeedIndex());
const mobileWheelSpeedPreset = computed(
  () =>
    mobileWheelSpeedPresets[mobileWheelSpeedIndex.value] ||
    mobileWheelSpeedPresets[1]
);
const mobileWheelSpeedLabel = computed(
  () => `${mobileWheelSpeedPreset.value.label} ${mobileWheelSpeedPreset.value.multiplier}×`
);

/** 将速度档位换算成远端每次收到的滚轮步数，标准档保持原行为（6 步）。 */
function getMobileWheelSteps() {
  return Math.max(
    1,
    Math.round(MOBILE_WHEEL_BASE_STEPS * mobileWheelSpeedPreset.value.multiplier)
  );
}

function cycleMobileWheelSpeed() {
  mobileWheelSpeedIndex.value =
    (mobileWheelSpeedIndex.value + 1) % mobileWheelSpeedPresets.length;
  const preset = mobileWheelSpeedPreset.value;
  try {
    localStorage.setItem(
      MOBILE_WHEEL_SPEED_STORAGE_KEY,
      String(preset.multiplier)
    );
  } catch (error) {
    // 存储不可用时只在当前远控会话内生效。
  }
  window.$message?.success?.(
    `滚轮速度已设为${preset.label}（${preset.multiplier}×）`
  );
}
const mobileKeyboardTabs: { key: MobileKeyboardTab; label: string }[] = [
  { key: 'phone', label: '手机键盘' },
  { key: 'shortcuts', label: '快捷键' },
  { key: 'computer', label: '电脑键盘' },
];
const mobileKeyboardRows: { label: string; value: string; wide?: boolean }[][] = [
  [
    { label: 'Esc', value: 'Escape' },
    { label: '1', value: '1' },
    { label: '2', value: '2' },
    { label: '3', value: '3' },
    { label: '4', value: '4' },
    { label: '5', value: '5' },
    { label: '6', value: '6' },
    { label: '7', value: '7' },
    { label: '8', value: '8' },
    { label: '9', value: '9' },
    { label: '0', value: '0' },
    { label: '⌫', value: 'Backspace' },
  ],
  [
    { label: 'Tab', value: 'Tab', wide: true },
    { label: 'Q', value: 'Q' },
    { label: 'W', value: 'W' },
    { label: 'E', value: 'E' },
    { label: 'R', value: 'R' },
    { label: 'T', value: 'T' },
    { label: 'Y', value: 'Y' },
    { label: 'U', value: 'U' },
    { label: 'I', value: 'I' },
    { label: 'O', value: 'O' },
    { label: 'P', value: 'P' },
  ],
  [
    { label: 'Caps', value: 'CapsLock', wide: true },
    { label: 'A', value: 'A' },
    { label: 'S', value: 'S' },
    { label: 'D', value: 'D' },
    { label: 'F', value: 'F' },
    { label: 'G', value: 'G' },
    { label: 'H', value: 'H' },
    { label: 'J', value: 'J' },
    { label: 'K', value: 'K' },
    { label: 'L', value: 'L' },
    { label: 'Enter', value: 'Enter', wide: true },
  ],
  [
    { label: 'Shift', value: 'ShiftLeft', wide: true },
    { label: 'Z', value: 'Z' },
    { label: 'X', value: 'X' },
    { label: 'C', value: 'C' },
    { label: 'V', value: 'V' },
    { label: 'B', value: 'B' },
    { label: 'N', value: 'N' },
    { label: 'M', value: 'M' },
    { label: ',', value: ',' },
    { label: '.', value: '.' },
    { label: '/', value: '/' },
  ],
  [
    { label: 'Ctrl', value: 'ControlLeft', wide: true },
    { label: 'Alt', value: 'AltLeft', wide: true },
    { label: 'Space', value: 'Space', wide: true },
    { label: '←', value: 'ArrowLeft' },
    { label: '↑', value: 'ArrowUp' },
    { label: '↓', value: 'ArrowDown' },
    { label: '→', value: 'ArrowRight' },
  ],
];
const remoteTargetIsAndroid = computed(
  () => route.query.targetPlatform === 'android'
);
const remoteDeviceName = computed(
  () => String(route.query.remoteDeviceName || remoteDeskUserUuid.value || '远程电脑')
);
const receiverId = ref('');
const loopBilldDeskUpdateUserTimer = ref();
const showDetail = ref(false);
const dragEl = ref<HTMLDivElement>();
const { style } = useDraggable(dragEl, {
  initialValue: { x: 40, y: 40 },
});
const currentMaxBitrate = ref(maxBitrate.value[3].value);
const currentMaxFramerate = ref(maxFramerate.value[4].value);
const currentResolutionRatio = ref(resolutionRatio.value[3].value);
const currentVideoContentHint = ref(videoContentHint.value[3].value);
const currentAudioContentHint = ref(audioContentHint.value[0].value);

let clickTimer: any;
let isLongClick = false;
let touchLongPressTimer: ReturnType<typeof setTimeout> | undefined;
const touchSession = {
  mode: 'idle' as 'idle' | 'pointer' | 'pan' | 'pinch' | 'suppress',
  startClientX: 0,
  startClientY: 0,
  moved: false,
  dragging: false,
  longPress: false,
  suppressTap: false,
};
const REMOTE_ZOOM_MIN = 1;
const REMOTE_ZOOM_MAX = 3;
// 手机端箭头整体位于悬浮鼠标外框左上角外侧，与外框留出约 8px 间隙，避免视觉上粘连。
// 箭头宽 20px，因此尖端热点相对外框左上角向左上偏移 28px。
const VIRTUAL_CURSOR_OUTSET = 28;
const remoteZoom = reactive({ scale: 1, tx: 0, ty: 0 });
let pinchGesture: {
  startDistance: number;
  startScale: number;
  contentX: number;
  contentY: number;
} | null = null;
let panStartTx = 0;
let panStartTy = 0;
const touchLastPoint = { x: 500, y: 500 };
const viewportVersion = ref(0);
let mouseCameraSnapshot: { scale: number; tx: number; ty: number } | null =
  null;
const videoList = ref<HTMLVideoElement[]>([]);
const videoWrapRef = ref<HTMLVideoElement>();
const windowId = ref(WINDOW_ID_ENUM.webrtc);
const roomId = ref('');
const videoMap = ref(new Map());
const mySocketId = computed(() => {
  return networkStore.wsMap.get(roomId.value)?.socketIo?.id || '';
});

const rtcRtt = computed(() => {
  const arr: string[] = [];
  networkStore.rtcMap.forEach((rtc) => {
    arr.push(`${rtc.rtt}ms`);
  });
  return arr.join();
});

const mobileLatencyText = computed(() => {
  const first = rtcRtt.value.split(',')[0];
  if (!first || first.startsWith('-')) return '检测中';
  return first;
});

const mobileShortcutItems = computed(() => {
  if (remoteTargetIsAndroid.value) {
    return [
      { label: '返回', action: () => sendRemoteSpecialKey('Back') },
      { label: '主页', action: () => sendRemoteSpecialKey('Home') },
      { label: '回车', action: () => sendRemoteSpecialKey('Enter') },
      { label: '退格', action: () => sendRemoteSpecialKey('Backspace') },
    ];
  }
  return [
    { label: 'Esc', action: () => sendRemoteSpecialKey('Escape') },
    { label: 'Tab', action: () => sendRemoteSpecialKey('Tab') },
    { label: 'Enter', action: () => sendRemoteSpecialKey('Enter') },
    { label: '退格', action: () => sendRemoteSpecialKey('Backspace') },
    { label: 'Delete', action: () => sendRemoteSpecialKey('Delete') },
    { label: 'Win', action: () => sendRemoteShortcut(['LeftWin']) },
    { label: 'Alt+Tab', action: () => sendRemoteShortcut(['AltLeft', 'Tab']) },
    { label: 'Win+D', action: () => sendRemoteShortcut(['LeftWin', 'D']) },
    { label: 'Ctrl+C', action: () => sendRemoteShortcut(['ControlLeft', 'C']) },
    { label: 'Ctrl+V', action: () => sendRemoteShortcut(['ControlLeft', 'V']) },
    { label: 'Ctrl+Z', action: () => sendRemoteShortcut(['ControlLeft', 'Z']) },
    { label: 'Ctrl+A', action: () => sendRemoteShortcut(['ControlLeft', 'A']) },
    { label: '↑', action: () => sendRemoteSpecialKey('ArrowUp') },
    { label: '↓', action: () => sendRemoteSpecialKey('ArrowDown') },
    { label: '←', action: () => sendRemoteSpecialKey('ArrowLeft') },
    { label: '→', action: () => sendRemoteSpecialKey('ArrowRight') },
  ];
});

const rtcLoss = computed(() => {
  const arr: string[] = [];
  networkStore.rtcMap.forEach((rtc) => {
    arr.push(`${Number(rtc.loss.toFixed(2))}%`);
  });
  return arr.join();
});

const initVideo = ref(true);
const clickNum = ref(0);
const loopGetSettingsTimer = ref();
const loopReconnectTimer = ref();
let loopSignalRetryTimer: ReturnType<typeof setInterval> | undefined;
let loopVideoReadyTimer: ReturnType<typeof setInterval> | undefined;
let signalRetryCount = 0;
const videoSettings = ref<MediaTrackSettings>();

onMounted(() => {
  console.log('webrtc页面');
  console.log(route.query);
  if (route.query.deskUserUuid !== undefined) {
    deskUserUuid.value = String(route.query.deskUserUuid);
  } else {
    window.$message.error('设备代码为空');
    return;
  }
  if (route.query.deskUserPassword !== undefined) {
    deskUserPassword.value = String(route.query.deskUserPassword);
  } else {
    window.$message.error('临时密码为空');
    return;
  }
  if (route.query.remoteDeskUserUuid !== undefined) {
    remoteDeskUserUuid.value = String(route.query.remoteDeskUserUuid);
  } else {
    window.$message.error('远程设备代码为空');
    return;
  }
  if (route.query.remoteDeskUserPassword !== undefined) {
    remoteDeskUserPassword.value = String(route.query.remoteDeskUserPassword);
  } else {
    window.$message.error('远程设备密码为空');
    return;
  }
  if (route.query.roomId !== undefined) {
    roomId.value = String(route.query.roomId);
  }
  if (route.query.maxBitrate !== undefined) {
    currentMaxBitrate.value = Number(route.query.maxBitrate);
  }
  if (route.query.maxFramerate !== undefined) {
    currentMaxFramerate.value = Number(route.query.maxFramerate);
  }
  if (route.query.resolutionRatio !== undefined) {
    currentResolutionRatio.value = Number(route.query.resolutionRatio);
  }
  if (route.query.videoContentHint !== undefined) {
    currentVideoContentHint.value = String(route.query.videoContentHint);
  }
  if (route.query.audioContentHint !== undefined) {
    currentAudioContentHint.value = String(route.query.audioContentHint);
  }
  setNativeRemoteImmersive(true);
  init();
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  setNativeRemoteImmersive(false);
  clearInterval(loopBilldDeskUpdateUserTimer.value);
  clearInterval(loopSignalRetryTimer);
  clearInterval(loopVideoReadyTimer);
  stopMobileScroll();
  cancelVirtualLeftPress();
  clearPendingVirtualLeftTap();
  endVirtualMouseMove();
  mobileImeRef.value?.blur();
  videoWrapRef.value?.removeEventListener('wheel', handleMouseWheel);
  window.removeEventListener('resize', handleResize);
  window.removeEventListener('keydown', handleKeyDown);
  window.removeEventListener('keydown', handleKeyCombination);

  window.removeEventListener('keyup', handleKeyUp);
  networkStore.removeAllWsAndRtc();
});

function handleOpenDebug() {
  if (clickNum.value < 5) {
    clickNum.value += 1;
    setTimeout(() => {
      clickNum.value = 1;
    }, 3000);
  } else {
    appStore.showDebug = true;
  }
}

function handleKeyCombination(event: KeyboardEvent) {
  if (isWatchMode.value) return;
  if (event.ctrlKey) {
    const key = event.key.toLowerCase();
    ENGLISH_LETTER.forEach((item) => {
      if (item === key) {
        console.log(`Ctrl+${key} 被按下`);
        networkStore.rtcMap
          .get(receiverId.value)
          ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
            requestId: getRandomString(8),
            msgType: WsMsgTypeEnum.billdDeskBehavior,
            data: {
              roomId: roomId.value,
              sender: mySocketId.value,
              receiver: receiverId.value,
              type: BilldDeskBehaviorEnum.keyboardPressKey,
              key: [
                NUT_KEY_MAP.ControlLeft,
                NUT_KEY_MAP[event.code] ||
                  NUT_KEY_MAP[event.key.toUpperCase()] ||
                  event.key,
              ],
              x: 0,
              y: 0,
              amount: 0,
            },
          });
      }
    });
  }
  if (event.metaKey) {
    const key = event.key.toLowerCase();
    ENGLISH_LETTER.forEach((item) => {
      if (item === key) {
        console.log(`MetaKey+${key} 被按下`);
        networkStore.rtcMap
          .get(receiverId.value)
          ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
            requestId: getRandomString(8),
            msgType: WsMsgTypeEnum.billdDeskBehavior,
            data: {
              roomId: roomId.value,
              sender: mySocketId.value,
              receiver: receiverId.value,
              type: BilldDeskBehaviorEnum.keyboardPressKey,
              key: [
                NUT_KEY_MAP.MetaLeft,
                NUT_KEY_MAP[event.code] ||
                  NUT_KEY_MAP[event.key.toUpperCase()] ||
                  event.key,
              ],
              x: 0,
              y: 0,
              amount: 0,
            },
          });
      }
    });
  }
}

function handleResize() {
  videoList.value.forEach((item) => {
    handleVideoElSize(item, false);
  });
  clampRemoteZoomState();
  viewportVersion.value += 1;
  nextTick(() => clampMobileMousePosition());
}

function init() {
  handleInitIpcRendererOn();
  handleInitIpcRendererSend();
  handleLoopBilldDeskUpdateUserTimer();
  videoWrapRef.value?.addEventListener('wheel', handleMouseWheel);
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keydown', handleKeyCombination);
  window.addEventListener('keyup', handleKeyUp);
  initWs({
    roomId: roomId.value,
    isAnchor: false,
    isRemoteDesk: true,
    isHostWindow: false,
  });
  startVideoReadyWatch();
  loopGetSettings();
}

watch(
  () => connectStatus.value,
  (newval) => {
    console.log('connectStatus', newval);
    if (newval === WsConnectStatusEnum.connect) {
      clearInterval(loopReconnectTimer.value);
      handleWsMsg();
    } else if (newval === WsConnectStatusEnum.disconnect) {
      console.log('disconnect');
    }
  },
  { immediate: true }
);

watch(
  () => currentMaxBitrate.value,
  (newval) => {
    networkStore.rtcMap
      .get(receiverId.value)
      ?.dataChannelSend<WsChangeMaxBitrateType['data']>({
        requestId: getRandomString(8),
        msgType: WsMsgTypeEnum.changeMaxBitrate,
        data: {
          live_room_id: Number(roomId.value),
          val: newval,
        },
      });
  }
);
watch(
  () => currentMaxFramerate.value,
  (newval) => {
    networkStore.rtcMap
      .get(receiverId.value)
      ?.dataChannelSend<WsChangeMaxFramerateType['data']>({
        requestId: getRandomString(8),
        msgType: WsMsgTypeEnum.changeMaxFramerate,
        data: {
          live_room_id: Number(roomId.value),
          val: newval,
        },
      });
  }
);
watch(
  () => currentResolutionRatio.value,
  (newval) => {
    networkStore.rtcMap
      .get(receiverId.value)
      ?.dataChannelSend<WsChangeResolutionRatioType['data']>({
        requestId: getRandomString(8),
        msgType: WsMsgTypeEnum.changeResolutionRatio,
        data: {
          live_room_id: Number(roomId.value),
          val: newval,
        },
      });
  }
);
watch(
  () => currentVideoContentHint.value,
  (newval) => {
    networkStore.rtcMap
      .get(receiverId.value)
      ?.dataChannelSend<WsChangeVideoContentHintType['data']>({
        requestId: getRandomString(8),
        msgType: WsMsgTypeEnum.changeVideoContentHint,
        data: {
          live_room_id: Number(roomId.value),
          val: newval,
        },
      });
  }
);
watch(
  () => currentAudioContentHint.value,
  (newval) => {
    networkStore.rtcMap
      .get(receiverId.value)
      ?.dataChannelSend<WsChangeAudioContentHintType['data']>({
        requestId: getRandomString(8),
        msgType: WsMsgTypeEnum.changeAudioContentHint,
        data: {
          live_room_id: Number(roomId.value),
          val: newval,
        },
      });
  }
);

function handleLoopBilldDeskUpdateUserTimer() {
  clearInterval(loopBilldDeskUpdateUserTimer.value);
  loopBilldDeskUpdateUserTimer.value = setInterval(() => {
    networkStore.wsMap.get(roomId.value)?.send<WsBilldDeskStartRemote['data']>({
      requestId: getRandomString(8),
      msgType: WsMsgTypeEnum.billdDeskUpdateUser,
      data: {
        roomId: roomId.value,
        sender: mySocketId.value,
        receiver: '',
        maxBitrate: currentMaxBitrate.value,
        maxFramerate: currentMaxFramerate.value,
        resolutionRatio: currentResolutionRatio.value,
        videoContentHint: currentVideoContentHint.value,
        audioContentHint: currentAudioContentHint.value,
        isHostWindow: false,
        deskUserUuid: deskUserUuid.value,
        deskUserPassword: deskUserPassword.value,
        remoteDeskUserUuid: remoteDeskUserUuid.value,
        remoteDeskUserPassword: remoteDeskUserPassword.value,
      },
    });
  }, 1000 * 2);
}

function stopSignalRetry() {
  if (loopSignalRetryTimer) {
    clearInterval(loopSignalRetryTimer);
    loopSignalRetryTimer = undefined;
  }
}

function sendStartRemoteRequest() {
  const ws = networkStore.wsMap.get(roomId.value);
  console.warn('发送开始远控请求', {
    roomId: roomId.value,
    socketId: mySocketId.value,
    attempt: signalRetryCount + 1,
  });
  ws?.send<WsBilldDeskStartRemote['data']>({
    requestId: getRandomString(8),
    msgType: WsMsgTypeEnum.billdDeskStartRemote,
    data: {
      roomId: roomId.value,
      sender: mySocketId.value,
      receiver: '',
      maxBitrate: currentMaxBitrate.value,
      maxFramerate: currentMaxFramerate.value,
      resolutionRatio: currentResolutionRatio.value,
      videoContentHint: currentVideoContentHint.value,
      audioContentHint: currentAudioContentHint.value,
      isHostWindow: false,
      deskUserUuid: deskUserUuid.value,
      deskUserPassword: deskUserPassword.value,
      remoteDeskUserUuid: remoteDeskUserUuid.value,
      remoteDeskUserPassword: remoteDeskUserPassword.value,
    },
  });
}

/**
 * 被控端可能没收到 StartRemote / 正在屏幕采集。旧逻辑只发一次请求，被控端
 * 任何一步失败，控制端都永久显示“连接中”。这里按 4 秒重试，直到收到 offer
 * （rtcMap 中出现会话）或超时给出明确提示。
 */
function startSignalRetry() {
  stopSignalRetry();
  signalRetryCount = 0;
  loopSignalRetryTimer = setInterval(() => {
    if (networkStore.rtcMap.size > 0) {
      stopSignalRetry();
      return;
    }
    if (signalRetryCount >= 6) {
      stopSignalRetry();
      loading.value = false;
      window.$message?.error?.(
        '连接超时：被控端未返回画面，请确认 Windows 端已启动并在线'
      );
      return;
    }
    signalRetryCount += 1;
    sendStartRemoteRequest();
  }, 4000);
}

/** 部分 Android WebView 的 ICE 状态事件不完整，用真实视频帧尺寸兜底关闭 loading */
function startVideoReadyWatch() {
  clearInterval(loopVideoReadyTimer);
  loopVideoReadyTimer = setInterval(() => {
    for (const item of networkStore.rtcMap.values()) {
      const videoEl = item?.videoEl;
      if (videoEl && (videoEl.videoWidth > 0 || videoEl.readyState >= 2)) {
        loading.value = false;
        return;
      }
    }
  }, 500);
}

function handleWsMsg() {
  const ws = networkStore.wsMap.get(roomId.value);
  // 收到billdDeskStartRemoteResult
  ws?.socketIo?.on(
    WsMsgTypeEnum.billdDeskStartRemoteResult,
    (data: WsBilldDeskStartRemoteResult['data']) => {
      console.log('收到billdDeskStartRemoteResult', data);
      if (data.code !== 0) {
        stopSignalRetry();
        useTip({
          content: data.msg,
          hiddenCancel: true,
          hiddenClose: true,
        });
      } else {
        if (data.data) {
          receiverId.value = data.data.receiver;
          appStore.remoteDesk.set(data.data.receiver, {
            deskUserUuid: data.data.deskUserUuid,
            remoteDeskUserUuid: data.data.remoteDeskUserUuid,
            audioContentHint: data.data.audioContentHint,
            videoContentHint: data.data.videoContentHint,
            sender: data.data.sender,
            isClose: false,
            maxBitrate: data.data.maxBitrate,
            maxFramerate: data.data.maxFramerate,
            resolutionRatio: data.data.resolutionRatio,
          });
        }
      }
    }
  );
  sendStartRemoteRequest();
  startSignalRetry();
}

function handleInitIpcRendererSend() {}

function handleInitIpcRendererOn() {}

function loopGetSettings() {
  clearInterval(loopGetSettingsTimer.value);
  loopGetSettingsTimer.value = setInterval(() => {
    networkStore.rtcMap
      .get(receiverId.value)
      ?.localStream?.getVideoTracks()
      .forEach((item) => {
        videoSettings.value = item.getSettings();
      });
  }, 1000);
}

function handleMouseWheel(event: WheelEvent) {
  if (isWatchMode.value) return;
  event.preventDefault();
  if (event.deltaY > 0) {
    networkStore.rtcMap
      .get(receiverId.value)
      ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
        requestId: getRandomString(8),
        msgType: WsMsgTypeEnum.billdDeskBehavior,
        data: {
          roomId: roomId.value,
          sender: mySocketId.value,
          receiver: receiverId.value,
          type: BilldDeskBehaviorEnum.scrollDown,
          key: [0],
          x: 0,
          y: 0,
          amount: Math.abs(event.deltaY),
        },
      });
  } else if (event.deltaY < 0) {
    networkStore.rtcMap
      .get(receiverId.value)
      ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
        requestId: getRandomString(8),
        msgType: WsMsgTypeEnum.billdDeskBehavior,
        data: {
          roomId: roomId.value,
          sender: mySocketId.value,
          receiver: receiverId.value,
          type: BilldDeskBehaviorEnum.scrollUp,
          key: [0],
          x: 0,
          y: 0,
          amount: Math.abs(event.deltaY),
        },
      });
  }
  if (event.deltaX > 0) {
    networkStore.rtcMap
      .get(receiverId.value)
      ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
        requestId: getRandomString(8),
        msgType: WsMsgTypeEnum.billdDeskBehavior,
        data: {
          roomId: roomId.value,
          sender: mySocketId.value,
          receiver: receiverId.value,
          type: BilldDeskBehaviorEnum.scrollRight,
          key: [0],
          x: 0,
          y: 0,
          amount: Math.abs(event.deltaX),
        },
      });
  } else if (event.deltaX < 0) {
    networkStore.rtcMap
      .get(receiverId.value)
      ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
        requestId: getRandomString(8),
        msgType: WsMsgTypeEnum.billdDeskBehavior,
        data: {
          roomId: roomId.value,
          sender: mySocketId.value,
          receiver: receiverId.value,
          type: BilldDeskBehaviorEnum.scrollLeft,
          key: [0],
          x: 0,
          y: 0,
          amount: Math.abs(event.deltaX),
        },
      });
  }
}

function setNativeRemoteImmersive(enabled: boolean) {
  if (!isAndroidShell) return;
  try {
    (window as any).DeskControlApp?.setRemoteImmersiveEnabled?.(enabled);
  } catch (error) {
    console.log('切换远程控制沉浸式状态栏失败', error);
  }
}

/**
 * 结束当前远程会话。Android 壳内只返回设备列表，不重载 WebView，
 * 由原生桥恢复系统状态栏，应用进程保持在前台。
 */
function leaveRemoteControl() {
  resetRemoteZoom();
  setNativeRemoteImmersive(false);
  networkStore.removeAllWsAndRtc();
  router.replace({ name: routerName.remote });
}

function handleClose() {
  if (!ipcRenderer) {
    leaveRemoteControl();
    return;
  }
  resetRemoteZoom();
  networkStore.removeAllWsAndRtc();
}

function handleVideoElSize(videoEl, setWindowBounds = false) {
  if (!videoWrapRef.value) return;
  if (isMobileUi) {
    const rect = videoWrapRef.value.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    videoEl.style.width = `${width}px`;
    videoEl.style.height = `${height}px`;
    videoEl.style.objectFit = 'contain';
    videoEl.style.display = 'block';
    applyRemoteZoomToVideo(videoEl);
    viewportVersion.value += 1;
    return;
  }
  let clientWidth = document.documentElement.clientWidth;
  let clientHeight = document.documentElement.clientHeight;
  if (ipcRenderer && initVideo.value) {
    initVideo.value = false;
    clientWidth = window.screen.availWidth;
    clientHeight = window.screen.availHeight;
  }

  const res = computeBox({
    width: videoEl.videoWidth,
    height: videoEl.videoHeight,
    maxHeight: clientHeight,
    minHeight: clientHeight,
    maxWidth: clientWidth,
    minWidth: clientWidth,
  });

  videoFullBox({
    wrapSize: {
      width: clientWidth,
      height: clientHeight,
    },
    videoEl,
  });

  if (res.width && res.height && setWindowBounds) {
    ipcRendererSend({
      windowId: windowId.value,
      channel: IPC_EVENT.setWindowBounds,
      requestId: getRandomString(8),
      data: {
        width: Math.ceil(res.width),
        height: Math.ceil(res.height + titlebarHeight.value),
      },
    });
  }
}

watch(
  () => appStore.remoteDesk.size,
  (newval) => {
    if (!newval) {
      networkStore.removeAllWsAndRtc();
    }
  }
);

watch(
  () => networkStore.rtcMap,
  (newVal) => {
    newVal.forEach((item) => {
      if (videoWrapRef.value) {
        if (videoMap.value.has(item.receiver)) {
          const iceState = item.peerConnection?.iceConnectionState;
          if (
            iceState === 'connected' ||
            iceState === 'completed' ||
            item.videoEl?.videoWidth > 0 ||
            item.videoEl?.readyState >= 2
          ) {
            loading.value = false;
          }
          return;
        }

        videoMap.value.set(item.receiver, 1);
        item.videoEl.addEventListener('loadedmetadata', async () => {
          const res1 = await ipcRendererInvoke({
            windowId: windowId.value,
            channel: IPC_EVENT.getWindowTitlebarHeight,
            requestId: getRandomString(8),
            data: {},
          });
          if (res1?.code === 0) {
            titlebarHeight.value = res1.data.height;
          }
          handleVideoElSize(item.videoEl, true);
          item.videoEl.play().catch(() => {});
          if (item.videoEl.videoWidth > 0) loading.value = false;
        });
        videoList.value.push(item.videoEl);
        videoWrapRef.value.appendChild(item.videoEl);
        item.videoEl.play().catch(() => {});
      }
    });
    nextTick(() => {
      if (videoWrapRef.value) {
        if (newVal.size) {
          videoWrapRef.value.style.display = 'inline-block';
        } else {
          videoWrapRef.value.style.removeProperty('display');
        }
      }
    });
  },
  {
    deep: true,
    immediate: true,
  }
);

function handleCopy(str) {
  copyToClipBoard(str);
  window.$message.success('复制成功');
}

function sendRemoteTextValue(text: string) {
  if (isWatchMode.value) return;
  if (!text) return;
  networkStore.rtcMap
    .get(receiverId.value)
    ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
      requestId: getRandomString(8),
      msgType: WsMsgTypeEnum.billdDeskBehavior,
      data: {
        roomId: roomId.value,
        sender: mySocketId.value,
        receiver: receiverId.value,
        type: BilldDeskBehaviorEnum.keyboardType,
        key: text as any,
        x: 0,
        y: 0,
        amount: 0,
      },
    });
}

function sendRemoteKeyRaw(key: any) {
  if (isWatchMode.value) return;
  networkStore.rtcMap
    .get(receiverId.value)
    ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
      requestId: getRandomString(8),
      msgType: WsMsgTypeEnum.billdDeskBehavior,
      data: {
        roomId: roomId.value,
        sender: mySocketId.value,
        receiver: receiverId.value,
        type: BilldDeskBehaviorEnum.keyboardPressKey,
        key: Array.isArray(key) ? key : [key],
        x: 0,
        y: 0,
        amount: 0,
      },
    });
}

function sendRemoteShortcutRaw(keys: any[]) {
  if (isWatchMode.value) return;
  networkStore.rtcMap
    .get(receiverId.value)
    ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
      requestId: getRandomString(8),
      msgType: WsMsgTypeEnum.billdDeskBehavior,
      data: {
        roomId: roomId.value,
        sender: mySocketId.value,
        receiver: receiverId.value,
        type: BilldDeskBehaviorEnum.keyboardShortcut,
        key: keys,
        x: 0,
        y: 0,
        amount: 0,
      },
    });
}

function sendRemoteSpecialKey(key: string) {
  if (remoteTargetIsAndroid.value) {
    sendRemoteKeyRaw(key);
    return;
  }
  sendRemoteShortcutRaw([(NUT_KEY_MAP as Record<string, any>)[key] ?? key]);
}

function sendRemoteShortcut(names: string[]) {
  if (remoteTargetIsAndroid.value) return;
  const keys = names.map(
    (name) => (NUT_KEY_MAP as Record<string, any>)[name] ?? name
  );
  sendRemoteShortcutRaw(keys);
}

function sendRemoteKeyName(name: string) {
  sendRemoteSpecialKey(name);
}

function handleKeyDown(event: KeyboardEvent) {
  if (isWatchMode.value) return;
  if (event.ctrlKey || event.metaKey) {
    return;
  }
  networkStore.rtcMap
    .get(receiverId.value)
    ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
      requestId: getRandomString(8),
      msgType: WsMsgTypeEnum.billdDeskBehavior,
      data: {
        roomId: roomId.value,
        sender: mySocketId.value,
        receiver: receiverId.value,
        type: BilldDeskBehaviorEnum.keyboardPressKey,
        key: [
          NUT_KEY_MAP[event.code] ||
            NUT_KEY_MAP[event.key.toUpperCase()] ||
            event.key,
        ],
        x: 0,
        y: 0,
        amount: 0,
      },
    });
}

function handleKeyUp(event: KeyboardEvent) {
  if (isWatchMode.value) return;
  if (event.ctrlKey || event.metaKey) {
    return;
  }
  networkStore.rtcMap
    .get(receiverId.value)
    ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
      requestId: getRandomString(8),
      msgType: WsMsgTypeEnum.billdDeskBehavior,
      data: {
        roomId: roomId.value,
        sender: mySocketId.value,
        receiver: receiverId.value,
        type: BilldDeskBehaviorEnum.keyboardReleaseKey,
        key: [
          NUT_KEY_MAP[event.code] ||
            NUT_KEY_MAP[event.key.toUpperCase()] ||
            event.key,
        ],
        x: 0,
        y: 0,
        amount: 0,
      },
    });
}

function handleDoublelclick() {
  networkStore.rtcMap
    .get(receiverId.value)
    ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
      requestId: getRandomString(8),
      msgType: WsMsgTypeEnum.billdDeskBehavior,
      data: {
        roomId: roomId.value,
        sender: mySocketId.value,
        receiver: receiverId.value,
        type: BilldDeskBehaviorEnum.doubleClick,
        key: [0],
        x: 0,
        y: 0,
        amount: 0,
      },
    });
}

function handleContextmenu() {
  networkStore.rtcMap
    .get(receiverId.value)
    ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
      requestId: getRandomString(8),
      msgType: WsMsgTypeEnum.billdDeskBehavior,
      data: {
        roomId: roomId.value,
        sender: mySocketId.value,
        receiver: receiverId.value,
        type: BilldDeskBehaviorEnum.rightClick,
        key: [0],
        x: 0,
        y: 0,
        amount: 0,
      },
    });
}

function handleMouseDown(event: MouseEvent) {
  clickTimer = setTimeout(function () {
    console.log('长按');
    isLongClick = true;
    clearTimeout(clickTimer);
  }, 300);
  // 获取点击相对于视窗的位置
  const clickX = event.clientX;
  const clickY = event.clientY;

  // 获取目标元素的位置和尺寸信息
  // @ts-ignore
  const rect: DOMRect = event.target.getBoundingClientRect();
  // 计算点击位置相对于元素的坐标
  const xInsideElement = clickX - rect.left;
  const yInsideElement = clickY - rect.top;
  const x = (xInsideElement / rect.width) * 1000;
  const y = (yInsideElement / rect.height) * 1000;
  console.log('handleMouseDown', x, y, xInsideElement, yInsideElement);
  if (event.button === 2) {
    console.log('handleMouseDown-当前是鼠标右键');
    return;
  }
  networkStore.rtcMap
    .get(receiverId.value)
    ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
      requestId: getRandomString(8),
      msgType: WsMsgTypeEnum.billdDeskBehavior,
      data: {
        roomId: roomId.value,
        sender: mySocketId.value,
        receiver: receiverId.value,
        key: [0],
        type: BilldDeskBehaviorEnum.pressButtonLeft,
        x,
        y,
        amount: 0,
      },
    });
}

function handleMouseMove(event: MouseEvent) {
  // 获取点击相对于视窗的位置
  const clickX = event.clientX;
  const clickY = event.clientY;

  // 获取目标元素的位置和尺寸信息
  // @ts-ignore
  const rect: DOMRect = event.target.getBoundingClientRect();
  // 计算点击位置相对于元素的坐标
  const xInsideElement = clickX - rect.left;
  const yInsideElement = clickY - rect.top;
  const x = (xInsideElement / rect.width) * 1000;
  const y = (yInsideElement / rect.height) * 1000;
  const requestId = getRandomString(8);
  console.log(
    'handleMouseMove',
    requestId,
    x,
    y,
    xInsideElement,
    yInsideElement
  );
  networkStore.rtcMap
    .get(receiverId.value)
    ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
      requestId,
      msgType: WsMsgTypeEnum.billdDeskBehavior,
      data: {
        roomId: roomId.value,
        sender: mySocketId.value,
        receiver: receiverId.value,
        type: BilldDeskBehaviorEnum.mouseMove,
        key: [0],
        x,
        y,
        amount: 0,
      },
    });
}

function handleMouseUp(event: MouseEvent) {
  if (clickTimer) {
    clearTimeout(clickTimer);
  }
  // 获取点击相对于视窗的位置
  const clickX = event.clientX;
  const clickY = event.clientY;

  // 获取目标元素的位置和尺寸信息
  // @ts-ignore
  const rect: DOMRect = event.target.getBoundingClientRect();
  // 计算点击位置相对于元素的坐标
  const xInsideElement = clickX - rect.left;
  const yInsideElement = clickY - rect.top;
  const x = (xInsideElement / rect.width) * 1000;
  const y = (yInsideElement / rect.height) * 1000;
  console.log('handleMouseUp', x, y, xInsideElement, yInsideElement);
  if (event.button === 2) {
    console.log('handleMouseUp-当前是鼠标右键');
    return;
  }
  networkStore.rtcMap
    .get(receiverId.value)
    ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
      requestId: getRandomString(8),
      msgType: WsMsgTypeEnum.billdDeskBehavior,
      data: {
        roomId: roomId.value,
        sender: mySocketId.value,
        receiver: receiverId.value,
        key: [0],
        type: isLongClick
          ? BilldDeskBehaviorEnum.releaseButtonLeft
          : BilldDeskBehaviorEnum.releaseButtonLeft,
        x,
        y,
        amount: 0,
      },
    });
  isLongClick = false;
}

function clearTouchLongPress() {
  if (touchLongPressTimer) {
    clearTimeout(touchLongPressTimer);
    touchLongPressTimer = undefined;
  }
}

function sendTouchBehavior(
  type: BilldDeskBehaviorEnum,
  x: number,
  y: number,
  amount = 0
) {
  if (isWatchMode.value) return;
  networkStore.rtcMap
    .get(receiverId.value)
    ?.dataChannelSend<WsBilldDeskBehaviorType['data']>({
      requestId: getRandomString(8),
      msgType: WsMsgTypeEnum.billdDeskBehavior,
      data: {
        roomId: roomId.value,
        sender: mySocketId.value,
        receiver: receiverId.value,
        type,
        key: [0],
        x,
        y,
        amount,
      },
    });
}

function applyRemoteZoomToVideo(videoEl?: HTMLVideoElement) {
  const videos = videoEl ? [videoEl] : videoList.value;
  videos.forEach((video) => {
    if (!video?.style) return;
    if (
      remoteZoom.scale <= 1.0001 &&
      Math.abs(remoteZoom.tx) < 0.01 &&
      Math.abs(remoteZoom.ty) < 0.01
    ) {
      video.style.transform = '';
      video.style.transformOrigin = '';
      video.style.willChange = '';
      return;
    }
    video.style.transformOrigin = '0 0';
    video.style.transform = `translate3d(${remoteZoom.tx}px, ${remoteZoom.ty}px, 0) scale(${remoteZoom.scale})`;
    video.style.willChange = 'transform';
  });
}

function setRemoteZoom(scale: number, tx: number, ty: number) {
  const rect = videoWrapRef.value?.getBoundingClientRect();
  const width = Math.max(1, rect?.width || 1);
  const height = Math.max(1, rect?.height || 1);
  let nextScale = Number.isFinite(scale)
    ? Math.min(REMOTE_ZOOM_MAX, Math.max(REMOTE_ZOOM_MIN, scale))
    : 1;
  const mouseCameraActive = mouseCameraSnapshot !== null;
  let nextTx = tx;
  let nextTy = ty;
  if (nextScale <= 1.0001) {
    nextScale = 1;
    if (!mouseCameraActive) {
      nextTx = 0;
      nextTy = 0;
    }
  }
  if (mouseCameraActive) {
    // 虚拟鼠标模式下，光标热点在悬浮鼠标左上角。允许画面多平移最多一个悬浮鼠标的宽度/高度，
    // 使远端画面的右/下边缘能移动到热点下方；1× 时也允许暂时平移，关闭鼠标后恢复。
    const video = videoList.value[0];
    const sourceWidth = Number(video?.videoWidth) || 0;
    const sourceHeight = Number(video?.videoHeight) || 0;
    let containedWidth = width;
    let containedHeight = height;
    let offsetX = 0;
    let offsetY = 0;
    if (sourceWidth > 0 && sourceHeight > 0) {
      const fit = Math.min(width / sourceWidth, height / sourceHeight);
      containedWidth = sourceWidth * fit;
      containedHeight = sourceHeight * fit;
      offsetX = (width - containedWidth) / 2;
      offsetY = (height - containedHeight) / 2;
    }
    const panelRect = mobileMousePanelRef.value?.getBoundingClientRect();
    const panelWidth = panelRect?.width || 144;
    const panelHeight = panelRect?.height || 200;
    const minTx =
      window.innerWidth -
      panelWidth -
      VIRTUAL_CURSOR_OUTSET -
      (rect?.left || 0) -
      (offsetX + containedWidth) * nextScale;
    const minTy =
      window.innerHeight -
      panelHeight -
      VIRTUAL_CURSOR_OUTSET -
      (rect?.top || 0) -
      (offsetY + containedHeight) * nextScale;
    nextTx = Math.min(0, Math.max(Math.min(0, minTx), nextTx));
    nextTy = Math.min(0, Math.max(Math.min(0, minTy), nextTy));
  } else if (nextScale > 1.0001) {
    nextTx = Math.min(0, Math.max(width - width * nextScale, tx));
    nextTy = Math.min(0, Math.max(height - height * nextScale, ty));
  } else {
    nextTx = 0;
    nextTy = 0;
  }
  remoteZoom.scale = nextScale;
  remoteZoom.tx = nextTx;
  remoteZoom.ty = nextTy;
  applyRemoteZoomToVideo();
}

function resetRemoteZoom() {
  pinchGesture = null;
  setRemoteZoom(1, 0, 0);
}

function clampRemoteZoomState() {
  setRemoteZoom(remoteZoom.scale, remoteZoom.tx, remoteZoom.ty);
}

function getTouchPoint(touch: Touch) {
  const rect = videoWrapRef.value?.getBoundingClientRect();
  if (!rect?.width || !rect?.height) return { x: 500, y: 500 };
  const zoom = remoteZoom.scale || 1;
  const contentX = (touch.clientX - rect.left - remoteZoom.tx) / zoom;
  const contentY = (touch.clientY - rect.top - remoteZoom.ty) / zoom;
  return {
    x: Math.max(0, Math.min(1000, (contentX / rect.width) * 1000)),
    y: Math.max(0, Math.min(1000, (contentY / rect.height) * 1000)),
  };
}

/**
 * 远端视频使用 object-fit: contain，并在 transform 中应用缩放/平移。
 * 手机端虚拟光标必须定位到真正显示桌面画面的矩形内，而不是包含黑边的 video 元素。
 */
function getRemoteViewportGeometry() {
  const wrap = videoWrapRef.value;
  if (!wrap) return null;
  const rect = wrap.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const video = videoList.value[0];
  const sourceWidth = Number(video?.videoWidth) || 0;
  const sourceHeight = Number(video?.videoHeight) || 0;
  let contentWidth = rect.width;
  let contentHeight = rect.height;
  let offsetX = 0;
  let offsetY = 0;
  if (sourceWidth > 0 && sourceHeight > 0) {
    const fit = Math.min(rect.width / sourceWidth, rect.height / sourceHeight);
    contentWidth = sourceWidth * fit;
    contentHeight = sourceHeight * fit;
    offsetX = (rect.width - contentWidth) / 2;
    offsetY = (rect.height - contentHeight) / 2;
  }
  const zoom = remoteZoom.scale || 1;
  return {
    viewLeft: rect.left,
    viewTop: rect.top,
    viewRight: rect.right,
    viewBottom: rect.bottom,
    viewWidth: rect.width,
    viewHeight: rect.height,
    contentLeft: rect.left + remoteZoom.tx + offsetX * zoom,
    contentTop: rect.top + remoteZoom.ty + offsetY * zoom,
    contentWidth: contentWidth * zoom,
    contentHeight: contentHeight * zoom,
    zoom,
  };
}

const showMobileVirtualCursor = computed(
  () =>
    isMobileUi &&
    mobilePanel.value === 'mouse' &&
    !isWatchMode.value &&
    !loading.value
);

const mobileVirtualCursorStyle = computed(() => {
  // 读取响应式版本号，确保旋转/面板首次定位后重新计算左上角光标的屏幕位置。
  void viewportVersion.value;
  if (!showMobileVirtualCursor.value) return {};
  const panelRect = mobileMousePanelRef.value?.getBoundingClientRect();
  const x = mobileMousePos.x >= 0 ? mobileMousePos.x : panelRect?.left || 0;
  const y = mobileMousePos.y >= 0 ? mobileMousePos.y : panelRect?.top || 0;
  // 箭头尖端始终固定在悬浮鼠标外框左上角外侧，与外框保持间隙并随其一起移动。
  return {
    transform: `translate3d(${x - VIRTUAL_CURSOR_OUTSET - 1}px, ${y - VIRTUAL_CURSOR_OUTSET - 1}px, 0)`,
  };
});

/** 把悬浮鼠标左上角的手机端箭头映射为远端屏幕 0..1000 坐标。 */
function getVirtualMouseTargetPoint() {
  const geometry = getRemoteViewportGeometry();
  if (!geometry) return { ...touchLastPoint };
  const panel = mobileMousePanelRef.value;
  const panelRect = panel?.getBoundingClientRect();
  const screenX =
    mobileMousePos.x >= 0 ? mobileMousePos.x : panelRect?.left || 0;
  const screenY =
    mobileMousePos.y >= 0 ? mobileMousePos.y : panelRect?.top || 0;
  const hotspotX = screenX - VIRTUAL_CURSOR_OUTSET;
  const hotspotY = screenY - VIRTUAL_CURSOR_OUTSET;
  return {
    x: Math.max(
      0,
      Math.min(
        1000,
        ((hotspotX - geometry.contentLeft) /
          Math.max(1, geometry.contentWidth)) *
          1000
      )
    ),
    y: Math.max(
      0,
      Math.min(
        1000,
        ((hotspotY - geometry.contentTop) /
          Math.max(1, geometry.contentHeight)) *
          1000
      )
    ),
  };
}

/** 点击、滚轮或按住左键前，才把真实远端光标移动到悬浮鼠标左上角所指向的位置。 */
function positionRemoteCursorAtVirtualPointer() {
  if (isWatchMode.value || mobilePanel.value !== 'mouse') return;
  const target = getVirtualMouseTargetPoint();
  touchLastPoint.x = target.x;
  touchLastPoint.y = target.y;
  sendTouchBehavior(
    BilldDeskBehaviorEnum.mouseMove,
    target.x,
    target.y
  );
}

/**
 * 移动整个手机端虚拟鼠标（光标固定在它的左上角）。
 * 悬浮鼠标被视口边界挡住后，继续向该方向移动的位移用于平移远端画面，
 * 让画面边缘和角落可以移动到光标下方；只有 sendRemote=true（左键按住期间）
 * 才实时移动真实远端光标。
 */
function moveVirtualMouseByPixels(
  dx: number,
  dy: number,
  sendRemote = false
) {
  if (isWatchMode.value || mobilePanel.value !== 'mouse') return;
  const panel = mobileMousePanelRef.value;
  if (!panel) return;
  const rect = panel.getBoundingClientRect();
  const currentX = mobileMousePos.x >= 0 ? mobileMousePos.x : rect.left;
  const currentY = mobileMousePos.y >= 0 ? mobileMousePos.y : rect.top;
  const maxX = Math.max(0, window.innerWidth - rect.width);
  const maxY = Math.max(0, window.innerHeight - rect.height);
  const minX = Math.min(VIRTUAL_CURSOR_OUTSET, maxX);
  const minY = Math.min(VIRTUAL_CURSOR_OUTSET, maxY);
  const nextX = Math.min(maxX, Math.max(minX, currentX + dx));
  const nextY = Math.min(maxY, Math.max(minY, currentY + dy));
  const appliedDx = nextX - currentX;
  const appliedDy = nextY - currentY;
  const blockedDx = dx - appliedDx;
  const blockedDy = dy - appliedDy;
  mobileMousePos.x = nextX;
  mobileMousePos.y = nextY;
  if (Math.abs(blockedDx) > 0.01 || Math.abs(blockedDy) > 0.01) {
    // 手指继续向右/下拖，而悬浮鼠标已贴边：画面向左/上平移，把更靠右/下的远端内容送到光标下。
    // 放大后按倍率适度加速边缘平移，避免高倍率下必须反复滑动很多次才能到达四角。
    const edgePanGain =
      remoteZoom.scale <= 1.001
        ? 1
        : Math.max(1, remoteZoom.scale * 1.75);
    setRemoteZoom(
      remoteZoom.scale,
      remoteZoom.tx - blockedDx * edgePanGain,
      remoteZoom.ty - blockedDy * edgePanGain
    );
  }
  // 同步记录手机端热点指向的远端目标位置；八点拖动本身不向远端发送 mouseMove。
  const target = getVirtualMouseTargetPoint();
  touchLastPoint.x = target.x;
  touchLastPoint.y = target.y;
  if (sendRemote) {
    sendTouchBehavior(
      BilldDeskBehaviorEnum.mouseMove,
      target.x,
      target.y
    );
  }
  viewportVersion.value += 1;
}

function resetTouchSession() {
  clearTouchLongPress();
  touchSession.mode = 'idle';
  touchSession.moved = false;
  touchSession.dragging = false;
  touchSession.longPress = false;
  touchSession.suppressTap = false;
  pinchGesture = null;
}

function beginPinchGesture(event: TouchEvent) {
  if (event.touches.length < 2) return;
  const rect = videoWrapRef.value?.getBoundingClientRect();
  if (!rect) return;
  clearTouchLongPress();
  if (touchSession.dragging) {
    sendTouchBehavior(
      BilldDeskBehaviorEnum.releaseButtonLeft,
      touchLastPoint.x,
      touchLastPoint.y
    );
  }
  const first = event.touches[0];
  const second = event.touches[1];
  const midX = (first.clientX + second.clientX) / 2 - rect.left;
  const midY = (first.clientY + second.clientY) / 2 - rect.top;
  const startScale = remoteZoom.scale || 1;
  pinchGesture = {
    startDistance: Math.max(
      1,
      Math.hypot(
        second.clientX - first.clientX,
        second.clientY - first.clientY
      )
    ),
    startScale,
    contentX: (midX - remoteZoom.tx) / startScale,
    contentY: (midY - remoteZoom.ty) / startScale,
  };
  touchSession.mode = 'pinch';
  touchSession.moved = true;
  touchSession.dragging = false;
  touchSession.longPress = false;
  touchSession.suppressTap = true;
}

function updatePinchGesture(event: TouchEvent) {
  if (!pinchGesture || event.touches.length < 2) return;
  const rect = videoWrapRef.value?.getBoundingClientRect();
  if (!rect) return;
  const first = event.touches[0];
  const second = event.touches[1];
  const distance = Math.max(
    1,
    Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY)
  );
  const midX = (first.clientX + second.clientX) / 2 - rect.left;
  const midY = (first.clientY + second.clientY) / 2 - rect.top;
  const nextScale = Math.min(
    REMOTE_ZOOM_MAX,
    Math.max(
      REMOTE_ZOOM_MIN,
      (pinchGesture.startScale * distance) / pinchGesture.startDistance
    )
  );
  const nextTx = midX - nextScale * pinchGesture.contentX;
  const nextTy = midY - nextScale * pinchGesture.contentY;
  setRemoteZoom(nextScale, nextTx, nextTy);
}

function handleTouchStart(event: TouchEvent) {
  if (event.touches.length >= 2) {
    event.preventDefault();
    if (touchSession.mode !== 'pinch') beginPinchGesture(event);
    return;
  }
  if (event.touches.length !== 1) return;
  if (touchSession.mode === 'pinch' || touchSession.mode === 'suppress') return;
  if (isWatchMode.value && remoteZoom.scale <= 1.001) return;
  event.preventDefault();
  clearTouchLongPress();
  const touch = event.touches[0];
  const point = getTouchPoint(touch);
  touchSession.startClientX = touch.clientX;
  touchSession.startClientY = touch.clientY;
  touchSession.moved = false;
  touchSession.longPress = false;
  touchSession.dragging = false;
  touchSession.suppressTap = false;
  touchLastPoint.x = point.x;
  touchLastPoint.y = point.y;

  if (remoteZoom.scale > 1.001) {
    // 放大后单指负责平移画面；未移动时轻点左键、长按右键。
    touchSession.mode = 'pan';
    panStartTx = remoteZoom.tx;
    panStartTy = remoteZoom.ty;
    if (!isWatchMode.value) {
      touchLongPressTimer = setTimeout(() => {
        if (
          touchSession.mode === 'pan' &&
          !touchSession.moved &&
          !touchSession.longPress
        ) {
          touchSession.longPress = true;
          sendTouchBehavior(
            BilldDeskBehaviorEnum.rightClick,
            touchLastPoint.x,
            touchLastPoint.y
          );
        }
      }, 620);
    }
    return;
  }

  if (isWatchMode.value) return;
  touchSession.mode = 'pointer';
  sendTouchBehavior(BilldDeskBehaviorEnum.mouseMove, point.x, point.y);
  touchLongPressTimer = setTimeout(() => {
    if (
      touchSession.mode === 'pointer' &&
      !touchSession.moved &&
      !touchSession.longPress
    ) {
      touchSession.longPress = true;
      sendTouchBehavior(
        BilldDeskBehaviorEnum.rightClick,
        touchLastPoint.x,
        touchLastPoint.y
      );
    }
  }, 620);
}

function handleTouchMove(event: TouchEvent) {
  if (event.touches.length >= 2) {
    event.preventDefault();
    if (touchSession.mode !== 'pinch') beginPinchGesture(event);
    if (touchSession.mode === 'pinch') updatePinchGesture(event);
    return;
  }
  if (touchSession.mode === 'pinch' || touchSession.mode === 'suppress') return;
  if (touchSession.mode === 'pan') {
    event.preventDefault();
    const touch = event.touches[0];
    if (!touch) return;
    const totalDx = touch.clientX - touchSession.startClientX;
    const totalDy = touch.clientY - touchSession.startClientY;
    if (!touchSession.moved && Math.hypot(totalDx, totalDy) > 6) {
      touchSession.moved = true;
      clearTouchLongPress();
    }
    if (
      touchSession.moved &&
      !touchSession.longPress &&
      remoteZoom.scale > 1.001
    ) {
      setRemoteZoom(
        remoteZoom.scale,
        panStartTx + totalDx,
        panStartTy + totalDy
      );
    }
    return;
  }
  if (isWatchMode.value) return;
  if (touchSession.mode !== 'pointer' || event.touches.length !== 1) return;
  event.preventDefault();
  const touch = event.touches[0];
  if (
    Math.hypot(
      touch.clientX - touchSession.startClientX,
      touch.clientY - touchSession.startClientY
    ) > 8
  ) {
    touchSession.moved = true;
    clearTouchLongPress();
  }
  const point = getTouchPoint(touch);
  touchLastPoint.x = point.x;
  touchLastPoint.y = point.y;
  sendTouchBehavior(BilldDeskBehaviorEnum.mouseMove, point.x, point.y);
}

function handleTouchEnd(event: TouchEvent) {
  if (touchSession.mode === 'pinch') {
    if (event.touches.length >= 2) return;
    if (event.touches.length === 1) {
      // 双指松开一指后，剩余手指只继续平移，不触发点击。
      const remaining = event.touches[0];
      touchSession.mode = 'pan';
      touchSession.startClientX = remaining.clientX;
      touchSession.startClientY = remaining.clientY;
      touchSession.moved = true;
      touchSession.longPress = false;
      touchSession.suppressTap = true;
      panStartTx = remoteZoom.tx;
      panStartTy = remoteZoom.ty;
      pinchGesture = null;
      return;
    }
    resetTouchSession();
    return;
  }
  if (touchSession.mode === 'pan') {
    if (event.touches.length > 0) {
      touchSession.suppressTap = true;
      return;
    }
    clearTouchLongPress();
    const changed = event.changedTouches[0];
    const canClick =
      !touchSession.moved &&
      !touchSession.longPress &&
      !touchSession.suppressTap &&
      !isWatchMode.value;
    if (canClick) {
      const point = changed ? getTouchPoint(changed) : { ...touchLastPoint };
      touchLastPoint.x = point.x;
      touchLastPoint.y = point.y;
      sendTouchBehavior(
        BilldDeskBehaviorEnum.pressButtonLeft,
        point.x,
        point.y
      );
      sendTouchBehavior(
        BilldDeskBehaviorEnum.releaseButtonLeft,
        point.x,
        point.y
      );
    }
    resetTouchSession();
    return;
  }
  if (touchSession.mode === 'suppress') {
    if (event.touches.length === 0) resetTouchSession();
    return;
  }
  if (touchSession.mode !== 'pointer') return;
  event.preventDefault();
  clearTouchLongPress();
  const touch = event.changedTouches[0];
  const point = touch ? getTouchPoint(touch) : touchLastPoint;
  if (touchSession.dragging) {
    sendTouchBehavior(
      BilldDeskBehaviorEnum.releaseButtonLeft,
      point.x,
      point.y
    );
  } else if (!touchSession.moved && !touchSession.longPress) {
    sendTouchBehavior(BilldDeskBehaviorEnum.pressButtonLeft, point.x, point.y);
    sendTouchBehavior(
      BilldDeskBehaviorEnum.releaseButtonLeft,
      point.x,
      point.y
    );
  }
  resetTouchSession();
}

function handleTouchCancel() {
  if (touchSession.dragging) {
    sendTouchBehavior(
      BilldDeskBehaviorEnum.releaseButtonLeft,
      touchLastPoint.x,
      touchLastPoint.y
    );
  }
  resetTouchSession();
}

function handleTouchRightClick() {
  if (isWatchMode.value) return;
  // 右键前同样先定位真实远端光标到手机端虚拟光标所在位置。
  positionRemoteCursorAtVirtualPointer();
  sendTouchBehavior(
    BilldDeskBehaviorEnum.rightClick,
    touchLastPoint.x,
    touchLastPoint.y
  );
}

const mobileMousePanelStyle = computed(() =>
  mobileMousePos.x >= 0
    ? { left: `${mobileMousePos.x}px`, top: `${mobileMousePos.y}px` }
    : {}
);

function mobileSidebarWidth() {
  const sidebar = document.querySelector('.mobile-sidebar');
  return sidebar ? sidebar.getBoundingClientRect().width : 0;
}

function clampMobileMousePosition() {
  const panel = mobileMousePanelRef.value;
  if (!panel || mobileMousePos.x < 0) return;
  const rect = panel.getBoundingClientRect();
  // 参考设计允许悬浮鼠标拖到屏幕任意位置（包括覆盖右侧栏）。
  const maxX = Math.max(0, window.innerWidth - rect.width);
  const maxY = Math.max(0, window.innerHeight - rect.height);
  // 左上角外侧需留给黄色光标及间隙，外框最小位置为 VIRTUAL_CURSOR_OUTSET。
  const minX = Math.min(VIRTUAL_CURSOR_OUTSET, maxX);
  const minY = Math.min(VIRTUAL_CURSOR_OUTSET, maxY);
  mobileMousePos.x = Math.min(maxX, Math.max(minX, mobileMousePos.x));
  mobileMousePos.y = Math.min(maxY, Math.max(minY, mobileMousePos.y));
}

function positionMobileMousePanel() {
  const panel = mobileMousePanelRef.value;
  if (!panel) return;
  const rect = panel.getBoundingClientRect();
  if (mobileMousePos.x < 0) {
    mobileMousePos.x = Math.max(
      0,
      window.innerWidth -
        mobileSidebarWidth() -
        rect.width -
        8
    );
    mobileMousePos.y = Math.max(0, (window.innerHeight - rect.height) / 2);
  }
  clampMobileMousePosition();
}

function startVirtualMouseMove(event: PointerEvent) {
  if (isWatchMode.value) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  const panel = mobileMousePanelRef.value;
  if (!panel) return;
  const rect = panel.getBoundingClientRect();
  if (mobileMousePos.x < 0) {
    mobileMousePos.x = rect.left;
    mobileMousePos.y = rect.top;
  }
  virtualMouseMoveState = {
    pointerId: event.pointerId,
    lastX: event.clientX,
    lastY: event.clientY,
  };
  mobileMouseDragging.value = true;
  try {
    (event.currentTarget as Element | null)?.setPointerCapture?.(
      event.pointerId
    );
  } catch (error) {
    // 不支持 pointer capture 时仍可在点阵区域内接收移动事件。
  }
}

function moveVirtualMouseMove(event: PointerEvent) {
  const state = virtualMouseMoveState;
  if (!state || state.pointerId !== event.pointerId) return;
  const rawDx = event.clientX - state.lastX;
  const rawDy = event.clientY - state.lastY;
  if (Math.abs(rawDx) < 0.01 && Math.abs(rawDy) < 0.01) return;
  state.lastX = event.clientX;
  state.lastY = event.clientY;
  // 整个悬浮鼠标随手指移动，左上角光标与它固定在一起；贴边后的剩余位移用于平移画面。
  // 八点拖动不向远端发送 mouseMove，也不按任何键。
  moveVirtualMouseByPixels(rawDx, rawDy, false);
}

function endVirtualMouseMove(event?: PointerEvent) {
  mobileMouseDragging.value = false;
  if (
    event &&
    virtualMouseMoveState &&
    virtualMouseMoveState.pointerId !== event.pointerId
  ) {
    return;
  }
  virtualMouseMoveState = null;
}

function restoreMouseCameraSnapshot() {
  if (!mouseCameraSnapshot) return;
  const snapshot = mouseCameraSnapshot;
  mouseCameraSnapshot = null;
  setRemoteZoom(snapshot.scale, snapshot.tx, snapshot.ty);
  viewportVersion.value += 1;
}

function closeMobilePanel() {
  stopMobileScroll();
  cancelVirtualLeftPress();
  clearPendingVirtualLeftTap();
  endVirtualMouseMove();
  // 关闭虚拟鼠标（含返回、切换到其他面板）时恢复打开鼠标前的缩放与平移。
  restoreMouseCameraSnapshot();
  clearTimeout(mobileImeCommitTimer);
  mobilePanel.value = 'none';
  mobileSettingsOpen.value = false;
  mobileImeComposing = false;
  mobileImeRef.value?.blur();
}

function handleMobileBack() {
  if (mobilePanel.value !== 'none') {
    closeMobilePanel();
    return;
  }
  handleClose();
}

function focusMobileIme() {
  if (mobileKeyboardTab.value !== 'phone') return;
  mobileImeRef.value?.focus();
  nextTick(() => {
    mobileImeRef.value?.focus();
    setTimeout(() => {
      if (
        mobilePanel.value === 'keyboard' &&
        mobileKeyboardTab.value === 'phone'
      ) {
        mobileImeRef.value?.focus();
      }
    }, 80);
  });
}

function toggleMobilePanel(panel: Exclude<MobilePanel, 'none'>) {
  if (mobilePanel.value === panel) {
    closeMobilePanel();
    return;
  }
  if (mobilePanel.value === 'mouse') {
    // 从鼠标面板切换到其他面板同样视为关闭虚拟鼠标。
    stopMobileScroll();
    cancelVirtualLeftPress();
    clearPendingVirtualLeftTap();
    endVirtualMouseMove();
    restoreMouseCameraSnapshot();
  } else {
    stopMobileScroll();
  }
  mobilePanel.value = panel;
  mobileSettingsOpen.value = false;
  if (panel === 'keyboard') {
    focusMobileIme();
  } else if (panel === 'mouse') {
    mobileImeRef.value?.blur();
    // 记录打开前视图；鼠标模式下自动平移及用户手动捏合/平移都在关闭时一并还原。
    mouseCameraSnapshot = {
      scale: remoteZoom.scale,
      tx: remoteZoom.tx,
      ty: remoteZoom.ty,
    };
    viewportVersion.value += 1;
    nextTick(() => {
      positionMobileMousePanel();
      viewportVersion.value += 1;
    });
  } else {
    mobileImeRef.value?.blur();
  }
}

function selectMobileKeyboardTab(tab: MobileKeyboardTab) {
  mobileKeyboardTab.value = tab;
  if (tab === 'phone') {
    focusMobileIme();
  } else {
    mobileImeRef.value?.blur();
  }
}

function syncMobileImeValue(value: string, input?: HTMLInputElement) {
  clearTimeout(mobileImeCommitTimer);
  const sent = mobileImeSentText;
  if (value === sent) return;
  let common = 0;
  while (
    common < sent.length &&
    common < value.length &&
    sent[common] === value[common]
  ) {
    common += 1;
  }
  // 组合输入会把手机上的拼音替换成汉字，先退格删掉旧内容，再发送最新文本。
  for (let i = common; i < sent.length; i += 1) {
    sendRemoteSpecialKey('Backspace');
  }
  const appended = value.slice(common);
  if (appended) sendRemoteTextValue(appended);
  mobileImeSentText = value;
  if (value.length >= 48 && input) {
    input.value = '';
    mobileImeText.value = '';
    mobileImeSentText = '';
  }
}

function handleMobileImeInput(event: Event) {
  const input = event.target as HTMLInputElement;
  mobileImeText.value = input.value;
  const composing =
    mobileImeComposing || Boolean((event as InputEvent).isComposing);
  mobileImeComposing = composing;
  clearTimeout(mobileImeCommitTimer);
  if (composing) {
    // 部分 Android 输入法只发送 isComposing 的 input 事件而不派发 compositionend，
    // 停顿后兜底提交，避免整段输入一直停留在手机本地。
    mobileImeCommitTimer = setTimeout(() => {
      mobileImeComposing = false;
      const current = mobileImeRef.value;
      syncMobileImeValue(current?.value || mobileImeText.value, current);
    }, 700);
    return;
  }
  syncMobileImeValue(input.value, input);
}

function handleMobileImeCompositionEnd(event: CompositionEvent) {
  mobileImeComposing = false;
  clearTimeout(mobileImeCommitTimer);
  const input = event.target as HTMLInputElement;
  mobileImeText.value = input.value;
  syncMobileImeValue(input.value, input);
}

function handleMobileImeEnter() {
  if (mobileImeComposing) return;
  clearTimeout(mobileImeCommitTimer);
  if (mobileImeText.value) {
    syncMobileImeValue(mobileImeText.value, mobileImeRef.value);
  }
  sendRemoteSpecialKey('Enter');
  if (mobileImeRef.value) mobileImeRef.value.value = '';
  mobileImeText.value = '';
  mobileImeSentText = '';
}

function mobileShowAllWindows() {
  if (remoteTargetIsAndroid.value) {
    sendRemoteSpecialKey('Back');
    return;
  }
  sendRemoteShortcut(['LeftWin', 'Tab']);
}

function mobileShowDesktop() {
  if (remoteTargetIsAndroid.value) {
    sendRemoteSpecialKey('Home');
    return;
  }
  sendRemoteShortcut(['LeftWin', 'D']);
}

function cycleMobileQuality() {
  mobileQualityIndex.value =
    (mobileQualityIndex.value + 1) % mobileQualityOptions.length;
  const quality = mobileQualityOptions[mobileQualityIndex.value];
  currentMaxBitrate.value = quality.bitrate;
  currentMaxFramerate.value = quality.framerate;
  currentResolutionRatio.value = quality.resolution;
  window.$message?.success?.(`画质已切换为${quality.label}`);
}

function startMobileScroll(direction: 'up' | 'down', event?: PointerEvent) {
  stopMobileScroll();
  // 滚轮作用于虚拟光标所在位置：先把真实远端光标定位过去。
  positionRemoteCursorAtVirtualPointer();
  mobileScrollDirection = direction;
  mobileScrollLongPress = false;
  if (event) {
    try {
      (event.currentTarget as Element | null)?.setPointerCapture?.(
        event.pointerId
      );
    } catch (error) {
      // 不支持 pointer capture 时仍以按钮自身的抬起事件结束滚动。
    }
  }
  mobileScrollHoldTimer = setTimeout(() => {
    mobileScrollHoldTimer = undefined;
    if (!mobileScrollDirection) return;
    // 长按后先连续滚动，松手立即停止；短按则在抬起时只滚动一格。
    mobileScrollLongPress = true;
    const tick = () => {
      if (!mobileScrollDirection) return;
      sendTouchBehavior(
        mobileScrollDirection === 'up'
          ? BilldDeskBehaviorEnum.scrollUp
          : BilldDeskBehaviorEnum.scrollDown,
        0,
        0,
        getMobileWheelSteps()
      );
    };
    tick();
    mobileScrollTimer = setInterval(tick, 120);
  }, 320);
}

function finishMobileScroll() {
  if (!mobileScrollDirection) return;
  const direction = mobileScrollDirection;
  const repeated = mobileScrollLongPress;
  stopMobileScroll();
  if (!repeated) {
    sendTouchBehavior(
      direction === 'up'
        ? BilldDeskBehaviorEnum.scrollUp
        : BilldDeskBehaviorEnum.scrollDown,
      0,
      0,
      getMobileWheelSteps()
    );
  }
}

function stopMobileScroll() {
  if (mobileScrollHoldTimer) {
    clearTimeout(mobileScrollHoldTimer);
    mobileScrollHoldTimer = undefined;
  }
  if (mobileScrollTimer) {
    clearInterval(mobileScrollTimer);
    mobileScrollTimer = undefined;
  }
  mobileScrollDirection = null;
  mobileScrollLongPress = false;
}

function mobileLeftClick() {
  if (isWatchMode.value) return;
  positionRemoteCursorAtVirtualPointer();
  sendTouchBehavior(
    BilldDeskBehaviorEnum.pressButtonLeft,
    touchLastPoint.x,
    touchLastPoint.y
  );
  sendTouchBehavior(
    BilldDeskBehaviorEnum.releaseButtonLeft,
    touchLastPoint.x,
    touchLastPoint.y
  );
}

function mobileDoubleClick() {
  positionRemoteCursorAtVirtualPointer();
  sendTouchBehavior(
    BilldDeskBehaviorEnum.doubleClick,
    touchLastPoint.x,
    touchLastPoint.y
  );
}

function clearPendingVirtualLeftTap() {
  if (virtualLeftTapTimer) {
    clearTimeout(virtualLeftTapTimer);
    virtualLeftTapTimer = undefined;
  }
}

function beginVirtualLeftHold() {
  if (!virtualLeftPointer || virtualLeftHeld.value) return;
  if (virtualLeftHoldTimer) {
    clearTimeout(virtualLeftHoldTimer);
    virtualLeftHoldTimer = undefined;
  }
  clearPendingVirtualLeftTap();
  virtualLeftLastTapAt = 0;
  // 左键按下前才把真实远端光标同步到手机端独立光标位置。
  positionRemoteCursorAtVirtualPointer();
  virtualLeftHeld.value = true;
  sendTouchBehavior(
    BilldDeskBehaviorEnum.pressButtonLeft,
    touchLastPoint.x,
    touchLastPoint.y
  );
}

function startVirtualLeftPress(event: PointerEvent) {
  if (isWatchMode.value) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (virtualLeftPointer) cancelVirtualLeftPress();
  if (Date.now() - virtualLeftLastTapAt < 320) {
    // 第二下按下时先取消第一下的延迟单击，避免双击变成三击。
    clearPendingVirtualLeftTap();
  }
  virtualLeftPointer = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    lastX: event.clientX,
    lastY: event.clientY,
  };
  if (virtualLeftHoldTimer) clearTimeout(virtualLeftHoldTimer);
  virtualLeftHoldTimer = setTimeout(() => {
    virtualLeftHoldTimer = undefined;
    if (virtualLeftPointer && !virtualLeftHeld.value) {
      // 按住左键不动超过阈值后保持左键按下，松开时才释放。
      beginVirtualLeftHold();
    }
  }, 230);
  try {
    (event.currentTarget as Element | null)?.setPointerCapture?.(
      event.pointerId
    );
  } catch (error) {
    // 不支持 pointer capture 时仍可接收区域内的移动。
  }
}

function moveVirtualLeftPress(event: PointerEvent) {
  const pointer = virtualLeftPointer;
  if (!pointer || pointer.pointerId !== event.pointerId) return;
  if (!virtualLeftHeld.value) {
    if (
      Math.hypot(
        event.clientX - pointer.startX,
        event.clientY - pointer.startY
      ) < 4
    ) {
      return;
    }
    // 按住左键并拖动：先左键按下，再按手指位移移动远端光标。
    beginVirtualLeftHold();
  }
  const dx = event.clientX - pointer.lastX;
  const dy = event.clientY - pointer.lastY;
  pointer.lastX = event.clientX;
  pointer.lastY = event.clientY;
  // 按住左键拖动期间，整个虚拟鼠标（含左上角光标）跟随手指；真实远端光标同步移动。
  if (dx || dy) moveVirtualMouseByPixels(dx, dy, true);
}

function endVirtualLeftPress(event: PointerEvent) {
  const pointer = virtualLeftPointer;
  if (!pointer || pointer.pointerId !== event.pointerId) return;
  if (virtualLeftHoldTimer) {
    clearTimeout(virtualLeftHoldTimer);
    virtualLeftHoldTimer = undefined;
  }
  const wasHeld = virtualLeftHeld.value;
  virtualLeftPointer = null;
  if (wasHeld) {
    virtualLeftHeld.value = false;
    virtualLeftLastTapAt = 0;
    sendTouchBehavior(
      BilldDeskBehaviorEnum.releaseButtonLeft,
      touchLastPoint.x,
      touchLastPoint.y
    );
    return;
  }
  const now = Date.now();
  if (now - virtualLeftLastTapAt < 320) {
    virtualLeftLastTapAt = 0;
    clearPendingVirtualLeftTap();
    mobileDoubleClick();
    return;
  }
  virtualLeftLastTapAt = now;
  clearPendingVirtualLeftTap();
  virtualLeftTapTimer = setTimeout(() => {
    virtualLeftTapTimer = undefined;
    virtualLeftLastTapAt = 0;
    mobileLeftClick();
  }, 230);
}

function cancelVirtualLeftPress(event?: PointerEvent) {
  if (
    event &&
    virtualLeftPointer &&
    virtualLeftPointer.pointerId !== event.pointerId
  ) {
    return;
  }
  if (virtualLeftHoldTimer) {
    clearTimeout(virtualLeftHoldTimer);
    virtualLeftHoldTimer = undefined;
  }
  if (!virtualLeftPointer) return;
  const wasHeld = virtualLeftHeld.value;
  virtualLeftPointer = null;
  virtualLeftLastTapAt = 0;
  clearPendingVirtualLeftTap();
  if (wasHeld) {
    virtualLeftHeld.value = false;
    sendTouchBehavior(
      BilldDeskBehaviorEnum.releaseButtonLeft,
      touchLastPoint.x,
      touchLastPoint.y
    );
  }
}
</script>

<style lang="scss" scoped>
.webrtc-wrap {
  overflow: hidden;
  width: 100vw;
  height: 100vh;
  .drag {
    position: fixed;
    z-index: 999;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 80px;
    height: 80px;
    border-radius: 50%;
    background-color: white;
    box-shadow:
      rgba(0, 0, 0, 0.15) 0px 15px 25px,
      rgba(0, 0, 0, 0.05) 0px 5px 10px;
    .txt {
      cursor: pointer;

      user-select: none;
    }

    .info {
      position: absolute;
      top: 100%;
      left: 0;
      display: none;
      box-sizing: border-box;
      padding: 10px;
      width: 800px;
      background-color: white;
      box-shadow: rgba(100, 100, 111, 0.2) 0px 7px 29px 0px;
      .debug-area {
        position: absolute;
        bottom: 0;
        left: 0;
        width: 30px;
        height: 30px;
      }
      .debug-info {
        position: absolute;
        right: 0;
        bottom: 0;
        z-index: 99;
        padding-right: 5px;
        font-size: 12px;
        .item {
          cursor: pointer;
        }
        .link {
          color: red;
          cursor: pointer;
        }
      }
      .link-config {
        position: relative;
        z-index: 9;
        margin-top: 10px;
        .link-item {
          margin-bottom: 4px;
          .link-label {
            width: 80px;
            text-align: right;
          }
          .btn {
            padding: 2px 10px;
            border-radius: 5px;
            background-color: red;
            color: white;
            text-align: center;
            cursor: pointer;
          }
        }
      }
      &.show {
        display: block;
      }
    }
  }
  .remote-video {
    max-width: 100vw;
    max-height: 100vh;
    line-height: 0;
    &.hide-cursor {
      cursor: none;
    }
    &.watch {
      pointer-events: none;
    }
  }
  .loading {
    position: fixed;
    top: 50%;
    left: 50%;
    font-size: 30px;
    transform: translate(-50%, -50%);
  }
}
.mobile-touch-toolbar {
  display: none;
}

/* 手机连接页：全屏桌面画面 + 底部悬浮触控工具，详情面板改为可滚动抽屉。 */
@media (max-width: 768px) {
  .webrtc-wrap {
    width: 100vw;
    height: 100vh;
    height: 100dvh;
    background: #080b12;
    .remote-video {
      overflow: hidden;
      width: 100%;
      height: 100%;
      background: #080b12;
      touch-action: none;
      -webkit-user-select: none;
      user-select: none;
      -webkit-touch-callout: none;
    }
    .drag {
      top: auto !important;
      bottom: calc(14px + env(safe-area-inset-bottom)) !important;
      left: 12px !important;
      width: 54px;
      height: 54px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(17, 24, 39, 0.88);
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.3);
      transform: none !important;
      backdrop-filter: blur(10px);
      .txt {
        color: #ffd54a;
        font-weight: 700;
        font-size: 0;
        &::after {
          content: '详情';
          font-size: 13px;
        }
      }
      .info {
        top: auto;
        bottom: calc(100% + 10px);
        left: 0;
        box-sizing: border-box;
        overflow-x: hidden;
        overflow-y: auto;
        padding: 15px 14px;
        width: calc(100vw - 24px);
        max-height: 66vh;
        border-radius: 17px;
        background: #fff;
        color: #303744;
        box-shadow: 0 16px 42px rgba(0, 0, 0, 0.3);
        -webkit-overflow-scrolling: touch;
        .debug-area,
        .debug-info {
          display: none;
        }
        .link-config {
          margin-top: 0;
          .link-item {
            margin-bottom: 8px;
            .n-space {
              display: flex !important;
              flex-wrap: nowrap !important;
              align-items: flex-start;
              width: 100%;
              :deep(.n-space-item) {
                min-width: 0;
              }
              :deep(.n-space-item:last-child) {
                flex: 1;
              }
            }
            .link-label {
              flex: 0 0 66px;
              width: 66px;
              color: #687080;
              text-align: left;
              font-size: 13px;
              line-height: 28px;
            }
            :deep(.n-radio-group) {
              display: flex;
              flex: 1;
              flex-wrap: wrap;
              gap: 1px 2px;
              min-width: 0;
            }
            :deep(.n-radio) {
              margin-right: 2px;
              --n-font-size: 13px;
            }
            :deep(.n-radio__label) {
              padding-left: 5px;
              font-size: 13px;
            }
            .btn {
              display: inline-flex;
              align-items: center;
              justify-content: center;
              box-sizing: border-box;
              padding: 8px 18px;
              min-height: 38px;
              border-radius: 11px;
              background: #dc3545;
              font-size: 14px;
            }
          }
        }
      }
    }
    .loading {
      padding: 10px 18px;
      border-radius: 12px;
      background: rgba(17, 24, 39, 0.82);
      color: #fff;
      font-size: 18px;
      white-space: nowrap;
    }
  }
  .mobile-touch-toolbar {
    position: fixed;
    right: 12px;
    bottom: calc(14px + env(safe-area-inset-bottom));
    z-index: 999;
    display: flex;
    gap: 8px;
    max-width: calc(100vw - 24px);
    align-items: flex-end;
    justify-content: flex-end;
    flex-wrap: wrap;
    .remote-text-entry {
      display: none;
      width: min(100%, 360px);
      padding: 6px;
      gap: 5px;
      border-radius: 16px;
      background: rgba(17, 24, 39, 0.9);
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.28);
      flex-wrap: wrap;
      input {
        flex: 1 1 150px;
        min-width: 0;
        height: 38px;
        padding: 0 11px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 19px;
        outline: 0;
        background: rgba(255, 255, 255, 0.08);
        color: #fff;
        font-size: 14px;
        user-select: text;
      }
      button {
        min-width: 48px;
        height: 36px;
        padding: 0 10px;
        font-size: 12px;
      }
    }
    button {
      box-sizing: border-box;
      min-width: 58px;
      height: 46px;
      padding: 0 14px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 23px;
      outline: 0;
      background: rgba(17, 24, 39, 0.88);
      color: #fff;
      font-size: 14px;
      font-weight: 600;
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.28);
      backdrop-filter: blur(10px);
      -webkit-tap-highlight-color: transparent;
      &.active {
        border-color: #ffd54a;
        background: #ffd54a;
        color: #332700;
      }
      &:disabled {
        opacity: 0.4;
      }
    }
  }
  @media (max-width: 900px) {
    .mobile-touch-toolbar .remote-text-entry {
      display: flex;
    }
  }
}

/* Android 远控界面：左侧全屏桌面 + 右侧固定操作栏。 */
.webrtc-wrap.is-mobile-ui {
  --mobile-sidebar-width: clamp(82px, 12.5vw, 128px);
  position: fixed;
  inset: 0;
  display: flex;
  align-items: stretch;
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  background: #05070c;
  color: #fff;
  font-family: Inter, 'PingFang SC', 'Microsoft YaHei', sans-serif;

  .drag {
    display: none !important;
  }

  .remote-video {
    position: relative;
    flex: 1 1 auto;
    min-width: 0;
    width: auto !important;
    height: 100% !important;
    max-width: none;
    max-height: none;
    overflow: hidden;
    background: #05070c;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;

    video {
      display: block;
      max-width: none;
      max-height: none;
      background: #05070c;
    }
  }

  .loading {
    z-index: 1300;
    padding: 10px 18px;
    border-radius: 12px;
    background: rgba(17, 24, 39, 0.82);
    color: #fff;
    font-size: 18px;
    white-space: nowrap;
  }

  .mobile-touch-toolbar {
    display: none !important;
  }
}

.mobile-sidebar {
  position: relative;
  z-index: 1200;
  display: flex;
  flex: 0 0 var(--mobile-sidebar-width);
  flex-direction: column;
  align-items: center;
  justify-content: space-evenly;
  box-sizing: border-box;
  width: var(--mobile-sidebar-width);
  height: 100%;
  padding: max(8px, env(safe-area-inset-top)) 4px
    max(8px, env(safe-area-inset-bottom));
  border-left: 1px solid rgba(255, 255, 255, 0.06);
  background: linear-gradient(180deg, #17191c 0%, #0e1012 100%);
}

.mobile-side-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  padding: 8px 2px;
  border: 0;
  outline: 0;
  background: transparent;
  color: #8d9198;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.2;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  svg {
    width: 27px;
    height: 27px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  &.active {
    color: #fff;

    svg {
      color: #35d39b;
    }
  }
}

.mobile-operation-panel {
  position: fixed;
  top: 0;
  right: var(--mobile-sidebar-width);
  bottom: 0;
  z-index: 1100;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: min(72vw, 390px);
  padding: max(14px, env(safe-area-inset-top)) 16px
    max(14px, env(safe-area-inset-bottom));
  overflow-y: auto;
  border-radius: 28px 0 0 28px;
  background: linear-gradient(180deg, #1a1c1f 0%, #111315 100%);
  box-shadow: -18px 0 40px rgba(0, 0, 0, 0.45);
  color: #f5f5f5;
}

.mobile-op-head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 4px 4px clamp(10px, 3vh, 22px);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.mobile-op-device-icon {
  display: grid;
  flex: 0 0 44px;
  width: 44px;
  height: 44px;
  place-items: center;
  border-radius: 12px;
  background: rgba(53, 211, 155, 0.12);
  color: #35d39b;

  svg {
    width: 28px;
    height: 28px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}

.mobile-op-device-info {
  min-width: 0;

  strong {
    display: block;
    overflow: hidden;
    color: #f7f7f7;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: 0.3px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.mobile-latency {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  color: #d0d3d7;
  font-size: 14px;

  svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: #35d39b;
    stroke-width: 2.2;
    stroke-linecap: round;
  }
}

.mobile-op-menu {
  display: flex;
  flex: 1;
  flex-direction: column;
  margin-top: 14px;

  button {
    display: flex;
    align-items: center;
    gap: 16px;
    width: 100%;
    min-height: clamp(48px, 15vh, 64px);
    padding: 0 8px;
    border: 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    outline: 0;
    background: transparent;
    color: #f0f1f2;
    font-size: clamp(15px, 2.4vw, 18px);
    font-weight: 600;
    text-align: left;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    svg {
      flex: 0 0 26px;
      width: 26px;
      height: 26px;
      fill: none;
      stroke: #e5e7eb;
      stroke-width: 1.7;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    span {
      flex: 1;
    }

    em {
      padding: 4px 9px;
      border-radius: 999px;
      background: rgba(53, 211, 155, 0.13);
      color: #35d39b;
      font-size: 13px;
      font-style: normal;
      font-weight: 600;
    }
  }
}

.mobile-end-session {
  width: 100%;
  min-height: clamp(46px, 13vh, 60px);
  margin-top: auto;
  border: 1px solid rgba(248, 113, 113, 0.35);
  border-radius: 999px;
  outline: 0;
  background: rgba(127, 29, 29, 0.22);
  color: #f87171;
  font-size: clamp(15px, 2.2vw, 18px);
  font-weight: 700;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.mobile-settings-head {
  gap: 12px;

  strong {
    font-size: 20px;
  }
}

.mobile-op-back {
  display: grid;
  width: 36px;
  height: 36px;
  padding: 0 0 3px;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.09);
  color: #fff;
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
}

.mobile-settings-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  margin-top: 12px;

  label,
  > div {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 54px;
    padding: 0 8px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    color: #d7d9dc;
    font-size: 15px;
  }

  b {
    color: #fff;
    font-weight: 600;
  }

  input[type='checkbox'] {
    width: 22px;
    height: 22px;
    accent-color: #35d39b;
  }
}

.mobile-keyboard-panel {
  position: fixed;
  right: var(--mobile-sidebar-width);
  bottom: 0;
  left: 0;
  z-index: 1150;
  overflow: hidden;
  border-radius: 24px 24px 0 0;
  background: #17191c;
  box-shadow: 0 -16px 40px rgba(0, 0, 0, 0.45);
  color: #fff;
  padding-bottom: env(safe-area-inset-bottom);
}

.mobile-keyboard-tabs {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: clamp(16px, 4vw, 34px);
  box-sizing: border-box;
  height: 60px;
  padding: 0 22px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: #17191c;

  > button {
    position: relative;
    height: 100%;
    padding: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: #8b8f96;
    font-size: clamp(15px, 2.2vw, 19px);
    font-weight: 600;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &.active {
      color: #fff;

      &::after {
        position: absolute;
        right: 0;
        bottom: 0;
        left: 0;
        height: 3px;
        border-radius: 3px 3px 0 0;
        background: #35d39b;
        content: '';
      }
    }
  }
}

.mobile-keyboard-tabs .mobile-keyboard-collapse {
  display: grid;
  width: 36px;
  height: 36px;
  margin-left: auto;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.09);

  svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: #fff;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}

.mobile-phone-keyboard {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;

  p {
    display: none;
  }
}

.mobile-ime-input {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: transparent;
  caret-color: transparent;
  opacity: 0;
  pointer-events: auto;
}

.mobile-shortcuts {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
  max-height: 42vh;
  padding: 14px 18px max(16px, env(safe-area-inset-bottom));
  overflow-y: auto;

  button {
    min-height: 44px;
    padding: 0 6px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 10px;
    outline: 0;
    background: #24272c;
    color: #f3f4f6;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;

    &:disabled {
      opacity: 0.4;
    }
  }
}

.mobile-computer-keyboard {
  display: flex;
  flex-direction: column;
  gap: 7px;
  max-height: 44vh;
  padding: 12px 14px max(16px, env(safe-area-inset-bottom));
  overflow-y: auto;
}

.mobile-key-row {
  display: flex;
  gap: 6px;
  justify-content: center;

  button {
    flex: 1 1 0;
    min-width: 0;
    height: 42px;
    padding: 0 4px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 8px;
    outline: 0;
    background: #24272c;
    color: #f3f4f6;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;

    &.wide {
      flex: 1.6 1 0;
    }

    &:disabled {
      opacity: 0.4;
    }
  }
}



.mobile-virtual-cursor {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 1180;
  width: 20px;
  height: 26px;
  pointer-events: none;
  transform-origin: 0 0;
  will-change: transform;
  filter: drop-shadow(0 1px 1.5px rgba(0, 0, 0, 0.9));

  svg {
    display: block;
    width: 20px;
    height: 26px;
    overflow: visible;
  }

  path {
    fill: #ffd94f;
    stroke: #17130a;
    stroke-width: 1.45;
    stroke-linejoin: round;
  }
}

.mobile-mouse-panel {
  position: fixed;
  top: 50%;
  right: calc(var(--mobile-sidebar-width) + 6px);
  z-index: 1100;
  box-sizing: border-box;
  width: 144px;
  height: 200px;
  border-radius: 46px 46px 68px 68px;
  background: rgba(255, 255, 255, 0.6);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
  transform: translateY(-50%);
  backdrop-filter: blur(5px) saturate(1.05);
  -webkit-backdrop-filter: blur(5px) saturate(1.05);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 0.12s ease,
    box-shadow 0.12s ease;

  &.is-positioned {
    right: auto;
    left: 0;
    top: 0;
    transform: none;
  }

  &.left-holding,
  &.dragging {
    background: rgba(255, 255, 255, 0.68);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12);
  }

  // 主体中间有一条很淡的分隔线，绿色滚轮覆盖在它上方。
  &::after {
    position: absolute;
    top: 100px;
    right: 0;
    left: 0;
    z-index: 2;
    height: 1px;
    background: rgba(0, 0, 0, 0.14);
    content: '';
    pointer-events: none;
  }
}

.mobile-mouse-click-zone {
  position: absolute;
  top: 0;
  z-index: 1;
  width: 50%;
  height: 100%;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  cursor: pointer;
  touch-action: none;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.08s ease;
}

.mobile-mouse-click-left {
  left: 0;
  border-radius: 46px 0 0 68px;
}

.mobile-mouse-click-right {
  right: 0;
  border-radius: 0 46px 68px 0;

  &:active {
    background: rgba(255, 255, 255, 0.12);
  }
}

.mobile-mouse-panel.left-holding .mobile-mouse-click-left {
  background: rgba(255, 255, 255, 0.1);
}

.mobile-mouse-wheel {
  position: absolute;
  top: -9px;
  left: 50%;
  z-index: 4;
  display: flex;
  flex-direction: column;
  width: 42px;
  height: 125px;
  overflow: hidden;
  border-radius: 21px;
  background: #01c19c;
  box-shadow: 0 4px 12px rgba(0, 150, 122, 0.16);
  transform: translateX(-50%);
  touch-action: none;

  button {
    display: grid;
    flex: 1;
    padding: 0;
    place-items: center;
    border: 0;
    outline: 0;
    background: transparent;
    cursor: pointer;
    touch-action: none;
    -webkit-tap-highlight-color: transparent;

    &:active {
      background: rgba(0, 80, 65, 0.08);
    }
  }

  svg {
    width: 24px;
    height: 24px;
    fill: #f8fffd;
    pointer-events: none;
  }
}

.mobile-mouse-dots {
  position: absolute;
  top: 116px;
  left: 50%;
  z-index: 3;
  display: grid;
  grid-template-columns: repeat(4, 6px);
  grid-auto-rows: 6px;
  gap: 8px;
  align-content: center;
  justify-content: center;
  box-sizing: border-box;
  width: 96px;
  height: 40px;
  border-radius: 18px;
  transform: translateX(-50%);
  cursor: grab;
  touch-action: none;
  -webkit-tap-highlight-color: transparent;

  &:active {
    cursor: grabbing;
  }
}

.mobile-mouse-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.16);
}
</style>
