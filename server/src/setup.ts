import Koa from 'koa';
import koaBody from 'koa-body';
import conditional from 'koa-conditional-get';
import etag from 'koa-etag';
import staticService from 'koa-static';

import { catchErrorMiddle, corsMiddle } from '@/app/app.middleware';
import errorHandler from '@/app/handler/error-handle';
import { apiBeforeVerify } from '@/app/verify.middleware';
import { connectWebSocket } from '@/config/websocket';
import { COMMON_HTTP_CODE, STATIC_DIR, UPLOAD_DIR } from '@/constant';
import { CustomError } from '@/model/customError.model';
import { loadAllRoutes } from '@/router';

export async function setupKoa({ port }) {
  const app = new Koa();
  app.proxy = true;
  app.use(catchErrorMiddle);
  app.use(
    koaBody({
      multipart: true,
      formidable: { uploadDir: UPLOAD_DIR, keepExtensions: true, maxFileSize: 20 * 1024 * 1024 },
      onError(err) {
        throw new CustomError(err.message, COMMON_HTTP_CODE.serverError, COMMON_HTTP_CODE.serverError);
      },
    })
  );
  app.use(staticService(STATIC_DIR, { maxage: 60 * 1000 }));
  app.use(conditional());
  app.use(etag());
  app.use(corsMiddle);
  app.on('error', errorHandler);
  app.use(apiBeforeVerify);
  loadAllRoutes(app);
  await new Promise<void>((resolve) => {
    const httpServer = app.listen(port, process.env.DC_BIND_HOST || '127.0.0.1', () => resolve());
    connectWebSocket(httpServer);
  });
}
