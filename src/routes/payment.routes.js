const router = require('express').Router();
const { verifyJWT } = require('../middleware/auth.middleware');
const { createPaymentIntent, handleWebhook, confirmPayment } = require('../controllers/payment.controller');

// Webhook must be raw body — registered before json middleware in index.js
router.post('/webhook', handleWebhook);

router.post('/create-intent', verifyJWT, createPaymentIntent);
router.post('/confirm/:orderId', verifyJWT, confirmPayment);

module.exports = router;
