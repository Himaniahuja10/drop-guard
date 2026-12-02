const router = require('express').Router();
const ctrl = require('../controllers/analytics.controller');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/overview', authenticate, authorize('staff', 'admin'), ctrl.overview);

module.exports = router;
