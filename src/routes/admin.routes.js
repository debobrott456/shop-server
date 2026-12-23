const router = require('express').Router();
const { verifyAdmin } = require('../middleware/auth.middleware');
const {
  getStats,
  getUsers,
  changeUserRole,
  toggleBlockUser,
  getAllOrders,
  getAllProducts,
} = require('../controllers/admin.controller');

router.get('/stats', verifyAdmin, getStats);
router.get('/users', verifyAdmin, getUsers);
router.patch('/users/:id/role', verifyAdmin, changeUserRole);
router.patch('/users/:id/block', verifyAdmin, toggleBlockUser);
router.get('/orders', verifyAdmin, getAllOrders);
router.get('/products', verifyAdmin, getAllProducts);

module.exports = router;
