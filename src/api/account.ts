export interface ServerInfo {
  serverId: string;
  name: string;
  apiVersion: string;
  registrationEnabled: boolean;
  accountDevices: string[];
  iceServers: any[];
}

export class AccountApiError extends Error {
  status: number;
  code: number;
  constructor(message: string, status = 0, code = status) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function normalizeServerUrl(input: string) {
  let value = String(input || '').trim();
  if (!value) throw new AccountApiError('请输入云服务器地址');
  if (!/^[a-z]+:\/\//i.test(value)) value = `https://${value}`;
  let url: URL;
  try {
    url = new URL(value);
  } catch (error) {
    throw new AccountApiError('服务器地址格式不正确');
  }
  if (!['https:', 'http:'].includes(url.protocol)) {
    throw new AccountApiError('服务器地址只支持 https:// 或 http://');
  }
  if (!url.hostname || url.username || url.password) {
    throw new AccountApiError('请输入有效的服务器地址');
  }
  return url.origin;
}

export function apiBaseFromOrigin(origin: string) {
  return `${String(origin).replace(/\/+$/, '')}/api`;
}

export async function accountRequest<T = any>(
  origin: string,
  path: string,
  options: {
    method?: string;
    body?: any;
    token?: string;
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 12000);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers || {}),
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  try {
    const response = await fetch(`${apiBaseFromOrigin(origin)}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
      cache: 'no-store',
    });
    let payload: any = null;
    try {
      payload = await response.json();
    } catch (error) {
      payload = null;
    }
    if (!response.ok || (payload && payload.code !== undefined && payload.code !== 200)) {
      throw new AccountApiError(
        payload?.message || `服务器请求失败 (${response.status})`,
        response.status,
        Number(payload?.code || response.status)
      );
    }
    return payload?.data as T;
  } catch (error: any) {
    if (error instanceof AccountApiError) throw error;
    if (error?.name === 'AbortError') throw new AccountApiError('连接服务器超时，请检查地址和网络');
    throw new AccountApiError('无法连接该服务器，请检查地址、HTTPS 证书和网络');
  } finally {
    clearTimeout(timer);
  }
}

export function discoverServer(origin: string) {
  return accountRequest<ServerInfo>(origin, '/dc/server/info', { timeoutMs: 9000 });
}

export async function uploadTempPing(uuid: string, body: any, token: string, origin: string) {
  return accountRequest(origin, `/dc/devices/${encodeURIComponent(uuid)}/presence`, {
    method: 'POST',
    token,
    body,
  });
}
