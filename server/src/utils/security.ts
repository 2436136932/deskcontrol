import crypto from 'crypto';

export function evaluateLoginFailure(count: number, maxAttempts: number, lockMinutes: number) {
  const attempts = Math.max(1, Math.floor(Number(maxAttempts) || 5));
  const minutes = Math.max(1, Math.floor(Number(lockMinutes) || 15));
  const total = Math.max(0, Math.floor(Number(count) || 0));
  if (total >= attempts) return { locked: true, remaining: 0, lockSeconds: minutes * 60 };
  return { locked: false, remaining: attempts - total, lockSeconds: 0 };
}

/** coturn use-auth-secret: username = <expires>:<nonce>, credential = base64(HMAC-SHA1(secret, username)). */
export function createTurnCredential(options: { secret: string; ttlSeconds: number; nowSeconds?: number; nonce?: string }) {
  const ttl = Math.max(60, Math.min(86400, Math.floor(Number(options.ttlSeconds) || 3600)));
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const nonce = options.nonce || crypto.randomBytes(6).toString('hex');
  const expires = now + ttl;
  const username = `${expires}:${nonce}`;
  const credential = crypto.createHmac('sha1', options.secret).update(username).digest('base64');
  return { username, credential, expires, ttl };
}

export function buildTurnIceServers(urls: string[], staticSecret: string, ttlSeconds: number, nowSeconds?: number) {
  if (!urls.length || !staticSecret) return [];
  const generated = createTurnCredential({ secret: staticSecret, ttlSeconds, nowSeconds });
  return [{ urls, username: generated.username, credential: generated.credential }];
}

export function isDeviceQuotaExceeded(currentCount: number, deviceLimit: number) {
  return Math.max(0, Number(currentCount) || 0) >= Math.max(1, Number(deviceLimit) || 1);
}

export function isTempPasswordDue(row: any, nowMs = Date.now()) {
  if (!row || row.temp_rule !== 'timed' || !row.temp_next_rotate_at) return false;
  return new Date(row.temp_next_rotate_at).getTime() <= nowMs;
}
