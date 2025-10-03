const pool = require('../config/db');

class Order {
  static async create(userId, totalAmount, paymentId, razorpayOrderId, shippingAddress) {
    try {
      console.log('=== ORDER MODEL CREATE DEBUG ===');
      console.log('Creating order with params:', { 
        userId, 
        totalAmount, 
        paymentId, 
        razorpayOrderId, 
        shippingAddress 
      });
      
      // Validate required parameters
      if (!userId || !totalAmount || !paymentId || !razorpayOrderId || !shippingAddress) {
        throw new Error('Missing required parameters for order creation');
      }
      
      // Validate data types
      if (isNaN(totalAmount) || totalAmount <= 0) {
        throw new Error('Invalid total amount');
      }
      
      console.log('Inserting order into database...');
      
      // Insert order into database
      const [result] = await pool.query(
        `INSERT INTO orders 
        (user_id, total_amount, payment_id, razorpay_order_id, shipping_address, status, created_at) 
        VALUES (?, ?, ?, ?, ?, 'Pending', NOW())`,
        [userId, totalAmount, paymentId, razorpayOrderId, shippingAddress]
      );
      
      console.log('Order inserted with ID:', result.insertId);
      
      return result.insertId;
      
    } catch (error) {
      console.error('Error creating order:', error);
      
      // Log specific error details
      if (error.code === 'ER_DUP_ENTRY') {
        console.error('Duplicate entry error:', error);
        throw new Error('Duplicate order detected');
      }
      
      if (error.code === 'ER_NO_REFERENCED_ROW_2') {
        console.error('Foreign key constraint error:', error);
        throw new Error('Invalid user ID or payment reference');
      }
      
      if (error.code === 'ER_DATA_TRUNCATED') {
        console.error('Data truncated error:', error);
        throw new Error('Invalid data format');
      }
      
      // Re-throw with more specific message
      throw new Error(`Failed to create order: ${error.message}`);
    } finally {
      console.log('=== END ORDER MODEL CREATE DEBUG ===');
    }
  }

  static async addOrderItem(orderId, productId, quantity, price) {
    try {
      console.log('=== ORDER ITEM CREATE DEBUG ===');
      console.log('Adding order item:', { orderId, productId, quantity, price });
      
      // Validate required parameters
      if (!orderId || !productId || !quantity || !price) {
        throw new Error('Missing required parameters for order item');
      }
      
      // Validate data types
      if (isNaN(quantity) || quantity <= 0) {
        throw new Error('Invalid quantity');
      }
      
      if (isNaN(price) || price <= 0) {
        throw new Error('Invalid price');
      }
      
      console.log('Inserting order item into database...');
      
      // Insert order item into database
      const [result] = await pool.query(
        `INSERT INTO order_items 
        (order_id, product_id, quantity, price) 
        VALUES (?, ?, ?, ?)`,
        [orderId, productId, quantity, price]
      );
      
      console.log('Order item inserted with ID:', result.insertId);
      
      return result.insertId;
      
    } catch (error) {
      console.error('Error adding order item:', error);
      
      // Log specific error details
      if (error.code === 'ER_DUP_ENTRY') {
        console.error('Duplicate entry error:', error);
        throw new Error('Duplicate order item detected');
      }
      
      if (error.code === 'ER_NO_REFERENCED_ROW_2') {
        console.error('Foreign key constraint error:', error);
        throw new Error('Invalid order ID or product ID');
      }
      
      // Re-throw with more specific message
      throw new Error(`Failed to add order item: ${error.message}`);
    } finally {
      console.log('=== END ORDER ITEM CREATE DEBUG ===');
    }
  }

  static async getByUserId(userId) {
    try {
      console.log('Getting orders for user:', userId);
      
      const [rows] = await pool.query(
        `SELECT orders.*, users.name as customer_name
         FROM orders
         JOIN users ON orders.user_id = users.id
         WHERE orders.user_id = ?
         ORDER BY orders.created_at DESC`,
        [userId]
      );
      
      console.log('Found orders:', rows.length);
      
      return rows;
    } catch (error) {
      console.error('Error getting orders by user ID:', error);
      throw error;
    }
  }

  static async updateStatus(orderId, status) {
    try {
      console.log('Updating order status:', { orderId, status });
      
      const [result] = await pool.query(
        'UPDATE orders SET status = ? WHERE id = ?',
        [status, orderId]
      );
      
      console.log('Order status updated:', result.affectedRows > 0);
      
      return result.affectedRows > 0;
    } catch (error) {
      console.error('Error updating order status:', error);
      throw error;
    }
  }

  static async getStats() {
    try {
      console.log('Calculating order stats...');
      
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
      
      console.log('Order stats calculated:', stats);
      
      return stats;
    } catch (error) {
      console.error('Error getting order stats:', error);
      throw error;
    }
  }

  static async getRecentOrders(limit = 5) {
    try {
      console.log('Getting recent orders with limit:', limit);
      
      const [rows] = await pool.query(
        `SELECT orders.*, users.name as customer_name
         FROM orders
         JOIN users ON orders.user_id = users.id
         ORDER BY orders.created_at DESC
         LIMIT ?`,
        [limit]
      );
      
      console.log('Found recent orders:', rows.length);
      
      return rows;
    } catch (error) {
      console.error('Error getting recent orders:', error);
      throw error;
    }
  }

  static async getOrderById(orderId) {
    try {
      console.log('Getting order by ID:', orderId);
      
      const [rows] = await pool.query(
        `SELECT orders.*, users.name as customer_name, users.email as customer_email, users.phone as customer_phone
         FROM orders
         JOIN users ON orders.user_id = users.id
         WHERE orders.id = ?`,
        [orderId]
      );
      
      if (rows.length === 0) {
        return null;
      }
      
      const order = rows[0];
      
      // Get order items
      const [items] = await pool.query(
        `SELECT order_items.*, products.name as product_name, products.image_url as product_image
         FROM order_items
         JOIN products ON order_items.product_id = products.id
         WHERE order_items.order_id = ?`,
        [orderId]
      );
      
      order.items = items;
      
      console.log('Order found:', order);
      
      return order;
    } catch (error) {
      console.error('Error getting order by ID:', error);
      throw error;
    }
  }

  static async getOrdersByStatus(status) {
    try {
      console.log('Getting orders by status:', status);
      
      const [rows] = await pool.query(
        `SELECT orders.*, users.name as customer_name
         FROM orders
         JOIN users ON orders.user_id = users.id
         WHERE orders.status = ?
         ORDER BY orders.created_at DESC`,
        [status]
      );
      
      console.log('Found orders with status:', status, rows.length);
      
      return rows;
    } catch (error) {
      console.error('Error getting orders by status:', error);
      throw error;
    }
  }

  static async getOrdersByDateRange(startDate, endDate) {
    try {
      console.log('Getting orders between:', startDate, 'and', endDate);
      
      const [rows] = await pool.query(
        `SELECT orders.*, users.name as customer_name
         FROM orders
         JOIN users ON orders.user_id = users.id
         WHERE orders.created_at BETWEEN ? AND ?
         ORDER BY orders.created_at DESC`,
        [startDate, endDate]
      );
      
      console.log('Found orders in date range:', rows.length);
      
      return rows;
    } catch (error) {
      console.error('Error getting orders by date range:', error);
      throw error;
    }
  }
}

module.exports = Order;