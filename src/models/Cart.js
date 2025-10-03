const pool = require('../config/db');

class Cart {
  static async getByUserId(userId) {
    try {
      console.log('=== CART MODEL DEBUG ===');
      console.log('Getting cart for user ID:', userId);
      
      if (!userId) {
        throw new Error('User ID is required');
      }
      
      // Log the SQL query
      const sql = `
        SELECT cart.*, products.name, products.price, products.image_url, products.stock
        FROM cart 
        JOIN products ON cart.product_id = products.id 
        WHERE cart.user_id = ?
      `;
      console.log('Executing SQL:', sql);
      console.log('With parameter:', userId);
      
      const [rows] = await pool.query(sql, [userId]);
      console.log('Raw query result:', rows);
      
      if (rows.length === 0) {
        console.log('No cart items found for user:', userId);
        return []; // Return empty array instead of throwing error
      }
      
      // Format the cart items
      const cartItems = rows.map(row => ({
        id: row.id,
        product_id: row.product_id,
        name: row.name,
        price: parseFloat(row.price),
        image_url: row.image_url,
        quantity: row.quantity,
        stock: row.stock
      }));
      
      console.log('Formatted cart items:', cartItems);
      
      return cartItems;
    } catch (error) {
      console.error('Error getting cart by user ID:', error);
      throw error;
    } finally {
      console.log('=== END CART MODEL DEBUG ===');
    }
  }

  static async addItem(userId, productId, quantity = 1) {
    try {
      console.log('Adding item to cart:', { userId, productId, quantity });
      
      // Check if product exists and has sufficient stock
      const [productRows] = await pool.query(
        'SELECT stock FROM products WHERE id = ?',
        [productId]
      );
      
      if (productRows.length === 0) {
        throw new Error('Product not found');
      }
      
      const product = productRows[0];
      
      if (product.stock < quantity) {
        throw new Error('Insufficient stock available');
      }
      
      // Check if item already exists in cart
      const [existing] = await pool.query(
        'SELECT * FROM cart WHERE user_id = ? AND product_id = ?',
        [userId, productId]
      );

      if (existing.length > 0) {
        // Update quantity
        const newQuantity = existing[0].quantity + quantity;
        
        // Check if new quantity exceeds available stock
        if (newQuantity > product.stock) {
          throw new Error('Cannot add more items than available stock');
        }
        
        await pool.query(
          'UPDATE cart SET quantity = ? WHERE user_id = ? AND product_id = ?',
          [newQuantity, userId, productId]
        );
      } else {
        // Add new item
        await pool.query(
          'INSERT INTO cart (user_id, product_id, quantity) VALUES (?, ?, ?)',
          [userId, productId, quantity]
        );
      }
    } catch (error) {
      console.error('Error adding item to cart:', error);
      throw error;
    }
  }

  static async updateQuantity(userId, productId, quantity) {
    try {
      if (quantity <= 0) {
        await pool.query(
          'DELETE FROM cart WHERE user_id = ? AND product_id = ?',
          [userId, productId]
        );
      } else {
        // Check if product has sufficient stock
        const [productRows] = await pool.query(
          'SELECT stock FROM products WHERE id = ?',
          [productId]
        );
        
        if (productRows.length === 0) {
          throw new Error('Product not found');
        }
        
        const product = productRows[0];
        
        if (quantity > product.stock) {
          throw new Error('Cannot update quantity beyond available stock');
        }
        
        await pool.query(
          'UPDATE cart SET quantity = ? WHERE user_id = ? AND product_id = ?',
          [quantity, userId, productId]
        );
      }
    } catch (error) {
      console.error('Error updating cart quantity:', error);
      throw error;
    }
  }

  static async removeItem(userId, productId) {
    try {
      console.log('Removing item from cart:', { userId, productId });
      
      await pool.query(
        'DELETE FROM cart WHERE user_id = ? AND product_id = ?',
        [userId, productId]
      );
    } catch (error) {
      console.error('Error removing item from cart:', error);
      throw error;
    }
  }

  static async clear(userId) {
    try {
      console.log('Clearing cart for user:', userId);
      
      await pool.query('DELETE FROM cart WHERE user_id = ?', [userId]);
    } catch (error) {
      console.error('Error clearing cart:', error);
      throw error;
    }
  }
}

module.exports = Cart;