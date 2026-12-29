<template>
  <div class="layout">
    <div
      v-if="useCustomBar"
      class="system-bar drag"
    >
      <div class="top-left">
        <div class="left">
          <div
            class="ico close"
            @click="handleClose"
          >
            <div class="corss"></div>
          </div>
          <div
            class="ico min"
            @click="handleMin"
          >
            <div class="heng"></div>
          </div>
          <div
            class="ico max"
            :class="{ active: isMaximized }"
            @click="handleMax"
          ></div>
        </div>
        <div class="right">v{{ appStore.version }}</div>
      </div>
      <div class="top-right"></div>
    </div>
    <div class="sidebar">
      <div class="user">
        <div class="dot"></div>
      </div>
      <div class="list">
        <div
          class="item"
          :class="{ active: route.name === routerName.remote }"
          @click="router.push({ name: routerName.remote })"
        >
          远程控制
        </div>
        <div
          class="item"
          :class="{ active: route.name === routerName.deviceManage }"
          @click="router.push({ name: routerName.deviceManage })"
        >
          设备列表
        </div>
        <div
          class="item"
          :class="{ active: route.name === routerName.setting }"
          @click="router.push({ name: routerName.setting })"
        >
          {{ isNativeMobile ? '设置' : '高级设置' }}
        </div>
        <div
          v-if="isWebConsole"
          class="item admin-entry"
          :class="{ active: route.name === routerName.admin }"
          @click="router.push({ name: routerName.admin })"
        >
          在线管理
        </div>
      </div>
    </div>
    <div class="view">
      <RouterView></RouterView>
    </div>
    <div
      class="debug-area"
      @click="handleOpenDebug"
    ></div>
    <div
      v-if="appStore.showDebug"
      class="debug-area-wrap"
    >
      <div
        class="item"
        @click="windowReload"
      >
        刷新
      </div>
      <div
        class="item"
        @click="handleOpenDevTools({ windowId: WINDOW_ID_ENUM.remote })"
      >
        控制台
      </div>
    </div>
    <UpdateModal
      v-if="
        appStore.updateModalInfo &&
        appStore.updateModalInfo?.checkUpdate === 1 &&
        appStore.updateModalInfo?.isUpdate === 1
      "
      @close="appStore.updateModalInfo.isUpdate = 2"
    ></UpdateModal>
    <DisableModal
      v-if="
        appStore.updateModalInfo &&
        appStore.updateModalInfo?.disableList.find(
          (v) => v.version === appStore.version
        )
      "
    ></DisableModal>
  </div>
</template>

<script lang="ts" setup>
import { getRandomString, windowReload } from 'billd-utils';
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { WINDOW_ID_ENUM } from '@/constant';
import { IPC_EVENT } from '@/event';
import { useIpcRendererSend } from '@/hooks/use-ipcRendererSend';
import { IIpcRendererData } from '@/interface';
import { routerName } from '@/router';
import { useAppStore } from '@/store/app';
import { usePiniaCacheStore } from '@/store/cache';
import {
  ipcRenderer,
  ipcRendererInvoke,
  ipcRendererOn,
  ipcRendererSend,
} from '@/utils';

const appStore = useAppStore();
const cacheStore = usePiniaCacheStore();
const router = useRouter();
const route = useRoute();
// 仅浏览器 Web 管理端显示在线设备管理；Electron 与 Android 原生壳不展示。
const isWebConsole = Boolean(!ipcRenderer && !(window as any).DeskControlApp);
const isNativeMobile = Boolean((window as any).DeskControlApp);

const { handleOpenDevTools } = useIpcRendererSend();

// 窗口当前的位置 + 鼠标当前的相对位置 - 鼠标以前的相对位置
const isMaximized = ref(false);
const useCustomBar = ref(true);
const clickNum = ref(1);

onMounted(() => {
  if (!ipcRenderer) {
    useCustomBar.value = false;
  }
  init();
});

async function init() {
  const res = await ipcRendererInvoke({
    windowId: WINDOW_ID_ENUM.remote,
    channel: IPC_EVENT.getPlatform,
    requestId: getRandomString(8),
    data: {},
  });
  if (res?.code === 0) {
    if (res?.data?.platform === 'darwin') {
      appStore.isMac = true;
    }
  }
}

ipcRendererOn(
  IPC_EVENT.response_open_about,
  (_event, data: IIpcRendererData) => {
    console.log('response_open_about', data);
    ipcRendererSend({
      windowId: 0,
      channel: IPC_EVENT.createWindow,
      requestId: getRandomString(8),
      data: {
        windowId: WINDOW_ID_ENUM.about,
        width: 550,
        height: 380,
        route: routerName.about,
        query: {},
        useWorkAreaSize: false,
        frame: true,
      },
    });
  }
);

ipcRendererOn(
  IPC_EVENT.response_open_version,
  (_event, data: IIpcRendererData) => {
    console.log('response_open_version', data);
    ipcRendererSend({
      windowId: 0,
      channel: IPC_EVENT.createWindow,
      requestId: getRandomString(8),
      data: {
        windowId: WINDOW_ID_ENUM.version,
        width: 300,
        height: 300,
        route: routerName.version,
        query: {},
        useWorkAreaSize: false,
        frame: true,
      },
    });
  }
);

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

function handleClose() {
  if (cacheStore.closeAction === 'minimize') {
    ipcRendererSend({
      windowId: WINDOW_ID_ENUM.remote,
      channel: IPC_EVENT.windowMinimize,
      requestId: getRandomString(8),
      data: {},
    });
    return;
  }
  ipcRendererSend({
    windowId: WINDOW_ID_ENUM.remote,
    channel: IPC_EVENT.closeAllWindow,
    requestId: getRandomString(8),
    data: {},
  });
}

function handleMin() {
  ipcRendererSend({
    windowId: WINDOW_ID_ENUM.remote,
    channel: IPC_EVENT.windowMinimize,
    requestId: getRandomString(8),
    data: {},
  });
}

function handleMax() {
  if (appStore.isMac) return;
  const maximized = !isMaximized.value;
  isMaximized.value = maximized;
  ipcRendererSend({
    windowId: WINDOW_ID_ENUM.remote,
    channel: IPC_EVENT.windowMaximize,
    requestId: getRandomString(8),
    data: { maximized },
  });
}

</script>

<style lang="scss" scoped>
$sidebar-width: 160px;
.layout {
  display: flex;
  box-sizing: border-box;
  width: 100vw;
  height: 100vh;
  .system-bar {
    position: fixed;
    top: 0;
    z-index: 999;
    display: flex;
    box-sizing: border-box;
    width: 100vw;
    height: $top-system-bar-height;
    &.drag {
      -webkit-app-region: drag;
    }
    &.no-drag {
      -webkit-app-region: no-drag;
    }

    user-select: none;
    .top-left {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      box-sizing: border-box;
      padding: 10px 8px 0 12px;
      width: $sidebar-width;
      .left {
        display: flex;
        align-items: center;

        .ico {
          display: flex;
          align-items: center;
          justify-content: center;
          margin-right: 8px;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          font-size: 12px;
          cursor: pointer;

          -webkit-app-region: no-drag;
          .corss {
            width: 7px;
            height: 7px;

            @include cross(black, 1px);
          }
          .heng {
            width: 7px;
            height: 1px;
            background-color: black;
          }
          &.close {
            background-color: #f7564d;
          }
          &.min {
            background-color: #f6c84e;
          }
          &.max {
            background-color: #dedede;
            cursor: pointer;
            &:hover,
            &.active {
              background-color: #ffd54a;
            }
          }
        }
      }
      .right {
        display: flex;
        align-items: center;
        color: #666;
        font-size: 12px;
      }
    }
    .top-right {
      display: flex;
      align-items: center;
      width: calc(100vw - $sidebar-width);
    }
  }
  .sidebar {
    box-sizing: border-box;
    padding: 60px 10px 0;
    width: $sidebar-width;
    height: 100vh;
    background-color: rgba($color: #fffa65, $alpha: 0.15);
    .user {
      position: relative;
      margin: 0 auto;
      width: 50px;
      height: 50px;
      border-radius: 50%;

      @include setBackground('@/assets/img/brand.jpg');
      .dot {
        position: absolute;
        right: 0;
        bottom: 0;
        width: 11px;
        height: 11px;
        border-radius: 50%;
        background-color: #6cdd5b;
      }
    }
    .list {
      padding-top: 20px;
      .item {
        margin-bottom: 5px;
        padding: 0 10px;
        height: 35px;
        border-radius: 4px;
        color: #666;
        font-size: 14px;
        line-height: 35px;
        cursor: pointer;
        &.active,
        &:hover {
          background-color: rgba($color: $theme-color-gold, $alpha: 0.2);
          color: $theme-color-gold;
        }
      }
    }
  }
  .view {
    box-sizing: border-box;
    min-width: 0;
    width: calc(100vw - $sidebar-width);
  }
  .debug-area {
    position: fixed;
    bottom: 0;
    left: 0;
    z-index: 300;
    width: 30px;
    height: 30px;
  }
  .debug-area-wrap {
    position: fixed;
    bottom: 40px;
    left: 0;
    z-index: 300;
    display: flex;
    .item {
      margin-right: 4px;
      color: red;
      font-size: 16px;
      cursor: pointer;
    }
  }
}

/* 手机竖屏：桌面侧栏改为底部三栏触控导航，页面内容占满剩余空间。 */
@media (max-width: 768px) {
  .layout {
    display: block;
    width: 100vw;
    height: 100vh;
    height: 100dvh;
    padding-bottom: calc(62px + env(safe-area-inset-bottom));
    overflow: hidden;
    background: #f4f5f8;
    .system-bar {
      display: none;
    }
    .sidebar {
      position: fixed;
      right: 0;
      bottom: 0;
      left: 0;
      z-index: 1000;
      display: flex;
      align-items: stretch;
      box-sizing: border-box;
      padding: 0 8px env(safe-area-inset-bottom);
      width: 100vw;
      height: calc(62px + env(safe-area-inset-bottom));
      border-top: 1px solid #eceef3;
      background: rgba(255, 255, 255, 0.97);
      box-shadow: 0 -6px 24px rgba(17, 24, 39, 0.06);
      backdrop-filter: blur(14px);
      .user {
        display: none;
      }
      .list {
        display: flex;
        padding: 0;
        width: 100%;
        .item {
          position: relative;
          display: flex;
          flex: 1;
          align-items: center;
          justify-content: center;
          margin: 0;
          padding: 0 6px;
          height: 61px;
          border-radius: 0;
          background: transparent;
          color: #7b8190;
          font-size: 15px;
          font-weight: 500;
          line-height: 1;
          &.active {
            background: transparent;
            color: #1f2937;
            font-weight: 700;
            &::before {
              position: absolute;
              top: 0;
              left: 50%;
              width: 28px;
              height: 3px;
              border-radius: 0 0 3px 3px;
              background: #f5c542;
              content: '';
              transform: translateX(-50%);
            }
          }
        }
      }
    }
    .view {
      width: 100vw;
      height: 100%;
      overflow: hidden;
    }
    .debug-area,
    .debug-area-wrap {
      display: none;
    }
  }
}
</style>
