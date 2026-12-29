<template>
  <div class="setting-wrap">
    <div class="nav"></div>
    <div class="container">
      <div class="label">最近连接</div>
      <div v-if="!cacheStore.linkDeviceList.length">暂无记录</div>
      <div
        v-else
        class="link-device-list"
      >
        <div
          v-for="(item, index) in cacheStore.linkDeviceList"
          :key="index"
          class="link-device-item"
        >
          <div class="left">{{ item.remoteDeskUserUuid }}</div>
          <div class="right">
            <div
              class="del"
              @click="handleDelLinkDeviceList(item)"
            ></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { usePiniaCacheStore } from '@/store/cache';

const cacheStore = usePiniaCacheStore();

function handleDelLinkDeviceList(item) {
  cacheStore.linkDeviceList = cacheStore.linkDeviceList.filter(
    (v) => v.remoteDeskUserUuid !== item.remoteDeskUserUuid
  );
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

    .label {
      margin-bottom: 10px;
      font-weight: 500;
      font-size: 16px;
    }

    .link-device-list {
      position: relative;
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
      padding: 18px 14px 24px;
      height: 100%;
      overflow-x: hidden;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      .label {
        margin: 0 3px 12px;
        color: #1f2937;
        font-weight: 700;
        font-size: 18px;
        line-height: 1.4;
      }
      > div:not(.label):not(.link-device-list) {
        padding: 30px 16px;
        border-radius: 16px;
        background: #fff;
        color: #9197a3;
        text-align: center;
        font-size: 14px;
      }
      .link-device-list {
        max-height: none;
        overflow: visible;
        border: 0;
        border-radius: 0;
        background: transparent;
        .link-device-item {
          margin-bottom: 10px;
          padding: 0 10px 0 17px;
          height: 58px;
          border: 1px solid rgba(17, 24, 39, 0.04);
          border-radius: 15px;
          background: #fff;
          box-shadow: 0 4px 15px rgba(17, 24, 39, 0.035);
          &:active {
            background: #fafafa;
          }
          .left {
            color: #303744;
            font-size: 17px;
            font-weight: 600;
            letter-spacing: 0.5px;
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
      }
    }
  }
}
</style>
