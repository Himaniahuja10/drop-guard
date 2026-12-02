const router = require('express').Router();
const ctrl = require('../controllers/risk.controller');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/flagged', authenticate, authorize('staff', 'admin'), ctrl.listFlagged);

module.exports = router;
