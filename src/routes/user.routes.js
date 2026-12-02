const router = require('express').Router();
const ctrl = require('../controllers/user.controller');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/residents', authenticate, authorize('staff', 'admin'), ctrl.searchResidents);
router.get('/staff', authenticate, authorize('admin'), ctrl.listStaff);
router.patch('/:id/active', authenticate, authorize('admin'), ctrl.setActive);

module.exports = router;
