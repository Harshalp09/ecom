const express = require('express');
const router = express.Router();
const cartController = require('../controllers/cartController');
const { apiAuth } = require('../middleware/auth');

// Get user's cart
router.get('/', apiAuth, cartController.getCart);

// Add item to cart
router.post('/', apiAuth, cartController.addToCart);

// Update cart item quantity
router.put('/:productId', apiAuth, cartController.updateCartItem);

// Remove item from cart
router.delete('/:productId', apiAuth, cartController.removeCartItem);

// Clear cart
router.delete('/', apiAuth, cartController.clearCart);

// Test endpoint for debugging
router.get('/test', (req, res) => {
  res.json({ success: true, message: 'Cart routes are working' });
});

module.exports = router;