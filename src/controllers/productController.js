const Product = require('../models/Product');
const pool = require('../config/db');

exports.getAllProducts = async (req, res) => {
  try {
    const products = await Product.getAll();
    res.status(200).json({ success: true, products });
  } catch (error) {
    console.error('Get all products error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch products' });
  }
};

exports.getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!id || isNaN(parseInt(id))) {
      return res.status(400).json({ success: false, message: 'Invalid product ID' });
    }
    
    const product = await Product.getById(id);
    
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    
    res.status(200).json({ success: true, product });
  } catch (error) {
    console.error('Get product by ID error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch product' });
  }
};

exports.getProductsByCategory = async (req, res) => {
  try {
    const { categoryId } = req.params;
    
    if (!categoryId || isNaN(parseInt(categoryId))) {
      return res.status(400).json({ success: false, message: 'Invalid category ID' });
    }
    
    const products = await Product.getByCategory(categoryId);
    res.status(200).json({ success: true, products });
  } catch (error) {
    console.error('Get products by category error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch products' });
  }
};

exports.createProduct = async (req, res) => {
  try {
    const { name, description, price, stock, category_id } = req.body;
    
    // Validate required fields
    if (!name || !price || !stock || !category_id) {
      return res.status(400).json({ 
        success: false, 
        message: 'Name, price, stock, and category_id are required fields' 
      });
    }
    
    // Validate numeric values
    if (isNaN(parseFloat(price)) || isNaN(parseInt(stock)) || isNaN(parseInt(category_id))) {
      return res.status(400).json({ 
        success: false, 
        message: 'Price, stock, and category_id must be numeric values' 
      });
    }
    
    // Create the product without image first
    const productId = await Product.create({
      name,
      description,
      price: parseFloat(price),
      stock: parseInt(stock),
      category_id: parseInt(category_id),
      image_url: null
    });
    
    // Handle images if any
    if (req.files && req.files.length > 0) {
      let primaryImageSet = false;
      
      for (const file of req.files) {
        const imagePath = `/uploads/${file.filename}`;
        const isPrimary = !primaryImageSet; // First image is primary
        
        await Product.addImage(productId, imagePath, isPrimary);
        
        if (isPrimary) {
          // Update the main product image_url field
          await Product.updatePrimaryImage(productId, imagePath);
          primaryImageSet = true;
        }
      }
    }
    
    // Get the created product with images
    const product = await Product.getById(productId);
    res.status(201).json({ success: true, product });
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({ success: false, message: 'Failed to create product' });
  }
};

exports.updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, price, stock, category_id } = req.body;
    
    // Validate ID
    if (!id || isNaN(parseInt(id))) {
      return res.status(400).json({ success: false, message: 'Invalid product ID' });
    }
    
    // Get the current product
    const currentProduct = await Product.getById(id);
    
    if (!currentProduct) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    
    // Validate numeric values if provided
    if (price && isNaN(parseFloat(price))) {
      return res.status(400).json({ 
        success: false, 
        message: 'Price must be a numeric value' 
      });
    }
    
    if (stock && isNaN(parseInt(stock))) {
      return res.status(400).json({ 
        success: false, 
        message: 'Stock must be a numeric value' 
      });
    }
    
    if (category_id && isNaN(parseInt(category_id))) {
      return res.status(400).json({ 
        success: false, 
        message: 'Category ID must be a numeric value' 
      });
    }
    
    // Update product details
    await Product.update(id, {
      name: name || currentProduct.name,
      description: description || currentProduct.description,
      price: price ? parseFloat(price) : currentProduct.price,
      stock: stock ? parseInt(stock) : currentProduct.stock,
      category_id: category_id ? parseInt(category_id) : currentProduct.category_id,
      image_url: currentProduct.image_url // Keep the current image_url
    });
    
    // Handle images if any
    if (req.files && req.files.length > 0) {
      let primaryImageSet = false;
      
      for (const file of req.files) {
        const imagePath = `/uploads/${file.filename}`;
        const isPrimary = !primaryImageSet; // First image is primary
        
        await Product.addImage(id, imagePath, isPrimary);
        
        if (isPrimary) {
          // Update the main product image_url field
          await Product.updatePrimaryImage(id, imagePath);
          primaryImageSet = true;
        }
      }
    }
    
    // Get the updated product with images
    const product = await Product.getById(id);
    res.status(200).json({ success: true, product });
  } catch (error) {
    console.error('Update product error:', error);
    res.status(500).json({ success: false, message: 'Failed to update product' });
  }
};

exports.deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Validate ID
    if (!id || isNaN(parseInt(id))) {
      return res.status(400).json({ success: false, message: 'Invalid product ID' });
    }
    
    // Delete all product images first
    await pool.query('DELETE FROM product_images WHERE product_id = ?', [id]);
    
    // Then delete the product
    const success = await Product.delete(id);
    
    if (!success) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    
    res.status(200).json({ success: true, message: 'Product deleted successfully' });
  } catch (error) {
    console.error('Delete product error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete product' });
  }
};

exports.setPrimaryImage = async (req, res) => {
  try {
    const { productId, imageId } = req.body;
    
    // Validate input
    if (!productId || !imageId || isNaN(parseInt(productId)) || isNaN(parseInt(imageId))) {
      return res.status(400).json({ 
        success: false, 
        message: 'Valid product ID and image ID are required' 
      });
    }
    
    const success = await Product.setPrimaryImage(productId, imageId);
    
    if (!success) {
      return res.status(404).json({ success: false, message: 'Image or product not found' });
    }
    
    res.status(200).json({ success: true, message: 'Primary image updated successfully' });
  } catch (error) {
    console.error('Set primary image error:', error);
    res.status(500).json({ success: false, message: 'Failed to set primary image' });
  }
};

exports.deleteImage = async (req, res) => {
  try {
    const { imageId } = req.params;
    
    // Validate image ID
    if (!imageId || isNaN(parseInt(imageId))) {
      return res.status(400).json({ success: false, message: 'Invalid image ID' });
    }
    
    // Get the image details before deletion
    const [images] = await pool.query(
      'SELECT product_id, is_primary FROM product_images WHERE id = ?',
      [imageId]
    );
    
    if (images.length === 0) {
      return res.status(404).json({ success: false, message: 'Image not found' });
    }
    
    const { product_id, is_primary } = images[0];
    
    // Delete the image
    const success = await Product.deleteImage(imageId);
    
    if (!success) {
      return res.status(500).json({ success: false, message: 'Failed to delete image' });
    }
    
    // If this was the primary image, set another image as primary if available
    if (is_primary) {
      const [remainingImages] = await pool.query(
        'SELECT id, image_url FROM product_images WHERE product_id = ? ORDER BY created_at ASC LIMIT 1',
        [product_id]
      );
      
      if (remainingImages.length > 0) {
        await Product.setPrimaryImage(product_id, remainingImages[0].id);
        await Product.updatePrimaryImage(product_id, remainingImages[0].image_url);
      } else {
        // No images left, clear the main product image_url
        await pool.query(
          'UPDATE products SET image_url = NULL WHERE id = ?',
          [product_id]
        );
      }
    }
    
    res.status(200).json({ success: true, message: 'Image deleted successfully' });
  } catch (error) {
    console.error('Delete image error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete image' });
  }
};