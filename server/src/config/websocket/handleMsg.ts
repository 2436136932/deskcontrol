import { Server, Socket } from 'socket.io';

import { REDIS_PREFIX } from '@/constant';
import redisController from '@/controller/redis.controller';
import accountService from '@/service/account.service';
import { WsBilldDeskStartRemote } from '@/types/websocket';
import { chalkWARN } from '@/utils/chalkTip';
import { filterObj } from '@/utils';

export function getSocketRealIp(socket: Socket) {
  return String(socket?.handshake?.headers?.['x-real-ip'] || '');
}

async function loginDeskUser(uuid: string, password: string, ip = '') {
  return accountService.verifyTempCredential(String(uuid || ''), String(password || ''), ip);
}

export async function handleWsBilldDeskJoin(args: { socket: Socket; roomId: string; data: any }) {
  const { socket, data } = args;
  const roomId = String(args.roomId || '');
  if (!roomId || !data?.data?.deskUserUuid || !data?.data?.deskUserPassword) return;
  if (await accountService.isDeviceBlocked(data.data.deskUserUuid)) return;
  const joinedIdentity = await loginDeskUser(data.data.deskUserUuid, data.data.deskUserPassword, getSocketRealIp(socket));
  if (!joinedIdentity) return;
  socket.data.deskUserUuid = String(data.data.deskUserUuid);
  socket.data.deskUserVerifiedAt = Date.now();
  socket.data.deskUserDbCheckedAt = Date.now();
  socket.join(roomId);
  console.log(chalkWARN(`${socket.id}进入房间号:${roomId}`));
  const isHostWindow =
    data.data.isHostWindow !== false && `${data.data.deskUserUuid}` === roomId;
  if (!isHostWindow) {
    socket.emit('billdDeskJoined', { data: { live_room_id: roomId } });
    return;
  }
  const value = {
    socket_id: socket.id,
    deskUserUuid: data.data.deskUserUuid,
  };
  await redisController.setExVal({ prefix: REDIS_PREFIX.deskUserUuid, exp: 10, value, key: data.data.deskUserUuid, client_ip: getSocketRealIp(socket) });
  await redisController.setExVal({ prefix: REDIS_PREFIX.deskUserSocketId, exp: 10, value: { socket_id: socket.id, deskUserUuid: data.data.deskUserUuid }, key: socket.id, client_ip: getSocketRealIp(socket) });
  socket.emit('billdDeskJoined', { data: { live_room_id: roomId } });
}

export async function handleWsBilldDeskUpdateUser(args: { socket: Socket; data: WsBilldDeskStartRemote }) {
  try {
    const { socket, data } = args;
    if (
      data.data?.isHostWindow === false ||
      (data.data?.isHostWindow === undefined && data.data?.roomId && `${data.data.roomId}` !== `${data.data.deskUserUuid}`)
    ) return;
    const uuid = data.data?.deskUserUuid;
    if (!uuid) return;
    // 只认通过 billdDeskJoin 校验过的连接，避免未认证 socket 伪造任意设备的在线状态。
    if (socket.data?.deskUserUuid !== uuid) return;
    const now = Date.now();
    // 心跳每 2 秒一次，数据库回查节流到每 60 秒一次。
    if (now - Number(socket.data.deskUserDbCheckedAt || 0) >= 60000) {
      socket.data.deskUserDbCheckedAt = now;
      if (await accountService.isDeviceBlocked(uuid)) {
        await redisController.del({ prefix: REDIS_PREFIX.deskUserUuid, key: uuid });
        return;
      }
      const state = await accountService.getDeviceAuthState(uuid);
      if (!state || Number(state.status) !== 1) {
        await redisController.del({ prefix: REDIS_PREFIX.deskUserUuid, key: uuid });
        return;
      }
    }
    await redisController.setExVal({ prefix: REDIS_PREFIX.deskUserUuid, exp: 10, value: { socket_id: socket.id, deskUserUuid: uuid }, key: uuid, client_ip: getSocketRealIp(socket) });
    await redisController.setExVal({ prefix: REDIS_PREFIX.deskUserSocketId, exp: 10, value: { socket_id: socket.id, deskUserUuid: uuid }, key: socket.id, client_ip: getSocketRealIp(socket) });
  } catch (error) {
    console.log(error);
  }
}

export async function handleWsBilldDeskStartRemote(args: { io: Server; socket: Socket; data: WsBilldDeskStartRemote }) {
  const { io, socket, data } = args;
  const reject = (code: number, msg: string) => {
    socket.emit('billdDeskStartRemoteResult', { code, msg, data: filterObj(data.data, ['deskUserPassword', 'remoteDeskUserPassword']) });
  };
  if (!data.data.roomId) return;
  if (!data.data.deskUserUuid || !data.data.deskUserPassword || !data.data.remoteDeskUserUuid || !data.data.remoteDeskUserPassword) {
    reject(1, '设备身份或密码为空');
    return;
  }
  if (!(await loginDeskUser(data.data.deskUserUuid, data.data.deskUserPassword, getSocketRealIp(socket)))) {
    reject(2, '主控密码错误');
    return;
  }
  if (!(await loginDeskUser(data.data.remoteDeskUserUuid, data.data.remoteDeskUserPassword, getSocketRealIp(socket)))) {
    reject(3, '被控密码错误');
    return;
  }
  const val = await redisController.getVal({ prefix: REDIS_PREFIX.deskUserUuid, key: `${data.data.remoteDeskUserUuid}` });
  let receiver = '';
  try {
    receiver = val ? JSON.parse(val).value.socket_id : '';
  } catch (error) {
    console.log(error);
  }
  if (!receiver) {
    reject(4, 'remoteDeskUserUuid不在线');
    return;
  }
  await accountService.afterTempConnectionSuccess(data.data.remoteDeskUserUuid);
  const result = {
    code: 0,
    msg: 'ok',
    data: { ...filterObj(data.data, ['deskUserPassword', 'remoteDeskUserPassword']), receiver },
  };
  if (receiver && receiver !== socket.id) io.to(receiver).emit('billdDeskStartRemoteResult', result);
  socket.emit('billdDeskStartRemoteResult', result);
}

export async function handleWsDisconnecting(args: { socket: Socket }) {
  const { socket } = args;
  try {
    const key = `${REDIS_PREFIX.deskUserSocketId}${socket.id}`;
    void key;
    const val = await redisController.getVal({ prefix: REDIS_PREFIX.deskUserSocketId, key: socket.id });
    if (val) {
      const parsed = JSON.parse(val);
      if (parsed?.value?.deskUserUuid) {
        await redisController.del({ prefix: REDIS_PREFIX.deskUserUuid, key: parsed.value.deskUserUuid });
      }
      await redisController.del({ prefix: REDIS_PREFIX.deskUserSocketId, key: socket.id });
    }
  } catch (error) {
    console.log(error);
  }
}
