const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');
const auth = require('../middleware/auth');

// Create order
router.post('/', auth.apiAuth, orderController.createOrder);

// Verify payment
router.post('/verify-payment', auth.apiAuth, orderController.verifyPayment);

// Get user orders
router.get('/user', auth.apiAuth, orderController.getUserOrders);

// Get order stats
router.get('/stats', auth.apiAuth, orderController.getOrderStats);

// Get recent orders
router.get('/recent', auth.apiAuth, orderController.getRecentOrders);

// Test endpoint for order stats
router.get('/test-stats', async (req, res) => {
  try {
    const pool = require('../config/db');
    
    const [totalRevenue] = await pool.query(
      'SELECT SUM(total_amount) as total FROM orders WHERE status != "Cancelled"'
    );
    
    const [totalOrders] = await pool.query(
      'SELECT COUNT(*) as total FROM orders'
    );
    
    const [totalCustomers] = await pool.query(
      'SELECT COUNT(DISTINCT user_id) as total FROM orders'
    );
    
    const [totalSales] = await pool.query(
      'SELECT COUNT(*) as total FROM orders WHERE status = "Completed"'
    );
    
    const stats = {
      totalRevenue: totalRevenue[0].total || 0,
      totalOrders: totalOrders[0].total || 0,
      totalCustomers: totalCustomers[0].total || 0,
      totalSales: totalSales[0].total || 0
    };
    
    res.status(200).json({ success: true, stats });
  } catch (error) {
    console.error('Test stats error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;