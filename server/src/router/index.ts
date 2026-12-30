import Router from 'koa-router';

import { PROJECT_ENV, PROJECT_NAME } from '@/constant';
import { chalkINFO, chalkSUCCESS } from '@/utils/chalkTip';

import accountRouter from './account.router';
import deskUserRouter from './deskUser.router';
import deskVersionRouter from './deskVersion.router';

const router = new Router();

export function loadAllRoutes(app) {
  router.get('/', async (ctx, next) => {
    ctx.body = {
      message: `欢迎访问${PROJECT_NAME},当前环境是:${PROJECT_ENV},当前时间:${new Date().toLocaleString()}`,
    };
    await next();
  });
  app.use(router.routes()).use(router.allowedMethods());

  // 显式注册，禁止再通过扫描目录把遗留直播/支付等路由加载进来。
  const routes = [
    { name: 'account', router: accountRouter },
    { name: 'deskUser', router: deskUserRouter },
    { name: 'deskVersion', router: deskVersionRouter },
  ];
  routes.forEach(({ name, router: item }) => {
    app.use(item.routes()).use(item.allowedMethods());
    console.log(chalkINFO(`加载路由: ${name}`));
  });
  console.log(chalkSUCCESS('加载所有路由成功！'));
}
