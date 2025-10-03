const pool = require('../config/db');

class Product {
  static async getAll() {
    try {
      const [products] = await pool.query('SELECT * FROM products');
      
      // Fetch images for each product
      for (const product of products) {
        const [images] = await pool.query(
          'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, created_at ASC',
          [product.id]
        );
        product.images = images;
        
        // Set primary image URL
        if (images.length > 0) {
          const primaryImage = images.find(img => img.is_primary) || images[0];
          product.image_url = primaryImage.image_url;
        }
      }
      
      return products;
    } catch (error) {
      console.error('Error getting all products:', error);
      throw error;
    }
  }

  static async getById(id) {
    try {
      const [products] = await pool.query('SELECT * FROM products WHERE id = ?', [id]);
      
      if (products.length === 0) return null;
      
      const product = products[0];
      
      // Fetch images for this product
      const [images] = await pool.query(
        'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, created_at ASC',
        [id]
      );
      product.images = images;
      
      // Set primary image URL
      if (images.length > 0) {
        const primaryImage = images.find(img => img.is_primary) || images[0];
        product.image_url = primaryImage.image_url;
      }
      
      return product;
    } catch (error) {
      console.error('Error getting product by ID:', error);
      throw error;
    }
  }

  static async getByCategory(categoryId) {
    try {
      const [products] = await pool.query('SELECT * FROM products WHERE category_id = ?', [categoryId]);
      
      // Fetch images for each product
      for (const product of products) {
        const [images] = await pool.query(
          'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, created_at ASC',
          [product.id]
        );
        product.images = images;
        
        // Set primary image URL
        if (images.length > 0) {
          const primaryImage = images.find(img => img.is_primary) || images[0];
          product.image_url = primaryImage.image_url;
        }
      }
      
      return products;
    } catch (error) {
      console.error('Error getting products by category:', error);
      throw error;
    }
  }

  static async create(productData) {
    try {
      const { name, description, price, stock, category_id, image_url } = productData;
      
      // Insert product
      const [result] = await pool.query(
        'INSERT INTO products (name, description, price, stock, category_id, image_url) VALUES (?, ?, ?, ?, ?, ?)',
        [name, description, price, stock, category_id, image_url]
      );
      
      return result.insertId;
    } catch (error) {
      console.error('Error creating product:', error);
      throw error;
    }
  }

  static async update(id, productData) {
    try {
      const { name, description, price, stock, category_id, image_url } = productData;
      
      // Update product
      const [result] = await pool.query(
        'UPDATE products SET name = ?, description = ?, price = ?, stock = ?, category_id = ?, image_url = ? WHERE id = ?',
        [name, description, price, stock, category_id, image_url, id]
      );
      
      return result.affectedRows > 0;
    } catch (error) {
      console.error('Error updating product:', error);
      throw error;
    }
  }

  static async delete(id) {
    try {
      // Delete product images first
      await pool.query('DELETE FROM product_images WHERE product_id = ?', [id]);
      
      // Then delete the product
      const [result] = await pool.query('DELETE FROM products WHERE id = ?', [id]);
      return result.affectedRows > 0;
    } catch (error) {
      console.error('Error deleting product:', error);
      throw error;
    }
  }

  static async getImages(productId) {
    try {
      const [rows] = await pool.query(
        'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, created_at ASC',
        [productId]
      );
      return rows;
    } catch (error) {
      console.error('Error getting product images:', error);
      throw error;
    }
  }

  static async addImage(productId, imagePath, isPrimary = false) {
    try {
      // If this is set as primary, reset all other images to non-primary
      if (isPrimary) {
        await pool.query(
          'UPDATE product_images SET is_primary = 0 WHERE product_id = ?',
          [productId]
        );
      }
      
      const [result] = await pool.query(
        'INSERT INTO product_images (product_id, image_url, is_primary) VALUES (?, ?, ?)',
        [productId, imagePath, isPrimary]
      );
      
      // Update the main product image_url if this is primary
      if (isPrimary) {
        await this.updatePrimaryImage(productId, imagePath);
      }
      
      return result.insertId;
    } catch (error) {
      console.error('Error adding product image:', error);
      throw error;
    }
  }

  static async setPrimaryImage(productId, imageId) {
    try {
      // First, reset all images for this product to non-primary
      await pool.query(
        'UPDATE product_images SET is_primary = 0 WHERE product_id = ?',
        [productId]
      );
      
      // Then set the specified image as primary
      const [result] = await pool.query(
        'UPDATE product_images SET is_primary = 1 WHERE id = ? AND product_id = ?',
        [imageId, productId]
      );
      
      // Update the main product image_url
      const [image] = await pool.query(
        'SELECT image_url FROM product_images WHERE id = ?',
        [imageId]
      );
      
      if (image.length > 0) {
        await this.updatePrimaryImage(productId, image[0].image_url);
      }
      
      return result.affectedRows > 0;
    } catch (error) {
      console.error('Error setting primary image:', error);
      throw error;
    }
  }

  static async updatePrimaryImage(productId, imagePath) {
    try {
      const [result] = await pool.query(
        'UPDATE products SET image_url = ? WHERE id = ?',
        [imagePath, productId]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error('Error updating primary image:', error);
      throw error;
    }
  }

  static async deleteImage(imageId) {
    try {
      // Get product_id and is_primary before deleting
      const [image] = await pool.query(
        'SELECT product_id, is_primary FROM product_images WHERE id = ?',
        [imageId]
      );
      
      if (image.length === 0) return false;
      
      const { product_id, is_primary } = image[0];
      
      // Delete the image
      const [result] = await pool.query(
        'DELETE FROM product_images WHERE id = ?',
        [imageId]
      );
      
      // If this was the primary image, set a new primary if available
      if (is_primary) {
        const [remainingImages] = await pool.query(
          'SELECT id, image_url FROM product_images WHERE product_id = ? ORDER BY created_at ASC LIMIT 1',
          [product_id]
        );
        
        if (remainingImages.length > 0) {
          await this.setPrimaryImage(product_id, remainingImages[0].id);
        } else {
          // No images left, clear the product image_url
          await pool.query(
            'UPDATE products SET image_url = NULL WHERE id = ?',
            [product_id]
          );
        }
      }
      
      return result.affectedRows > 0;
    } catch (error) {
      console.error('Error deleting product image:', error);
      throw error;
    }
  }
}

module.exports = Product;