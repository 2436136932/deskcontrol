<template>
  <div class="setting-wrap">
    <div class="nav"></div>
    <div class="container">
      <template v-if="ipcRenderer">
        <div class="item">
          <div class="label">界面设置</div>
          <div class="value">
            <n-space>
              <div>主窗口置顶：</div>
              <n-radio
                :checked="cacheStore.isAlwaysOnTop"
                @change="cacheStore.isAlwaysOnTop = true"
              >
                是
              </n-radio>
              <n-radio
                :checked="!cacheStore.isAlwaysOnTop"
                @change="cacheStore.isAlwaysOnTop = false"
              >
                否
              </n-radio>
            </n-space>
          </div>
        </div>
        <div class="hr"></div>
      </template>

      <div class="item">
        <div class="label">接口配置</div>
        <div class="value">
          <div class="v-item one">
            <span
              class="link"
              @click="handleCopy(getWssUrl() || WEBSOCKET_URL)"
            >
              wss：{{ getWssUrl() || WEBSOCKET_URL }}
            </span>
          </div>
          <div class="v-item two">
            <span>axios：</span>
            <span
              class="link"
              @click="
                handleOpenExternal({
                  windowId: WINDOW_ID_ENUM.remote,
                  url: getAxiosBaseUrl() || AXIOS_BASEURL,
                })
              "
            >
              <span>{{ getAxiosBaseUrl() || AXIOS_BASEURL }}</span>
              <span>
                <VPIconExternalLink class="icon"></VPIconExternalLink>
              </span>
            </span>
          </div>
          <div class="v-item two">
            <span
              class="link"
              @click="handleCopy(getCoturnUrl() || COTURN_URL)"
            >
              coturn：{{ getCoturnUrl() || COTURN_URL }}
            </span>
          </div>
          <div
            class="v-item edit"
            @click="showUrlModalCpt = true"
          >
            修改
          </div>
        </div>
      </div>
      <div class="hr"></div>
      <div class="item">
        <div class="label">下载客户端</div>
        <div class="value">
          <div class="v-item one">
            <div class="client-list">
              <div
                v-for="(item, index) in clientList"
                :key="index"
                class="client-btn"
                @click="
                  jumpToDownload({
                    windowId: WINDOW_ID_ENUM.remote,
                    url: item.url,
                  })
                "
              >
                <div class="name">{{ item.label }}</div>
                <div class="ext">{{ item.ext }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="hr"></div>
      <div class="item">
        <div class="label">关于{{ PRODUCT_NAME }}</div>
        <div class="value">
          <div class="v-item one">
            <span>
              当前版本：v{{ appStore.version }}（{{ appStore.lastBuildDate }}）
            </span>
            <span
              v-if="nativeUpdaterAvailable"
              class="btn"
              @click="handleDeskVersionCheck"
            >
              检查更新
            </span>
          </div>
        </div>
      </div>
    </div>
    <UrlModalCpt
      v-if="showUrlModalCpt"
      @close="showUrlModalCpt = false"
    ></UrlModalCpt>
  </div>
</template>

<script lang="ts" setup>
import { copyToClipBoard } from 'billd-utils';
import { ref, watch } from 'vue';

import { fetchDeskVersionCheck } from '@/api/deskVersion';
import {
  AXIOS_BASEURL,
  COTURN_URL,
  PRODUCT_NAME,
  WEBSOCKET_URL,
  WINDOW_ID_ENUM,
} from '@/constant';
import { IPC_EVENT } from '@/event';
import { useIpcRendererSend } from '@/hooks/use-ipcRendererSend';
import { useAppStore } from '@/store/app';
import { usePiniaCacheStore } from '@/store/cache';
import { ipcRenderer, ipcRendererInvoke } from '@/utils';
import {
  getAxiosBaseUrl,
  getCoturnUrl,
  getWssUrl,
} from '@/utils/localStorage/app';

import UrlModalCpt from './urlModal.vue';

const appStore = useAppStore();
const cacheStore = usePiniaCacheStore();
const showUrlModalCpt = ref(false);
const { handleOpenExternal, handlesetAlwaysOnTop } = useIpcRendererSend();
const nativeUpdaterAvailable = Boolean(
  ipcRenderer || (window as any).DeskControlApp?.checkForUpdates
);

const clientList = ref<
  {
    label: string;
    ext: string;
    url: string;
  }[]
>([
  {
    label: 'Windows 便携版',
    ext: 'EXE',
    url: 'https://github.com/2436136932/deskcontrol/releases/latest',
  },
  {
    label: 'Android 手机版',
    ext: 'APK',
    url: 'https://github.com/2436136932/deskcontrol/releases/latest',
  },
  {
    label: '全部版本',
    ext: 'GitHub',
    url: 'https://github.com/2436136932/deskcontrol/releases',
  },
]);

function handleCopy(str) {
  copyToClipBoard(str);
  window.$message.success('复制成功！');
}

watch(
  () => cacheStore.isAlwaysOnTop,
  () => {
    handlesetAlwaysOnTop({
      windowId: WINDOW_ID_ENUM.remote,
      flag: cacheStore.isAlwaysOnTop,
    });
  },
  { immediate: true }
);

function jumpToDownload({ windowId, url }) {
  if (!url || url === '') {
    window.$message.info('敬请期待！');
    return;
  }
  handleOpenExternal({
    windowId,
    url,
  });
}

async function handleDeskVersionCheck() {
  const nativeBridge = (window as any).DeskControlApp;
  if (nativeBridge?.checkForUpdates) {
    nativeBridge.checkForUpdates();
    return;
  }
  if (ipcRenderer) {
    await ipcRendererInvoke({
      windowId: WINDOW_ID_ENUM.remote,
      channel: IPC_EVENT.checkAppUpdate,
      requestId: '',
      data: { userInitiated: true },
    });
    return;
  }
  const res = await fetchDeskVersionCheck(appStore.version);
  if (res.code === 200 && res.data) {
    appStore.updateModalInfo = res.data;
    if (appStore.updateModalInfo?.checkUpdate === 2) {
      window.$message.success('当前不需要更新');
    } else if (appStore.updateModalInfo?.isUpdate === 2) {
      window.$message.success('当前是最新版本');
    }
  }
}
</script>

<style lang="scss" scoped>
.setting-wrap {
  box-sizing: border-box;
  height: 100vh;
  .nav {
    height: $top-system-bar-height;
  }
  .container {
    overflow: scroll;
    padding: 0 40px;
    height: calc(100vh - $top-system-bar-height);

    @extend %customScrollbarHide;
    &:hover {
      @extend %customScrollbar;
    }
    .item {
      display: flex;
      margin-bottom: 20px;
      .icon {
        margin-left: 5px;
        width: 12px;
        height: 12px;
        vertical-align: middle;
      }
      .label {
        margin-right: 20px;
        width: 100px;
        text-align: right;
        font-weight: 500;
        font-size: 15px;
      }
      .value {
        flex: 1;
        color: #666;
        font-size: 14px;
        .v-item {
          margin-bottom: 5px;

          .link {
            cursor: pointer;
          }
          &.edit {
            font-size: 13px;
            cursor: pointer;
          }
          &.one {
            .btn {
              padding: 2px 10px;
              border: 1px solid #bec3ca;
              border-radius: 20px;
              font-size: 12px;
              cursor: pointer;

              user-select: none;
            }
            .client-list {
              display: flex;
              flex-wrap: wrap;
              .client-btn {
                display: flex;
                margin-right: 10px;
                margin-bottom: 10px;
                height: 30px;
                border-radius: 5px;
                background: #448ccb;
                color: white;
                font-size: 14px;
                line-height: 30px;
                cursor: pointer;

                user-select: none;
                .name {
                  width: 120px;
                  text-align: center;
                }
                .ext {
                  width: 40px;
                  background-color: #0000005c;
                  text-align: center;
                }
              }
            }
          }
          &.two {
            .btn {
              margin-right: 10px;
              padding: 2px 10px;
              border: 1px solid #bec3ca;
              border-radius: 20px;
              font-size: 12px;
              cursor: pointer;

              user-select: none;
            }
          }
        }
      }
    }
    .hr {
      margin: 20px 0;
      width: 100%;
      height: 1px;
      background-color: #ebedf1;
    }
  }
}

@media (max-width: 768px) {
  .setting-wrap {
    height: 100%;
    background: #f4f5f8;
    .nav {
      display: none;
    }
    .container {
      box-sizing: border-box;
      padding: 16px 14px 24px;
      height: 100%;
      overflow-x: hidden;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      .hr {
        display: none;
      }
      .item {
        display: block;
        margin-bottom: 12px;
        padding: 16px;
        border: 1px solid rgba(17, 24, 39, 0.04);
        border-radius: 18px;
        background: #fff;
        box-shadow: 0 5px 18px rgba(17, 24, 39, 0.04);
        .label {
          margin: 0 0 12px;
          width: auto;
          color: #1f2937;
          text-align: left;
          font-weight: 700;
          font-size: 16px;
          line-height: 1.3;
        }
        .value {
          color: #626a79;
          font-size: 14px;
          .v-item {
            margin-bottom: 10px;
            line-height: 1.65;
            &:last-child {
              margin-bottom: 0;
            }
            &.one,
            &.two {
              overflow-wrap: anywhere;
              word-break: break-word;
            }
            &.one {
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              gap: 10px;
              .btn {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                box-sizing: border-box;
                margin-left: auto;
                padding: 7px 14px;
                min-height: 38px;
                border: 1px solid #f0cf72;
                border-radius: 20px;
                background: #fff9e8;
                color: #7a5900;
                font-size: 13px;
                font-weight: 600;
              }
              .client-list {
                display: flex;
                flex-direction: column;
                gap: 9px;
                width: 100%;
                .client-btn {
                  box-sizing: border-box;
                  justify-content: space-between;
                  margin: 0;
                  width: 100%;
                  height: 44px;
                  border: 1px solid #eceef3;
                  border-radius: 11px;
                  background: #f8f9fc;
                  color: #303744;
                  font-size: 14px;
                  font-weight: 500;
                  line-height: 42px;
                  .name {
                    width: auto;
                    padding: 0 13px;
                    text-align: left;
                  }
                  .ext {
                    box-sizing: border-box;
                    padding: 0 12px;
                    width: auto;
                    min-width: 52px;
                    border-radius: 0 10px 10px 0;
                    background: #fff2c4;
                    color: #8b6600;
                    font-size: 12px;
                    font-weight: 700;
                  }
                }
              }
            }
            &.edit {
              display: flex;
              align-items: center;
              justify-content: center;
              box-sizing: border-box;
              margin-top: 4px;
              min-height: 40px;
              border-radius: 11px;
              background: #f7f8fb;
              color: #4d5666;
              font-size: 13px;
              font-weight: 600;
            }
          }
        }
      }
    }
  }
}
</style>
