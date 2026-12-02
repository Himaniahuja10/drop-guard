const router = require('express').Router();
const ctrl = require('../controllers/package.controller');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);

// Static paths first so they are not captured by "/:id"
router.get('/pending', authorize('staff', 'admin'), ctrl.getPending);
router.post('/verify-pickup', authorize('staff', 'admin'), ctrl.verifyPickup);

router.post('/', authorize('staff', 'admin'), ctrl.createPackage);
router.get('/', ctrl.listPackages); // residents are auto-limited to their own

router.get('/:id', ctrl.getPackage);
router.get('/:id/history', ctrl.getHistory);
router.post('/:id/pickup-qr', authorize('resident'), ctrl.generatePickupQr);

module.exports = router;
