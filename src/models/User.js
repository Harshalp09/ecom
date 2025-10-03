const pool = require('../config/db');
const bcrypt = require('bcryptjs');

class User {
  static async getByEmail(email) {
    try {
      console.log('Getting user by email:', email);
      
      if (!email) {
        console.error('No email provided to getByEmail');
        return null;
      }
      
      const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
      
      console.log('Query result rows length:', rows.length);
      
      if (rows.length === 0) {
        console.log('No user found with email:', email);
        return null;
      }
      
      console.log('User found:', { id: rows[0].id, name: rows[0].name, email: rows[0].email });
      return rows[0];
    } catch (error) {
      console.error('Error getting user by email:', error);
      throw error;
    }
  }

  static async getById(id) {
    try {
      console.log('Getting user by ID:', id);
      
      if (!id) {
        console.error('No ID provided to getById');
        return null;
      }
      
      const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [id]);
      
      console.log('Query result rows length:', rows.length);
      
      if (rows.length === 0) {
        console.log('No user found with ID:', id);
        return null;
      }
      
      console.log('User found:', { id: rows[0].id, name: rows[0].name, email: rows[0].email });
      return rows[0];
    } catch (error) {
      console.error('Error getting user by ID:', error);
      throw error;
    }
  }

  static async create(userData) {
    try {
      const { name, email, phone, password } = userData;
      
      console.log('Creating user with data:', { name, email, phone, password: '***' });
      
      if (!name || !email || !phone || !password) {
        console.error('Missing required fields for user creation');
        throw new Error('Missing required fields');
      }
      
      // Log the exact password being hashed
      console.log('Exact password being hashed:', password);
      
      // Hash the password with a salt round of 10
      const hashedPassword = await bcrypt.hash(password, 10);
      console.log('Hashed password:', hashedPassword);
      
      const [result] = await pool.query(
        'INSERT INTO users (name, email, phone, password) VALUES (?, ?, ?, ?)',
        [name, email, phone, hashedPassword]
      );
      
      console.log('User created with ID:', result.insertId);
      return result.insertId;
    } catch (error) {
      console.error('Error creating user:', error);
      throw error;
    }
  }

  static async verifyLogin(email, password) {
    try {
      console.log('Verifying login for email:', email);
      console.log('Password provided (first 2 chars):', password ? password.substring(0, 2) + '***' : 'none');
      
      if (!email || !password) {
        console.error('Missing email or password for login verification');
        return null;
      }
      
      // Get user by email
      const user = await this.getByEmail(email);
      
      if (!user) {
        console.log('User not found for email:', email);
        return null;
      }
      
      console.log('User found, comparing passwords');
      console.log('Stored password hash:', user.password);
      console.log('Provided password for comparison:', password);
      
      // Compare provided password with stored hash
      const isMatch = await bcrypt.compare(password, user.password);
      
      console.log('Password match result:', isMatch);
      
      if (!isMatch) {
        console.log('Password mismatch for email:', email);
        return null;
      }
      
      // Update last login time
      await pool.query(
        'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?',
        [user.id]
      );
      
      console.log('Login successful for user:', user.name);
      return user;
    } catch (error) {
      console.error('Error verifying login:', error);
      throw error;
    }
  }
}

module.exports = User;