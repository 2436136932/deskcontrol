import { ParameterizedContext } from 'koa';
import crypto from 'crypto';
import { QueryTypes } from 'sequelize';

import successHandler from '@/app/handler/success-handle';
import { REDIS_PREFIX } from '@/constant';
import { redisClient } from '@/config/redis';
import { wsSocket } from '@/config/websocket';
import sequelize from '@/config/mysql';
import { CustomError } from '@/model/customError.model';
import deskUserModel from '@/model/deskUser.model';
import { JWT_SECRET } from '@/secret/secret';

class AdminController {
  private onlinePrefix = REDIS_PREFIX.deskUserUuid;
  private socketPrefix = REDIS_PREFIX.deskUserSocketId;

  private hashPassword(password: string, salt: string) {
    return crypto.scryptSync(password, salt, 32).toString('hex');
  }

  private signToken() {
    const payload = Buffer.from(
      JSON.stringify({ role: 'deskcontrol-admin', exp: Date.now() + 86400000 })
    ).toString('base64url');
    const signature = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(payload)
      .digest('base64url');
    return `${payload}.${signature}`;
  }

  private requireAdmin(ctx: ParameterizedContext) {
    const token = String(ctx.request.headers.authorization || '').replace(
      /^Bearer\s+/i,
      ''
    );
    try {
      const [payload, signature] = token.split('.');
      if (!payload || !signature) throw new Error('令牌格式无效');
      const expected = crypto
        .createHmac('sha256', JWT_SECRET)
        .update(payload)
        .digest('base64url');
      if (
        signature.length !== expected.length ||
        !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
      ) {
        throw new Error('签名无效');
      }
      const body = JSON.parse(Buffer.from(payload, 'base64url').toString());
      if (body.role !== 'deskcontrol-admin' || body.exp < Date.now()) {
        throw new Error('会话过期');
      }
    } catch (error) {
      throw new CustomError('管理员登录已过期，请重新登录', 401, 401);
    }
  }

  private getAdmin(username: string) {
    return sequelize.query(
      'SELECT id, username, password_hash FROM desk_admin WHERE username = :username LIMIT 1',
      { replacements: { username }, type: QueryTypes.SELECT }
    ) as Promise<any[]>;
  }

  login = async (ctx: ParameterizedContext, next) => {
    const username = String(ctx.request.body?.username || '').trim();
    const password = String(ctx.request.body?.password || '');
    const rows = await this.getAdmin(username);
    const admin = rows[0];
    let valid = false;
    if (admin) {
      const [salt, stored] = String(admin.password_hash).split(':');
      const candidate = this.hashPassword(password, salt);
      valid =
        candidate.length === stored.length &&
        crypto.timingSafeEqual(
          Buffer.from(candidate, 'hex'),
          Buffer.from(stored, 'hex')
        );
    }
    if (!valid) throw new CustomError('管理员账号或密码错误', 401, 401);
    successHandler({
      ctx,
      data: { token: this.signToken(), username: admin.username },
    });
    await next();
  };

  session = async (ctx: ParameterizedContext, next) => {
    this.requireAdmin(ctx);
    const rows: any[] = await sequelize.query(
      'SELECT username FROM desk_admin ORDER BY id LIMIT 1',
      { type: QueryTypes.SELECT }
    );
    successHandler({ ctx, data: { username: rows[0]?.username || '' } });
    await next();
  };

  changeCredentials = async (ctx: ParameterizedContext, next) => {
    this.requireAdmin(ctx);
    const currentPassword = String(ctx.request.body?.currentPassword || '');
    const username = String(ctx.request.body?.username || '').trim();
    const newPassword = String(ctx.request.body?.newPassword || '');
    if (!/^[A-Za-z0-9_.-]{3,32}$/.test(username)) {
      throw new CustomError('账号需为3到32位字母、数字、点、横线或下划线', 400, 400);
    }
    if (newPassword && (newPassword.length < 8 || newPassword.length > 64)) {
      throw new CustomError('新密码长度需为8到64位', 400, 400);
    }
    const rows: any[] = await sequelize.query(
      'SELECT id, username, password_hash FROM desk_admin ORDER BY id LIMIT 1',
      { type: QueryTypes.SELECT }
    );
    const admin = rows[0];
    if (!admin) throw new CustomError('管理员账号不存在', 404, 404);
    const [salt, stored] = String(admin.password_hash).split(':');
    const candidate = this.hashPassword(currentPassword, salt);
    if (
      candidate.length !== stored.length ||
      !crypto.timingSafeEqual(
        Buffer.from(candidate, 'hex'),
        Buffer.from(stored, 'hex')
      )
    ) {
      throw new CustomError('当前密码错误', 400, 400);
    }
    let passwordHash = admin.password_hash;
    if (newPassword) {
      const nextSalt = crypto.randomBytes(16).toString('hex');
      passwordHash = `${nextSalt}:${this.hashPassword(newPassword, nextSalt)}`;
    }
    await sequelize.query(
      'UPDATE desk_admin SET username = :username, password_hash = :passwordHash, updated_at = NOW() WHERE id = :id',
      {
        replacements: { username, passwordHash, id: admin.id },
        type: QueryTypes.UPDATE,
      }
    );
    successHandler({ ctx, data: { username, passwordChanged: Boolean(newPassword) } });
    await next();
  };

  private getSocketId = async (uuid: string) => {
    const raw = await redisClient.get(`${this.onlinePrefix}${uuid}`);
    if (!raw) return '';
    try {
      return JSON.parse(raw).value?.socket_id || '';
    } catch (error) {
      return '';
    }
  };

  private disconnect = async (uuid: string) => {
    const socketId = await this.getSocketId(uuid);
    const io = wsSocket.io;
    if (io && socketId) {
      const socket = io.sockets.sockets.get(socketId);
      if (socket) socket.disconnect(true);
    }
    await redisClient.del(`${this.onlinePrefix}${uuid}`);
    if (socketId) {
      await redisClient.del(`${this.socketPrefix}${socketId}`);
    }
  };

  list = async (ctx: ParameterizedContext, next) => {
    this.requireAdmin(ctx);
    const rows: any[] = await deskUserModel.findAll({
      order: [['id', 'DESC']],
    });
    const keys = await redisClient.keys(`${this.onlinePrefix}*`);
    const onlineMap: Record<string, any> = {};
    await Promise.all(
      keys.map(async (key: string) => {
        try {
          const raw = await redisClient.get(key);
          if (!raw) return;
          const parsed = JSON.parse(raw);
          const uuid = key.slice(this.onlinePrefix.length);
          onlineMap[uuid] = {
            socketId: parsed.value?.socket_id || '',
            clientIp: parsed.client_ip || '',
            heartbeatTtl: await redisClient.ttl(key),
          };
        } catch (error) {
          console.log('解析在线设备心跳失败', error);
        }
      })
    );
    let onlineCount = 0;
    const devices = rows.map((row: any) => {
      const raw = row.toJSON();
      const { password, ...safe } = raw;
      const presence = onlineMap[raw.uuid];
      if (presence) onlineCount += 1;
      return {
        ...safe,
        remark: raw.remark || '',
        enabled: raw.status === 1,
        online: Boolean(presence),
        socketId: presence?.socketId || '',
        clientIp: presence?.clientIp || '',
        heartbeatTtl: presence?.heartbeatTtl || 0,
      };
    });
    successHandler({
      ctx,
      data: {
        devices,
        stats: {
          total: devices.length,
          online: onlineCount,
          offline: devices.length - onlineCount,
        },
        serverTime: Date.now(),
      },
    });
    await next();
  };

  updateRemark = async (ctx: ParameterizedContext, next) => {
    this.requireAdmin(ctx);
    const uuid = String(ctx.params.uuid || '').trim();
    const remark = String(ctx.request.body?.remark || '').trim();
    if (!uuid || remark.length > 32) {
      throw new CustomError('备注需为0到32个字符', 400, 400);
    }
    const device: any = await deskUserModel.findOne({ where: { uuid } });
    if (!device) throw new CustomError('设备不存在', 404, 404);
    await device.update({ remark });
    successHandler({ ctx, data: { uuid, remark } });
    await next();
  };

  updateStatus = async (ctx: ParameterizedContext, next) => {
    this.requireAdmin(ctx);
    const uuid = String(ctx.params.uuid || '').trim();
    const enabled = ctx.request.body?.enabled === true;
    const device: any = await deskUserModel.findOne({ where: { uuid } });
    if (!device) throw new CustomError('设备不存在', 404, 404);
    await device.update({ status: enabled ? 1 : 0 });
    if (!enabled) await this.disconnect(uuid);
    successHandler({ ctx, data: { uuid, enabled } });
    await next();
  };

  kick = async (ctx: ParameterizedContext, next) => {
    this.requireAdmin(ctx);
    const uuid = String(ctx.params.uuid || '').trim();
    const device = await deskUserModel.findOne({ where: { uuid } });
    if (!device) throw new CustomError('设备不存在', 404, 404);
    await this.disconnect(uuid);
    successHandler({ ctx, data: { uuid } });
    await next();
  };
}

export default new AdminController();
