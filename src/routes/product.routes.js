const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate.middleware');
const { verifyJWT, verifySeller } = require('../middleware/auth.middleware');
const {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  getSellerProducts,
} = require('../controllers/product.controller');

const productValidation = [
  body('name').trim().notEmpty().withMessage('Product name required'),
  body('description').trim().notEmpty().withMessage('Description required'),
  body('price').isFloat({ min: 0 }).withMessage('Price must be a non-negative number'),
  body('category').notEmpty().withMessage('Category required'),
  body('stock').isInt({ min: 0 }).withMessage('Stock must be a non-negative integer'),
];

router.get('/', getProducts);
router.get('/seller/mine', verifySeller, getSellerProducts);
router.get('/:id', getProduct);
router.post('/', verifySeller, productValidation, validate, createProduct);
router.put('/:id', verifySeller, productValidation, validate, updateProduct);
router.delete('/:id', verifySeller, deleteProduct);

module.exports = router;
