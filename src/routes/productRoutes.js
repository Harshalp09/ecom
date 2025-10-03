const express = require('express');
const router = express.Router();
const productController = require('../controllers/productController');
const auth = require('../middleware/auth');

router.get('/', productController.getAllProducts);
router.get('/:id', productController.getProductById);
router.get('/category/:categoryId', productController.getProductsByCategory);
router.post('/', auth.apiAuth, productController.createProduct);
router.put('/:id', auth.apiAuth, productController.updateProduct);
router.delete('/:id', auth.apiAuth, productController.deleteProduct);

module.exports = router;