const Cart = require('../models/Cart');

exports.getCart = async (req, res) => {
  try {
    console.log('=== BACKEND CART DEBUG ===');
    
    // Get user ID from token - handle both possible field names
    const userId = req.user.userId || req.user.id;
    console.log('User ID from token:', userId);
    
    if (!userId) {
      console.log('No user ID in token');
      return res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
    }
    
    const cartItems = await Cart.getByUserId(userId);
    console.log('Cart items from database:', cartItems);
    
    if (!cartItems || cartItems.length === 0) {
      console.log('Cart is empty in database');
      return res.status(400).json({ 
        success: false, 
        message: 'Your cart is empty' 
      });
    }
    
    // Calculate total
    let total = 0;
    cartItems.forEach(item => {
      total += parseFloat(item.price) * item.quantity;
    });
    
    console.log('Cart total:', total);
    
    // Ensure cart items have all required fields
    const formattedCartItems = cartItems.map(item => ({
      id: item.id,
      product_id: item.product_id,
      name: item.name,
      price: parseFloat(item.price),
      image_url: item.image_url,
      quantity: parseInt(item.quantity)
    }));
    
    console.log('Formatted cart items:', formattedCartItems);
    
    res.status(200).json({ 
      success: true, 
      cartItems: formattedCartItems, 
      total: total 
    });
    
  } catch (error) {
    console.error('Backend cart error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch cart: ' + error.message 
    });
  } finally {
    console.log('=== END BACKEND CART DEBUG ===');
  }
};

exports.addToCart = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const { productId, quantity = 1 } = req.body;
    
    console.log('Adding to cart:', { userId, productId, quantity });
    
    await Cart.addItem(userId, productId, quantity);
    
    res.status(200).json({ success: true, message: 'Item added to cart' });
  } catch (error) {
    console.error('Add to cart error:', error);
    res.status(500).json({ success: false, message: 'Failed to add item to cart' });
  }
};

exports.updateCartItem = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const { productId } = req.params;
    const { quantity } = req.body;
    
    console.log('Updating cart item:', { userId, productId, quantity });
    
    await Cart.updateQuantity(userId, productId, quantity);
    
    res.status(200).json({ success: true, message: 'Cart item updated' });
  } catch (error) {
    console.error('Update cart item error:', error);
    res.status(500).json({ success: false, message: 'Failed to update cart item' });
  }
};

exports.removeCartItem = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const { productId } = req.params;
    
    console.log('Removing cart item:', { userId, productId });
    
    await Cart.removeItem(userId, productId);
    
    res.status(200).json({ success: true, message: 'Item removed from cart' });
  } catch (error) {
    console.error('Remove cart item error:', error);
    res.status(500).json({ success: false, message: 'Failed to remove item from cart' });
  }
};

exports.clearCart = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    
    console.log('Clearing cart for user:', userId);
    
    await Cart.clear(userId);
    
    res.status(200).json({ success: true, message: 'Cart cleared' });
  } catch (error) {
    console.error('Clear cart error:', error);
    res.status(500).json({ success: false, message: 'Failed to clear cart' });
  }
};