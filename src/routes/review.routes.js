const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate.middleware');
const { verifyJWT, verifyAdmin } = require('../middleware/auth.middleware');
const { createReview, getProductReviews, deleteReview } = require('../controllers/review.controller');

router.post(
  '/',
  verifyJWT,
  [
    body('productId').notEmpty().withMessage('Product ID required'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1–5'),
    body('comment').trim().notEmpty().withMessage('Comment required'),
  ],
  validate,
  createReview
);

router.get('/:productId', getProductReviews);
router.delete('/:id', verifyJWT, deleteReview);

module.exports = router;
