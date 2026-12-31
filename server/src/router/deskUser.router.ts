import Router from 'koa-router';

import legacyController from '@/controller/legacy.controller';

// Client v1.2.0 remote-control dialog still calls these legacy device endpoints.
const router = new Router({ prefix: '/desk_user' });

router.get('/find_receiver_by_uuid', legacyController.findReceiverByUuid);
router.post('/login', legacyController.login);
router.post('/link_verify', legacyController.linkVerify);
router.post('/create', legacyController.create);
router.post('/delete_identity', legacyController.deleteIdentity);
router.put('/update_by_uuid', legacyController.updateByUuid);

export default router;
