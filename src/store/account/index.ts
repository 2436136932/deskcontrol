import { defineStore } from 'pinia';

import { apiBaseFromOrigin, normalizeServerUrl } from '@/api/account';
import type { ServerInfo } from '@/api/account';
import { LS_KEY } from '@/constant';
import { usePiniaCacheStore } from '@/store/cache';
import cache from '@/utils/cache';

export interface SavedServer extends ServerInfo {
  origin: string;
  token: string;
  username: string;
  userId: number;
  deviceLimit: number;
  mustChangePassword: boolean;
  lastConnectedAt: number;
}

type AccountState = {
  servers: SavedServer[];
  activeOrigin: string;
};

function blankServer(origin: string, info: ServerInfo): SavedServer {
  return {
    ...info,
    origin,
    token: '',
    username: '',
    userId: 0,
    deviceLimit: 0,
    mustChangePassword: false,
    lastConnectedAt: 0,
  };
}

export const useAccountStore = defineStore({
  id: 'dcAccount',
  state: (): AccountState => ({ servers: [], activeOrigin: '' }),
  getters: {
    active(state): SavedServer | undefined {
      return state.servers.find((v) => v.origin === state.activeOrigin);
    },
  },
  actions: {
    saveDiscovered(originInput: string, info: ServerInfo) {
      const origin = normalizeServerUrl(originInput);
      const existing = this.servers.find((v) => v.origin === origin);
      if (existing) {
        if (existing.serverId !== info.serverId) {
          // 同一个网址部署了全新实例：旧令牌全部作废。
          Object.assign(existing, blankServer(origin, info));
        } else {
          Object.assign(existing, {
            name: info.name,
            apiVersion: info.apiVersion,
            registrationEnabled: info.registrationEnabled,
            accountDevices: info.accountDevices,
            iceServers: info.iceServers || [],
          });
        }
      } else {
        this.servers.push(blankServer(origin, info));
      }
      this.activeOrigin = origin;
    },
    activate(origin: string) {
      const profile = this.servers.find((v) => v.origin === origin);
      if (!profile) return;
      const cacheStore = usePiniaCacheStore();
      this.activeOrigin = origin;
      cache.setStorage(LS_KEY.axiosBaseUrl, apiBaseFromOrigin(origin));
      cache.setStorage(LS_KEY.wssUrl, origin.replace(/^http/i, 'ws'));
      cache.setStorage('dcIceServers', profile.iceServers || []);
      // WebRTC 直接读取缓存 store，必须把当前服务器的 TURN 凭据同步进去。
      cacheStore.iceServers = profile.iceServers || [];
    },
    setSession(data: any) {
      const profile = this.active;
      if (!profile) return;
      profile.token = data.token;
      profile.username = data.user.username;
      profile.userId = data.user.id;
      profile.deviceLimit = data.user.deviceLimit;
      profile.mustChangePassword = data.user.mustChangePassword;
      profile.lastConnectedAt = Date.now();
    },
    clearSession() {
      const profile = this.active;
      if (!profile) return;
      profile.token = '';
      profile.username = '';
      profile.userId = 0;
      profile.deviceLimit = 0;
      profile.mustChangePassword = false;
    },
    remove(origin: string) {
      this.servers = this.servers.filter((v) => v.origin !== origin);
      if (this.activeOrigin === origin) this.activeOrigin = this.servers[0]?.origin || '';
    },
  },
  persist: {
    key: 'billd_desk___dc_account',
    paths: ['servers', 'activeOrigin'],
  },
});
