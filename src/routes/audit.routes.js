const router = require('express').Router();
const ctrl = require('../controllers/audit.controller');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('admin'));
router.get('/', ctrl.list);
router.get('/actions', ctrl.actions);

module.exports = router;
