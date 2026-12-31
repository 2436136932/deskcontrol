import { Server, Socket } from 'socket.io';

import {
  handleWsBilldDeskJoin,
  handleWsBilldDeskStartRemote,
  handleWsBilldDeskUpdateUser,
  handleWsDisconnecting,
} from '@/config/websocket/handleMsg';
import { PROJECT_ENV, PROJECT_ENV_ENUM } from '@/constant';
import { chalkINFO, chalkSUCCESS, chalkWARN } from '@/utils/chalkTip';

export const wsSocket: { io?: Server } = { io: undefined };

export function socketEmit({ socket, msgType, roomId, data }: { socket: Socket; msgType: string; roomId?: string | number; data?: any }) {
  if (roomId) socket.to(`${roomId}`).emit(msgType, data);
  else socket.emit(msgType, data);
}

export const connectWebSocket = (server) => {
  if (PROJECT_ENV === PROJECT_ENV_ENUM.beta) {
    console.log(chalkWARN('当前是beta环境，不初始化websocket'));
    return;
  }
  const io = new Server(server, { maxHttpBufferSize: 1024 * 1024 });
  wsSocket.io = io;
  console.log(chalkSUCCESS('初始化websocket成功！'));

  io.of('/').on('connection', (socket: Socket) => {
    console.log(chalkINFO(`socket connected:${socket.id}`));
    const relay = (event: string) => {
      socket.on(event, (payload: any) => {
        const data = payload?.data || {};
        const roomId = data.roomId || data.live_room_id;
        if (!roomId) return;
        // 只有通过 billdDeskJoin 校验并进入该房间的连接才允许向房间内其他成员转发信令。
        if (!socket.rooms.has(`${roomId}`)) return;
        socket.to(`${roomId}`).emit(event, data);
      });
    };
    ['nativeWebRtcOffer', 'nativeWebRtcAnswer', 'nativeWebRtcCandidate', 'billdDeskOffer', 'billdDeskAnswer', 'billdDeskCandidate', 'billdDeskBehavior'].forEach(relay);

    socket.on('billdDeskJoin', async (payload: any) => {
      try {
        await handleWsBilldDeskJoin({ socket, roomId: payload?.data?.live_room_id, data: payload });
      } catch (error) {
        console.log(error);
      }
    });
    socket.on('billdDeskUpdateUser', async (payload: any) => {
      await handleWsBilldDeskUpdateUser({ socket, data: payload });
    });
    socket.on('billdDeskStartRemote', async (payload: any) => {
      try {
        await handleWsBilldDeskStartRemote({ io, socket, data: payload });
      } catch (error) {
        console.log(error);
      }
    });
    socket.on('disconnecting', async () => {
      await handleWsDisconnecting({ socket });
    });
  });
};
