import { defineStore } from 'pinia';

import { LS_KEY_PREFIX } from '@/constant';

export type ServerDeviceIdentity = {
  uuid: string;
  password: string;
  hostToken: string;
  ownerBound: boolean;
};

export type PiniaCacheRootState = {
  muted: boolean;
  volume: number;
  linkDeviceList: {
    remoteDeskUserUuid: string;
    remoteDeskUserPassword: string;
  }[];
  isAlwaysOnTop: boolean;
  closeAction: 'minimize' | 'quit';
  autoStart: boolean;
  androidHostEnabled: boolean;
  hidePwd: boolean;
  deskUserUuid: string;
  deskUserPassword: string;
  deviceHostToken: string;
  ownerBound: boolean;
  activeIdentityKey: string;
  serverIdentities: Record<string, ServerDeviceIdentity>;
  iceServers: any[];
  remoteDeskUserUuid: string;
  remoteDeskUserPassword: string;
  remoteTargetPlatform: string;
};

export const usePiniaCacheStore = defineStore(`${LS_KEY_PREFIX}pinia-cache`, {
  persist: {
    key: `${LS_KEY_PREFIX}pinia-cache`,
  },
  state: (): PiniaCacheRootState => {
    return {
      muted: true,
      volume: 70,
      linkDeviceList: [],
      isAlwaysOnTop: false,
      closeAction: 'minimize',
      autoStart: false,
      androidHostEnabled: false,
      hidePwd: false,
      deskUserUuid: '',
      deskUserPassword: '',
      deviceHostToken: '',
      ownerBound: false,
      activeIdentityKey: '',
      serverIdentities: {},
      iceServers: [],
      remoteDeskUserUuid: '',
      remoteDeskUserPassword: '',
      remoteTargetPlatform: '',
    };
  },
  actions: {},
});
