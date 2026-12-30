import { ParameterizedContext } from 'koa';

import { COMMON_ERROR_CODE, COMMON_ERROE_MSG, COMMON_HTTP_CODE, CORS_ALLOW_ORIGIN } from '@/constant';
import { CustomError } from '@/model/customError.model';
import { chalkERROR, chalkINFO, chalkSUCCESS } from '@/utils/chalkTip';

export const catchErrorMiddle = async (ctx: ParameterizedContext, next) => {
  try {
    const startTime = performance.now();
    await next();
    const duration = Math.floor(performance.now() - startTime);
    console.log(chalkINFO(`${ctx.method} ${ctx.path} ${ctx.status} ${duration}ms`));
    if (ctx.status === COMMON_HTTP_CODE.notFound || ctx.status === COMMON_HTTP_CODE.methodNotAllowed) {
      throw new CustomError(`接口不存在: ${ctx.method} ${ctx.path}`, ctx.status, ctx.status);
    }
  } catch (error: any) {
    if (ctx.path.includes('/socket.io/')) return;
    ctx.app.emit('error', error, ctx);
    if (!(error instanceof CustomError)) {
      console.log(chalkERROR(`服务器错误: ${error?.message || error}`));
      ctx.status = COMMON_HTTP_CODE.serverError;
      ctx.body = { code: COMMON_ERROR_CODE.serverError, message: COMMON_ERROE_MSG.serverError };
    }
  }
};

export const corsMiddle = async (ctx: ParameterizedContext, next) => {
  ctx.set('Access-Control-Allow-Headers', 'Content-Type, Content-Length, Authorization, Accept, X-Requested-With, X-DeskControl-Host');
  ctx.set('Access-Control-Allow-Methods', 'PUT, POST, GET, DELETE, OPTIONS');
  const origin = ctx.header.origin;
  if (origin && (CORS_ALLOW_ORIGIN === '*' || (Array.isArray(CORS_ALLOW_ORIGIN) && CORS_ALLOW_ORIGIN.includes(origin)))) {
    ctx.set('Access-Control-Allow-Origin', origin);
    ctx.set('Access-Control-Allow-Credentials', 'true');
  }
  if (ctx.method === 'OPTIONS') {
    ctx.status = 204;
    return;
  }
  await next();
  console.log(chalkSUCCESS(`${ctx.method} ${ctx.path} -> ${ctx.status}`));
};
