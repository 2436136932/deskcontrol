import Router from 'koa-router';

import adminController from '@/controller/admin.controller';

const adminRouter = new Router({ prefix: '/admin' });

adminRouter.get('/devices', adminController.list);
adminRouter.post('/auth/login', adminController.login);
adminRouter.get('/auth/session', adminController.session);
adminRouter.put('/auth/credentials', adminController.changeCredentials);
adminRouter.put('/devices/:uuid/remark', adminController.updateRemark);
adminRouter.put('/devices/:uuid/status', adminController.updateStatus);
adminRouter.post('/devices/:uuid/kick', adminController.kick);

export default adminRouter;
