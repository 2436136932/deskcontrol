import { ParameterizedContext } from 'koa';

import { COMMON_HTTP_CODE } from '@/constant';
import { CustomError } from '@/model/customError.model';

// 只保留 DeskControl 自身的账户、设备与版本检查接口；具体身份校验在各控制器内完成。
const API_PREFIX_WHITELIST = ['/dc/', '/desk_version/', '/desk_user/'];

export const apiBeforeVerify = async (ctx: ParameterizedContext, next) => {
  const path = ctx.request.path;
  const allowed =
    path === '/' ||
    API_PREFIX_WHITELIST.some((prefix) => path === prefix.slice(0, -1) || path.startsWith(prefix));
  if (!allowed) {
    throw new CustomError('接口不存在', COMMON_HTTP_CODE.notFound, COMMON_HTTP_CODE.notFound);
  }
  await next();
};
