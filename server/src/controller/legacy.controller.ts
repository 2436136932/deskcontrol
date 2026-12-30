import { ParameterizedContext } from 'koa';

import successHandler from '@/app/handler/success-handle';
import { COMMON_HTTP_CODE } from '@/constant';
import { CustomError } from '@/model/customError.model';
import deskUserModel from '@/model/deskUser.model';
import accountService from '@/service/account.service';

/**
 * v1.2.0 客户端仍用 /desk_user/* 完成临时密码直连校验和在线设备查找。
 * 这些兼容路由只复用新的账号服务与 Redis/数据库状态，不恢复遗留直播或权限模块。
 */
class LegacyController {
  private verify = async (ctx: ParameterizedContext, uuid: unknown, password: unknown) => {
    const safeUuid = String(uuid || '').trim();
    const safePassword = String(password || '');
    if (!safeUuid || !safePassword) return null;
    return accountService.verifyTempCredential(safeUuid, safePassword, ctx.ip || '');
  };

  linkVerify = async (ctx: ParameterizedContext, next) => {
    const { uuid, password } = ctx.request.body || {};
    const row = await this.verify(ctx, uuid, password);
    successHandler({ ctx, data: { code: row ? 1 : 2 } });
    await next();
  };

  login = async (ctx: ParameterizedContext, next) => {
    const { uuid, password } = ctx.request.body || {};
    if (!uuid || !password) {
      throw new CustomError('uuid和password不能为空', COMMON_HTTP_CODE.paramsError, COMMON_HTTP_CODE.paramsError);
    }
    const row = await this.verify(ctx, uuid, password);
    if (!row) {
      throw new CustomError('密码错误！', COMMON_HTTP_CODE.paramsError, COMMON_HTTP_CODE.paramsError);
    }
    successHandler({ ctx, data: { msg: '登录成功' } });
    await next();
  };

  findReceiverByUuid = async (ctx: ParameterizedContext, next) => {
    const uuid = String(ctx.query?.uuid || '');
    const receiver = uuid ? await accountService.getLegacyReceiver(uuid) : '';
    successHandler({ ctx, data: { receiver } });
    await next();
  };

  create = async (ctx: ParameterizedContext, next) => {
    const uuid = accountService.randomDevicePassword();
    const password = accountService.randomDevicePassword();
    const result = await deskUserModel.create({ uuid, password, status: 1 });
    const hostToken = await accountService.registerDeviceHost(uuid);
    const raw: any = typeof (result as any).toJSON === 'function' ? (result as any).toJSON() : result;
    successHandler({ ctx, data: { ...raw, hostToken } });
    await next();
  };

  updateByUuid = async (ctx: ParameterizedContext, next) => {
    throw new CustomError('请升级客户端后在本机设置中修改临时密码', 410, 410);
  };
}

export default new LegacyController();
