<template>
  <div class="webrtc-wrap">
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

    <div class="mobile-touch-toolbar">
      <button
        type="button"
        :class="{ active: touchDragMode }"
        :disabled="isWatchMode"
        @click.stop="toggleTouchDragMode"
      >
        {{ touchDragMode ? '拖拽中' : '拖拽' }}
      </button>
      <button
        type="button"
        :disabled="isWatchMode"
        @click.stop="handleTouchRightClick"
      >
        右键
      </button>
      <span class="remote-text-entry">
        <input
          v-model="remoteText"
          type="text"
          maxlength="256"
          placeholder="输入文字发送到被控端"
          @keydown.stop
          @keyup.stop
          @keypress.stop
          @keyup.enter="sendRemoteText"
        />
        <button
          type="button"
          :disabled="isWatchMode"
          @click.stop="sendRemoteText"
        >发送文字</button>
        <button
          type="button"
          :disabled="isWatchMode"
          @click.stop="sendRemoteSpecialKey('Backspace')"
        >退格</button>
        <button
          type="button"
          :disabled="isWatchMode"
          @click.stop="sendRemoteSpecialKey('Enter')"
        >回车</button>
        <button
          v-if="remoteTargetIsAndroid"
          type="button"
          :disabled="isWatchMode"
          @click.stop="sendRemoteSpecialKey('Back')"
        >返回</button>
        <button
          v-if="remoteTargetIsAndroid"
          type="button"
          :disabled="isWatchMode"
          @click.stop="sendRemoteSpecialKey('Home')"
        >主页</button>
      </span>
    </div>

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
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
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
const touchDragMode = ref(false);
const remoteText = ref('');
const remoteTargetIsAndroid = computed(
  () => route.query.targetPlatform === 'android'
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
  mode: 'idle' as 'idle' | 'pointer' | 'scroll',
  startClientX: 0,
  startClientY: 0,
  prevX: 0,
  prevY: 0,
  moved: false,
  dragging: false,
  longPress: false,
};
const touchLastPoint = { x: 500, y: 500 };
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
  init();
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  clearInterval(loopBilldDeskUpdateUserTimer.value);
  clearInterval(loopSignalRetryTimer);
  clearInterval(loopVideoReadyTimer);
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

function handleClose() {
  networkStore.removeAllWsAndRtc();
  if (!ipcRenderer) {
    router.push({ name: routerName.remote });
    setTimeout(() => {
      windowReload();
    }, 300);
  }
}

function handleVideoElSize(videoEl, setWindowBounds = false) {
  if (!videoWrapRef.value) return;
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

function sendRemoteText() {
  if (isWatchMode.value) return;
  const text = remoteText.value;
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
  remoteText.value = '';
}

function sendRemoteSpecialKey(key: string) {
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
        key: [key],
        x: 0,
        y: 0,
        amount: 0,
      },
    });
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

function getTouchPoint(touch: Touch) {
  const rect = videoWrapRef.value?.getBoundingClientRect();
  if (!rect?.width || !rect?.height) return { x: 500, y: 500 };
  return {
    x: Math.max(
      0,
      Math.min(1000, ((touch.clientX - rect.left) / rect.width) * 1000)
    ),
    y: Math.max(
      0,
      Math.min(1000, ((touch.clientY - rect.top) / rect.height) * 1000)
    ),
  };
}

function handleTouchStart(event: TouchEvent) {
  if (isWatchMode.value) return;
  if (event.touches.length >= 2) {
    event.preventDefault();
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
    touchSession.mode = 'scroll';
    touchSession.prevX = (first.clientX + second.clientX) / 2;
    touchSession.prevY = (first.clientY + second.clientY) / 2;
    touchSession.moved = true;
    touchSession.dragging = false;
    touchSession.longPress = false;
    return;
  }
  if (event.touches.length !== 1) return;
  event.preventDefault();
  clearTouchLongPress();
  const touch = event.touches[0];
  const point = getTouchPoint(touch);
  touchSession.mode = 'pointer';
  touchSession.startClientX = touch.clientX;
  touchSession.startClientY = touch.clientY;
  touchSession.moved = false;
  touchSession.longPress = false;
  touchSession.dragging = touchDragMode.value;
  touchLastPoint.x = point.x;
  touchLastPoint.y = point.y;
  sendTouchBehavior(BilldDeskBehaviorEnum.mouseMove, point.x, point.y);
  if (touchDragMode.value) {
    sendTouchBehavior(BilldDeskBehaviorEnum.pressButtonLeft, point.x, point.y);
    return;
  }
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
  if (isWatchMode.value) return;
  if (touchSession.mode === 'scroll' && event.touches.length >= 2) {
    event.preventDefault();
    const first = event.touches[0];
    const second = event.touches[1];
    const centerX = (first.clientX + second.clientX) / 2;
    const centerY = (first.clientY + second.clientY) / 2;
    const deltaX = centerX - touchSession.prevX;
    const deltaY = centerY - touchSession.prevY;
    if (Math.abs(deltaX) >= 1 || Math.abs(deltaY) >= 1) {
      if (Math.abs(deltaY) >= Math.abs(deltaX)) {
        const amount = Math.max(1, Math.min(18, Math.abs(deltaY)));
        sendTouchBehavior(
          deltaY < 0
            ? BilldDeskBehaviorEnum.scrollDown
            : BilldDeskBehaviorEnum.scrollUp,
          0,
          0,
          amount
        );
      } else {
        const amount = Math.max(1, Math.min(18, Math.abs(deltaX)));
        sendTouchBehavior(
          deltaX < 0
            ? BilldDeskBehaviorEnum.scrollLeft
            : BilldDeskBehaviorEnum.scrollRight,
          0,
          0,
          amount
        );
      }
      touchSession.prevX = centerX;
      touchSession.prevY = centerY;
    }
    return;
  }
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
  if (touchSession.mode === 'scroll') {
    if (event.touches.length === 0) touchSession.mode = 'idle';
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
  touchSession.mode = 'idle';
  touchSession.dragging = false;
  touchSession.longPress = false;
}

function handleTouchCancel() {
  clearTouchLongPress();
  if (touchSession.dragging) {
    sendTouchBehavior(
      BilldDeskBehaviorEnum.releaseButtonLeft,
      touchLastPoint.x,
      touchLastPoint.y
    );
  }
  touchSession.mode = 'idle';
  touchSession.dragging = false;
  touchSession.longPress = false;
}

function toggleTouchDragMode() {
  if (isWatchMode.value) return;
  touchDragMode.value = !touchDragMode.value;
  window.$message?.info(
    touchDragMode.value
      ? '拖拽模式：按住屏幕移动鼠标，松开结束'
      : '触控模式：轻点左键，长按右键，双指滑动滚轮'
  );
}

function handleTouchRightClick() {
  if (isWatchMode.value) return;
  sendTouchBehavior(
    BilldDeskBehaviorEnum.rightClick,
    touchLastPoint.x,
    touchLastPoint.y
  );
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
</style>
