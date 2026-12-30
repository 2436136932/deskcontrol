import { Server, Socket } from 'socket.io';

import { REDIS_PREFIX } from '@/constant';
import redisController from '@/controller/redis.controller';
import deskUserModel from '@/model/deskUser.model';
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
    deskUserPassword: data.data.deskUserPassword,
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
    if (await accountService.isDeviceBlocked(uuid)) return;
    const deskUser: any = await deskUserModel.findOne({ where: { uuid } });
    if (!deskUser || deskUser.status !== 1 || deskUser.password !== data.data.deskUserPassword) {
      await redisController.del({ prefix: REDIS_PREFIX.deskUserUuid, key: uuid });
      return;
    }
    await redisController.setExVal({ prefix: REDIS_PREFIX.deskUserUuid, exp: 10, value: { socket_id: socket.id, deskUserUuid: uuid, deskUserPassword: data.data.deskUserPassword }, key: uuid, client_ip: getSocketRealIp(socket) });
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
