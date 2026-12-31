import Router from 'koa-router';

import accountController from '@/controller/account.controller';

const router = new Router({ prefix: '/dc' });

router.get('/server/info', accountController.serverInfo);
router.post('/turn/credentials', accountController.turnCredentials);
router.post('/auth/register', accountController.register);
router.post('/auth/login', accountController.login);
router.post('/auth/logout', accountController.logout);
router.get('/auth/me', accountController.me);
router.put('/auth/password', accountController.changePassword);
router.get('/devices', accountController.listDevices);
router.post('/devices/bind', accountController.bindDevice);
router.post('/devices/:uuid/connect', accountController.connectOwned);
router.put('/devices/:uuid', accountController.renameOwned);
router.delete('/devices/:uuid', accountController.unlinkOwned);
router.post('/devices/:uuid/presence', accountController.pingOwned);
router.delete('/devices/:uuid/presence', accountController.clearOwnedPresence);

router.get('/temp/status', accountController.tempStatus);
router.put('/temp/config', accountController.updateTempConfig);

router.post('/admin/auth/login', accountController.adminLogin);
router.get('/admin/auth/session', accountController.adminSession);
router.post('/admin/auth/logout', accountController.adminLogout);
router.put('/admin/auth/password', accountController.adminChangePassword);
router.get('/admin/settings', accountController.adminGetSettings);
router.put('/admin/settings', accountController.adminUpdateSettings);
router.get('/admin/system/overview', accountController.adminSystemOverview);
router.get('/admin/system/logs', accountController.adminSystemLogs);
router.post('/admin/system/cleanup', accountController.adminSystemCleanup);
router.get('/admin/users', accountController.adminUsers);
router.post('/admin/users', accountController.adminCreateUser);
router.put('/admin/users/:id', accountController.adminUpdateUser);
router.put('/admin/users/:id/password', accountController.adminResetPassword);
router.delete('/admin/users/:id', accountController.adminDeleteUser);
router.get('/admin/devices', accountController.adminDevices);
router.put('/admin/devices/:uuid', accountController.adminUpdateDevice);
router.post('/admin/devices/:uuid/kick', accountController.adminKickDevice);
router.delete('/admin/devices/:uuid', accountController.adminDeleteDevice);
router.post('/admin/devices/cleanup-legacy', accountController.adminCleanupLegacyDevices);

export default router;
