const pool = require('../config/db');

class ProductImage {
  static async create(productImageData) {
    try {
      const { product_id, image_url, is_primary } = productImageData;
      const [result] = await pool.query(
        'INSERT INTO product_images (product_id, image_url, is_primary) VALUES (?, ?, ?)',
        [product_id, image_url, is_primary || false]
      );
      return result.insertId;
    } catch (error) {
      console.error('Error creating product image:', error);
      throw error;
    }
  }

  static async getByProductId(productId) {
    try {
      const [rows] = await pool.query(
        'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, id ASC',
        [productId]
      );
      return rows;
    } catch (error) {
      console.error('Error getting product images by product ID:', error);
      throw error;
    }
  }

  static async deleteById(id) {
    try {
      const [result] = await pool.query('DELETE FROM product_images WHERE id = ?', [id]);
      return result.affectedRows > 0;
    } catch (error) {
      console.error('Error deleting product image by ID:', error);
      throw error;
    }
  }

  static async deleteByProductId(productId) {
    try {
      const [result] = await pool.query('DELETE FROM product_images WHERE product_id = ?', [productId]);
      return result.affectedRows > 0;
    } catch (error) {
      console.error('Error deleting product images by product ID:', error);
      throw error;
    }
  }

  static async setPrimaryImage(id) {
    try {
      // First, reset all images for this product to non-primary
      const productImage = await this.getById(id);
      if (productImage.length > 0) {
        await pool.query(
          'UPDATE product_images SET is_primary = FALSE WHERE product_id = ?',
          [productImage[0].product_id]
        );
      }
      
      // Then set the selected image as primary
      const [result] = await pool.query(
        'UPDATE product_images SET is_primary = TRUE WHERE id = ?',
        [id]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error('Error setting primary image:', error);
      throw error;
    }
  }

  static async getById(id) {
    try {
      const [rows] = await pool.query('SELECT * FROM product_images WHERE id = ?', [id]);
      return rows;
    } catch (error) {
      console.error('Error getting product image by ID:', error);
      throw error;
    }
  }
}

module.exports = ProductImage;