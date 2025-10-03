const User = require('../models/User');
const Order = require('../models/Order');
const pool = require('../config/db');

exports.getAllCustomers = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.created_at,
        COUNT(o.id) as order_count
       FROM users u
       LEFT JOIN orders o ON u.id = o.user_id
       GROUP BY u.id
       ORDER BY u.created_at DESC`
    );
    res.status(200).json({ success: true, customers: rows });
  } catch (error) {
    console.error('Get all customers error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch customers' });
  }
};

exports.getCustomerById = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [id]);
    
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }
    
    res.status(200).json({ success: true, customer: rows[0] });
  } catch (error) {
    console.error('Get customer by ID error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch customer' });
  }
};

exports.updateCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone } = req.body;
    
    const [result] = await pool.query(
      'UPDATE users SET name = ?, email = ?, phone = ? WHERE id = ?',
      [name, email, phone, id]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }
    
    res.status(200).json({ success: true, message: 'Customer updated successfully' });
  } catch (error) {
    console.error('Update customer error:', error);
    res.status(500).json({ success: false, message: 'Failed to update customer' });
  }
};

exports.deleteCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    
    const [result] = await pool.query('DELETE FROM users WHERE id = ?', [id]);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }
    
    res.status(200).json({ success: true, message: 'Customer deleted successfully' });
  } catch (error) {
    console.error('Delete customer error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete customer' });
  }
};

exports.getCustomerOrders = async (req, res) => {
  try {
    const { id } = req.params;
    
    const [orders] = await pool.query(
      `SELECT o.*, COUNT(oi.id) as item_count
       FROM orders o
       JOIN order_items oi ON o.id = oi.order_id
       WHERE o.user_id = ?
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [id]
    );
    
    res.status(200).json({ success: true, orders });
  } catch (error) {
    console.error('Get customer orders error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch customer orders' });
  }
};

exports.getCustomerStats = async (req, res) => {
  try {
    const { id } = req.params;
    
    const [totalOrders] = await pool.query(
      'SELECT COUNT(*) as total FROM orders WHERE user_id = ?',
      [id]
    );
    
    const [totalSpent] = await pool.query(
      'SELECT SUM(total_amount) as total FROM orders WHERE user_id = ? AND status = "Completed"',
      [id]
    );
    
    const [lastOrder] = await pool.query(
      'SELECT created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 1',
      [id]
    );
    
    const stats = {
      totalOrders: totalOrders[0].total || 0,
      totalSpent: totalSpent[0].total || 0,
      lastOrder: lastOrder[0] ? lastOrder[0].created_at : null
    };
    
    res.status(200).json({ success: true, stats });
  } catch (error) {
    console.error('Get customer stats error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch customer stats' });
  }
};