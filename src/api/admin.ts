import { accountRequest, normalizeServerUrl } from '@/api/account';

const TOKEN_KEY = 'deskcontrol_admin_token_v11';
const ORIGIN_KEY = 'deskcontrol_admin_origin_v11';

export function adminOrigin() {
  if (typeof location !== 'undefined' && ['https:', 'http:'].includes(location.protocol)) {
    return location.origin;
  }
  const saved = localStorage.getItem(ORIGIN_KEY);
  if (saved) return saved;
  return '';
}

export function setAdminOrigin(input: string) {
  const origin = normalizeServerUrl(input);
  localStorage.setItem(ORIGIN_KEY, origin);
  return origin;
}

export function getAdminToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setAdminToken(token: string) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function adminRequest<T = any>(
  path: string,
  options: { method?: string; body?: any; origin?: string; token?: string; timeoutMs?: number } = {}
) {
  const token = options.token === undefined ? getAdminToken() : options.token;
  const origin = options.origin || adminOrigin();
  if (!origin) return Promise.reject(new Error('请先填写服务器地址'));
  return accountRequest<T>(origin, `/dc/admin${path}`, {
    method: options.method,
    body: options.body,
    token,
    timeoutMs: options.timeoutMs || 15000,
  });
}
