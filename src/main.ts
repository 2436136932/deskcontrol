import '@/assets/css/main.scss';

const appTarget = (import.meta as any).env?.VITE_APP_TARGET || '';
const hasNativeShell =
  typeof window !== 'undefined' &&
  Boolean((window as any).electronAPI?.ipcRenderer || (window as any).DeskControlApp);
const isHttpBrowser =
  typeof location !== 'undefined' && ['http:', 'https:'].includes(location.protocol);
const isWebAdmin =
  appTarget === 'web-admin' ||
  (!appTarget && !hasNativeShell && isHttpBrowser);

async function bootstrap() {
  if (isWebAdmin) {
    // Web 浏览器统一进入管理员后台，只展示全部设备与账号管理；
    // Electron 与 Android 原生壳仍加载客户端主控界面。
    await import('./admin-main');
    return;
  }
  const [{ createApp }, { i18n }, { default: router }, { default: store }] =
    await Promise.all([
      import('vue'),
      import('@/hooks/use-i18n'),
      import('@/router/index'),
      import('@/store/index'),
    ]);
  const { default: App } = await import('./App.vue');
  const app = createApp(App);
  app.use(store);
  app.use(router);
  app.use(i18n);
  app.mount('#app');
}

bootstrap();
