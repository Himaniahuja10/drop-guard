const router = require('express').Router();
const ctrl = require('../controllers/notification.controller');
const { authenticate } = require('../middleware/auth');

router.get('/mine', authenticate, ctrl.mine);

module.exports = router;
