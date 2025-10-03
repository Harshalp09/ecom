const jwt = require('jsonwebtoken');

// Middleware for API authentication
module.exports.apiAuth = (req, res, next) => {
  try {
    console.log('=== API AUTH MIDDLEWARE DEBUG ===');
    
    // Get token from Authorization header
    const authHeader = req.headers.authorization;
    console.log('Authorization header:', authHeader);
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log('No token or invalid format');
      return res.status(401).json({ success: false, message: 'No token provided' });
    }
    
    const token = authHeader.split(' ')[1];
    console.log('Token extracted:', token ? token.substring(0, 20) + '...' : 'null');
    
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    console.log('Decoded token:', decoded);
    
    // Ensure consistent user ID field
    const user = {
      id: decoded.userId || decoded.id,
      userId: decoded.userId || decoded.id,
      email: decoded.email
    };
    
    // Add user info to request object
    req.user = user;
    console.log('User added to request:', req.user);
    
    console.log('=== END API AUTH MIDDLEWARE DEBUG ===');
    
    next();
  } catch (error) {
    console.error('API auth middleware error:', error);
    return res.status(401).json({ success: false, message: 'Invalid token' });
  }
};

// Middleware for admin authentication
module.exports.isAdmin = (req, res, next) => {
  try {
    console.log('Checking admin status, session:', req.session);
    
    if (!req.session.isAdmin) {
      console.log('User is not admin, redirecting to login');
      return res.redirect('/admin/login');
    }
    
    console.log('User is admin, proceeding');
    next();
  } catch (error) {
    console.error('Admin auth middleware error:', error);
    res.status(401).json({ success: false, message: 'Authentication error' });
  }
};

// Middleware for optional authentication (doesn't fail if not authenticated)
module.exports.optionalAuth = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = decoded;
    }
    
    next();
  } catch (error) {
    // Continue without authentication
    next();
  }
};

// Middleware to check if user is authenticated (for frontend routes)
module.exports.isAuthenticated = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
};

// Middleware to check if user has specific role
module.exports.hasRole = (role) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }
      
      // Assuming role information is stored in the token
      if (req.user.role !== role) {
        return res.status(403).json({ success: false, message: 'Insufficient permissions' });
      }
      
      next();
    } catch (error) {
      console.error('Role check middleware error:', error);
      res.status(500).json({ success: false, message: 'Server error' });
    }
  };
};