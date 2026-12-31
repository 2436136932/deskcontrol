import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

import {
  buildTurnIceServers,
  createConnectTicket,
  createTurnCredential,
  evaluateLoginFailure,
  hashTempPassword,
  isDeviceQuotaExceeded,
  isTempPasswordDue,
  matchesTempPasswordHash,
  verifyConnectTicket,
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

test('TURN 临时凭据绑定主体与过期时间，不泄露静态密钥', () => {
  const secret = 'unit-test-static-auth-secret';
  const now = 1_800_000_000;
  const servers = buildTurnIceServers(['turn:example.test:3478?transport=udp'], secret, 900, 'dABC123', now);
  assert.equal(servers.length, 1);
  const [server] = servers;
  assert.equal(server.username, `${now + 900}:dABC123`);
  const expected = crypto.createHmac('sha1', secret).update(server.username).digest('base64');
  assert.equal(server.credential, expected);
  assert.notEqual(server.credential, secret);
  assert.equal(JSON.stringify(server).includes(secret), false);
  assert.equal(buildTurnIceServers([], secret, 900, 'dABC123').length, 0);
  assert.equal(buildTurnIceServers(['turn:example.test:3478'], '', 900, 'dABC123').length, 0);
  assert.equal(buildTurnIceServers(['turn:example.test:3478'], secret, 900, '').length, 0);
  const other = createTurnCredential({ secret, ttlSeconds: 900, subject: 'u7', nowSeconds: now });
  assert.equal(other.username, `${now + 900}:u7`);
  assert.notEqual(other.credential, server.credential);
});

test('临时密码哈希绑定 uuid 与 pepper，且比对使用恒定时间', () => {
  const pepper = 'unit-test-pepper';
  const hash = hashTempPassword(pepper, 'deviceA', 'Abcd2345');
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(hashTempPassword(pepper, 'deviceA', 'Abcd2345'), hash);
  assert.equal(hashTempPassword(pepper, 'deviceB', 'Abcd2345') === hash, false);
  assert.equal(hashTempPassword('other-pepper', 'deviceA', 'Abcd2345') === hash, false);
  assert.equal(matchesTempPasswordHash(pepper, 'deviceA', 'Abcd2345', hash), true);
  assert.equal(matchesTempPasswordHash(pepper, 'deviceA', 'Abcd2346', hash), false);
  assert.equal(matchesTempPasswordHash(pepper, 'deviceB', 'Abcd2345', hash), false);
  assert.equal(matchesTempPasswordHash(pepper, 'deviceA', 'Abcd2345', ''), false);
  assert.equal(matchesTempPasswordHash(pepper, 'deviceA', 'Abcd2345', 'not-a-hex-hash'), false);
});

test('自有设备连接票据不可伪造、不可过期复用，也不能跨设备使用', () => {
  const secret = 'unit-test-jwt-secret';
  const now = 1_800_000_000;
  const ticket = createConnectTicket({ secret, uuid: 'deviceA', ttlSeconds: 300, nowSeconds: now });
  assert.match(ticket, /^dc1\.\d+\.[A-Za-z0-9_-]+$/);
  assert.equal(verifyConnectTicket({ secret, uuid: 'deviceA', ticket, nowSeconds: now + 299 }), true);
  assert.equal(verifyConnectTicket({ secret, uuid: 'deviceA', ticket, nowSeconds: now + 300 }), false);
  assert.equal(verifyConnectTicket({ secret, uuid: 'deviceB', ticket, nowSeconds: now }), false);
  assert.equal(verifyConnectTicket({ secret: 'other-secret', uuid: 'deviceA', ticket, nowSeconds: now }), false);
  assert.equal(verifyConnectTicket({ secret, uuid: 'deviceA', ticket: `${ticket}x`, nowSeconds: now }), false);
  assert.equal(verifyConnectTicket({ secret, uuid: 'deviceA', ticket: 'dc1.abc.def', nowSeconds: now }), false);
  assert.equal(verifyConnectTicket({ secret, uuid: 'deviceA', ticket: 'plain-password', nowSeconds: now }), false);
});
