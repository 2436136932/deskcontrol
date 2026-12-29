// DeskControl cloud deployment configuration. Secrets are generated per deployment.
export const JWT_SECRET = process.env.DC_JWT_SECRET || 'change-me-in-deployment-env';
export const IP_URL = { tencent: { localIp: '127.0.0.1', serverIp: '127.0.0.1' }, ali: { localIp: '127.0.0.1', serverIp: '127.0.0.1' } };
export const IP_WHITE_LIST = ['127.0.0.1'];
export const QQ_CLIENT_ID = 'local-disabled';
export const QQ_CLIENT_SECRET = 'local-disabled';
export const QQ_REDIRECT_URI = 'http://127.0.0.1:4300/disabled';
export const WECHAT_APPID = 'local-disabled';
export const WECHAT_SECRET = 'local-disabled';
export const WECHAT_REDIRECT_URI = 'http://127.0.0.1:4300/disabled';
export const QINIU_ACCESSKEY = 'local-disabled';
export const QINIU_SECRETKEY = 'local-disabled';
export const QINIU_PILI_LIVE = { RTMPPublishDomain: '127.0.0.1', Hub: 'disabled', PublishKey: 'disabled' };
export const TENCENTCLOUD_APPID = 0;
export const TENCENTCLOUD_SECRETID = 'local-disabled';
export const TENCENTCLOUD_SECRETKEY = 'local-disabled';
export const TENCENTCLOUD_LIVE = { PushDomain: '127.0.0.1', PullDomain: '127.0.0.1', AppName: 'disabled', Key: 'disabled' };
export const MYSQL_CONFIG: any = process.env.DC_MYSQL_HOST ? { docker: {}, database: process.env.DC_MYSQL_DATABASE || 'deskcontrol', host: process.env.DC_MYSQL_HOST, port: Number(process.env.DC_MYSQL_PORT || 3306), username: process.env.DC_MYSQL_USERNAME || 'deskcontrol', password: process.env.DC_MYSQL_PASSWORD || '' } : { docker: {}, database: 'deskcontrol', host: '127.0.0.1', port: 3306, username: 'deskcontrol', password: '' };
export enum REDIS_DATABASE { blog, live }
export const REDIS_CONFIG: any = process.env.DC_REDIS_HOST ? { docker: {}, database: 0, socket: { port: Number(process.env.DC_REDIS_PORT || 6379), host: process.env.DC_REDIS_HOST }, username: undefined as any, password: process.env.DC_REDIS_PASSWORD || '' } : { docker: {}, database: 0, socket: { port: 6379, host: '127.0.0.1' }, username: undefined as any, password: '' }
export const SRS_CONFIG = { docker: { container: 'disabled', image: 'disabled', port: {}, volume: '' }, CANDIDATE: '127.0.0.1' };
export const RABBITMQ_CONFIG = { docker: { container: 'disabled', image: 'disabled', port: {} } };
export const ALIPAY_LIVE_CONFIG = { appId: 'local-disabled', privateKey: `-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCbKmB6yORsxO+Y
X9x+w9zHrAgmh05tskJk06vlKl/dh+9Sum5Q1g/9BR7spPJmVY/mbuGYRTKJSg4O
Hoa45L0t6iu02sLK79JqpB7lZ7XcvtWHbp3pkWB2QrBGqJHi8b30eyhGoRJMi9kf
qmbzXrwyj5nV55yAGY9I8lkmfJ17jT6XhDf6BPyAlDGENd9yVKaS4cRpntPhh/ln
c1nvRn16oHxEOtQ3Ph9Gj1P6CI5af34VhSf05dzzekNs6AS0Fi0YypfXpM+wNMZp
ZE8AUg4RoIXjdqDp7+CguQVqooWVDw9RPMWB5qinILZx22q1g3pADg9e/IimHDWv
iJU56EjdAgMBAAECggEAAVLQNdvmzuKzJHqU1+P1yyI1g5ad3aOqm0+O5MqCvNH/
AZajgD8DLeZQSDZz9tl9+7owZGsarj8adZZfEc6pqm2X59gB11dKVSyHMu+6hmJ+
UcRoxmg+CWQyOrgPXn8vXpl6U3fmPw7mUDXU4PiK5GeDKWbrV9Bf/4BJsGFZuocL
fgANnVakO+fvWwpzQ9ujOe7qt925ZJYt579qQis9/Ln3uu4ZXZrS1K4AnEX1/zcG
Ks0EPsX5vXzCGC+6V3brJDNoMY3+rerzLhcCQNqyJ2Xjax9oSoEVN7Z/F8SaJMyi
unHC3n9Vw9kb0AOx9ZXgiKy9uu92Gm0u+iS/TeHpYQKBgQDL7cm/G8lJbh7dZX3m
v5eZwoEf2LvD7yG0NrMGSVcOCUFAo4I4MWlUkAVkRzJCjPyNOpVBVz+oC6IKqxzv
eSidLdnEtMJEL3FcOeAVwT/yr3ATUo/pX3y0MqgJnByllgY5Y8IOqh1rni8KbKjv
VICzh21X+x7YrXKaSeVI+JFySQKBgQDCyRPzbBVtNhoTGcUcvGZ097JRxkQIBOnw
Cw1C5OeUGBcfvTFgKmGk7gdI3+ndWo3Bw/R1mIK1YW8VD7pawIiIiSTaBfJ3ZIof
+k58K9wQWXf5M46ZWxvUmFRkjwGQlc35nKdzZ34DP3/LkC9JymqtvRTaV98LKCi8
OG0Nryah9QKBgGhy95VBxxwsIfTlydGJKj3f6MEGAk39yjaCmblLkSIoTVqtJMJh
VICyb4CIEs8RZT101wOri3gn1Sw/rkdduBahaFue9a1020wQfJzH6VgE0ZOkAv/W
H4owM+8QHYAWUkPMu5VFPmJjl9ZwByrmDjFl2PRqM8dpNzydQqnYXq65AoGBAJeb
K/Ud3ft3zYmqWBoKpXBKzjcJqy/Wq0JTR8oWIgzJR05D0id4NTHKtk7JQNwxu/3h
h+bzgmCsamopKLG0A1DJ9a3gTR0SWtOS3f2VoZ30FQYYU9gW6q1ott7h06T2hC/Q
9yBCn/jlNpF5MuUrMCbz8UQUepzTcAk3neG1vsr1AoGADg6vD3iRMA6o8rCoXJWn
pzZ0TvRmf+4uFwPc0CPj2BswSAF/eitRrEoyKkwjHLdVP8XAD02XrFvU4Dx6QijG
perx3fXeb891+2fMSQVaiETgEkJwHPuxscAGT29HP787/NmMUAguOwLx9uQG6He3
EJHo8AL8aDdKDyV+xDULvLY=
-----END PRIVATE KEY-----
`, alipayPublicKey: `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAmypgesjkbMTvmF/cfsPc
x6wIJodObbJCZNOr5Spf3YfvUrpuUNYP/QUe7KTyZlWP5m7hmEUyiUoODh6GuOS9
LeortNrCyu/SaqQe5We13L7Vh26d6ZFgdkKwRqiR4vG99HsoRqESTIvZH6pm8168
Mo+Z1eecgBmPSPJZJnyde40+l4Q3+gT8gJQxhDXfclSmkuHEaZ7T4Yf5Z3NZ70Z9
eqB8RDrUNz4fRo9T+giOWn9+FYUn9OXc83pDbOgEtBYtGMqX16TPsDTGaWRPAFIO
EaCF43ag6e/goLkFaqKFlQ8PUTzFgeaopyC2cdtqtYN6QA4PXvyIphw1r4iVOehI
3QIDAQAB
-----END PUBLIC KEY-----
`, gateway: 'https://openapi.alipay.com/gateway.do' };
export const SERVER_LIVE = { PushDomain: 'rtmp://127.0.0.1:1935', PullDomain: 'http://127.0.0.1:8080', AppName: 'live' };
export const BILIBILI_LIVE_PUSH_KEY = '';
export const DOUYU_LIVE_PUSH_KEY = '';
export const HUYA_LIVE_PUSH_KEY = '';