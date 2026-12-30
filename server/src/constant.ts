import path from 'path';

export enum PROJECT_ENV_ENUM {
  development = 'development',
  beta = 'beta',
  prod = 'prod',
  test = 'test',
}

export const PROJECT_NAME = process.env.NODE_APP_RELEASE_PROJECT_NAME || 'deskcontrol-server';
export const PROJECT_ENV = (process.env.NODE_APP_RELEASE_PROJECT_ENV || process.env.NODE_ENV || 'development') as PROJECT_ENV_ENUM;
export const PROJECT_PORT = process.env.NODE_APP_RELEASE_PROJECT_PORT || '4300';
export const PROJECT_INIT_MYSQL = process.env.NODE_APP_INIT_MYSQL as string;
export const CORS_ALLOW_ORIGIN: string | string[] = process.env.DC_CORS_ALLOW_ORIGIN
  ? process.env.DC_CORS_ALLOW_ORIGIN.split(',').map((v) => v.trim()).filter(Boolean)
  : '*';

const publicRoot = PROJECT_ENV === PROJECT_ENV_ENUM.prod ? 'dist' : 'src';
export const STATIC_DIR = path.join(process.cwd(), publicRoot, 'public');
export const UPLOAD_DIR = path.join(process.cwd(), publicRoot, 'upload');

export const COMMON_ERROR_CODE = {
  serverError: 10000,
  errStatusCode: 1003,
};

export const COMMON_HTTP_CODE = {
  success: 200,
  apiCache: 304,
  paramsError: 400,
  unauthorized: 401,
  forbidden: 403,
  notFound: 404,
  methodNotAllowed: 405,
  serverError: 500,
};

export const COMMON_ERROE_MSG = {
  paramsError: '参数错误！',
  unauthorized: '未授权！',
  forbidden: '权限不足！',
  notFound: '未找到！',
  serverError: '服务器错误！',
};

export const COMMON_SUCCESS_MSG = {
  GET: '获取成功！',
  POST: '新增成功！',
  PUT: '修改成功！',
  DELETE: '删除成功！',
  loginSuccess: '登录成功！',
};

export const REDIS_PREFIX_ENV = `${PROJECT_NAME}-${PROJECT_ENV}-`;

export const REDIS_PREFIX = {
  deskUserUuid: `${REDIS_PREFIX_ENV}deskUserUuid___`,
  deskUserSocketId: `${REDIS_PREFIX_ENV}deskUserSocketId___`,
};
