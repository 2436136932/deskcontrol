import '@/assets/css/main.scss';

const appTarget = (import.meta as any).env?.VITE_APP_TARGET || '';

async function bootstrap() {
  if (appTarget === 'web-admin') {
    // Web 管理端是独立入口，不加载手机或 Electron 主控界面。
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
