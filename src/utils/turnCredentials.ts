import { accountRequest } from '@/api/account';
import {
  COTURN_CREDENTIAL,
  COTURN_URL,
  COTURN_USERNAME,
} from '@/constant';
import { useAccountStore } from '@/store/account';
import { getAxiosBaseUrl } from '@/utils/localStorage/app';

export type TurnAuth = {
  uuid?: string;
  password?: string;
  hostToken?: string;
};

type CacheEntry = {
  key: string;
  iceServers: any[];
  expiresAt: number;
};

let cache: CacheEntry | null = null;
let inflight: { key: string; promise: Promise<any[]> } | null = null;

function resolveOrigin() {
  try {
    const accountStore = useAccountStore();
    if (accountStore.active?.origin) return accountStore.active.origin;
  } catch (error) {
    // store 尚未就绪时回退到本地保存的服务器地址
  }
  const base = getAxiosBaseUrl();
  if (base) return String(base).replace(/\/api\/?$/, '');
  return '';
}

/** 仅在本地显式配置了静态 TURN 时作为回退，正常链路都走鉴权后的短时凭据。 */
export function staticIceServers() {
  if (!COTURN_URL) return [];
  return [
    {
      urls: COTURN_URL,
      username: COTURN_USERNAME,
      credential: COTURN_CREDENTIAL,
    },
  ];
}

/**
 * 在发起/接受连接前按当前身份向服务端换取短时 TURN 凭据，
 * 缓存到过期前 60 秒；服务端不可用时退回本地静态配置，保证同网段仍可直连。
 */
export async function getTurnIceServers(auth: TurnAuth): Promise<any[]> {
  const origin = resolveOrigin();
  const uuid = String(auth?.uuid || '').trim();
  const password = String(auth?.password || '');
  const hostToken = String(auth?.hostToken || '');
  if (!origin || !uuid || (!password && !hostToken)) return staticIceServers();
  const key = `${origin}|${uuid}|${hostToken ? 'host' : 'pwd'}`;
  const now = Date.now();
  if (cache && cache.key === key && cache.expiresAt - 60000 > now) {
    return cache.iceServers;
  }
  if (inflight && inflight.key === key) return inflight.promise;

  const promise = (async () => {
    try {
      const headers: Record<string, string> = {};
      const body: any = { uuid };
      if (hostToken) headers['X-DeskControl-Host'] = hostToken;
      else body.password = password;
      const data = await accountRequest(origin, '/dc/turn/credentials', {
        method: 'POST',
        body,
        headers,
        timeoutMs: 8000,
      });
      const iceServers = Array.isArray(data?.iceServers) ? data.iceServers : [];
      const expiresAt =
        Number(data?.expiresAt || 0) * 1000 || now + 10 * 60 * 1000;
      cache = { key, iceServers, expiresAt };
      return iceServers;
    } catch (error) {
      console.error('获取 TURN 凭据失败，使用回退配置', error);
      return staticIceServers();
    } finally {
      if (inflight?.key === key) inflight = null;
    }
  })();
  inflight = { key, promise };
  return promise;
}
