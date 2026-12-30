export enum WsMsgTypeEnum {
  billdDeskJoin = 'billdDeskJoin',
  billdDeskJoined = 'billdDeskJoined',
  billdDeskUpdateUser = 'billdDeskUpdateUser',
  billdDeskStartRemote = 'billdDeskStartRemote',
  billdDeskStartRemoteResult = 'billdDeskStartRemoteResult',
  billdDeskBehavior = 'billdDeskBehavior',
  billdDeskOffer = 'billdDeskOffer',
  billdDeskAnswer = 'billdDeskAnswer',
  billdDeskCandidate = 'billdDeskCandidate',
}

export interface WsBilldDeskStartRemote {
  data: {
    roomId: string;
    deskUserUuid: string;
    deskUserPassword: string;
    remoteDeskUserUuid: string;
    remoteDeskUserPassword: string;
    isHostWindow?: boolean;
    [key: string]: any;
  };
}

export interface WsBilldDeskBehaviorType {
  data: {
    roomId: string;
    [key: string]: any;
  };
}
