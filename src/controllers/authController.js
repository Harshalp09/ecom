const User = require('../models/User');
const jwt = require('jsonwebtoken');

// Helper: Generate JWT Token
const generateToken = (user) => {
  try {
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    console.log('=== TOKEN GENERATION ===');
    console.log('User ID:', user.id);
    console.log('User Email:', user.email);
    console.log('JWT Secret:', process.env.JWT_SECRET ? process.env.JWT_SECRET.substring(0, 5) + '...' : 'NOT SET');
    console.log('Generated Token:', token);
    console.log('Token Length:', token.length);
    console.log('=== END TOKEN GENERATION ===');
    
    return token;
  } catch (error) {
    console.error('Error generating token:', error);
    throw error;
  }
};

// Helper: Format Response
const formatResponse = (success, message, data = null) => {
  return {
    success,
    message,
    ...(data && { data })
  };
};

// @desc    Login User
// @route   POST /api/auth/login
// @access  Public
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    console.log('=== LOGIN ATTEMPT ===');
    console.log('Email:', email);
    console.log('Password (first 2 chars):', password ? password.substring(0, 2) + '***' : 'none');

    // Validate input
    if (!email || !password) {
      console.log('Login failed: Missing email or password');
      return res.status(400).json(
        formatResponse(false, 'Email and password are required')
      );
    }

    // Trim email and password to remove any leading/trailing whitespace
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();
    
    console.log('Trimmed Email:', trimmedEmail);
    console.log('Trimmed Password (first 2 chars):', trimmedPassword.substring(0, 2) + '***');

    // Check if user exists and verify password
    const user = await User.verifyLogin(trimmedEmail, trimmedPassword);
    if (!user) {
      console.log('Login failed: Invalid credentials for email:', trimmedEmail);
      return res.status(401).json(
        formatResponse(false, 'Invalid email or password')
      );
    }

    console.log('User found, comparing passwords');
    console.log('Stored password hash:', user.password);
    console.log('Provided password for comparison:', trimmedPassword);

    // Generate token
    const token = generateToken(user);
    console.log('Generated token for user:', user.id);

    // Send response
    res.status(200).json(
      formatResponse(
        true,
        'Login successful',
        {
          token,  // <-- CRITICAL: Token must be included here
          user: {
            id: user.id,
            name: user.name,
            email: user.email
          }
        }
      )
    );
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json(
      formatResponse(false, 'Failed to login')
    );
  }
};

// @desc    Register User
// @route   POST /api/auth/register
// @access  Public
exports.register = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    console.log('=== REGISTRATION ATTEMPT ===');
    console.log('Name:', name);
    console.log('Email:', email);
    console.log('Phone:', phone);
    console.log('Password (first 2 chars):', password ? password.substring(0, 2) + '***' : 'none');

    // Validate input
    if (!name || !email || !phone || !password) {
      console.log('Registration failed: Missing required fields');
      return res.status(400).json(
        formatResponse(false, 'All fields are required')
      );
    }

    // Trim input fields
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    const trimmedPassword = password.trim();
    
    console.log('Trimmed registration data:', { 
      name: trimmedName, 
      email: trimmedEmail, 
      phone: trimmedPhone, 
      password: '***' 
    });

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      console.log('Registration failed: Invalid email format:', trimmedEmail);
      return res.status(400).json(
        formatResponse(false, 'Please enter a valid email address')
      );
    }

    // Validate phone format
    const phoneRegex = /^[0-9]{10}$/;
    if (!phoneRegex.test(trimmedPhone)) {
      console.log('Registration failed: Invalid phone format:', trimmedPhone);
      return res.status(400).json(
        formatResponse(false, 'Please enter a valid 10-digit phone number')
      );
    }

    // Validate password strength
    if (trimmedPassword.length < 6) {
      console.log('Registration failed: Password too short for email:', trimmedEmail);
      return res.status(400).json(
        formatResponse(false, 'Password must be at least 6 characters long')
      );
    }

    // Check if user already exists
    const existingUser = await User.getByEmail(trimmedEmail);
    if (existingUser) {
      console.log('Registration failed: User already exists with email:', trimmedEmail);
      return res.status(400).json(
        formatResponse(false, 'User already exists with this email')
      );
    }

    // Create user
    const userId = await User.create({ 
      name: trimmedName, 
      email: trimmedEmail, 
      phone: trimmedPhone, 
      password: trimmedPassword 
    });
    console.log('User created with ID:', userId);
    
    const user = await User.getById(userId);

    // Send response
    res.status(201).json(
      formatResponse(
        true,
        'Registration successful',
        {
          user: {
            id: user.id,
            name: user.name,
            email: user.email
          }
        }
      )
    );
  } catch (error) {
    console.error('Registration error:', error);
    
    // Handle specific error messages
    if (error.message === 'Missing required fields') {
      return res.status(400).json(
        formatResponse(false, 'All fields are required')
      );
    }
    
    if (error.message === 'Invalid email format') {
      return res.status(400).json(
        formatResponse(false, 'Please enter a valid email address')
      );
    }
    
    if (error.message === 'Invalid phone format') {
      return res.status(400).json(
        formatResponse(false, 'Please enter a valid 10-digit phone number')
      );
    }
    
    if (error.message === 'Password must be at least 6 characters long') {
      return res.status(400).json(
        formatResponse(false, 'Password must be at least 6 characters long')
      );
    }
    
    // Handle duplicate entry error
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json(
        formatResponse(false, 'User already exists with this email')
      );
    }
    
    res.status(500).json(
      formatResponse(false, 'Failed to register')
    );
  }
};

// @desc    Google Login
// @route   POST /api/auth/google
// @access  Public
exports.googleLogin = async (req, res) => {
  try {
    const { token } = req.body;
    
    console.log('Google login attempt');
    
    // In a real implementation, you would verify the Google token
    // For now, we'll simulate a successful Google login
    
    // Check if user exists
    let user = await User.getByEmail('googleuser@example.com');
    
    if (!user) {
      // Create a new user
      const userId = await User.create({
        name: 'Google User',
        email: 'googleuser@example.com',
        phone: '9999999999',
        password: 'googleauth123' // This won't be used for Google auth
      });
      
      user = await User.getById(userId);
    }
    
    // Generate token
    const authToken = generateToken(user);
    
    res.status(200).json(
      formatResponse(
        true,
        'Google login successful',
        {
          token: authToken,  // <-- CRITICAL: Token must be included here
          user: {
            id: user.id,
            name: user.name,
            email: user.email
          }
        }
      )
    );
  } catch (error) {
    console.error('Google login error:', error);
    res.status(500).json(
      formatResponse(false, 'Failed to login with Google')
    );
  }
};

// @desc    Verify Token & Get User
// @route   GET /api/auth/verify-token
// @access  Private
exports.verifyToken = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    
    console.log('=== TOKEN VERIFICATION DEBUG ===');
    console.log('Authorization header:', authHeader);
    
    if (!authHeader) {
      console.log('Token verification failed: No Authorization header provided');
      return res.status(401).json(
        formatResponse(false, 'No token provided')
      );
    }
    
    if (!authHeader.startsWith('Bearer ')) {
      console.log('Token verification failed: Authorization header does not start with Bearer');
      return res.status(401).json(
        formatResponse(false, 'Invalid token format')
      );
    }

    const token = authHeader.split(' ')[1];
    console.log('Token extracted:', token ? token.substring(0, 20) + '...' : 'null');
    
    if (!token) {
      console.log('Token verification failed: No token extracted from header');
      return res.status(401).json(
        formatResponse(false, 'No token provided')
      );
    }

    console.log('JWT_SECRET from environment:', process.env.JWT_SECRET ? '***' + process.env.JWT_SECRET.substring(5, 10) + '***' : 'NOT SET');
    
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    console.log('Token decoded successfully:', { userId: decoded.userId, email: decoded.email });
    
    const user = await User.getById(decoded.userId);

    if (!user) {
      console.log('Token verification failed: User not found for ID:', decoded.userId);
      return res.status(401).json(
        formatResponse(false, 'Invalid token')
      );
    }

    console.log('Token verified successfully for user:', user.name);
    console.log('=== END TOKEN VERIFICATION DEBUG ===');

    // Send response
    res.status(200).json(
      formatResponse(
        true,
        'Token verified',
        {
          user: {
            id: user.id,
            name: user.name,
            email: user.email
          }
        }
      )
    );
  } catch (error) {
    console.error('Token verification error:', error);
    console.error('Error name:', error.name);
    console.error('Error message:', error.message);

    if (error.name === 'JsonWebTokenError') {
      console.log('Token verification failed: Invalid token');
      return res.status(401).json(
        formatResponse(false, 'Invalid token')
      );
    }

    if (error.name === 'TokenExpiredError') {
      console.log('Token verification failed: Token expired');
      return res.status(401).json(
        formatResponse(false, 'Token expired')
      );
    }

    res.status(500).json(
      formatResponse(false, 'Failed to verify token')
    );
  }
};