import { ParameterizedContext } from 'koa';
import { QueryTypes } from 'sequelize';

import successHandler from '@/app/handler/success-handle';
import sequelize from '@/config/mysql';
import { redisClient } from '@/config/redis';
import { CustomError } from '@/model/customError.model';
import accountService from '@/service/account.service';
import systemService from '@/service/system.service';

const svc = accountService;

function bearer(ctx: ParameterizedContext) {
  return String(ctx.request.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
}

function clientIp(ctx: ParameterizedContext) {
  return String(ctx.request.headers['x-real-ip'] || ctx.request.ip || '').slice(0, 64);
}

function parseLimit(raw: any) {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 100) {
    throw new CustomError('设备数量配额需为 1-100 的整数', 400, 400);
  }
  return n;
}

class AccountController {
  private async requireUser(ctx: ParameterizedContext, allowMustChange = false) {
    const token = bearer(ctx);
    const row: any = await svc.userSessionByToken(token);
    if (!row) throw new CustomError('登录已过期，请重新登录', 401, 401);
    if (Number(row.status) !== 1) throw new CustomError('账号已停用，请联系管理员', 403, 403);
    if (Number(row.must_change_password) === 1 && !allowMustChange) {
      throw new CustomError('首次登录请先修改密码', 403, 40301);
    }
    ctx.state.dcUser = row;
    ctx.state.dcToken = token;
    return row;
  }

  private async requireAdmin(ctx: ParameterizedContext, allowMustChange = false) {
    const token = bearer(ctx);
    const row: any = await svc.adminSessionByToken(token);
    if (!row) throw new CustomError('管理员登录已过期，请重新登录', 401, 401);
    if (Number(row.must_change_password) === 1 && !allowMustChange) {
      throw new CustomError('首次登录请先修改管理员初始密码', 403, 40302);
    }
    ctx.state.dcAdmin = row;
    ctx.state.dcAdminToken = token;
    return row;
  }

  private async loginPayload(user: any, token: string) {
    return { token, user: svc.publicUser(user) };
  }

  serverInfo = async (ctx: ParameterizedContext, next) => {
    const limit = Math.max(1, Number(process.env.DC_SERVER_INFO_RATE_LIMIT || 120));
    await svc.consumeRateLimit(`server_info:${clientIp(ctx)}`, limit, 60);
    successHandler({ ctx, data: await svc.getServerInfo() });
    await next();
  };

  register = async (ctx: ParameterizedContext, next) => {
    const info = await svc.getServerInfo();
    if (!info.registrationEnabled) throw new CustomError('当前服务器已关闭注册，请联系管理员开户', 403, 403);
    const username = svc.validateUsername(ctx.request.body?.username);
    const password = svc.validatePassword(ctx.request.body?.password);
    const exists: any[] = await sequelize.query('SELECT id FROM dc_user WHERE username = :username LIMIT 1', {
      replacements: { username }, type: QueryTypes.SELECT,
    });
    if (exists.length) throw new CustomError('用户名已被使用', 409, 409);
    await sequelize.query(
      'INSERT INTO dc_user (username, password_hash, status, device_limit, must_change_password) VALUES (:username, :hash, 1, 5, 0)',
      { replacements: { username, hash: svc.hashPassword(password) } }
    );
    const rows: any[] = await sequelize.query('SELECT * FROM dc_user WHERE username = :username LIMIT 1', {
      replacements: { username }, type: QueryTypes.SELECT,
    });
    const user = rows[0];
    const token = await svc.createUserSession(user.id, clientIp(ctx), String(ctx.headers['user-agent'] || ''));
    successHandler({ ctx, data: await this.loginPayload(user, token) });
    await next();
  };

  login = async (ctx: ParameterizedContext, next) => {
    const username = String(ctx.request.body?.username || '').trim().toLowerCase();
    const password = String(ctx.request.body?.password || '');
    const lockKey = `${username}:${clientIp(ctx)}`;
    await svc.assertLoginAllowed('user', lockKey);
    const rows: any[] = await sequelize.query('SELECT * FROM dc_user WHERE username = :username LIMIT 1', {
      replacements: { username }, type: QueryTypes.SELECT,
    });
    const user = rows[0];
    if (!user || !svc.verifyPassword(password, user.password_hash)) {
      const remaining = await svc.recordLoginFailure('user', lockKey);
      throw new CustomError(`用户名或密码错误，还可尝试 ${remaining} 次`, 401, 401);
    }
    if (Number(user.status) !== 1) throw new CustomError('账号已停用，请联系管理员', 403, 403);
    await svc.resetLoginFailures('user', lockKey);
    await sequelize.query('UPDATE dc_user SET last_login_at = NOW() WHERE id = :id', { replacements: { id: user.id } });
    const token = await svc.createUserSession(user.id, clientIp(ctx), String(ctx.headers['user-agent'] || ''));
    successHandler({ ctx, data: await this.loginPayload(user, token) });
    await next();
  };

  logout = async (ctx: ParameterizedContext, next) => {
    const token = bearer(ctx);
    if (token) {
      await sequelize.query('UPDATE dc_user_session SET revoked = 1 WHERE token_hash = :hash', {
        replacements: { hash: svc.sha256(token) },
      });
    }
    successHandler({ ctx, data: { ok: true } });
    await next();
  };

  me = async (ctx: ParameterizedContext, next) => {
    const user: any = await this.requireUser(ctx, true);
    successHandler({ ctx, data: svc.publicUser(user) });
    await next();
  };

  changePassword = async (ctx: ParameterizedContext, next) => {
    const user: any = await this.requireUser(ctx, true);
    const currentPassword = String(ctx.request.body?.currentPassword || '');
    const newPassword = svc.validatePassword(ctx.request.body?.newPassword, '新密码');
    if (!svc.verifyPassword(currentPassword, user.password_hash)) {
      throw new CustomError('当前密码错误', 400, 400);
    }
    if (currentPassword === newPassword) throw new CustomError('新密码需与当前密码不同', 400, 400);
    await sequelize.query(
      'UPDATE dc_user SET password_hash = :hash, must_change_password = 0 WHERE id = :id',
      { replacements: { hash: svc.hashPassword(newPassword), id: user.id } }
    );
    await svc.revokeUserSessions(Number(user.id));
    const token = await svc.createUserSession(Number(user.id), clientIp(ctx), String(ctx.headers['user-agent'] || ''));
    const updated: any[] = await sequelize.query('SELECT * FROM dc_user WHERE id = :id', {
      replacements: { id: user.id }, type: QueryTypes.SELECT,
    });
    successHandler({ ctx, data: await this.loginPayload(updated[0], token) });
    await next();
  };

  listDevices = async (ctx: ParameterizedContext, next) => {
    const user: any = await this.requireUser(ctx);
    successHandler({ ctx, data: { devices: await svc.listOwnedDevices(Number(user.id)), deviceLimit: Number(user.device_limit) } });
    await next();
  };

  bindDevice = async (ctx: ParameterizedContext, next) => {
    const user: any = await this.requireUser(ctx);
    successHandler({ ctx, data: await svc.bindDevice(Number(user.id), ctx.request.body || {}) });
    await next();
  };

  connectOwned = async (ctx: ParameterizedContext, next) => {
    const user: any = await this.requireUser(ctx);
    successHandler({ ctx, data: await svc.getOwnConnectCredential(Number(user.id), String(ctx.params.uuid || '')) });
    await next();
  };

  renameOwned = async (ctx: ParameterizedContext, next) => {
    const user: any = await this.requireUser(ctx);
    successHandler({ ctx, data: await svc.renameOwnedDevice(Number(user.id), String(ctx.params.uuid || ''), ctx.request.body?.name) });
    await next();
  };

  unlinkOwned = async (ctx: ParameterizedContext, next) => {
    const user: any = await this.requireUser(ctx);
    await svc.unlinkOwnedDevice(Number(user.id), String(ctx.params.uuid || ''));
    successHandler({ ctx, data: { ok: true } });
    await next();
  };

  pingOwned = async (ctx: ParameterizedContext, next) => {
    const user: any = await this.requireUser(ctx);
    await svc.pingOwnedDevice(Number(user.id), String(ctx.params.uuid || ''), ctx.request.body || {});
    successHandler({ ctx, data: { ok: true } });
    await next();
  };

  clearOwnedPresence = async (ctx: ParameterizedContext, next) => {
    const user: any = await this.requireUser(ctx);
    const uuid = String(ctx.params.uuid || '');
    const row = await svc.ownedDevice(Number(user.id), uuid);
    if (row) await svc.clearAccountPresence(uuid);
    successHandler({ ctx, data: { ok: true } });
    await next();
  };

  adminLogin = async (ctx: ParameterizedContext, next) => {
    const username = String(ctx.request.body?.username || '').trim().toLowerCase();
    const password = String(ctx.request.body?.password || '');
    const lockKey = `${username}:${clientIp(ctx)}`;
    await svc.assertLoginAllowed('admin', lockKey);
    const rows: any[] = await sequelize.query(
      'SELECT id, username, password_hash, must_change_password FROM desk_admin WHERE username = :username LIMIT 1',
      { replacements: { username }, type: QueryTypes.SELECT }
    );
    const admin = rows[0];
    if (!admin || !svc.verifyPassword(password, admin.password_hash)) {
      const remaining = await svc.recordLoginFailure('admin', lockKey);
      throw new CustomError(`管理员账号或密码错误，还可尝试 ${remaining} 次`, 401, 401);
    }
    await svc.resetLoginFailures('admin', lockKey);
    const token = await svc.createAdminSession(admin.id);
    successHandler({
      ctx,
      data: { token, username: admin.username, mustChangePassword: Boolean(admin.must_change_password) },
    });
    await next();
  };

  adminSession = async (ctx: ParameterizedContext, next) => {
    const admin: any = await this.requireAdmin(ctx, true);
    successHandler({
      ctx,
      data: { username: admin.username, mustChangePassword: Boolean(admin.must_change_password) },
    });
    await next();
  };

  adminLogout = async (ctx: ParameterizedContext, next) => {
    const token = bearer(ctx);
    if (token) {
      await sequelize.query('UPDATE dc_admin_session SET revoked = 1 WHERE token_hash = :hash', {
        replacements: { hash: svc.sha256(token) },
      });
    }
    successHandler({ ctx, data: { ok: true } });
    await next();
  };

  adminChangePassword = async (ctx: ParameterizedContext, next) => {
    const admin: any = await this.requireAdmin(ctx, true);
    const body = ctx.request.body || {};
    const rawUsername = body.newUsername;
    const rawPassword = body.newPassword;
    const usernameRequested =
      rawUsername !== undefined && rawUsername !== null && String(rawUsername).trim() !== '';
    const passwordRequested =
      rawPassword !== undefined && rawPassword !== null && String(rawPassword) !== '';
    if (!usernameRequested && !passwordRequested) {
      throw new CustomError('请至少修改管理员账号或密码', 400, 400);
    }
    const currentPassword = String(body.currentPassword || '');
    if (!svc.verifyPassword(currentPassword, admin.password_hash)) {
      throw new CustomError('当前密码错误', 400, 400);
    }
    const newUsername = usernameRequested
      ? svc.validateUsername(rawUsername)
      : String(admin.username);
    const usernameChanged = newUsername !== String(admin.username);
    let newPassword = '';
    if (passwordRequested) {
      newPassword = svc.validatePassword(rawPassword, '新密码');
      if (currentPassword === newPassword) {
        throw new CustomError('新密码需与当前密码不同', 400, 400);
      }
    }
    const passwordChanged = Boolean(newPassword);
    if (!usernameChanged && !passwordChanged) {
      throw new CustomError('新账号和密码均未发生变化', 400, 400);
    }
    if (usernameChanged) {
      const exists: any[] = await sequelize.query(
        'SELECT id FROM desk_admin WHERE username = :username AND id <> :id LIMIT 1',
        { replacements: { username: newUsername, id: admin.admin_id }, type: QueryTypes.SELECT }
      );
      if (exists.length) throw new CustomError('管理员用户名已被使用', 409, 409);
    }
    await sequelize.transaction(async (transaction) => {
      if (usernameChanged) {
        await sequelize.query(
          'UPDATE desk_admin SET username = :username WHERE id = :id',
          { replacements: { username: newUsername, id: admin.admin_id }, transaction }
        );
      }
      if (passwordChanged) {
        await sequelize.query(
          'UPDATE desk_admin SET password_hash = :hash, must_change_password = 0 WHERE id = :id',
          { replacements: { hash: svc.hashPassword(newPassword), id: admin.admin_id }, transaction }
        );
      }
      if (admin.session_id) {
        await sequelize.query(
          'UPDATE dc_admin_session SET revoked = 1 WHERE admin_id = :adminId AND id <> :sessionId',
          { replacements: { adminId: admin.admin_id, sessionId: admin.session_id }, transaction }
        );
      }
    });
    if (!admin.session_id) {
      await svc.revokeAdminSessions(Number(admin.admin_id));
    }
    successHandler({
      ctx,
      data: {
        username: newUsername,
        mustChangePassword: false,
        usernameChanged,
        passwordChanged,
      },
    });
    await next();
  };

  adminGetSettings = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    successHandler({ ctx, data: await svc.getAdminSettings() });
    await next();
  };

  adminSystemOverview = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    successHandler({ ctx, data: await systemService.getOverview() });
    await next();
  };

  adminSystemLogs = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    successHandler({ ctx, data: await systemService.readLogs(ctx.query?.source, ctx.query?.tail) });
    await next();
  };

  adminSystemCleanup = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    const body = ctx.request.body || {};
    successHandler({ ctx, data: await systemService.cleanup(body.action, body) });
    await next();
  };

  adminUpdateSettings = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    const body = ctx.request.body || {};
    if (typeof body.registrationEnabled === 'boolean') {
      await sequelize.query('UPDATE dc_server_meta SET registration_enabled = :v WHERE id = 1', {
        replacements: { v: body.registrationEnabled ? 1 : 0 },
      });
    }
    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name || name.length > 32) throw new CustomError('服务器名称需为 1-32 个字符', 400, 400);
      await sequelize.query('UPDATE dc_server_meta SET name = :name WHERE id = 1', { replacements: { name } });
    }
    await svc.updateSecurityPolicy(body);
    successHandler({ ctx, data: await svc.getAdminSettings() });
    await next();
  };

  adminUsers = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    const search = String(ctx.query.search || '').trim().toLowerCase().slice(0, 32);
    const rows: any[] = await sequelize.query(
      `SELECT u.*, (SELECT COUNT(*) FROM desk_user d WHERE d.owner_id = u.id AND d.deleted_at IS NULL) AS device_count
       FROM dc_user u WHERE (:search = '' OR u.username LIKE :likeValue) ORDER BY u.id DESC LIMIT 500`,
      { replacements: { search, likeValue: `%${search}%` }, type: QueryTypes.SELECT }
    );
    const users: any[] = [];
    let onlineDevices = 0;
    for (const row of rows) {
      const devices: any[] = await sequelize.query(
        'SELECT uuid FROM desk_user WHERE owner_id = :id AND deleted_at IS NULL',
        { replacements: { id: row.id }, type: QueryTypes.SELECT }
      );
      let onlineCount = 0;
      for (const d of devices) if (await svc.isAccountOnline(d.uuid)) onlineCount += 1;
      onlineDevices += onlineCount;
      users.push({ ...svc.publicUser(row), deviceCount: Number(row.device_count), onlineCount });
    }
    const totals: any[] = await sequelize.query(
      `SELECT (SELECT COUNT(*) FROM dc_user) AS total_users,
              (SELECT COUNT(*) FROM desk_user WHERE deleted_at IS NULL) AS total_devices`,
      { type: QueryTypes.SELECT }
    );
    successHandler({
      ctx,
      data: {
        users,
        stats: {
          totalUsers: Number(totals[0].total_users),
          totalDevices: Number(totals[0].total_devices),
          onlineDevices,
        },
      },
    });
    await next();
  };

  adminCreateUser = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    const username = svc.validateUsername(ctx.request.body?.username);
    const password = svc.validatePassword(ctx.request.body?.password, '初始密码');
    const limit = ctx.request.body?.deviceLimit === undefined ? 5 : parseLimit(ctx.request.body.deviceLimit);
    const exists: any[] = await sequelize.query('SELECT id FROM dc_user WHERE username = :username LIMIT 1', {
      replacements: { username }, type: QueryTypes.SELECT,
    });
    if (exists.length) throw new CustomError('用户名已被使用', 409, 409);
    await sequelize.query(
      'INSERT INTO dc_user (username, password_hash, status, device_limit, must_change_password) VALUES (:username, :hash, 1, :limit, 1)',
      { replacements: { username, hash: svc.hashPassword(password), limit } }
    );
    const rows: any[] = await sequelize.query('SELECT * FROM dc_user WHERE username = :username', {
      replacements: { username }, type: QueryTypes.SELECT,
    });
    successHandler({ ctx, data: svc.publicUser(rows[0]) });
    await next();
  };

  private async disconnectOwnedDevices(userId: number) {
    const devices: any[] = await sequelize.query(
      'SELECT uuid FROM desk_user WHERE owner_id = :userId AND deleted_at IS NULL',
      { replacements: { userId }, type: QueryTypes.SELECT }
    );
    for (const d of devices) {
      await svc.clearAccountPresence(d.uuid);
      await svc.disconnectDevice(d.uuid);
    }
  }

  adminUpdateUser = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    const id = Number(ctx.params.id);
    const rows: any[] = await sequelize.query('SELECT * FROM dc_user WHERE id = :id LIMIT 1', {
      replacements: { id }, type: QueryTypes.SELECT,
    });
    if (!rows.length) throw new CustomError('用户不存在', 404, 404);
    const body = ctx.request.body || {};
    if (body.deviceLimit !== undefined) {
      const limit = parseLimit(body.deviceLimit);
      await sequelize.query('UPDATE dc_user SET device_limit = :limit WHERE id = :id', { replacements: { limit, id } });
    }
    if (body.status !== undefined) {
      const status = Number(body.status);
      if (![0, 1].includes(status)) throw new CustomError('用户状态无效', 400, 400);
      await sequelize.query('UPDATE dc_user SET status = :status WHERE id = :id', { replacements: { status, id } });
      if (status === 0) {
        await svc.revokeUserSessions(id);
        await this.disconnectOwnedDevices(id);
      }
    }
    const updated: any[] = await sequelize.query('SELECT * FROM dc_user WHERE id = :id', {
      replacements: { id }, type: QueryTypes.SELECT,
    });
    successHandler({ ctx, data: svc.publicUser(updated[0]) });
    await next();
  };

  adminResetPassword = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    const id = Number(ctx.params.id);
    const password = svc.validatePassword(ctx.request.body?.newPassword, '新密码');
    const rows: any[] = await sequelize.query('SELECT id FROM dc_user WHERE id = :id', {
      replacements: { id }, type: QueryTypes.SELECT,
    });
    if (!rows.length) throw new CustomError('用户不存在', 404, 404);
    await sequelize.query(
      'UPDATE dc_user SET password_hash = :hash, must_change_password = 1 WHERE id = :id',
      { replacements: { hash: svc.hashPassword(password), id } }
    );
    await svc.revokeUserSessions(id);
    await this.disconnectOwnedDevices(id);
    successHandler({ ctx, data: { ok: true } });
    await next();
  };

  adminDeleteUser = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    const id = Number(ctx.params.id);
    const rows: any[] = await sequelize.query('SELECT id FROM dc_user WHERE id = :id LIMIT 1', {
      replacements: { id }, type: QueryTypes.SELECT,
    });
    if (!rows.length) throw new CustomError('用户不存在', 404, 404);
    await this.disconnectOwnedDevices(id);
    await sequelize.query('UPDATE desk_user SET owner_id = NULL WHERE owner_id = :id', { replacements: { id } });
    await svc.revokeUserSessions(id);
    await sequelize.query('DELETE FROM dc_user WHERE id = :id', { replacements: { id } });
    successHandler({ ctx, data: { ok: true } });
    await next();
  };

  adminDevices = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    const rows: any[] = await sequelize.query(
      `SELECT d.*, u.username AS owner_username FROM desk_user d LEFT JOIN dc_user u ON u.id = d.owner_id
       WHERE d.deleted_at IS NULL ORDER BY d.id DESC LIMIT 1000`,
      { type: QueryTypes.SELECT }
    );
    const devices: any[] = [];
    for (const row of rows) {
      const socketId = await svc.getLegacyReceiver(row.uuid);
      const accountOnline = row.owner_id ? await svc.isAccountOnline(row.uuid) : false;
      devices.push({
        ...svc.publicDevice(row, Boolean(socketId) || accountOnline),
        accountOnline,
        socketId,
        ownerUsername: row.owner_username || null,
        remark: row.remark || '',
      });
    }
    successHandler({ ctx, data: { devices, serverTime: Date.now() } });
    await next();
  };

  adminUpdateDevice = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    const uuid = String(ctx.params.uuid || '');
    const rows: any[] = await sequelize.query('SELECT * FROM desk_user WHERE uuid = :uuid AND deleted_at IS NULL LIMIT 1', {
      replacements: { uuid }, type: QueryTypes.SELECT,
    });
    if (!rows.length) throw new CustomError('设备不存在', 404, 404);
    const body = ctx.request.body || {};
    if (body.enabled !== undefined) {
      const enabled = body.enabled === true;
      await sequelize.query('UPDATE desk_user SET status = :status WHERE uuid = :uuid', {
        replacements: { status: enabled ? 1 : 0, uuid },
      });
      if (enabled) await redisClient.del(`${svc.KICK_PREFIX}${uuid}`);
      else await svc.disconnectDevice(uuid);
    }
    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name || name.length > 32) throw new CustomError('设备名称需为 1-32 个字符', 400, 400);
      await sequelize.query('UPDATE desk_user SET device_name = :name WHERE uuid = :uuid', { replacements: { name, uuid } });
    }
    if (body.remark !== undefined) {
      const remark = String(body.remark).trim().slice(0, 32);
      await sequelize.query('UPDATE desk_user SET remark = :remark WHERE uuid = :uuid', { replacements: { remark, uuid } });
    }
    const updated: any[] = await sequelize.query('SELECT * FROM desk_user WHERE uuid = :uuid', {
      replacements: { uuid }, type: QueryTypes.SELECT,
    });
    successHandler({ ctx, data: svc.publicDevice(updated[0], Boolean(await svc.getLegacyReceiver(uuid))) });
    await next();
  };

  adminKickDevice = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    const uuid = String(ctx.params.uuid || '');
    const rows: any[] = await sequelize.query('SELECT id FROM desk_user WHERE uuid = :uuid AND deleted_at IS NULL', {
      replacements: { uuid }, type: QueryTypes.SELECT,
    });
    if (!rows.length) throw new CustomError('设备不存在', 404, 404);
    await svc.blockDevice(uuid, 30);
    await svc.disconnectDevice(uuid);
    successHandler({ ctx, data: { uuid, blockedSeconds: 30 } });
    await next();
  };

  adminDeleteDevice = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    const uuid = String(ctx.params.uuid || '');
    const rows: any[] = await sequelize.query('SELECT id FROM desk_user WHERE uuid = :uuid AND deleted_at IS NULL', {
      replacements: { uuid }, type: QueryTypes.SELECT,
    });
    if (!rows.length) throw new CustomError('设备不存在', 404, 404);
    await svc.disconnectDevice(uuid);
    await sequelize.query(
      `UPDATE desk_user SET status = 0, owner_id = NULL, installation_id_hash = NULL,
       deleted_at = NOW(), updated_at = NOW() WHERE uuid = :uuid`,
      { replacements: { uuid } }
    );
    successHandler({ ctx, data: { ok: true } });
    await next();
  };

  /** 清理旧版客户端留下的离线匿名历史身份：只处理启用中、无归属、无安装身份哈希且当前不在线的记录。 */
  adminCleanupLegacyDevices = async (ctx: ParameterizedContext, next) => {
    await this.requireAdmin(ctx);
    const rows: any[] = await sequelize.query(
      `SELECT id, uuid, owner_id FROM desk_user
       WHERE deleted_at IS NULL AND installation_id_hash IS NULL AND owner_id IS NULL AND status = 1`,
      { type: QueryTypes.SELECT }
    );
    let removed = 0;
    for (const row of rows) {
      const socketId = await svc.getLegacyReceiver(row.uuid);
      const accountOnline = row.owner_id ? await svc.isAccountOnline(row.uuid) : false;
      if (socketId || accountOnline) continue;
      await svc.disconnectDevice(row.uuid);
      await sequelize.query(
        'UPDATE desk_user SET status = 0, owner_id = NULL, deleted_at = NOW(), updated_at = NOW() WHERE id = :id',
        { replacements: { id: row.id } }
      );
      removed += 1;
    }
    successHandler({ ctx, data: { removed, skipped: rows.length - removed } });
    await next();
  };

  tempStatus = async (ctx: ParameterizedContext, next) => {
    const uuid = String(ctx.query.uuid || '');
    const hostToken = String(ctx.request.headers['x-deskcontrol-host'] || '');
    successHandler({ ctx, data: await svc.tempStatus(uuid, hostToken) });
    await next();
  };

  updateTempConfig = async (ctx: ParameterizedContext, next) => {
    const uuid = String(ctx.request.body?.uuid || '');
    const hostToken = String(ctx.request.headers['x-deskcontrol-host'] || '');
    successHandler({ ctx, data: await svc.updateTempConfig(uuid, hostToken, ctx.request.body || {}) });
    await next();
  };

  /** 鉴权后下发短时 TURN 凭据：账号 Bearer、本机 hostToken、设备 uuid+临时密码三选一。 */
  turnCredentials = async (ctx: ParameterizedContext, next) => {
    const ip = clientIp(ctx);
    const limit = Math.max(1, Number(process.env.DC_TURN_RATE_LIMIT || 120));
    await svc.consumeRateLimit(`turn_credentials:${ip}`, limit, 60);
    const token = bearer(ctx);
    const body = ctx.request.body && typeof ctx.request.body === 'object' ? ctx.request.body : {};
    const hostToken = String(ctx.request.headers['x-deskcontrol-host'] || '');
    let subject = '';
    if (token) {
      const user: any = await svc.userSessionByToken(token);
      if (!user) throw new CustomError('登录已过期，请重新登录', 401, 401);
      if (Number(user.status) !== 1) throw new CustomError('账号已停用，请联系管理员', 403, 403);
      if (Number(user.must_change_password) === 1) throw new CustomError('首次登录请先修改密码', 403, 40301);
      subject = `u${user.user_id}`;
    } else if (hostToken && body.uuid) {
      const row = await svc.requireDeviceHost(String(body.uuid).trim(), hostToken);
      if (Number(row.status) !== 1) throw new CustomError('这台设备已被管理员停用', 403, 403);
      subject = `d${row.uuid}`;
    } else if (body.uuid && body.password) {
      const row = await svc.verifyTempCredential(String(body.uuid).trim(), String(body.password), ip);
      if (!row) throw new CustomError('设备身份或临时密码错误', 401, 401);
      subject = `d${row.uuid}`;
    } else {
      throw new CustomError('请先登录账号或提供设备身份', 401, 401);
    }
    successHandler({ ctx, data: await svc.issueTurnCredentials(subject) });
    await next();
  };
}

export default new AccountController();
