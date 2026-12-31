import crypto from 'crypto';

export function evaluateLoginFailure(count: number, maxAttempts: number, lockMinutes: number) {
  const attempts = Math.max(1, Math.floor(Number(maxAttempts) || 5));
  const minutes = Math.max(1, Math.floor(Number(lockMinutes) || 15));
  const total = Math.max(0, Math.floor(Number(count) || 0));
  if (total >= attempts) return { locked: true, remaining: 0, lockSeconds: minutes * 60 };
  return { locked: false, remaining: attempts - total, lockSeconds: 0 };
}

/**
 * coturn use-auth-secret：username = <expires>:<subject>，
 * credential = base64(HMAC-SHA1(secret, username))。
 * subject 固定为 u<用户ID> 或 d<设备UUID>，让 coturn user-quota 绑定到主体。
 */
export function createTurnCredential(options: {
  secret: string;
  ttlSeconds: number;
  subject: string;
  nowSeconds?: number;
}) {
  const ttl = Math.max(60, Math.min(86400, Math.floor(Number(options.ttlSeconds) || 900)));
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const expires = now + ttl;
  const subject = String(options.subject || '').trim();
  if (!subject) throw new Error('TURN 凭据缺少主体标识');
  const username = `${expires}:${subject}`;
  const credential = crypto.createHmac('sha1', options.secret).update(username).digest('base64');
  return { username, credential, expires, ttl };
}

export function buildTurnIceServers(
  urls: string[],
  staticSecret: string,
  ttlSeconds: number,
  subject: string,
  nowSeconds?: number
) {
  if (!urls.length || !staticSecret || !subject) return [];
  const generated = createTurnCredential({ secret: staticSecret, ttlSeconds, subject, nowSeconds });
  return [{ urls, username: generated.username, credential: generated.credential }];
}

/** 临时密码只落库带服务端 pepper 的 HMAC-SHA256，数据库泄露无法离线反推 8 位密码。 */
export function hashTempPassword(pepper: string, uuid: string, password: string) {
  return crypto.createHmac('sha256', pepper).update(`${uuid}:${password}`).digest('hex');
}

export function matchesTempPasswordHash(pepper: string, uuid: string, password: string, storedHash: string) {
  const expected = String(storedHash || '');
  if (!expected) return false;
  const actual = Buffer.from(hashTempPassword(pepper, uuid, password), 'hex');
  const target = Buffer.from(expected, 'hex');
  return actual.length === target.length && crypto.timingSafeEqual(actual, target);
}

/** 自有设备登录后免临时密码连接用的短时票据，不落库、不可当长期密码使用。 */
export function createConnectTicket(options: {
  secret: string;
  uuid: string;
  ttlSeconds: number;
  nowSeconds?: number;
}) {
  const ttl = Math.max(30, Math.min(3600, Math.floor(Number(options.ttlSeconds) || 300)));
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const expires = now + ttl;
  const signature = crypto
    .createHmac('sha256', options.secret)
    .update(`connect:${options.uuid}:${expires}`)
    .digest('base64url');
  return `dc1.${expires}.${signature}`;
}

export function verifyConnectTicket(options: {
  secret: string;
  uuid: string;
  ticket: string;
  nowSeconds?: number;
}) {
  const parts = String(options.ticket || '').split('.');
  if (parts.length !== 3 || parts[0] !== 'dc1') return false;
  const expires = Number(parts[1]);
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!Number.isInteger(expires) || expires <= now) return false;
  const expected = crypto
    .createHmac('sha256', options.secret)
    .update(`connect:${options.uuid}:${expires}`)
    .digest('base64url');
  const actual = Buffer.from(parts[2]);
  const target = Buffer.from(expected);
  return actual.length === target.length && crypto.timingSafeEqual(actual, target);
}

export function isDeviceQuotaExceeded(currentCount: number, deviceLimit: number) {
  return Math.max(0, Number(currentCount) || 0) >= Math.max(1, Number(deviceLimit) || 1);
}

export function isTempPasswordDue(row: any, nowMs = Date.now()) {
  if (!row || row.temp_rule !== 'timed' || !row.temp_next_rotate_at) return false;
  return new Date(row.temp_next_rotate_at).getTime() <= nowMs;
}
