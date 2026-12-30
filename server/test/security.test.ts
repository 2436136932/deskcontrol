import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

import {
  buildTurnIceServers,
  createTurnCredential,
  evaluateLoginFailure,
  isDeviceQuotaExceeded,
  isTempPasswordDue,
} from '../src/utils/security';

test('登录失败达到配置次数后锁定指定分钟数', () => {
  assert.deepEqual(evaluateLoginFailure(1, 3, 10), { locked: false, remaining: 2, lockSeconds: 0 });
  assert.deepEqual(evaluateLoginFailure(2, 3, 10), { locked: false, remaining: 1, lockSeconds: 0 });
  assert.deepEqual(evaluateLoginFailure(3, 3, 10), { locked: true, remaining: 0, lockSeconds: 600 });
  assert.deepEqual(evaluateLoginFailure(9, 3, 10), { locked: true, remaining: 0, lockSeconds: 600 });
});

test('临时密码只对 timed 且已到期的设备触发轮换', () => {
  const now = Date.parse('2026-12-30T12:00:00Z');
  assert.equal(isTempPasswordDue({ temp_rule: 'manual' }, now), false);
  assert.equal(isTempPasswordDue({ temp_rule: 'after_connect', temp_next_rotate_at: '2026-12-30T11:00:00Z' }, now), false);
  assert.equal(isTempPasswordDue({ temp_rule: 'timed', temp_next_rotate_at: '2026-12-30T12:00:01Z' }, now), false);
  assert.equal(isTempPasswordDue({ temp_rule: 'timed', temp_next_rotate_at: '2026-12-30T12:00:00Z' }, now), true);
});

test('设备配额达到上限后拒绝新绑定，已有设备不自动删除', () => {
  assert.equal(isDeviceQuotaExceeded(4, 5), false);
  assert.equal(isDeviceQuotaExceeded(5, 5), true);
  assert.equal(isDeviceQuotaExceeded(8, 5), true);
});

test('serverInfo TURN 使用 HMAC 临时凭据且不泄露静态密钥', () => {
  const secret = 'unit-test-static-auth-secret';
  const now = 1_800_000_000;
  const servers = buildTurnIceServers(['turn:example.test:3478?transport=udp'], secret, 3600, now);
  assert.equal(servers.length, 1);
  const [server] = servers;
  assert.match(server.username, new RegExp(`^${now + 3600}:[a-f0-9]+$`));
  const expected = crypto.createHmac('sha1', secret).update(server.username).digest('base64');
  assert.equal(server.credential, expected);
  assert.notEqual(server.credential, secret);
  assert.equal(JSON.stringify(server).includes(secret), false);
  assert.equal(buildTurnIceServers([], secret, 3600).length, 0);
  assert.equal(buildTurnIceServers(['turn:example.test:3478'], '', 3600).length, 0);
  const other = createTurnCredential({ secret, ttlSeconds: 3600, nowSeconds: now });
  assert.notEqual(other.credential, server.credential);
});
