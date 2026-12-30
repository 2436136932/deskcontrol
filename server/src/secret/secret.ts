// DeskControl 仅保留 JWT、MySQL、Redis 三项运行配置；全部由部署环境注入。
export const JWT_SECRET = process.env.DC_JWT_SECRET || 'change-me-in-deployment-env';

export const MYSQL_CONFIG: any = process.env.DC_MYSQL_HOST
  ? {
      database: process.env.DC_MYSQL_DATABASE || 'deskcontrol',
      host: process.env.DC_MYSQL_HOST,
      port: Number(process.env.DC_MYSQL_PORT || 3306),
      username: process.env.DC_MYSQL_USERNAME || 'deskcontrol',
      password: process.env.DC_MYSQL_PASSWORD || '',
    }
  : {
      database: process.env.DC_MYSQL_DATABASE || 'deskcontrol',
      host: '127.0.0.1',
      port: 3306,
      username: process.env.DC_MYSQL_USERNAME || 'deskcontrol',
      password: process.env.DC_MYSQL_PASSWORD || '',
    };

export const REDIS_CONFIG: any = process.env.DC_REDIS_HOST
  ? {
      database: Number(process.env.DC_REDIS_DATABASE || 0),
      socket: {
        port: Number(process.env.DC_REDIS_PORT || 6379),
        host: process.env.DC_REDIS_HOST,
      },
      username: process.env.DC_REDIS_USERNAME || undefined,
      password: process.env.DC_REDIS_PASSWORD || '',
    }
  : {
      database: Number(process.env.DC_REDIS_DATABASE || 0),
      socket: { port: 6379, host: '127.0.0.1' },
      username: process.env.DC_REDIS_USERNAME || undefined,
      password: process.env.DC_REDIS_PASSWORD || '',
    };
