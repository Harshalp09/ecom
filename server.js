require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const ejs = require('ejs');
const bcrypt = require('bcryptjs');

// Routes & Controllers
const authRoutes = require('./src/routes/authRoutes');
const productRoutes = require('./src/routes/productRoutes');
const cartRoutes = require('./src/routes/cartRoutes');
const orderRoutes = require('./src/routes/orderRoutes');
const customerRoutes = require('./src/routes/customerRoutes');
const Product = require('./src/models/Product');
const Order = require('./src/models/Order');
const User = require('./src/models/User');
const auth = require('./src/middleware/auth');
const errorHandler = require('./src/middleware/errorHandler');

const app = express();

// Security
// Security
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          "https://cdnjs.cloudflare.com",
          "https://unpkg.com",
          "https://cdn.razorpay.com",
          "https://checkout.razorpay.com",
        ],
        imgSrc: ["'self'", "data:", "https:"],
        fontSrc: ["'self'", "https:", "data:"],
        connectSrc: [
          "'self'",
          "http://localhost:5000",
          "https://api.razorpay.com", // ✅ needed
        ],
        frameSrc: [
          "'self'",
          "https://checkout.razorpay.com",
          "https://api.razorpay.com", // ✅ iframe loads here
        ],
      },
    },
  })
);

// Rate limit
app.use(
  '/api/',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: 'Too many requests from this IP, please try again later.',
  })
);

// CORS
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5000',
    credentials: true,
  })
);

// Body parser with enhanced error handling
app.use(bodyParser.json({
  verify: (req, res, buf, encoding) => {
    if (buf && buf.length) {
      try {
        JSON.parse(buf.toString(encoding || 'utf8'));
      } catch (e) {
        throw new Error('Invalid JSON');
      }
    }
  }
}));

app.use(bodyParser.urlencoded({ extended: true }));

// Debug middleware - log request bodies
app.use((req, res, next) => {
  if (req.path === '/api/auth/login' && req.body) {
    console.log('Login request body:', {
      email: req.body.email,
      password: req.body.password ? req.body.password.substring(0, 2) + '***' : 'none'
    });
  }
  next();
});

// Sessions
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'rajtilak-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === 'production',
      maxAge: 24 * 60 * 60 * 1000,
    },
  })
);

// Views
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'src/views'));

// Static
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Multer config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, 'uploads')),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, uniqueSuffix + ext);
  },
});

const upload = multer({ 
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    // Accept images only
    if (!file.originalname.match(/\.(jpg|jpeg|png|gif)$/i)) {
      return cb(new Error('Only image files are allowed!'), false);
    }
    cb(null, true);
  }
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/customers', customerRoutes);

// Admin login
app.get('/admin/login', (req, res) => res.render('admin/login'));

app.post('/admin/login', (req, res) => {
  const { username, password } = req.body;
  if (username === process.env.ADMIN_USERNAME && password === process.env.ADMIN_PASSWORD) {
    req.session.isAdmin = true;
    return res.redirect('/admin/dashboard');
  }
  res.redirect('/admin/login?error=1');
});

// Admin auth middleware
const isAdmin = (req, res, next) => {
  if (!req.session.isAdmin) return res.redirect('/admin/login');
  next();
};

// Admin dashboard
app.get('/admin/dashboard', isAdmin, async (req, res) => {
  try {
    const stats = await Order.getStats();
    const pool = require('./src/config/db');
    const [orders] = await pool.query(
      `SELECT orders.*, users.name FROM orders JOIN users ON orders.user_id = users.id ORDER BY orders.created_at DESC LIMIT 10`
    );
    res.render('admin/dashboard', { stats, orders });
  } catch (error) {
    console.error(error);
    res.status(500).send('Internal Server Error');
  }
});

// Products list
app.get('/admin/products', isAdmin, async (req, res) => {
  try {
    const products = await Product.getAll();
    
    // Get images for each product
    for (let product of products) {
      const images = await Product.getImages(product.id);
      product.images = images;
    }
    
    res.render('admin/products', { products });
  } catch (error) {
    console.error(error);
    res.status(500).send('Internal Server Error');
  }
});

// Add product
app.get('/admin/products/add', isAdmin, async (req, res) => {
  try {
    const pool = require('./src/config/db');
    const [categories] = await pool.query('SELECT * FROM categories');
    res.render('admin/addProduct', { categories });
  } catch (error) {
    console.error(error);
    res.status(500).send('Internal Server Error');
  }
});

app.post('/admin/products/add', isAdmin, upload.array('images', 5), async (req, res) => {
  try {
    const { name, description, price, stock, category_id } = req.body;
    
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
    
    res.redirect('/admin/products');
  } catch (error) {
    console.error(error);
    res.status(500).send('Internal Server Error');
  }
});

// Edit product
app.get('/admin/products/edit/:id', isAdmin, async (req, res) => {
  try {
    const product = await Product.getById(req.params.id);
    if (!product) return res.status(404).send('Product not found');
    
    // Get product images
    const images = await Product.getImages(req.params.id);
    product.images = images;
    
    const pool = require('./src/config/db');
    const [categories] = await pool.query('SELECT * FROM categories');
    res.render('admin/editProduct', { product, categories });
  } catch (error) {
    console.error(error);
    res.status(500).send('Internal Server Error');
  }
});

app.post('/admin/products/edit/:id', isAdmin, upload.array('images', 5), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, price, stock, category_id } = req.body;
    
    // Get the current product
    const currentProduct = await Product.getById(id);
    
    if (!currentProduct) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    
    // Update product details
    await Product.update(id, {
      name,
      description,
      price: parseFloat(price),
      stock: parseInt(stock),
      category_id: parseInt(category_id),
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
    
    res.redirect('/admin/products');
  } catch (error) {
    console.error(error);
    res.status(500).send('Internal Server Error');
  }
});

// Delete product
app.get('/admin/products/delete/:id', isAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Delete all product images first
    const pool = require('./src/config/db');
    await pool.query('DELETE FROM product_images WHERE product_id = ?', [id]);
    
    // Then delete the product
    const success = await Product.delete(id);
    
    if (!success) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    
    res.redirect('/admin/products');
  } catch (error) {
    console.error(error);
    res.status(500).send('Internal Server Error');
  }
});

// Set primary image
app.post('/admin/products/set-primary-image', isAdmin, async (req, res) => {
  try {
    const { productId, imageId } = req.body;
    
    const success = await Product.setPrimaryImage(productId, imageId);
    
    if (!success) {
      return res.status(404).json({ success: false, message: 'Image or product not found' });
    }
    
    // Get the primary image URL
    const pool = require('./src/config/db');
    const [images] = await pool.query(
      'SELECT image_url FROM product_images WHERE id = ? AND product_id = ?',
      [imageId, productId]
    );
    
    if (images.length > 0) {
      // Update the main product image_url field
      await Product.updatePrimaryImage(productId, images[0].image_url);
    }
    
    res.status(200).json({ success: true, message: 'Primary image updated successfully' });
  } catch (error) {
    console.error('Set primary image error:', error);
    res.status(500).json({ success: false, message: 'Failed to set primary image' });
  }
});

// Delete image
app.delete('/admin/products/delete-image/:imageId', isAdmin, async (req, res) => {
  try {
    const { imageId } = req.params;
    
    // Get the image details before deletion
    const pool = require('./src/config/db');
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
});

// Orders management
app.get('/admin/orders', isAdmin, async (req, res) => {
  try {
    const pool = require('./src/config/db');
    const [orders] = await pool.query(
      `SELECT orders.*, users.name as customer_name
       FROM orders
       JOIN users ON orders.user_id = users.id
       ORDER BY orders.created_at DESC`
    );
    
    res.render('admin/orders', { orders });
  } catch (error) {
    console.error(error);
    res.status(500).send('Internal Server Error');
  }
});

// Order details
app.get('/admin/orders/:id', isAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const pool = require('./src/config/db');
    
    // Get order details
    const [orders] = await pool.query(
      `SELECT orders.*, users.name as customer_name, users.email as customer_email
       FROM orders
       JOIN users ON orders.user_id = users.id
       WHERE orders.id = ?`,
      [id]
    );
    
    if (orders.length === 0) {
      return res.status(404).send('Order not found');
    }
    
    const order = orders[0];
    
    // Get order items
    const [items] = await pool.query(
      `SELECT order_items.*, products.name as product_name, products.image_url
       FROM order_items
       JOIN products ON order_items.product_id = products.id
       WHERE order_items.order_id = ?`,
      [id]
    );
    
    res.render('admin/orderDetails', { order, items });
  } catch (error) {
    console.error(error);
    res.status(500).send('Internal Server Error');
  }
});

// Customers management
app.get('/admin/customers', isAdmin, async (req, res) => {
  try {
    const pool = require('./src/config/db');
    const [customers] = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.created_at,
        COUNT(o.id) as order_count
       FROM users u
       LEFT JOIN orders o ON u.id = o.user_id
       GROUP BY u.id
       ORDER BY u.created_at DESC`
    );
    
    res.render('admin/customers', { customers });
  } catch (error) {
    console.error(error);
    res.status(500).send('Internal Server Error');
  }
});

// Customer details
app.get('/admin/customers/:id', isAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const pool = require('./src/config/db');
    
    // Get customer details
    const [customers] = await pool.query('SELECT * FROM users WHERE id = ?', [id]);
    
    if (customers.length === 0) {
      return res.status(404).send('Customer not found');
    }
    
    const customer = customers[0];
    
    // Get customer orders
    const [orders] = await pool.query(
      `SELECT o.*, COUNT(oi.id) as item_count
       FROM orders o
       JOIN order_items oi ON o.id = oi.order_id
       WHERE o.user_id = ?
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [id]
    );
    
    // Calculate total spent
    const [totalSpent] = await pool.query(
      `SELECT SUM(total_amount) as total
       FROM orders
       WHERE user_id = ? AND status = 'Completed'`,
      [id]
    );
    
    res.render('admin/customerDetails', { 
      customer, 
      orders, 
      totalSpent: totalSpent[0].total || 0 
    });
  } catch (error) {
    console.error(error);
    res.status(500).send('Internal Server Error');
  }
});

// Debug routes
  // Add these routes after your existing routes but before the error handler

// Debug routes
app.get('/test-db', async (req, res) => {
  try {
    const pool = require('./src/config/db');
    const email = 'am@gmail.com'; // Use the email you're trying to login with
    
    console.log('Testing direct database access for email:', email);
    
    // Direct query to the database
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    
    console.log('Query result:', rows);
    
    if (rows.length === 0) {
      return res.json({
        success: false,
        message: 'User not found in database',
        email: email
      });
    }
    
    const user = rows[0];
    
    res.json({
      success: true,
      message: 'User found in database',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        password: user.password, // This will show the hashed password
        created_at: user.created_at,
        last_login: user.last_login
      }
    });
  } catch (error) {
    console.error('Database test error:', error);
    res.status(500).json({
      success: false,
      message: 'Database test failed',
      error: error.message
    });
  }
});

app.post('/test-login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    console.log('Manual login test for email:', email);
    console.log('Password provided (first 2 chars):', password ? password.substring(0, 2) + '***' : 'none');
    
    // Step 1: Get user from database
    const pool = require('./src/config/db');
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    
    if (rows.length === 0) {
      return res.json({
        success: false,
        step: 'database_query',
        message: 'User not found in database',
        email: email
      });
    }
    
    const user = rows[0];
    
    console.log('User found:', { id: user.id, name: user.name, email: user.email });
    console.log('Stored password hash:', user.password);
    console.log('Provided password for comparison:', password);
    
    // Step 2: Test password comparison
    const bcrypt = require('bcryptjs');
    const isMatch = await bcrypt.compare(password, user.password);
    
    console.log('Password match result:', isMatch);
    
    if (!isMatch) {
      return res.json({
        success: false,
        step: 'password_comparison',
        message: 'Password does not match',
        email: email,
        providedPassword: password,
        storedPasswordHash: user.password
      });
    }
    
    // Step 3: Update last login
    await pool.query(
      'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?',
      [user.id]
    );
    
    res.json({
      success: true,
      step: 'completed',
      message: 'Login successful',
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error('Manual login test error:', error);
    res.status(500).json({
      success: false,
      message: 'Manual login test failed',
      error: error.message
    });
  }
});

app.post('/debug-register', async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;
    
    console.log('Debug registration attempt:', { name, email, phone, password: '***' });
    
    // Hash the password
    const bcrypt = require('bcryptjs');
    const hashedPassword = await bcrypt.hash(password, 10);
    
    console.log('Hashed password:', hashedPassword);
    
    // Store in database
    const pool = require('./src/config/db');
    const [result] = await pool.query(
      'INSERT INTO users (name, email, phone, password) VALUES (?, ?, ?, ?)',
      [name, email, phone, hashedPassword]
    );
    
    console.log('User created with ID:', result.insertId);
    
    // Retrieve the user to verify
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [result.insertId]);
    
    res.json({
      success: true,
      message: 'User created successfully',
      user: rows[0],
      hashedPassword: hashedPassword
    });
  } catch (error) {
    console.error('Debug registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Debug registration failed',
      error: error.message
    });
  }
});

app.post('/test-password', async (req, res) => {
  try {
    const { password } = req.body;
    
    console.log('Testing password:', password);
    
    // Hash the password
    const bcrypt = require('bcryptjs');
    const hashedPassword = await bcrypt.hash(password, 10);
    
    console.log('Hashed password:', hashedPassword);
    
    // Compare the password
    const isMatch = await bcrypt.compare(password, hashedPassword);
    
    console.log('Password match result:', isMatch);
    
    res.json({
      originalPassword: password,
      hashedPassword,
      isMatch
    });
  } catch (error) {
    console.error('Password test error:', error);
    res.status(500).json({
      success: false,
      message: 'Password test failed',
      error: error.message
    });
  }
});

app.post('/test-login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    console.log('Manual login test for email:', email);
    console.log('Password provided (first 2 chars):', password ? password.substring(0, 2) + '***' : 'none');
    
    // Step 1: Get user from database
    const pool = require('./src/config/db');
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    
    if (rows.length === 0) {
      return res.json({
        success: false,
        step: 'database_query',
        message: 'User not found in database',
        email: email
      });
    }
    
    const user = rows[0];
    
    console.log('User found:', { id: user.id, name: user.name, email: user.email });
    console.log('Stored password hash:', user.password);
    console.log('Provided password for comparison:', password);
    
    // Step 2: Test password comparison
    const isMatch = await bcrypt.compare(password, user.password);
    
    console.log('Password match result:', isMatch);
    
    if (!isMatch) {
      return res.json({
        success: false,
        step: 'password_comparison',
        message: 'Password does not match',
        email: email,
        providedPassword: password,
        storedPasswordHash: user.password
      });
    }
    
    // Step 3: Update last login
    await pool.query(
      'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?',
      [user.id]
    );
    
    res.json({
      success: true,
      step: 'completed',
      message: 'Login successful',
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error('Manual login test error:', error);
    res.status(500).json({
      success: false,
      message: 'Manual login test failed',
      error: error.message
    });
  }
});

app.post('/debug-register', async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;
    
    console.log('Debug registration attempt:', { name, email, phone, password: '***' });
    
    // Hash the password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    console.log('Hashed password:', hashedPassword);
    
    // Store in database
    const pool = require('./src/config/db');
    const [result] = await pool.query(
      'INSERT INTO users (name, email, phone, password) VALUES (?, ?, ?, ?)',
      [name, email, phone, hashedPassword]
    );
    
    console.log('User created with ID:', result.insertId);
    
    // Retrieve the user to verify
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [result.insertId]);
    
    res.json({
      success: true,
      message: 'User created successfully',
      user: rows[0],
      hashedPassword: hashedPassword
    });
  } catch (error) {
    console.error('Debug registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Debug registration failed',
      error: error.message
    });
  }
});

app.post('/test-password', async (req, res) => {
  try {
    const { password } = req.body;
    
    console.log('Testing password:', password);
    
    // Hash the password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    console.log('Hashed password:', hashedPassword);
    
    // Compare the password
    const isMatch = await bcrypt.compare(password, hashedPassword);
    
    console.log('Password match result:', isMatch);
    
    res.json({
      originalPassword: password,
      hashedPassword,
      isMatch
    });
  } catch (error) {
    console.error('Password test error:', error);
    res.status(500).json({
      success: false,
      message: 'Password test failed',
      error: error.message
    });
  }
});

// Admin logout
app.get('/admin/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/admin/login');
});

// SPA fallback
app.get('*', (req, res) => {
  if (req.path.startsWith('/admin/')) return res.status(404).send('Admin page not found');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Error handler
app.use(errorHandler);

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));