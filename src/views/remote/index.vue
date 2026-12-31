<template>
  <div class="remote-wrap">
    <div class="container">
      <AndroidHostPanel v-if="isAndroidShell" />
      <AccountPanel
        @connect="handleAccountConnect"
        @account-changed="handleAccountChanged"
        @server-activated="handleServerActivated"
        @server-cleared="handleServerCleared"
      />
      <template v-if="showLocalHostInfo">
      <div class="local-device">
        <div class="label">此设备</div>
        <div class="info">
          <div class="info-left">
            <div class="txt">设备代码</div>
            <div class="code-info">
              <div class="code">{{ cacheStore.deskUserUuid }}</div>
              <div
                class="ico copy"
                @click="handleCopyRemoteInfo"
              ></div>
              <div
                class="ico refresh"
                @click="handleResetDeskuuid"
              ></div>
            </div>
          </div>
          <div class="info-right">
            <div class="txt">临时密码</div>
            <div class="code-info">
              <div class="code">
                {{
                  cacheStore.hidePwd ? '********' : cacheStore.deskUserPassword
                }}
              </div>
              <div
                class="ico eye"
                :class="{ hide: cacheStore.hidePwd }"
                @click="cacheStore.hidePwd = !cacheStore.hidePwd"
              ></div>
              <div
                class="ico edit"
                @click="handleUpdatePassword"
              ></div>
            </div>
          </div>
        </div>
      </div>
      <TempAccessPanel />
      </template>
      <div v-if="accountStore.active" class="remote-device">
        <div class="label">远程控制设备</div>
        <div class="info">
          <div
            v-on-click-outside="handleClickOutside"
            class="ipt-wrap"
          >
            <div
              :ref="arrowDownRef"
              class="ipt-top"
            >
              <input
                v-model="cacheStore.remoteDeskUserUuid"
                type="text"
                class="ipt"
                :placeholder="'请输入远程设备代码'"
                maxlength="8"
              />
              <div
                class="arrow-down"
                :class="{ active: showLinkDeviceList }"
                @click="showLinkDeviceList = !showLinkDeviceList"
              ></div>
            </div>
            <div class="ipt-bottom">
              <div
                v-if="showLinkDeviceList"
                ref="linkDeviceListRef"
                class="link-device-list"
              >
                <div
                  v-for="(item, index) in cacheStore.linkDeviceList"
                  :key="index"
                  class="link-device-item"
                  @click="changeRemoteDeskUserUuid(item)"
                >
                  <div class="left">{{ item.remoteDeskUserUuid }}</div>
                  <div class="right">
                    <div
                      class="del"
                      @click="handleDelLinkDeviceList(item)"
                    ></div>
                  </div>
                </div>
                <div
                  v-if="!cacheStore.linkDeviceList.length"
                  class="null"
                >
                  暂无记录
                </div>
              </div>
            </div>
          </div>
          <div
            class="btn"
            :class="{ gray: !cacheStore.remoteDeskUserUuid.length, loading }"
            @click="startRemote"
          >
            <div v-if="!loading">连接</div>
            <div
              v-else
              class="loading"
            ></div>
          </div>
        </div>
      </div>

      <template v-if="accountStore.active && !appStore.remoteDesk.size">
        <div class="tip">已准备好连接</div>
        <div class="link-config">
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
        </div>
      </template>

      <div
        v-else-if="accountStore.active"
        class="list"
      >
        <div
          v-for="(item, key) in appStore.remoteDesk"
          :key="key"
          class="item"
        >
          <span>正在被{{ item[1].deskUserUuid }}控制</span>
          <span
            class="del"
            @click="handleDel(item[1].sender)"
          >
            断开
          </span>
        </div>
      </div>
    </div>

    <div
      v-if="appStore.showDebug"
      class="debug-info"
    >
      <div>
        <span>窗口Id：</span>
        <span
          class="link"
          @click="handleCopy(WINDOW_ID_ENUM.remote)"
        >
          {{ WINDOW_ID_ENUM.remote }}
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

      <div>
        <span>调试地址：</span>
        <input
          v-model="debugUrl"
          type="text"
        />
        <button @click="changeDebugUrl">确定</button>
      </div>
    </div>

    <PwdModalCpt
      v-if="showPwdModalCpt"
      :uuid="cacheStore.remoteDeskUserUuid"
      :pwd="pwd"
      :err-msg="errMsg"
      @close="handleClose"
      @confirm="handleConfirm"
    ></PwdModalCpt>
  </div>
</template>

<script lang="ts" setup>
import { vOnClickOutside } from '@vueuse/components';
import { copyToClipBoard, getRandomString, windowReload } from 'billd-utils';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import {
  fetchDeskUserCreate,
  fetchDeskUserLinkVerify,
  fetchFindReceiverByUuid,
} from '@/api/deskUser';
import { accountRequest } from '@/api/account';
import AccountPanel from '@/components/AccountPanel.vue';
import AndroidHostPanel from '@/components/AndroidHostPanel.vue';
import TempAccessPanel from '@/components/TempAccessPanel.vue';
import { WINDOW_ID_ENUM } from '@/constant';
import { IPC_EVENT } from '@/event';
import { useIpcRendererSend } from '@/hooks/use-ipcRendererSend';
import { useRTCParams } from '@/hooks/use-rtcParams';
import { useTip } from '@/hooks/use-tip';
import { useWebsocket } from '@/hooks/use-websocket';
import { useWebRtcRemoteDesk } from '@/hooks/webrtc/remoteDesk';
import { IIpcRendererData } from '@/interface';
import router, { routerName } from '@/router';
import { useAppStore } from '@/store/app';
import { useAccountStore } from '@/store/account';
import { usePiniaCacheStore } from '@/store/cache';
import { useNetworkStore } from '@/store/network';
import {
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
  createNullVideo,
  handlConstraints,
  ipcRenderer,
  ipcRendererInvoke,
  ipcRendererOn,
  ipcRendererSend,
  setAudioTrackContentHints,
  setVideoTrackContentHints,
} from '@/utils';
import { WebRTCClass } from '@/utils/network/webRTC';
import { getAxiosBaseUrl } from '@/utils/localStorage/app';
import {
  getInstallationId,
  resetInstallationId,
  serverIdentityKey,
} from '@/utils/deviceIdentity';
import PwdModalCpt from '@/views/remote/pwdModal.vue';

const route = useRoute();
const appStore = useAppStore();
const networkStore = useNetworkStore();
const cacheStore = usePiniaCacheStore();
const accountStore = useAccountStore();
const isAndroidShell = Boolean((window as any).DeskControlApp);
const showLocalHostInfo = computed(
  () => Boolean(accountStore.active?.origin) && (Boolean(ipcRenderer) || (isAndroidShell && Boolean(cacheStore.androidHostEnabled)))
);
let androidCanvas: HTMLCanvasElement | null = null;
let androidCanvasContext: CanvasRenderingContext2D | null = null;
let androidFragmentPending = false;

function stopAndroidCanvasHost() {
  androidFragmentPending = false;
  const stream = anchorStream.value;
  if (stream && (stream as any).__dcAndroidCanvas) {
    stream.getTracks().forEach((track) => track.stop());
    anchorStream.value = undefined;
  }
  androidCanvas = null;
  androidCanvasContext = null;
}

function installAndroidCanvasHost() {
  if (!isAndroidShell || !cacheStore.androidHostEnabled) return;
  (window as any).__dcAndroidFrame = (
    base64: string,
    width: number,
    height: number
  ) => {
    if (!cacheStore.androidHostEnabled || androidFragmentPending) return;
    androidFragmentPending = true;
    const img = new Image();
    img.onload = () => {
      androidFragmentPending = false;
      try {
        if (!androidCanvas) {
          androidCanvas = document.createElement('canvas');
          androidCanvas.width = width || img.width;
          androidCanvas.height = height || img.height;
          androidCanvasContext = androidCanvas.getContext('2d');
          const stream = (androidCanvas as any).captureStream(6) as MediaStream;
          (stream as any).__dcAndroidCanvas = true;
          const track = stream.getVideoTracks()[0];
          if (track) {
            try {
              (track as any).contentHint = 'motion';
            } catch (error) {
              // 部分 WebView 不暴露 contentHint。
            }
          }
          anchorStream.value = stream;
        }
        if (androidCanvasContext) {
          if (
            androidCanvas!.width !== img.width ||
            androidCanvas!.height !== img.height
          ) {
            androidCanvas!.width = img.width;
            androidCanvas!.height = img.height;
          }
          androidCanvasContext.drawImage(img, 0, 0, img.width, img.height);
        }
      } catch (error) {
        console.log('Android canvas frame error', error);
        androidFragmentPending = false;
      }
    };
    img.onerror = () => {
      androidFragmentPending = false;
    };
    img.src = `data:image/jpeg;base64,${base64}`;
  };
}

const { updateWebRtcRemoteDeskConfig, webRtcRemoteDesk } =
  useWebRtcRemoteDesk();
const {
  initWs,
  connectStatus,
  deskUserUuid: wsDeskUserUuid,
  deskUserPassword: wsDeskUserPassword,
} = useWebsocket();
const {
  maxBitrate,
  maxFramerate,
  resolutionRatio,
  audioContentHint,
  videoContentHint,
} = useRTCParams();
const { handleScreen, handleRtcBilldDeskBehavior } = useIpcRendererSend();

const currentMaxBitrate = ref(maxBitrate.value[3].value);
const currentMaxFramerate = ref(maxFramerate.value[4].value);
const currentResolutionRatio = ref(resolutionRatio.value[3].value);
const currentVideoContentHint = ref(videoContentHint.value[3].value);
const currentAudioContentHint = ref(audioContentHint.value[0].value);
const rtc = ref<WebRTCClass>();
const roomId = ref('');
const receiverId = ref('');
const anchorStream = ref<MediaStream>();
const captureRetryTimer = ref<ReturnType<typeof setTimeout>>();
let captureAttempts = 0;
/** 防止重复的 StartRemote 请求并发创建多个 RTCPeerConnection/offer */
const rtcCreating = new Set<string>();
const handledRemoteRequests = new Map<string, number>();
// StartRemote 可能早于屏幕采集完成到达，先记住请求，等流就绪后立即补发 offer。
const pendingRemoteRequests = new Set<string>();

function hasLiveAnchorStream() {
  const stream = anchorStream.value;
  return Boolean(
    stream && stream.getVideoTracks().some((track) => track.readyState === 'live')
  );
}

function stopCaptureRetry() {
  if (captureRetryTimer.value) {
    clearTimeout(captureRetryTimer.value);
    captureRetryTimer.value = undefined;
  }
}

/** 被控端主动申请屏幕流；桌面源未返回或 getUserMedia 失败时自动重试 */
function requestHostScreenCapture() {
  if (hasLiveAnchorStream()) {
    captureAttempts = 0;
    stopCaptureRetry();
    return;
  }
  if (!appStore.remoteDesk.size) return;
  if (captureAttempts >= 8) {
    console.error('被控端屏幕采集连续失败，停止重试');
    return;
  }
  stopCaptureRetry();
  captureAttempts += 1;
  console.warn('请求被控端屏幕流，第', captureAttempts, '次');
  handleScreen({ windowId: WINDOW_ID_ENUM.remote });
  captureRetryTimer.value = setTimeout(() => {
    if (!hasLiveAnchorStream() && appStore.remoteDesk.size) {
      requestHostScreenCapture();
    }
  }, 3000);
}
watch(
  () => cacheStore.androidHostEnabled,
  (enabled) => {
    if (!isAndroidShell) return;
    if (enabled) installAndroidCanvasHost();
    else stopAndroidCanvasHost();
  },
  { immediate: true }
);
watch(
  () => [cacheStore.deskUserUuid, cacheStore.deskUserPassword],
  () => {
    wsDeskUserUuid.value = cacheStore.deskUserUuid;
    wsDeskUserPassword.value = cacheStore.deskUserPassword;
  }
);
/** 是否控制别人 */
const isControlOther = ref(false);
const loading = ref(false);
const showPwdModalCpt = ref(false);
const showLinkDeviceList = ref(false);
const remoteDeviceName = ref('');
const arrowDownRef = ref();
const linkDeviceListRef = ref();
const pwd = ref('');
const errMsg = ref('');
const chromeMediaSourceId = ref();
const originalPassword = ref('');
const loopBilldDeskUpdateUserTimer = ref();
const suspend = ref('');
const resume = ref('');
const debugUrl = ref('');
const position = ref({ x: 0, y: 0 });
const mySocketId = computed(() => {
  return networkStore.wsMap.get(roomId.value)?.socketIo?.id || '';
});

onUnmounted(() => {
  clearInterval(loopBilldDeskUpdateUserTimer.value);
  stopCaptureRetry();
  rtcCreating.clear();
  handledRemoteRequests.clear();
  pendingRemoteRequests.clear();
  if (isAndroidShell) stopAndroidCanvasHost();
});

onMounted(() => {
  console.log('home页面');
  console.log('route.query', route.query);
  handleInit();
});

const handleClickOutside: any = [
  () => {
    if (showLinkDeviceList.value) {
      showLinkDeviceList.value = false;
    }
  },
  { ignore: [arrowDownRef] },
];

watch(
  () => networkStore.rtcMap,
  (newval) => {
    newval.forEach((item) => {
      if (!item.cbDataChannel) return;
      // const setting = anchorStream.value?.getVideoTracks()[0].getSettings();
      item.cbDataChannel.onmessage = (event) => {
        const jsondata: {
          msgType: WsMsgTypeEnum;
          requestId: string;
          data: any;
        } = JSON.parse(event.data);
        const { msgType } = jsondata;
        if (msgType === WsMsgTypeEnum.changeMaxBitrate) {
          const { data }: { data: WsChangeMaxBitrateType['data'] } = jsondata;
          currentMaxBitrate.value = data.val;
          rtc.value?.setMaxBitrate(data.val);
        } else if (msgType === WsMsgTypeEnum.changeMaxFramerate) {
          const { data }: { data: WsChangeMaxFramerateType['data'] } = jsondata;
          if (anchorStream.value) {
            currentMaxFramerate.value = data.val;
            handlConstraints({
              frameRate: data.val,
              height: currentResolutionRatio.value,
              stream: anchorStream.value,
            });
          }
        } else if (msgType === WsMsgTypeEnum.changeResolutionRatio) {
          const { data }: { data: WsChangeResolutionRatioType['data'] } =
            jsondata;
          if (anchorStream.value) {
            currentResolutionRatio.value = data.val;
            handlConstraints({
              frameRate: currentMaxFramerate.value,
              height: data.val,
              stream: anchorStream.value,
            });
          }
        } else if (msgType === WsMsgTypeEnum.changeVideoContentHint) {
          const { data }: { data: WsChangeVideoContentHintType['data'] } =
            jsondata;
          if (anchorStream.value) {
            currentVideoContentHint.value = data.val;
            // @ts-ignore
            setVideoTrackContentHints(anchorStream.value, data.val);
          }
        } else if (msgType === WsMsgTypeEnum.changeAudioContentHint) {
          const { data }: { data: WsChangeAudioContentHintType['data'] } =
            jsondata;
          if (anchorStream.value) {
            currentAudioContentHint.value = data.val;
            // @ts-ignore
            setAudioTrackContentHints(anchorStream.value, data.val);
          }
        } else if (msgType === WsMsgTypeEnum.billdDeskBehavior) {
          const { data }: { data: WsBilldDeskBehaviorType['data'] } = jsondata;
          handleRtcBilldDeskBehavior(WINDOW_ID_ENUM.remote, data);
        }
      };
    });
  },
  {
    immediate: true,
    deep: true,
  }
);

watch(
  () => anchorStream.value,
  (newval) => {
    if (newval) {
      captureAttempts = 0;
      stopCaptureRetry();
      appStore.remoteDesk.forEach((item) => {
        if (!item.isClose) {
          handleRTC(item.sender);
        }
      });
    }
  }
);

watch(
  () => appStore.remoteDesk.size,
  (newval) => {
    if (newval) {
      if (!hasLiveAnchorStream()) requestHostScreenCapture();
    } else {
      captureAttempts = 0;
      stopCaptureRetry();
      handleCloseAll();
    }
  },
  {
    immediate: true,
  }
);

watch(
  () => appStore.remoteDesk,
  (newval) => {
    newval.forEach((item) => {
      if (item.isClose) {
        // window.$notification.warning({
        //   content: `${item.sender}远程连接断开`,
        //   duration: 2000,
        // });
        appStore.remoteDesk.delete(item.sender);
        return;
      }
      currentMaxBitrate.value = item.maxBitrate;
      currentMaxFramerate.value = item.maxFramerate;
      currentResolutionRatio.value = item.resolutionRatio;
      currentVideoContentHint.value = item.videoContentHint;
      currentAudioContentHint.value = item.audioContentHint;
    });
  },
  {
    deep: true,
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
        receiver: receiverId.value,
        maxBitrate: currentMaxBitrate.value,
        maxFramerate: currentMaxFramerate.value,
        resolutionRatio: currentResolutionRatio.value,
        videoContentHint: currentVideoContentHint.value,
        audioContentHint: currentAudioContentHint.value,
        isHostWindow: true,
        deskUserUuid: cacheStore.deskUserUuid,
        deskUserPassword: cacheStore.deskUserPassword,
        remoteDeskUserUuid: cacheStore.remoteDeskUserUuid,
        remoteDeskUserPassword: cacheStore.remoteDeskUserPassword,
      },
    });
  }, 1000 * 2);
}

async function handleInit() {
  handleInitIpcRendererOn();
  handleInitIpcRendererSend();
  if (!getAxiosBaseUrl()) {
    loading.value = false;
    return;
  }
  await initDeskUser();
  wsDeskUserUuid.value = cacheStore.deskUserUuid;
  wsDeskUserPassword.value = cacheStore.deskUserPassword;
  handleLoopBilldDeskUpdateUserTimer();
  initWs({
    roomId: roomId.value,
    isAnchor: false,
    isRemoteDesk: true,
    isHostWindow: true,
  });
}

async function handleInitIpcRendererSend() {
  ipcRendererSend({
    windowId: WINDOW_ID_ENUM.remote,
    channel: IPC_EVENT.workAreaSize,
    requestId: getRandomString(8),
    data: {},
  });

  const res = await ipcRendererInvoke({
    windowId: WINDOW_ID_ENUM.remote,
    channel: IPC_EVENT.getPrimaryDisplaySize,
    requestId: getRandomString(8),
    data: {},
  });
  if (res?.code === 0) {
    appStore.primaryDisplaySize.width = res.data.width;
    appStore.primaryDisplaySize.height = res.data.height;
  }

  const res1 = await ipcRendererInvoke({
    windowId: WINDOW_ID_ENUM.remote,
    channel: IPC_EVENT.scaleFactor,
    requestId: getRandomString(8),
    data: {},
  });
  if (res1?.code === 0) {
    if (res1?.data?.platform !== 'darwin') {
      appStore.scaleFactor = res1.data.scaleFactor;
    }
  }
}

function responsePowerMonitorSuspend(_event, data: IIpcRendererData) {
  console.log('response_powerMonitorSuspend', data);
  suspend.value = `${new Date().toLocaleString()}-powerMonitorSuspend`;
}
function responsePowerMonitorResume(_event, data: IIpcRendererData) {
  console.log('response_powerMonitorResume', data);
  resume.value = `${new Date().toLocaleString()}-powerMonitorResume`;
  handleCloseAll();
}
function responseGetWindowPosition(_event, data: IIpcRendererData) {
  position.value = data.data.position;
}
function responseWorkAreaSize(_event, data: IIpcRendererData) {
  appStore.workAreaSize = {
    width: data.data.width,
    height: data.data.height,
  };
}

function responseGetScreenStream(_event, data: IIpcRendererData) {
  const streamId = data?.data?.stream?.id;
  if (data.code !== 0 || !streamId) {
    console.error('获取被控端屏幕源失败', data?.msg || 'empty screen source');
    // requestHostScreenCapture 已安排 3 秒后的重试
    return;
  }
  chromeMediaSourceId.value = streamId;
  handleDesktopStream(streamId);
}

function handleInitIpcRendererOn() {
  ipcRendererOn(
    IPC_EVENT.response_powerMonitorSuspend,
    responsePowerMonitorSuspend
  );

  ipcRendererOn(
    IPC_EVENT.response_powerMonitorResume,
    responsePowerMonitorResume
  );

  ipcRendererOn(
    IPC_EVENT.response_getWindowPosition,
    responseGetWindowPosition
  );

  ipcRendererOn(IPC_EVENT.response_workAreaSize, responseWorkAreaSize);

  ipcRendererOn(IPC_EVENT.response_getScreenStream, responseGetScreenStream);
}

function activeIdentityKey() {
  return serverIdentityKey(accountStore.active);
}

function saveCurrentIdentity() {
  const key = cacheStore.activeIdentityKey;
  if (!key || !cacheStore.deskUserUuid || !cacheStore.deskUserPassword) return;
  cacheStore.serverIdentities[key] = {
    uuid: cacheStore.deskUserUuid,
    password: cacheStore.deskUserPassword,
    hostToken: cacheStore.deviceHostToken,
    ownerBound: cacheStore.ownerBound,
  };
}

/** 切换服务器时只切换当前展示的设备身份，各服务器已保存的身份继续保留。 */
function applyStoredIdentity() {
  const key = activeIdentityKey();
  const saved = key ? cacheStore.serverIdentities[key] : undefined;
  cacheStore.activeIdentityKey = key;
  cacheStore.deskUserUuid = saved?.uuid || '';
  cacheStore.deskUserPassword = saved?.password || '';
  cacheStore.deviceHostToken = saved?.hostToken || '';
  cacheStore.ownerBound = Boolean(saved?.ownerBound);
}

function applyIdentityFromResponse(data: any) {
  cacheStore.deskUserUuid = data.uuid || '';
  cacheStore.deskUserPassword = data.password || '';
  cacheStore.deviceHostToken = data.hostToken || '';
  originalPassword.value = cacheStore.deskUserPassword;
  roomId.value = cacheStore.deskUserUuid;
  saveCurrentIdentity();
}

/** 旧版升级时沿用本地已有身份；切换服务器时切换到该服务器保存的身份。 */
function ensureActiveIdentity() {
  const key = activeIdentityKey();
  if (!cacheStore.activeIdentityKey && cacheStore.deskUserUuid) {
    cacheStore.activeIdentityKey = key;
    saveCurrentIdentity();
    return;
  }
  if (cacheStore.activeIdentityKey !== key) applyStoredIdentity();
  else cacheStore.activeIdentityKey = key;
}

async function initDeskUser() {
  try {
    ensureActiveIdentity();
    // 原生安装身份在服务端幂等映射到同一条设备记录：首次启动会创建，
    // 之后重连、退出登录、缓存丢失或临时密码被轮换都恢复原身份并取回最新密码。
    // 旧版升级时额外携带本机 uuid + hostToken，服务端校验后迁移绑定到安装身份。
    const installationId = await getInstallationId();
    const created = await fetchDeskUserCreate({
      installationId,
      uuid: cacheStore.deskUserUuid || undefined,
      hostToken: cacheStore.deviceHostToken || undefined,
      password: cacheStore.deskUserPassword || undefined,
    });
    if (created.code === 200 && created.data?.uuid) {
      applyIdentityFromResponse(created.data);
    }
  } catch (error) {
    console.log(error);
  }
}

watch(
  () => [
    cacheStore.deskUserUuid,
    cacheStore.deskUserPassword,
    cacheStore.deviceHostToken,
    cacheStore.ownerBound,
  ],
  () => saveCurrentIdentity()
);

async function handleUpdatePassword() {
  try {
    if (!cacheStore.deviceHostToken) {
      window.$message.warning('请重新初始化本机设备身份');
      return;
    }
    const data = await accountRequest(
      accountStore.active?.origin || '',
      '/dc/temp/config',
      {
        method: 'PUT',
        headers: { 'X-DeskControl-Host': cacheStore.deviceHostToken },
        body: { uuid: cacheStore.deskUserUuid, refresh: true },
      }
    );
    cacheStore.deskUserPassword = data.password;
    originalPassword.value = data.password;
    window.$message.success('已随机刷新 8 位临时密码！');
  } catch (error) {
    window.$message.error((error as any)?.message || '刷新临时密码失败');
  }
}

watch(
  () => connectStatus.value,
  (newval) => {
    console.log('connectStatus', newval);
    if (newval === WsConnectStatusEnum.connect) {
      handleWsMsg();
    }
  }
);

function handleWsMsg() {
  const ws = networkStore.wsMap.get(roomId.value);
  // 收到billdDeskStartRemoteResult
  ws?.socketIo?.on(
    WsMsgTypeEnum.billdDeskStartRemoteResult,
    (data: WsBilldDeskStartRemoteResult['data']) => {
      console.log('收到billdDeskStartRemoteResult', data);
      if (data.code !== 0) {
        useTip({
          content: data.msg,
          hiddenCancel: true,
          hiddenClose: true,
        });
      } else {
        if (data.data) {
          receiverId.value = data.data.receiver;
          // 在线 socket 记录可能因短时重连/残留窗口而滞后；只要请求目标就是
          // 本机设备，本窗口（被控端主窗口）就应该响应，不能因 socketId 不一致静默丢弃。
          const isForThisHost =
            data.data.receiver === mySocketId.value ||
            Boolean(
              cacheStore.deskUserUuid &&
                data.data.remoteDeskUserUuid === cacheStore.deskUserUuid
            );
          if (isForThisHost) {
            appStore.remoteDesk.set(data.data.sender, {
              sender: data.data.sender,
              isClose: false,
              maxBitrate: data.data.maxBitrate,
              maxFramerate: data.data.maxFramerate,
              resolutionRatio: data.data.resolutionRatio,
              videoContentHint: data.data.videoContentHint,
              audioContentHint: data.data.audioContentHint,
              deskUserUuid: data.data.deskUserUuid,
              remoteDeskUserUuid: data.data.remoteDeskUserUuid,
            });
            handleRTC(data.data.sender);
          }
        }
      }
    }
  );
}

async function handleDesktopStream(chromeMediaSourceId) {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        // @ts-ignore
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId,
        },
      },
    });
    if (!stream.getVideoTracks().length) {
      stream.getTracks().forEach((track) => track.stop());
      throw new Error('屏幕流没有视频轨');
    }
    stream.getVideoTracks().forEach((track) => {
      track.addEventListener('ended', () => {
        if (anchorStream.value === stream) {
          anchorStream.value = undefined;
          if (appStore.remoteDesk.size) requestHostScreenCapture();
        }
      });
    });
    anchorStream.value = stream;
    // 不依赖控制端下一轮 4 秒重试；屏幕流一到就处理尚未完成的连接。
    const receivers = new Set(pendingRemoteRequests);
    appStore.remoteDesk.forEach((item) => {
      if (!item.isClose) receivers.add(item.sender);
    });
    receivers.forEach((receiver) => void handleRTC(receiver));
  } catch (error) {
    // 保留 requestHostScreenCapture 已安排的自动重试
    appStore.remoteDesk.forEach((item) => {
      if (!item.isClose) pendingRemoteRequests.add(item.sender);
    });
    console.error('被控端获取屏幕画面失败', error);
  }
}

async function handleRTC(receiver) {
  if (!receiver) return;
  if (!hasLiveAnchorStream()) {
    pendingRemoteRequests.add(receiver);
    requestHostScreenCapture();
    return;
  }
  if (rtcCreating.has(receiver)) return;
  const lastHandledAt = handledRemoteRequests.get(receiver) || 0;
  if (Date.now() - lastHandledAt < 15000) {
    // 控制端在未收到 offer 时会重发 StartRemote；已成功处理的短时间重复请求直接忽略
    return;
  }
  rtcCreating.add(receiver);
  try {
    const stream = anchorStream.value as MediaStream;
    await handlConstraints({
      frameRate: currentMaxFramerate.value,
      height: currentResolutionRatio.value,
      stream,
    });
    setVideoTrackContentHints(
      stream,
      // @ts-ignore
      currentVideoContentHint.value
    );
    setAudioTrackContentHints(
      stream,
      // @ts-ignore
      currentAudioContentHint.value
    );
    if (!hasLiveAnchorStream()) {
      pendingRemoteRequests.add(receiver);
      requestHostScreenCapture();
      return;
    }
    updateWebRtcRemoteDeskConfig({
      roomId: roomId.value,
      anchorStream: stream,
    });
    rtc.value = webRtcRemoteDesk.newWebRtc({
      // 因为这里是收到offer，而offer是房主发的，所以此时的data.data.sender是房主；data.data.receiver是接收者；
      // 但是这里的nativeWebRtc的sender，得是自己，不能是data.data.sender，不要混淆
      sender: mySocketId.value,
      receiver,
      videoEl: createNullVideo(),
      deskUserUuid: cacheStore.deskUserUuid,
      remoteDeskUserUuid: cacheStore.remoteDeskUserUuid,
      deskUserPassword: cacheStore.deskUserPassword,
      hostToken: cacheStore.deviceHostToken,
    });
    const sent = await webRtcRemoteDesk.sendOffer({
      sender: mySocketId.value,
      receiver,
    });
    if (sent) {
      pendingRemoteRequests.delete(receiver);
      handledRemoteRequests.set(receiver, Date.now());
    } else {
      pendingRemoteRequests.add(receiver);
      networkStore.removeRtc(receiver);
    }
  } catch (error) {
    handledRemoteRequests.delete(receiver);
    pendingRemoteRequests.add(receiver);
    console.error('被控端创建 WebRTC 会话失败', error);
  } finally {
    rtcCreating.delete(receiver);
  }
}

function handleCopyRemoteInfo() {
  const str = `DeskControl:设备代码:${cacheStore.remoteDeskUserUuid};临时密码:${cacheStore.remoteDeskUserPassword}`;
  // @ts-ignore
  textArea.select(); // 选择文本
  // @ts-ignore
  textArea.setSelectionRange(0, 99999); // 对于移动设备
  // 使用剪贴板 API 复制文本
  navigator.clipboard
    .writeText(str)
    .then(() => {
      window.$message.success('已复制邀请信息！');
    })
    .catch((err) => {
      console.log(err);
      window.$message.error('复制邀请信息失败！');
    });
}

function changeDebugUrl() {
  window.location.href = debugUrl.value;
}

async function handleResetDeskuuid() {
  if (!window.confirm('重置本机设备身份？设备代码和临时密码会更换，当前账号需要重新登记这台设备。')) {
    return;
  }
  if (cacheStore.ownerBound && accountStore.active?.token) {
    try {
      if (cacheStore.deviceHostToken && cacheStore.deskUserUuid) {
        await accountRequest(accountStore.active.origin, '/desk_user/delete_identity', {
          method: 'POST',
          headers: { 'X-DeskControl-Host': cacheStore.deviceHostToken },
          body: { uuid: cacheStore.deskUserUuid },
        });
      } else {
        await accountRequest(
          accountStore.active.origin,
          `/dc/devices/${encodeURIComponent(cacheStore.deskUserUuid)}`,
          { method: 'DELETE', token: accountStore.active.token }
        );
      }
    } catch (error) {
      // 旧设备已不存在时继续生成本机新身份。
    }
  } else if (cacheStore.deviceHostToken && cacheStore.deskUserUuid && accountStore.active?.origin) {
    try {
      await accountRequest(accountStore.active.origin, '/desk_user/delete_identity', {
        method: 'POST',
        headers: { 'X-DeskControl-Host': cacheStore.deviceHostToken },
        body: { uuid: cacheStore.deskUserUuid },
      });
    } catch (error) {
      // 匿名旧身份作废失败不影响本机生成新身份。
    }
  }
  cacheStore.deskUserUuid = '';
  cacheStore.deskUserPassword = '';
  cacheStore.deviceHostToken = '';
  cacheStore.ownerBound = false;
  const key = activeIdentityKey();
  if (key) delete cacheStore.serverIdentities[key];
  cacheStore.activeIdentityKey = key;
  await resetInstallationId();
  await initDeskUser();
  windowReload();
}

function handleCopy(str) {
  copyToClipBoard(str);
  window.$message.success('复制成功！');
}

function handleClose() {
  showPwdModalCpt.value = false;
  loading.value = false;
}

async function handleConfirm(pwd: string, persistCredential = true) {
  errMsg.value = '';
  try {
    const res = await fetchDeskUserLinkVerify({
      uuid: cacheStore.remoteDeskUserUuid,
      password: pwd,
    });
    if (res.code == 200) {
      if (res.data.code === 1) {
        isControlOther.value = true;
        showPwdModalCpt.value = false;
        cacheStore.linkDeviceList = cacheStore.linkDeviceList.filter(
          (v) => v.remoteDeskUserUuid !== cacheStore.remoteDeskUserUuid
        );
        if (persistCredential) {
          cacheStore.linkDeviceList.push({
            remoteDeskUserUuid: cacheStore.remoteDeskUserUuid,
            remoteDeskUserPassword: pwd,
          });
        }
        setTimeout(() => {
          loading.value = false;
        }, 300);
        if (ipcRenderer) {
          ipcRendererSend({
            windowId: 0,
            channel: IPC_EVENT.createWindow,
            requestId: getRandomString(8),
            data: {
              route: routerName.webrtc,
              query: {
                roomId: cacheStore.remoteDeskUserUuid,
                deskUserUuid: cacheStore.deskUserUuid,
                deskUserPassword: cacheStore.deskUserPassword,
                remoteDeskUserUuid: cacheStore.remoteDeskUserUuid,
                remoteDeskUserPassword: pwd,
                receiverId: receiverId.value,
                maxBitrate: currentMaxBitrate.value,
                maxFramerate: currentMaxFramerate.value,
                resolutionRatio: currentResolutionRatio.value,
                audioContentHint: currentAudioContentHint.value,
                videoContentHint: currentVideoContentHint.value,
                targetPlatform: cacheStore.remoteTargetPlatform,
                remoteDeviceName: remoteDeviceName.value,
              },
              windowId: WINDOW_ID_ENUM.webrtc,
              minWidth: 300,
              minHeight: 300,
              useWorkAreaSize: true,
              frame: true,
            },
          });
        } else {
          networkStore.removeAllWsAndRtc();
          setTimeout(() => {
            router.push({
              name: routerName.webrtc,
              query: {
                roomId: cacheStore.remoteDeskUserUuid,
                deskUserUuid: cacheStore.deskUserUuid,
                deskUserPassword: cacheStore.deskUserPassword,
                remoteDeskUserUuid: cacheStore.remoteDeskUserUuid,
                remoteDeskUserPassword: pwd,
                receiverId: receiverId.value,
                maxBitrate: currentMaxBitrate.value,
                maxFramerate: currentMaxFramerate.value,
                resolutionRatio: currentResolutionRatio.value,
                audioContentHint: currentAudioContentHint.value,
                videoContentHint: currentVideoContentHint.value,
                targetPlatform: cacheStore.remoteTargetPlatform,
                remoteDeviceName: remoteDeviceName.value,
              },
            });
          }, 300);
        }

        if (persistCredential) {
          const flag = cacheStore.linkDeviceList.find(
            (v) => v.remoteDeskUserUuid === cacheStore.remoteDeskUserUuid
          );
          if (!flag) {
            cacheStore.linkDeviceList.push({
              remoteDeskUserUuid: cacheStore.remoteDeskUserUuid,
              remoteDeskUserPassword: pwd,
            });
          }
        }
      } else {
        showPwdModalCpt.value = true;
        loading.value = false;
        errMsg.value = '密码错误，请重新输入';
        if (persistCredential) {
          cacheStore.linkDeviceList = cacheStore.linkDeviceList.filter(
            (v) =>
              v.remoteDeskUserUuid !== cacheStore.remoteDeskUserUuid ||
              v.remoteDeskUserPassword !== pwd
          );
        }
      }
    } else {
      window.$message.error(res.message);
    }
  } catch (error) {
    console.log(error);
  }
}

async function handleAccountConnect(payload: {
  uuid: string;
  password: string;
  platform?: string;
  name?: string;
}) {
  errorMessageReset();
  cacheStore.remoteDeskUserUuid = payload.uuid;
  cacheStore.remoteDeskUserPassword = payload.password;
  cacheStore.remoteTargetPlatform = payload.platform || '';
  remoteDeviceName.value = payload.name || '';
  await handleConfirm(payload.password, false);
}

function errorMessageReset() {
  errMsg.value = '';
  loading.value = true;
}

function handleAccountChanged() {
  // 账号登录/退出只影响自有设备上线状态，本机的匿名临时协助身份继续运行。
}

async function handleServerActivated() {
  saveCurrentIdentity();
  clearInterval(loopBilldDeskUpdateUserTimer.value);
  networkStore.removeAllWsAndRtc();
  if (isAndroidShell) stopAndroidCanvasHost();
  applyStoredIdentity();
  cacheStore.remoteDeskUserUuid = '';
  cacheStore.remoteDeskUserPassword = '';
  cacheStore.remoteTargetPlatform = '';
  originalPassword.value = '';
  roomId.value = '';
  loading.value = false;
  await handleInit();
}

function handleServerCleared() {
  clearInterval(loopBilldDeskUpdateUserTimer.value);
  networkStore.removeAllWsAndRtc();
  if (isAndroidShell) stopAndroidCanvasHost();
  cacheStore.deskUserUuid = '';
  cacheStore.deskUserPassword = '';
  cacheStore.deviceHostToken = '';
  cacheStore.ownerBound = false;
  cacheStore.activeIdentityKey = '';
  roomId.value = '';
  loading.value = false;
}

function changeRemoteDeskUserUuid(item) {
  const res = cacheStore.linkDeviceList.find(
    (v) => v.remoteDeskUserUuid === item.remoteDeskUserUuid
  );
  if (res) {
    cacheStore.remoteDeskUserUuid = res.remoteDeskUserUuid;
    cacheStore.remoteDeskUserPassword = res.remoteDeskUserPassword;
  }
}

function handleDelLinkDeviceList(item) {
  cacheStore.linkDeviceList = cacheStore.linkDeviceList.filter(
    (v) => v.remoteDeskUserUuid !== item.remoteDeskUserUuid
  );
}

async function startRemote() {
  if (cacheStore.remoteDeskUserUuid === '') {
    window.$message.warning('请输入远程设备代码！');
    return;
  }
  if (cacheStore.remoteDeskUserUuid === cacheStore.deskUserUuid) {
    window.$message.warning('不能连接自己！');
    return;
  }
  try {
    loading.value = true;
    cacheStore.remoteTargetPlatform = '';
    remoteDeviceName.value = '';
    const res = await fetchFindReceiverByUuid(cacheStore.remoteDeskUserUuid);
    if (res.code === 200) {
      if (res.data.receiver !== '') {
        const old = cacheStore.linkDeviceList.find(
          (v) => v.remoteDeskUserUuid === cacheStore.remoteDeskUserUuid
        );
        if (old) {
          pwd.value = old.remoteDeskUserPassword;
          handleConfirm(pwd.value);
        } else {
          pwd.value = '';
          showPwdModalCpt.value = true;
        }
      } else {
        window.$message.info('该设备不在线');
        setTimeout(() => {
          loading.value = false;
        }, 300);
      }
    } else {
      setTimeout(() => {
        loading.value = false;
      }, 300);
      window.$message.error(res.message);
    }
  } catch (error) {
    setTimeout(() => {
      loading.value = false;
    }, 300);
    console.log(error);
  }
}

function handleCloseAll() {
  anchorStream.value = undefined;
  stopCaptureRetry();
  captureAttempts = 0;
  rtcCreating.clear();
  handledRemoteRequests.clear();
  pendingRemoteRequests.clear();
  appStore.remoteDesk.forEach((item) => {
    networkStore.removeRtc(item.sender);
  });
}

function handleDel(sender) {
  handledRemoteRequests.delete(sender);
  rtcCreating.delete(sender);
  networkStore.removeRtc(sender);
}
</script>

<style lang="scss" scoped>
.remote-wrap {
  position: relative;
  box-sizing: border-box;
  height: 100vh;

  .container {
    box-sizing: border-box;
    padding: 50px 40px 24px;
    width: 100%;
    height: 100%;
    overflow-x: hidden;
    overflow-y: auto;

    .local-device {
      padding-top: 20px;
      .label {
        margin-bottom: 10px;
        font-weight: 500;
        font-size: 24px;
      }
      .info {
        display: flex;
        justify-content: space-between;
        .info-left {
          .txt {
            margin-bottom: 6px;
            color: #999;
          }
          .code-info {
            display: flex;
            align-items: flex-end;
            .code {
              width: 180px;
              height: 40px;
              color: $theme-color-gold;
              font-size: 30px;

              user-select: text;
            }
            .ico {
              margin-right: 10px;
              width: 20px;
              height: 20px;
              cursor: pointer;

              &.copy {
                @include setBackground('@/assets/img/copy.png');
              }
              &.refresh {
                @include setBackground('@/assets/img/refresh.png');
              }
            }
          }
        }
        .info-right {
          .txt {
            margin-bottom: 6px;
            color: #999;
          }
          .code-info {
            display: flex;
            align-items: flex-end;
            .code {
              width: 180px;
              height: 40px;
              color: $theme-color-gold;
              font-size: 30px;

              user-select: text;
            }
            .ico {
              margin-right: 10px;
              width: 20px;
              height: 20px;
              cursor: pointer;

              &.eye {
                @include setBackground('@/assets/img/view.png');
              }
              &.hide {
                @include setBackground('@/assets/img/view_off.png');
              }
              &.edit {
                @include setBackground('@/assets/img/edit.png');
              }
            }
          }
        }
      }
    }
    .remote-device {
      position: relative;
      z-index: 10;
      padding-top: 20px;
      .label {
        font-weight: 500;
        font-size: 24px;
      }
      .info {
        display: flex;
        justify-content: space-between;
        margin-top: 5px;
        .ipt-wrap {
          flex: 1;
          .ipt-top {
            position: relative;
            .ipt {
              box-sizing: border-box;
              padding: 0 15px;
              width: 100%;
              height: 40px;
              outline: none;
              border: 1px solid rgba(153, 153, 153, 0.2);
              border-radius: 4px;
              color: #666;
              font-size: 16px;
              &::placeholder {
                color: #c2c2c2;
                font-size: 15px;
              }
              &:focus {
                border: 1px solid $theme-color-gold;
              }
            }
            .arrow-down {
              position: absolute;
              top: 50%;
              right: 1px;
              width: 24px;
              height: 24px;
              cursor: pointer;
              transition: all 0.3s ease;
              transform: translate(-50%, -50%);

              @include setBackground('@/assets/img/arrow_down.png');
              &.active {
                transform: translate(-50%, -50%) rotate(180deg);
              }
            }
          }
          .ipt-bottom {
            position: relative;

            .link-device-list {
              position: absolute;
              top: 0;
              left: 0;
              overflow: scroll;
              box-sizing: border-box;
              max-height: 200px;
              width: 100%;
              border: 1px solid rgba(153, 153, 153, 0.2);
              border-radius: 2px;
              background-color: #fff;

              @extend %hideScrollbar;
              .link-device-item {
                display: flex;
                align-items: center;
                justify-content: space-between;
                box-sizing: border-box;
                padding: 0 15px;
                width: 100%;
                height: 40px;
                &:hover {
                  background-color: #f8f8fb;
                }
                .left {
                  font-size: 16px;
                }
                .right {
                  .del {
                    width: 15px;
                    height: 15px;
                    cursor: pointer;

                    @include cross(#666, 1px);
                  }
                }
              }
            }
            .null {
              height: 40px;
              color: #999;
              text-align: center;
              font-size: 16px;
              line-height: 40px;
            }
          }
        }

        .btn {
          display: flex;
          align-items: center;
          justify-content: center;
          margin-left: 10px;
          width: 110px;
          height: 40px;
          border-radius: 4px;
          background-color: $theme-color-gold;
          color: white;
          font-size: 16px;
          cursor: pointer;
          &:hover {
            opacity: 0.8;
          }
          &.gray {
            opacity: 0.5;
            cursor: no-drop;
          }
          &.loading {
            cursor: no-drop;
          }
          @keyframes rotate {
            0% {
              transform: rotate(0);
            }
            50% {
              transform: rotate(180deg);
            }
            100% {
              transform: rotate(360deg);
            }
          }
          .loading {
            width: 20px;
            height: 20px;
            animation: rotate 1s infinite linear;

            @include setBackground('@/assets/img/sync.png');
          }
        }
      }
    }
    .tip {
      margin-top: 10px;
      color: #666;
      font-size: 12px;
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
      }
    }
  }
  .invite-info {
    visibility: hidden;
    width: 0;
    height: 0;
  }
  .debug-info {
    position: fixed;
    right: 0;
    bottom: 0;
    padding-right: 5px;
    font-size: 12px;
    .link {
      color: red;
      cursor: pointer;
    }
  }

  .list {
    overflow: scroll;
    margin-top: 10px;
    height: 170px;

    @extend %customScrollbarHide;
    &:hover {
      @extend %customScrollbar;
    }
    .item {
      display: flex;
      align-items: center;
      margin-bottom: 4px;
      .del {
        margin-left: 10px;
        padding: 1px 8px;
        border-radius: 3px;
        background-color: #ffe9e5;
        color: red;
        font-size: 12px;
        cursor: pointer;
        &:hover {
          background-color: red;
          color: white;
        }
      }
    }
  }
}

/* 手机 H5 / Android App：单列卡片、44px 触控目标、选项自动换行，保留桌面布局不变。 */
@media (max-width: 768px) {
  .remote-wrap {
    height: 100%;
    background: #f4f5f8;
    .container {
      box-sizing: border-box;
      padding: 14px;
      width: 100%;
      height: 100%;
      overflow-x: hidden;
      overflow-y: auto;
      overscroll-behavior: contain;
      -webkit-overflow-scrolling: touch;
      .local-device,
      .remote-device {
        box-sizing: border-box;
        padding: 16px;
        border: 1px solid rgba(17, 24, 39, 0.04);
        border-radius: 18px;
        background: #fff;
        box-shadow: 0 6px 22px rgba(17, 24, 39, 0.045);
      }
      .local-device {
        padding-top: 16px;
        .label {
          margin-bottom: 12px;
          color: #1f2937;
          font-weight: 700;
          font-size: 17px;
          line-height: 1.3;
        }
        .info {
          display: flex;
          flex-direction: column;
          gap: 10px;
          justify-content: flex-start;
          .info-left,
          .info-right {
            display: flex;
            align-items: center;
            box-sizing: border-box;
            padding: 9px 6px 9px 14px;
            min-height: 64px;
            border-radius: 13px;
            background: #f7f8fb;
            .txt {
              flex: 0 0 76px;
              margin: 0;
              color: #8b919d;
              font-size: 14px;
              white-space: nowrap;
            }
            .code-info {
              display: flex;
              flex: 1;
              align-items: center;
              justify-content: flex-end;
              min-width: 0;
              .code {
                width: auto;
                min-width: 0;
                height: auto;
                color: #b8860b;
                font-weight: 700;
                font-size: 28px;
                letter-spacing: 1px;
                line-height: 1.25;
                white-space: nowrap;
              }
              .ico {
                flex: 0 0 42px;
                box-sizing: border-box;
                margin: 0 0 0 2px;
                width: 42px;
                height: 42px;
                background-position: center;
                background-repeat: no-repeat;
                background-size: 20px 20px;
                cursor: pointer;
                -webkit-tap-highlight-color: transparent;
                &:active {
                  border-radius: 10px;
                  background-color: rgba(245, 197, 66, 0.18);
                }
              }
            }
          }
        }
      }
      .remote-device {
        margin-top: 12px;
        padding-top: 16px;
        .label {
          margin-bottom: 10px;
          color: #1f2937;
          font-weight: 700;
          font-size: 17px;
          line-height: 1.3;
        }
        .info {
          display: flex;
          align-items: stretch;
          justify-content: flex-start;
          margin-top: 0;
          .ipt-wrap {
            flex: 1;
            min-width: 0;
            .ipt-top {
              .ipt {
                padding: 0 44px 0 13px;
                height: 48px;
                border: 1px solid #e4e7ed;
                border-radius: 12px;
                background: #f9fafc;
                color: #1f2937;
                font-size: 16px;
                -webkit-appearance: none;
                &:focus {
                  border-color: #e6b93b;
                  background: #fff;
                }
                &::placeholder {
                  color: #a5abb6;
                  font-size: 15px;
                }
              }
              .arrow-down {
                right: 0;
                width: 44px;
                height: 44px;
                background-position: center;
                background-repeat: no-repeat;
                background-size: 17px 17px;
                transform: translate(0, -50%);
                &.active {
                  transform: translate(0, -50%) rotate(180deg);
                }
              }
            }
            .ipt-bottom .link-device-list {
              top: 5px;
              padding: 5px;
              max-height: 226px;
              border: 1px solid #eceef2;
              border-radius: 13px;
              box-shadow: 0 12px 32px rgba(17, 24, 39, 0.14);
              -webkit-overflow-scrolling: touch;
              .link-device-item {
                margin-bottom: 2px;
                padding: 0 10px 0 13px;
                height: 48px;
                border-radius: 9px;
                &:active {
                  background: #f5f6f9;
                }
                .left {
                  color: #303744;
                  font-size: 16px;
                  font-weight: 500;
                  letter-spacing: 0.4px;
                }
                .right {
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  width: 44px;
                  height: 44px;
                  .del {
                    width: 17px;
                    height: 17px;
                  }
                }
              }
              .null {
                height: 48px;
                color: #9298a4;
                font-size: 14px;
                line-height: 48px;
              }
            }
          }
          .btn {
            flex: 0 0 88px;
            margin-left: 10px;
            width: 88px;
            height: 48px;
            border-radius: 12px;
            background: linear-gradient(135deg, #f7cf59, #f2b632);
            color: #3a2b00;
            font-size: 16px;
            font-weight: 700;
            box-shadow: 0 5px 13px rgba(230, 170, 25, 0.25);
            &.gray {
              box-shadow: none;
            }
            &:active {
              opacity: 0.82;
            }
          }
        }
      }
      .tip {
        margin: 14px 3px 10px;
        color: #7f8693;
        font-size: 13px;
        line-height: 1.4;
      }
      .link-config {
        margin-top: 0;
        padding: 12px 14px 4px;
        border: 1px solid rgba(17, 24, 39, 0.04);
        border-radius: 18px;
        background: #fff;
        box-shadow: 0 6px 22px rgba(17, 24, 39, 0.04);
        .link-item {
          margin-bottom: 9px;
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
            flex: 0 0 68px;
            width: 68px;
            color: #666e7c;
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
            font-size: 13px;
            --n-font-size: 13px;
          }
          :deep(.n-radio__label) {
            padding-left: 5px;
            font-size: 13px;
          }
        }
      }
    }
    .list {
      height: auto;
      max-height: 170px;
    }
  }
}
</style>
