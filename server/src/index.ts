// 一定要将 import './init/alias' 放到最开头，因为它初始化了路径别名。
import './init/alias';
import './init/initFile';

import { performance } from 'perf_hooks';

import { connectMysql } from '@/config/mysql';
import { connectRedis } from '@/config/redis';
import { createRedisPubSub } from '@/config/redis/pub';
import { PROJECT_ENV, PROJECT_NAME, PROJECT_PORT } from '@/constant';
import { MYSQL_CONFIG } from '@/secret/secret';
import { getIpAddress } from '@/utils';
import { chalkERROR, chalkSUCCESS, chalkWARN } from '@/utils/chalkTip';

const start = performance.now();
async function main() {
  try {
    await Promise.all([connectMysql(), connectRedis(), createRedisPubSub()]);
    const { default: accountService } = await import('./service/account.service');
    await accountService.ensureSchema();
  } catch (error) {
    console.log(chalkERROR('mysql或redis初始化失败！'));
    console.log(error);
    process.exit(1);
  }
  try {
    const port = +PROJECT_PORT;
    await (await import('./setup')).setupKoa({ port });
    console.log();
    console.log(chalkWARN(`监听端口: ${port}`));
    console.log(chalkWARN(`项目名称: ${PROJECT_NAME}`));
    console.log(chalkWARN(`项目环境: ${PROJECT_ENV}`));
    console.log(chalkWARN(`mysql host: ${MYSQL_CONFIG.host}`));
    console.log(chalkWARN(`mysql数据库: ${MYSQL_CONFIG.database}`));
    getIpAddress().forEach((ip) => console.log(chalkSUCCESS(`http://${ip}:${port}/`)));
    console.log(chalkSUCCESS(`项目启动成功！耗时：${Math.floor(performance.now() - start)}ms`));
  } catch (error) {
    console.log(error);
    console.log(chalkERROR('项目启动失败！'));
  }
}

main();
