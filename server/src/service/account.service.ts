import crypto from 'crypto';
import { QueryTypes } from 'sequelize';

import sequelize from '@/config/mysql';
import { redisClient } from '@/config/redis';
import { REDIS_PREFIX_ENV } from '@/constant';
import { CustomError } from '@/model/customError.model';
import { JWT_SECRET } from '@/secret/secret';
import {
  buildTurnIceServers,
  createConnectTicket,
  evaluateLoginFailure,
  hashTempPassword,
  isDeviceQuotaExceeded,
  isTempPasswordDue,
  matchesTempPasswordHash,
  verifyConnectTicket,
} from '@/utils/security';

const ACCOUNT_API_VERSION = '1.1.0';
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const ACCOUNT_PRESENCE_PREFIX = `${REDIS_PREFIX_ENV}dcAccountPresence___`;
const KICK_PREFIX = `${REDIS_PREFIX_ENV}dcKick___`;

function nowPlus(seconds: number) {
  return new Date(Date.now() + seconds * 1000);
}

function sha256(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function randomDevicePassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(8);
  let result = '';
  for (let i = 0; i < 8; i += 1) result += alphabet[bytes[i] % alphabet.length];
  return result;
}

function tempPasswordPepper() {
  return String(process.env.DC_TEMP_PASSWORD_PEPPER || JWT_SECRET || 'deskcontrol-temp-password-pepper');
}

function turnTtlSeconds() {
  return Math.max(60, Math.min(86400, Math.floor(Number(process.env.DC_TURN_TTL || 900))));
}

// 数据库只保存临时密码哈希；最近签发过的明文只在本进程内存短期缓存，
// 供同一台被控端轮询 /dc/temp/status 时取回，避免每次轮询都重新生成密码。
const tempPasswordVault = new Map<string, { password: string; hash: string; expiresAt: number }>();
const TEMP_PASSWORD_VAULT_TTL_MS = 24 * 60 * 60 * 1000;
const TEMP_PASSWORD_VAULT_LIMIT = 5000;

function rememberTempPassword(uuid: string, password: string, hash: string) {
  if (!tempPasswordVault.has(uuid) && tempPasswordVault.size >= TEMP_PASSWORD_VAULT_LIMIT) {
    const oldest = tempPasswordVault.keys().next().value;
    if (oldest) tempPasswordVault.delete(oldest);
  }
  tempPasswordVault.set(uuid, { password, hash, expiresAt: Date.now() + TEMP_PASSWORD_VAULT_TTL_MS });
}

function recallTempPassword(uuid: string, hash: string) {
  const entry = tempPasswordVault.get(uuid);
  if (!entry) return '';
  if (entry.expiresAt <= Date.now() || entry.hash !== hash) {
    tempPasswordVault.delete(uuid);
    return '';
  }
  return entry.password;
}

function hashPassword(password: string, salt?: string) {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 32).toString('hex');
  return `${actualSalt}:${hash}`;
}

function verifyPassword(password: string, stored: string) {
  try {
    const [salt, expected] = String(stored || '').split(':');
    if (!salt || !expected) return false;
    const actual = crypto.scryptSync(password, salt, 32);
    const expectedBytes = Buffer.from(expected, 'hex');
    return actual.length === expectedBytes.length && crypto.timingSafeEqual(actual as any, expectedBytes as any);
  } catch (error) {
    return false;
  }
}

function validateUsername(raw: unknown) {
  const username = String(raw || '').trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
    throw new CustomError('用户名需为 3-32 位字母、数字、点、下划线或短横线', 400, 400);
  }
  return username;
}

function validatePassword(raw: unknown, field = '密码') {
  const password = String(raw ?? '');
  if (password.length < 8 || password.length > 64) {
    throw new CustomError(`${field}长度需为 8-64 位`, 400, 400);
  }
  return password;
}

function validateTempPassword(raw: unknown) {
  const password = String(raw ?? '');
  if (password.length !== 8 || /[\s\u0000-\u001f\u007f]/.test(password)) {
    throw new CustomError('临时密码必须为 8 位，且不包含空白或控制字符', 400, 400);
  }
  return password;
}

function validateDeviceName(raw: unknown, fallback = '未命名设备') {
  const name = String(raw ?? '').trim().slice(0, 32);
  return name || fallback;
}

function publicUser(row: any) {
  return {
    id: Number(row.id),
    username: row.username,
    status: Number(row.status),
    deviceLimit: Number(row.device_limit),
    mustChangePassword: Boolean(row.must_change_password),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at || null,
  };
}

function publicDevice(row: any, online = false) {
  return {
    id: Number(row.id),
    uuid: row.uuid,
    name: row.device_name || row.remark || `设备 ${row.uuid}`,
    platform: row.platform || 'windows',
    appVersion: row.app_version || '',
    enabled: Number(row.status) === 1,
    online: Boolean(online),
    ownerId: row.owner_id ? Number(row.owner_id) : null,
    ownerUsername: row.owner_username || null,
    tempRule: row.temp_rule || 'manual',
    tempIntervalMinutes: Number(row.temp_interval_minutes || 0),
    tempUpdatedAt: row.temp_updated_at || null,
    lastSeenAt: row.last_seen_at || null,
    createdAt: row.created_at,
    installationBound: Boolean(row.installation_id_hash),
  };
}

export const accountService = {
  ACCOUNT_API_VERSION,
  ACCOUNT_PRESENCE_PREFIX,
  KICK_PREFIX,
  hashPassword,
  verifyPassword,
  validateUsername,
  validatePassword,
  validateTempPassword,
  validateDeviceName,
  publicUser,
  randomToken,
  randomDevicePassword,
  sha256,

  async addColumnIfMissing(table: string, column: string, definition: string) {
    const rows: any[] = await sequelize.query(`SHOW COLUMNS FROM \`${table}\` LIKE :column`, {
      replacements: { column },
      type: QueryTypes.SELECT,
    });
    if (!rows.length) {
      await sequelize.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    }
  },

  async ensureSchema() {
    const existing: any[] = await sequelize.getQueryInterface().showAllTables();
    const names = existing.map((v: any) => (typeof v === 'string' ? v : v.tableName || v.TABLE_NAME));
    if (!names.includes('desk_user')) {
      // First start of a brand-new instance: create all model tables without touching data.
      await sequelize.sync();
    }
    const ddl = [
      `CREATE TABLE IF NOT EXISTS dc_server_meta (
        id TINYINT PRIMARY KEY,
        server_id CHAR(36) NOT NULL UNIQUE,
        name VARCHAR(64) NOT NULL,
        registration_enabled TINYINT NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
      `CREATE TABLE IF NOT EXISTS dc_user (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(32) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        status TINYINT NOT NULL DEFAULT 1,
        device_limit INT NOT NULL DEFAULT 5,
        must_change_password TINYINT NOT NULL DEFAULT 0,
        last_login_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
      `CREATE TABLE IF NOT EXISTS dc_user_session (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        token_hash CHAR(64) NOT NULL UNIQUE,
        expires_at DATETIME NOT NULL,
        revoked TINYINT NOT NULL DEFAULT 0,
        client_ip VARCHAR(64) NOT NULL DEFAULT '',
        user_agent VARCHAR(255) NOT NULL DEFAULT '',
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_user_session_user (user_id),
        CONSTRAINT fk_dc_user_session_user FOREIGN KEY (user_id) REFERENCES dc_user(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
      `CREATE TABLE IF NOT EXISTS dc_admin_session (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        admin_id INT NOT NULL,
        token_hash CHAR(64) NOT NULL UNIQUE,
        expires_at DATETIME NOT NULL,
        revoked TINYINT NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_admin_session_admin (admin_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    ];
    for (const sql of ddl) await sequelize.query(sql);

    let adminCols: any[] = [];
    try {
      adminCols = await sequelize.query('SHOW COLUMNS FROM desk_admin', { type: QueryTypes.SELECT });
    } catch (error) {
      adminCols = [];
    }
    if (!adminCols.length) {
      await sequelize.query(`CREATE TABLE desk_admin (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(32) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        must_change_password TINYINT NOT NULL DEFAULT 1,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    } else {
      await this.addColumnIfMissing('desk_admin', 'must_change_password', 'TINYINT NOT NULL DEFAULT 1');
    }
    const admins: any[] = await sequelize.query('SELECT id FROM desk_admin LIMIT 1', {
      type: QueryTypes.SELECT,
    });
    if (!admins.length) {
      await sequelize.query(
        'INSERT INTO desk_admin (username, password_hash, must_change_password) VALUES (:username, :hash, 1)',
        { replacements: { username: 'admin', hash: hashPassword('123456') } }
      );
    }

    await this.addColumnIfMissing('desk_user', 'owner_id', 'INT NULL');
    await this.addColumnIfMissing('desk_user', 'device_name', "VARCHAR(64) NOT NULL DEFAULT ''");
    await this.addColumnIfMissing('desk_user', 'platform', "VARCHAR(16) NOT NULL DEFAULT 'windows'");
    await this.addColumnIfMissing('desk_user', 'app_version', "VARCHAR(32) NOT NULL DEFAULT ''");
    await this.addColumnIfMissing('desk_user', 'host_key_hash', 'CHAR(64) NULL');
    await this.addColumnIfMissing('desk_user', 'installation_id_hash', 'CHAR(64) NULL');
    await this.addColumnIfMissing('desk_user', 'temp_password_hash', 'CHAR(64) NULL');
    await this.addColumnIfMissing('desk_user', 'temp_rule', "VARCHAR(16) NOT NULL DEFAULT 'manual'");
    await this.addColumnIfMissing('desk_user', 'temp_interval_minutes', 'INT NOT NULL DEFAULT 0');
    await this.addColumnIfMissing('desk_user', 'temp_next_rotate_at', 'DATETIME NULL');
    await this.addColumnIfMissing('desk_user', 'temp_updated_at', 'DATETIME NULL');
    await this.addColumnIfMissing('desk_user', 'last_seen_at', 'DATETIME NULL');
    const indexes: any[] = await sequelize.query(
      "SHOW INDEX FROM desk_user WHERE Key_name = 'idx_desk_user_owner'",
      { type: QueryTypes.SELECT }
    );
    if (!indexes.length) {
      await sequelize.query('ALTER TABLE desk_user ADD INDEX idx_desk_user_owner (owner_id)');
    }
    const installationIndexes: any[] = await sequelize.query(
      "SHOW INDEX FROM desk_user WHERE Key_name = 'uq_desk_user_installation'",
      { type: QueryTypes.SELECT }
    );
    if (!installationIndexes.length) {
      await sequelize.query(
        'ALTER TABLE desk_user ADD UNIQUE INDEX uq_desk_user_installation (installation_id_hash)'
      );
    }

    const metas: any[] = await sequelize.query('SELECT * FROM dc_server_meta WHERE id = 1', {
      type: QueryTypes.SELECT,
    });
    if (!metas.length) {
      const initialRegistration = process.env.DC_REGISTRATION_ENABLED === '1' ? 1 : 0;
      await sequelize.query(
        'INSERT INTO dc_server_meta (id, server_id, name, registration_enabled) VALUES (1, :serverId, :name, :reg)',
        {
          replacements: {
            serverId: crypto.randomUUID(),
            name: process.env.DC_SERVER_NAME || 'DeskControl 云服务器',
            reg: initialRegistration,
          },
        }
      );
    }
    await this.addColumnIfMissing('dc_server_meta', 'login_max_attempts', 'INT NOT NULL DEFAULT 5');
    await this.addColumnIfMissing('dc_server_meta', 'login_lock_minutes', 'INT NOT NULL DEFAULT 15');
  },

  async getServerInfo() {
    const rows: any[] = await sequelize.query('SELECT * FROM dc_server_meta WHERE id = 1', {
      type: QueryTypes.SELECT,
    });
    const row = rows[0];
    const configuredPublicUrl = String(process.env.DC_PUBLIC_URL || '').trim().replace(/\/+$/, '');
    const publicUrl = /^https?:\/\/[^\s]+$/i.test(configuredPublicUrl) ? configuredPublicUrl : '';
    return {
      serverId: row.server_id,
      name: row.name,
      apiVersion: ACCOUNT_API_VERSION,
      publicUrl,
      registrationEnabled: Boolean(row.registration_enabled),
      accountDevices: ['windows', 'android'],
      // 兼容旧客户端字段；TURN 凭据改为鉴权后通过 /dc/turn/credentials 下发。
      iceServers: [],
    };
  },

  /** 按已验证的主体签发短时 TURN 凭据，username = 过期时间:u<用户ID>|d<设备UUID>。 */
  async issueTurnCredentials(subject: string) {
    const urls = String(process.env.DC_TURN_URLS || process.env.DC_TURN_URL || '')
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    const staticSecret = process.env.DC_TURN_STATIC_SECRET || process.env.DC_TURN_SECRET || '';
    const ttl = turnTtlSeconds();
    const now = Math.floor(Date.now() / 1000);
    const iceServers = buildTurnIceServers(urls, staticSecret, ttl, subject, now);
    return { iceServers, expiresAt: now + ttl, ttl };
  },

  async getDeviceAuthState(uuid: string) {
    const rows: any[] = await sequelize.query(
      'SELECT id, uuid, status FROM desk_user WHERE uuid = :uuid AND deleted_at IS NULL LIMIT 1',
      { replacements: { uuid }, type: QueryTypes.SELECT }
    );
    return rows[0] || null;
  },

  async getSecurityPolicy() {
    const rows: any[] = await sequelize.query(
      'SELECT login_max_attempts, login_lock_minutes FROM dc_server_meta WHERE id = 1',
      { type: QueryTypes.SELECT }
    );
    const row = rows[0] || {};
    return {
      loginMaxAttempts: Math.max(1, Number(row.login_max_attempts || 5)),
      loginLockMinutes: Math.max(1, Number(row.login_lock_minutes || 15)),
    };
  },

  async getAdminSettings() {
    return { ...(await this.getServerInfo()), ...(await this.getSecurityPolicy()) };
  },

  async updateSecurityPolicy(payload: any) {
    const current = await this.getSecurityPolicy();
    const next = {
      loginMaxAttempts:
        payload.loginMaxAttempts === undefined ? current.loginMaxAttempts : Number(payload.loginMaxAttempts),
      loginLockMinutes:
        payload.loginLockMinutes === undefined ? current.loginLockMinutes : Number(payload.loginLockMinutes),
    };
    if (!Number.isInteger(next.loginMaxAttempts) || next.loginMaxAttempts < 1 || next.loginMaxAttempts > 20) {
      throw new CustomError('连续输错次数需为 1-20 的整数', 400, 400);
    }
    if (!Number.isInteger(next.loginLockMinutes) || next.loginLockMinutes < 1 || next.loginLockMinutes > 1440) {
      throw new CustomError('锁定时长需为 1-1440 分钟的整数', 400, 400);
    }
    await sequelize.query(
      'UPDATE dc_server_meta SET login_max_attempts = :maxAttempts, login_lock_minutes = :lockMinutes WHERE id = 1',
      { replacements: { maxAttempts: next.loginMaxAttempts, lockMinutes: next.loginLockMinutes } }
    );
    return next;
  },

  async consumeRateLimit(key: string, limit: number, windowSeconds: number) {
    const redisKey = `${REDIS_PREFIX_ENV}rate_limit___${key}`;
    const count = await redisClient.incr(redisKey);
    if (count === 1) await redisClient.expire(redisKey, windowSeconds);
    if (count > limit) throw new CustomError('请求过于频繁，请稍后再试', 429, 429);
  },

  lockKey(scope: string, key: string) {
    return `${REDIS_PREFIX_ENV}login_lock___${scope}___${key}`;
  },

  attemptKey(scope: string, key: string) {
    return `${REDIS_PREFIX_ENV}login_attempt___${scope}___${key}`;
  },

  async assertLoginAllowed(scope: string, key: string) {
    const ttl = await redisClient.ttl(this.lockKey(scope, key));
    if (ttl > 0) {
      const minutes = Math.max(1, Math.ceil(ttl / 60));
      throw new CustomError(`密码连续输错次数过多，请 ${minutes} 分钟后再试`, 423, 423);
    }
  },

  async recordLoginFailure(scope: string, key: string) {
    const policy = await this.getSecurityPolicy();
    const attemptKey = this.attemptKey(scope, key);
    const count = await redisClient.incr(attemptKey);
    const windowSeconds = policy.loginLockMinutes * 60;
    if (count === 1) await redisClient.expire(attemptKey, windowSeconds);
    const result = evaluateLoginFailure(count, policy.loginMaxAttempts, policy.loginLockMinutes);
    if (result.locked) {
      await redisClient.setEx(this.lockKey(scope, key), result.lockSeconds, '1');
      await redisClient.del(attemptKey);
      throw new CustomError(`密码连续输错 ${policy.loginMaxAttempts} 次，账号已锁定 ${policy.loginLockMinutes} 分钟`, 423, 423);
    }
    return result.remaining;
  },

  async resetLoginFailures(scope: string, key: string) {
    await redisClient.del(this.attemptKey(scope, key));
    await redisClient.del(this.lockKey(scope, key));
  },

  async verifyTempCredential(uuid: string, password: string, ip = '') {
    const safeUuid = String(uuid || '').trim();
    const safePassword = String(password || '');
    const key = `${safeUuid}:${ip}`;
    await this.assertLoginAllowed('temp', key);
    const rows: any[] = await sequelize.query(
      'SELECT * FROM desk_user WHERE uuid = :uuid AND status = 1 AND deleted_at IS NULL LIMIT 1',
      { replacements: { uuid: safeUuid }, type: QueryTypes.SELECT }
    );
    const row = rows[0];
    if (!row) {
      await this.recordLoginFailure('temp', key);
      return null;
    }
    // 自有设备登录后签发的短时票据（不落库）可直接通过，用于免临时密码连接。
    if (safePassword.startsWith('dc1.') && verifyConnectTicket({ secret: JWT_SECRET, uuid: safeUuid, ticket: safePassword })) {
      await this.resetLoginFailures('temp', key);
      return row;
    }
    await this.ensureTempRotation(row);
    if (!(await this.verifyAndMigrateTempPassword(row, safePassword))) {
      await this.recordLoginFailure('temp', key);
      return null;
    }
    await this.resetLoginFailures('temp', key);
    return row;
  },

  /** 校验临时密码：优先比对 HMAC 哈希；旧明文记录匹配后立即懒迁移为哈希并清空明文列。 */
  async verifyAndMigrateTempPassword(row: any, password: string) {
    if (!row || !password) return false;
    const pepper = tempPasswordPepper();
    if (row.temp_password_hash) {
      const matched = matchesTempPasswordHash(pepper, row.uuid, password, row.temp_password_hash);
      if (matched) rememberTempPassword(row.uuid, password, row.temp_password_hash);
      return matched;
    }
    if (row.password && String(row.password) === password) {
      const hash = hashTempPassword(pepper, row.uuid, password);
      await sequelize.query("UPDATE desk_user SET password = '', temp_password_hash = :hash WHERE id = :id", {
        replacements: { hash, id: row.id },
      });
      row.temp_password_hash = hash;
      row.password = '';
      rememberTempPassword(row.uuid, password, hash);
      return true;
    }
    return false;
  },

  /** 心跳等高频路径的静默校验：不累计登录失败次数，也不触发锁定。 */
  async verifyTempCredentialQuiet(uuid: string, password: string) {
    const safeUuid = String(uuid || '').trim();
    const safePassword = String(password || '');
    if (!safeUuid || !safePassword) return false;
    const rows: any[] = await sequelize.query(
      'SELECT * FROM desk_user WHERE uuid = :uuid AND status = 1 AND deleted_at IS NULL LIMIT 1',
      { replacements: { uuid: safeUuid }, type: QueryTypes.SELECT }
    );
    const row = rows[0];
    if (!row) return false;
    if (safePassword.startsWith('dc1.') && verifyConnectTicket({ secret: JWT_SECRET, uuid: safeUuid, ticket: safePassword })) {
      return true;
    }
    return this.verifyAndMigrateTempPassword(row, safePassword);
  },

  /**
   * 服务端只保存哈希、无法读回旧明文：
   * - 刚轮换出的内存明文直接返回；
   * - 调用方仍持有当前密码（哈希匹配）时沿用；
   * - 否则签发新密码并只落库哈希。
   */
  async materializeTempPassword(row: any, knownPassword = '') {
    const pepper = tempPasswordPepper();
    if (row.temp_password_hash) {
      const cached = recallTempPassword(row.uuid, row.temp_password_hash);
      if (cached) {
        row.password = cached;
        return cached;
      }
      if (knownPassword && matchesTempPasswordHash(pepper, row.uuid, knownPassword, row.temp_password_hash)) {
        rememberTempPassword(row.uuid, knownPassword, row.temp_password_hash);
        row.password = knownPassword;
        return knownPassword;
      }
      return (await this.rotateTempPassword(row)).password;
    }
    if (row.password) {
      const plaintext = String(row.password);
      const hash = hashTempPassword(pepper, row.uuid, plaintext);
      await sequelize.query("UPDATE desk_user SET password = '', temp_password_hash = :hash WHERE id = :id", {
        replacements: { hash, id: row.id },
      });
      row.temp_password_hash = hash;
      rememberTempPassword(row.uuid, plaintext, hash);
      return plaintext;
    }
    return (await this.rotateTempPassword(row)).password;
  },

  async userSessionByToken(token: string) {
    if (!token) return null;
    const rows: any[] = await sequelize.query(
      `SELECT s.id AS session_id, s.user_id, u.*
       FROM dc_user_session s JOIN dc_user u ON u.id = s.user_id
       WHERE s.token_hash = :hash AND s.revoked = 0 AND s.expires_at > NOW() LIMIT 1`,
      { replacements: { hash: sha256(token) }, type: QueryTypes.SELECT }
    );
    return rows[0] || null;
  },

  async createUserSession(userId: number, ip = '', userAgent = '') {
    const token = randomToken();
    await sequelize.query(
      `INSERT INTO dc_user_session (user_id, token_hash, expires_at, client_ip, user_agent)
       VALUES (:userId, :hash, :expires, :ip, :ua)`,
      {
        replacements: {
          userId,
          hash: sha256(token),
          expires: nowPlus(SESSION_TTL_SECONDS),
          ip: String(ip).slice(0, 64),
          ua: String(userAgent).slice(0, 255),
        },
      }
    );
    return token;
  },

  async revokeUserSessions(userId: number, exceptSessionId?: number) {
    if (exceptSessionId) {
      await sequelize.query(
        'UPDATE dc_user_session SET revoked = 1 WHERE user_id = :userId AND id <> :exceptId',
        { replacements: { userId, exceptId: exceptSessionId } }
      );
    } else {
      await sequelize.query('UPDATE dc_user_session SET revoked = 1 WHERE user_id = :userId', {
        replacements: { userId },
      });
    }
  },

  async adminSessionByToken(token: string) {
    if (!token) return null;
    const rows: any[] = await sequelize.query(
      `SELECT s.id AS session_id, s.admin_id, a.username, a.password_hash, a.must_change_password
       FROM dc_admin_session s JOIN desk_admin a ON a.id = s.admin_id
       WHERE s.token_hash = :hash AND s.revoked = 0 AND s.expires_at > NOW() LIMIT 1`,
      { replacements: { hash: sha256(token) }, type: QueryTypes.SELECT }
    );
    return rows[0] || null;
  },

  async createAdminSession(adminId: number) {
    const token = randomToken();
    await sequelize.query(
      `INSERT INTO dc_admin_session (admin_id, token_hash, expires_at) VALUES (:id, :hash, :expires)`,
      { replacements: { id: adminId, hash: sha256(token), expires: nowPlus(SESSION_TTL_SECONDS) } }
    );
    return token;
  },

  async revokeAdminSessions(adminId: number, exceptSessionId?: number) {
    if (exceptSessionId) {
      await sequelize.query(
        'UPDATE dc_admin_session SET revoked = 1 WHERE admin_id = :adminId AND id <> :exceptId',
        { replacements: { adminId, exceptId: exceptSessionId } }
      );
    } else {
      await sequelize.query(
        'UPDATE dc_admin_session SET revoked = 1 WHERE admin_id = :adminId',
        { replacements: { adminId } }
      );
    }
  },

  async setAccountPresence(uuid: string) {
    if (!uuid) return;
    await redisClient.set(`${ACCOUNT_PRESENCE_PREFIX}${uuid}`, '1', { EX: 8 });
  },

  async clearAccountPresence(uuid: string) {
    if (!uuid) return;
    await redisClient.del(`${ACCOUNT_PRESENCE_PREFIX}${uuid}`);
  },

  async isAccountOnline(uuid: string) {
    return Boolean(await redisClient.exists(`${ACCOUNT_PRESENCE_PREFIX}${uuid}`));
  },

  async blockDevice(uuid: string, seconds = 30) {
    await redisClient.set(`${KICK_PREFIX}${uuid}`, '1', { EX: seconds });
  },

  async isDeviceBlocked(uuid: string) {
    return Boolean(await redisClient.exists(`${KICK_PREFIX}${uuid}`));
  },

  async getLegacyReceiver(uuid: string) {
    const raw = await redisClient.get(`${REDIS_PREFIX_ENV}deskUserUuid___${uuid}`);
    if (!raw) return '';
    try {
      return JSON.parse(raw).value?.socket_id || '';
    } catch (error) {
      return '';
    }
  },

  async disconnectDevice(uuid: string) {
    const socketId = await this.getLegacyReceiver(uuid);
    const { wsSocket } = require('@/config/websocket');
    const socket = socketId ? wsSocket?.io?.sockets?.sockets?.get(socketId) : null;
    if (socket) socket.disconnect(true);
    await redisClient.del(`${REDIS_PREFIX_ENV}deskUserUuid___${uuid}`);
    if (socketId) await redisClient.del(`${REDIS_PREFIX_ENV}deskUserSocketId___${socketId}`);
    await this.clearAccountPresence(uuid);
  },

  async registerDeviceHost(uuid: string, resetTempConfig = true) {
    const hostToken = randomToken(24);
    if (resetTempConfig) {
      await sequelize.query(
        `UPDATE desk_user SET host_key_hash = :hash, temp_rule = 'manual', temp_interval_minutes = 0,
         temp_next_rotate_at = NULL, temp_updated_at = NOW() WHERE uuid = :uuid`,
        { replacements: { hash: sha256(hostToken), uuid } }
      );
    } else {
      // 恢复已存在设备时只轮换本机管理密钥，保留用户已设置的临时密码刷新规则。
      await sequelize.query(
        'UPDATE desk_user SET host_key_hash = :hash WHERE uuid = :uuid',
        { replacements: { hash: sha256(hostToken), uuid } }
      );
    }
    return hostToken;
  },

  async findDeviceByInstallationHash(hash: string) {
    const rows: any[] = await sequelize.query(
      'SELECT * FROM desk_user WHERE installation_id_hash = :hash LIMIT 1',
      { replacements: { hash }, type: QueryTypes.SELECT }
    );
    return rows[0] || null;
  },

  /**
   * 创建或恢复设备身份。installationId 是客户端原生持久化的高熵随机密钥，
   * 服务端只保存 SHA-256；同一安装身份重复请求始终返回同一条 desk_user。
   * 旧版升级时可用原设备 uuid + hostToken 证明所有权并绑定到安装身份。
   */
  async createDeviceIdentity(payload: any = {}) {
    const rawInstallationId = String(payload?.installationId || '').trim().toLowerCase();
    const identityPayload = (row: any, hostToken: string, password: string) => ({
      id: Number(row.id),
      uuid: row.uuid,
      password,
      status: Number(row.status),
      owner_id: row.owner_id ?? null,
      device_name: row.device_name || '',
      platform: row.platform || 'windows',
      app_version: row.app_version || '',
      hostToken,
    });

    if (!rawInstallationId) {
      // 兼容尚未升级的旧客户端：仍按原行为创建新的匿名设备身份。
      const uuid = randomDevicePassword();
      const password = randomDevicePassword();
      await sequelize.query(
        "INSERT INTO desk_user (uuid, password, temp_password_hash, status, created_at, updated_at) VALUES (:uuid, '', :hash, 1, NOW(), NOW())",
        { replacements: { uuid, hash: hashTempPassword(tempPasswordPepper(), uuid, password) } }
      );
      const rows: any[] = await sequelize.query(
        'SELECT * FROM desk_user WHERE uuid = :uuid LIMIT 1',
        { replacements: { uuid }, type: QueryTypes.SELECT }
      );
      const hostToken = await this.registerDeviceHost(uuid);
      return identityPayload(rows[0], hostToken, password);
    }

    if (!/^[a-f0-9]{64}$/.test(rawInstallationId)) {
      throw new CustomError('安装身份格式无效', 400, 400);
    }
    const hash = sha256(rawInstallationId);
    let row = await this.findDeviceByInstallationHash(hash);

    if (!row) {
      const legacyUuid = String(payload?.uuid || '').trim();
      const legacyHostToken = String(payload?.hostToken || '');
      if (legacyUuid && legacyHostToken) {
        const legacyRows: any[] = await sequelize.query(
          'SELECT * FROM desk_user WHERE uuid = :uuid AND deleted_at IS NULL LIMIT 1',
          { replacements: { uuid: legacyUuid }, type: QueryTypes.SELECT }
        );
        const legacy = legacyRows[0];
        if (
          legacy &&
          !legacy.installation_id_hash &&
          legacy.host_key_hash &&
          legacy.host_key_hash === sha256(legacyHostToken)
        ) {
          try {
            await sequelize.query(
              'UPDATE desk_user SET installation_id_hash = :hash WHERE id = :id AND installation_id_hash IS NULL',
              { replacements: { hash, id: legacy.id } }
            );
          } catch (error: any) {
            if (error?.parent?.code !== 'ER_DUP_ENTRY' && error?.original?.code !== 'ER_DUP_ENTRY') {
              throw error;
            }
          }
          row = await this.findDeviceByInstallationHash(hash);
        }
      }
    }

    if (!row) {
      const uuid = randomDevicePassword();
      const password = randomDevicePassword();
      try {
        await sequelize.query(
          "INSERT INTO desk_user (uuid, password, temp_password_hash, status, installation_id_hash, created_at, updated_at) VALUES (:uuid, '', :tempHash, 1, :hash, NOW(), NOW())",
          { replacements: { uuid, tempHash: hashTempPassword(tempPasswordPepper(), uuid, password), hash } }
        );
      } catch (error: any) {
        if (error?.parent?.code !== 'ER_DUP_ENTRY' && error?.original?.code !== 'ER_DUP_ENTRY') {
          throw error;
        }
      }
      row = await this.findDeviceByInstallationHash(hash);
    }

    if (!row) throw new CustomError('创建本机设备身份失败', 500, 500);
    if (row.deleted_at) {
      throw new CustomError('设备身份已失效，请在客户端设置中重置本机设备身份', 410, 410);
    }
    if (Number(row.status) !== 1) {
      throw new CustomError('这台设备已被管理员停用', 403, 403);
    }
    // 已存在身份（含旧版迁移）恢复时保留用户设置的临时密码刷新规则。
    const hostToken = await this.registerDeviceHost(row.uuid, false);
    // 服务端只保存哈希：客户端带回当前密码时校验沿用，否则签发新密码并只落库哈希。
    const password = await this.materializeTempPassword(row, String(payload?.password || ''));
    return identityPayload(row, hostToken, password);
  },

  async requireDeviceHost(uuid: string, hostToken: string) {
    const rows: any[] = await sequelize.query(
      'SELECT * FROM desk_user WHERE uuid = :uuid AND deleted_at IS NULL LIMIT 1',
      { replacements: { uuid }, type: QueryTypes.SELECT }
    );
    const row = rows[0];
    if (!row || !row.host_key_hash || !hostToken || sha256(hostToken) !== row.host_key_hash) {
      throw new CustomError('本机管理凭据已失效，请重新生成设备身份', 403, 403);
    }
    return row;
  },

  /** 仅在本机设备持有 hostToken 时允许其主动作废旧身份（客户端“重置本机设备身份”）。 */
  async deleteOwnDeviceIdentity(uuid: string, hostToken: string) {
    const row = await this.requireDeviceHost(uuid, hostToken);
    await this.disconnectDevice(row.uuid);
    await sequelize.query(
      `UPDATE desk_user SET status = 0, owner_id = NULL, installation_id_hash = NULL,
       deleted_at = NOW(), updated_at = NOW() WHERE id = :id`,
      { replacements: { id: row.id } }
    );
    return true;
  },

  async rotateTempPassword(row: any) {
    const password = randomDevicePassword();
    const hash = hashTempPassword(tempPasswordPepper(), row.uuid, password);
    let next: Date | null = null;
    if (row.temp_rule === 'timed' && Number(row.temp_interval_minutes) > 0) {
      next = nowPlus(Number(row.temp_interval_minutes) * 60);
    }
    await sequelize.query(
      `UPDATE desk_user SET password = '', temp_password_hash = :hash, temp_next_rotate_at = :next, temp_updated_at = NOW() WHERE id = :id`,
      { replacements: { hash, next, id: row.id } }
    );
    row.password = password;
    row.temp_password_hash = hash;
    row.temp_next_rotate_at = next;
    rememberTempPassword(row.uuid, password, hash);
    return row;
  },

  async ensureTempRotation(row: any) {
    if (!row) return row;
    if (isTempPasswordDue(row)) return this.rotateTempPassword(row);
    return row;
  },

  async checkScheduledRotation(uuid: string) {
    const rows: any[] = await sequelize.query(
      'SELECT * FROM desk_user WHERE uuid = :uuid AND deleted_at IS NULL LIMIT 1',
      { replacements: { uuid }, type: QueryTypes.SELECT }
    );
    if (!rows.length) return null;
    return this.ensureTempRotation(rows[0]);
  },

  async afterTempConnectionSuccess(uuid: string) {
    const rows: any[] = await sequelize.query(
      'SELECT * FROM desk_user WHERE uuid = :uuid AND deleted_at IS NULL LIMIT 1',
      { replacements: { uuid }, type: QueryTypes.SELECT }
    );
    const row = rows[0];
    if (row && row.temp_rule === 'after_connect') {
      await this.rotateTempPassword(row);
    }
  },

  async tempStatus(uuid: string, hostToken: string) {
    let row = await this.requireDeviceHost(uuid, hostToken);
    row = await this.ensureTempRotation(row);
    const password = await this.materializeTempPassword(row);
    return {
      password,
      rule: row.temp_rule || 'manual',
      intervalMinutes: Number(row.temp_interval_minutes || 0),
      nextRotateAt: row.temp_next_rotate_at || null,
      updatedAt: row.temp_updated_at || null,
    };
  },

  async updateTempConfig(uuid: string, hostToken: string, payload: any) {
    let row = await this.requireDeviceHost(uuid, hostToken);
    row = await this.ensureTempRotation(row);
    const rule = String(payload.rule || row.temp_rule || 'manual');
    if (!['manual', 'after_connect', 'timed'].includes(rule)) {
      throw new CustomError('临时密码更新规则无效', 400, 400);
    }
    let interval = Number(payload.intervalMinutes ?? row.temp_interval_minutes ?? 0);
    if (rule === 'timed') {
      if (!Number.isInteger(interval) || interval < 1 || interval > 1440) {
        throw new CustomError('定时刷新间隔需为 1-1440 分钟', 400, 400);
      }
    } else {
      interval = 0;
    }
    let password = '';
    if (payload.customPassword !== undefined && payload.customPassword !== null && payload.customPassword !== '') {
      password = this.validateTempPassword(payload.customPassword);
    }
    if (payload.refresh === true) password = randomDevicePassword();
    if (!password) password = await this.materializeTempPassword(row);
    const hash = hashTempPassword(tempPasswordPepper(), row.uuid, password);
    const next = rule === 'timed' ? nowPlus(interval * 60) : null;
    await sequelize.query(
      `UPDATE desk_user SET password = '', temp_password_hash = :hash, temp_rule = :rule, temp_interval_minutes = :interval,
       temp_next_rotate_at = :next, temp_updated_at = NOW() WHERE id = :id`,
      { replacements: { hash, rule, interval, next, id: row.id } }
    );
    rememberTempPassword(row.uuid, password, hash);
    return this.tempStatus(uuid, hostToken);
  },

  publicDevice,

  async listOwnedDevices(userId: number) {
    const rows: any[] = await sequelize.query(
      'SELECT * FROM desk_user WHERE owner_id = :userId AND deleted_at IS NULL ORDER BY id DESC',
      { replacements: { userId }, type: QueryTypes.SELECT }
    );
    const devices: any[] = [];
    for (const row of rows) {
      const online = Number(row.status) === 1 && (await this.isAccountOnline(row.uuid));
      devices.push(publicDevice(row, online));
    }
    return devices;
  },

  async bindDevice(userId: number, payload: any) {
    const uuid = String(payload.uuid || '').trim();
    const password = String(payload.password || '');
    const platform = ['windows', 'android'].includes(String(payload.platform)) ? String(payload.platform) : 'windows';
    if (!uuid || !password) throw new CustomError('设备身份信息不完整', 400, 400);
    return sequelize.transaction(async (transaction) => {
      const rows: any[] = await sequelize.query(
        'SELECT d.*, u.status AS owner_status, u.device_limit FROM desk_user d LEFT JOIN dc_user u ON u.id = d.owner_id WHERE d.uuid = :uuid AND d.deleted_at IS NULL LIMIT 1 FOR UPDATE',
        { replacements: { uuid }, type: QueryTypes.SELECT, transaction }
      );
      const row = rows[0];
      if (!row) throw new CustomError('本机设备身份不存在，请重新初始化', 404, 404);
      if (Number(row.status) !== 1) throw new CustomError('这台设备已被管理员停用', 403, 403);
      const passwordOk = row.temp_password_hash
        ? matchesTempPasswordHash(tempPasswordPepper(), row.uuid, password, row.temp_password_hash)
        : Boolean(row.password) && String(row.password) === password;
      if (!passwordOk) throw new CustomError('设备临时密码已更新，请稍后自动同步', 409, 409);
      if (row.owner_id && Number(row.owner_id) !== userId) {
        throw new CustomError('这台设备已归属其他账号，请先解除原归属', 409, 409);
      }
      if (!row.owner_id) {
        const countRows: any[] = await sequelize.query(
          'SELECT COUNT(*) AS total FROM desk_user WHERE owner_id = :userId AND deleted_at IS NULL',
          { replacements: { userId }, type: QueryTypes.SELECT, transaction }
        );
        const counts: any[] = await sequelize.query(
          'SELECT device_limit FROM dc_user WHERE id = :userId AND status = 1 LIMIT 1',
          { replacements: { userId }, type: QueryTypes.SELECT, transaction }
        );
        if (!counts.length) throw new CustomError('账号不存在或已停用', 403, 403);
        if (isDeviceQuotaExceeded(Number(countRows[0].total), Number(counts[0].device_limit))) {
          throw new CustomError('设备数量已达上限，请删除旧设备或联系管理员调整', 409, 409);
        }
      }
      const name = validateDeviceName(payload.name, platform === 'android' ? 'Android 手机' : 'Windows 电脑');
      const version = String(payload.appVersion || '').trim().slice(0, 32);
      await sequelize.query(
        `UPDATE desk_user SET owner_id = :userId, device_name = :name, platform = :platform, app_version = :version
         WHERE id = :id`,
        { replacements: { userId, name, platform, version, id: row.id }, transaction }
      );
      const updated: any[] = await sequelize.query('SELECT * FROM desk_user WHERE id = :id', {
        replacements: { id: row.id }, type: QueryTypes.SELECT, transaction,
      });
      return publicDevice(updated[0], false);
    });
  },

  async ownedDevice(userId: number, uuid: string) {
    const rows: any[] = await sequelize.query(
      'SELECT * FROM desk_user WHERE uuid = :uuid AND owner_id = :userId AND deleted_at IS NULL LIMIT 1',
      { replacements: { uuid, userId }, type: QueryTypes.SELECT }
    );
    return rows[0] || null;
  },

  async getOwnConnectCredential(userId: number, uuid: string) {
    const row = await this.ownedDevice(userId, uuid);
    if (!row) throw new CustomError('设备不存在或不属于当前账号', 404, 404);
    if (Number(row.status) !== 1) throw new CustomError('这台设备已被停用', 403, 403);
    if (!(await this.isAccountOnline(uuid))) throw new CustomError('这台设备当前离线', 409, 409);
    // 服务端不再保存临时密码明文：给自有设备签发 1 小时短时连接票据，
    // 票据可被 verifyTempCredential 接受，但不能当长期临时密码使用。
    const ticket = createConnectTicket({ secret: JWT_SECRET, uuid: row.uuid, ttlSeconds: 3600 });
    return { uuid: row.uuid, password: ticket };
  },

  async renameOwnedDevice(userId: number, uuid: string, name: unknown) {
    const row = await this.ownedDevice(userId, uuid);
    if (!row) throw new CustomError('设备不存在或不属于当前账号', 404, 404);
    const deviceName = String(name ?? '').trim();
    if (!deviceName || deviceName.length > 32) throw new CustomError('设备名称需为 1-32 个字符', 400, 400);
    await sequelize.query('UPDATE desk_user SET device_name = :name WHERE id = :id', {
      replacements: { name: deviceName, id: row.id },
    });
    return publicDevice({ ...row, device_name: deviceName }, false);
  },

  async unlinkOwnedDevice(userId: number, uuid: string) {
    const row = await this.ownedDevice(userId, uuid);
    if (!row) throw new CustomError('设备不存在或不属于当前账号', 404, 404);
    await sequelize.query('UPDATE desk_user SET owner_id = NULL WHERE id = :id', { replacements: { id: row.id } });
    await this.clearAccountPresence(uuid);
    return true;
  },

  async pingOwnedDevice(userId: number, uuid: string, payload: any) {
    const row = await this.ownedDevice(userId, uuid);
    if (!row || Number(row.status) !== 1) throw new CustomError('设备不存在或已停用', 404, 404);
    if (await this.isDeviceBlocked(uuid)) {
      await this.clearAccountPresence(uuid);
      throw new CustomError('设备已被管理员踢下线，请稍后重试', 409, 409);
    }
    const name = payload.name ? validateDeviceName(payload.name, row.device_name || '') : row.device_name;
    const version = payload.appVersion ? String(payload.appVersion).slice(0, 32) : row.app_version || '';
    const platform = ['windows', 'android'].includes(String(payload.platform)) ? String(payload.platform) : row.platform;
    await sequelize.query(
      'UPDATE desk_user SET device_name = :name, app_version = :version, platform = :platform WHERE id = :id',
      { replacements: { name, version, platform, id: row.id } }
    );
    await this.setAccountPresence(uuid);
    return true;
  },
};

export default accountService;
