const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const razorpay = require('../utils/razorpay');

exports.createOrder = async (req, res) => {
  try {
    console.log('=== ORDER CREATION DEBUG ===');
    
    // Fix: Use userId instead of id
    const userId = req.user.userId || req.user.id;
    console.log('Creating order for user:', userId);
    
    if (!userId) {
      return res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
    }
    
    const { shippingAddress } = req.body;
    console.log('Shipping address:', shippingAddress);
    
    // Validate shipping address
    if (!shippingAddress || shippingAddress.trim().length < 10) {
      return res.status(400).json({ 
        success: false, 
        message: 'Please provide a valid shipping address' 
      });
    }
    
    const cartItems = await Cart.getByUserId(userId);
    console.log('Cart items:', cartItems);
    
    if (cartItems.length === 0) {
      console.log('Cart is empty');
      return res.status(400).json({ 
        success: false, 
        message: 'Your cart is empty' 
      });
    }
    
    let totalAmount = 0;
    for (const item of cartItems) {
      totalAmount += item.price * item.quantity;
    }
    
    console.log('Total amount:', totalAmount);
  
    if (totalAmount < 300) {
      console.log('Total amount less than 300');
      return res.status(400).json({ 
        success: false, 
        message: 'You have to purchase products worth at least ₹300' 
      });
    }
    
    try {
      // Create Razorpay order
      const razorpayOrder = await razorpay.orders.create({
        amount: totalAmount * 100,
        currency: 'INR',
        receipt: `order_${Date.now()}`
      });
      
      console.log('Razorpay order created:', razorpayOrder.id);
      
      // Create order in database
      const orderId = await Order.create(
        userId, 
        totalAmount, 
        razorpayOrder.id, 
        razorpayOrder.id, // Also store razorpay_order_id
        shippingAddress
      );
      
      console.log('Order created with ID:', orderId);
      
      // Add order items
      for (const item of cartItems) {
        await Order.addOrderItem(
          orderId, 
          item.product_id, 
          item.quantity, 
          item.price
        );
        
        // Update product stock
        await Product.update(item.product_id, {
          stock: item.stock - item.quantity
        });
      }
      
      // Clear cart
      await Cart.clear(userId);
      
      res.status(201).json({
        success: true,
        orderId,
        razorpayOrderId: razorpayOrder.id,
        amount: totalAmount
      });
      
    } catch (razorpayError) {
      console.error('Razorpay error:', razorpayError);
      
      // Handle Razorpay specific errors
      if (razorpayError.error && razorpayError.error.description) {
        return res.status(400).json({
          success: false,
          message: `Payment processing error: ${razorpayError.error.description}`
        });
      }
      
      return res.status(500).json({
        success: false,
        message: 'Failed to process payment'
      });
    }
    
  } catch (error) {
    console.error('Order creation error:', error);
    
    // Handle specific database errors
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({
        success: false,
        message: 'Duplicate order detected'
      });
    }
    
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({
        success: false,
        message: 'Invalid user or product reference'
      });
    }
    
    if (error.code === 'ER_DATA_TRUNCATED') {
      return res.status(400).json({
        success: false,
        message: 'Invalid data format'
      });
    }
    
    res.status(500).json({ 
      success: false, 
      message: 'Failed to create order: ' + error.message 
    });
  } finally {
    console.log('=== END ORDER CREATION DEBUG ===');
  }
};

exports.verifyPayment = async (req, res) => {
  try {
    const { 
      razorpay_order_id, 
      razorpay_payment_id, 
      razorpay_signature,
      order_id 
    } = req.body;
    
    console.log('=== PAYMENT VERIFICATION DEBUG ===');
    console.log('Payment verification data:', { 
      razorpay_order_id, 
      razorpay_payment_id, 
      order_id 
    });
    
    // Validate required fields
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !order_id) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing payment verification data' 
      });
    }
    
    const generatedSignature = razorpay.generateSignature(
      razorpay_order_id + '|' + razorpay_payment_id,
      process.env.RAZORPAY_KEY_SECRET
    );
    
    console.log('Generated signature:', generatedSignature);
    console.log('Received signature:', razorpay_signature);
    
    if (generatedSignature !== razorpay_signature) {
      console.log('Signature verification failed');
      return res.status(400).json({ success: false, message: 'Payment verification failed' });
    }
    
    console.log('Signature verification successful');
    
    await Order.updateStatus(order_id, 'Completed');
    
    res.status(200).json({ success: true, message: 'Payment verified successfully' });
    
  } catch (error) {
    console.error('Payment verification error:', error);
    res.status(500).json({ success: false, message: 'Failed to verify payment' });
  } finally {
    console.log('=== END PAYMENT VERIFICATION DEBUG ===');
  }
};

exports.getUserOrders = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id;
    const orders = await Order.getByUserId(userId);
    
    res.status(200).json({ success: true, orders });
  } catch (error) {
    console.error('Get user orders error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch orders' });
  }
};

exports.getOrderStats = async (req, res) => {
  try {
    const stats = await Order.getStats();
    
    res.status(200).json({ success: true, stats });
  } catch (error) {
    console.error('Get order stats error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch order stats' });
  }
};

exports.getRecentOrders = async (req, res) => {
  try {
    const orders = await Order.getRecentOrders(10);
    
    res.status(200).json({ success: true, orders });
  } catch (error) {
    console.error('Get recent orders error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch recent orders' });
  }
};