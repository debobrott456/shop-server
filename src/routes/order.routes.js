const router = require('express').Router();
const { verifyJWT, verifyAdmin, verifySeller } = require('../middleware/auth.middleware');
const {
  createOrder,
  getMyOrders,
  getOrder,
  updateOrderStatus,
  getSellerOrders,
} = require('../controllers/order.controller');

router.post('/', verifyJWT, createOrder);
router.get('/my', verifyJWT, getMyOrders);
router.get('/seller/mine', verifySeller, getSellerOrders);
router.get('/:id', verifyJWT, getOrder);
router.patch('/:id/status', verifySeller, updateOrderStatus);

module.exports = router;
