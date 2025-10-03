const express = require('express');
const router = express.Router();
const customerController = require('../controllers/customerController');
const auth = require('../middleware/auth');

// API routes for customers
router.get('/', auth.apiAuth, customerController.getAllCustomers);
router.get('/:id', auth.apiAuth, customerController.getCustomerById);
router.put('/:id', auth.apiAuth, customerController.updateCustomer);
router.delete('/:id', auth.apiAuth, customerController.deleteCustomer);
router.get('/:id/orders', auth.apiAuth, customerController.getCustomerOrders);
router.get('/:id/stats', auth.apiAuth, customerController.getCustomerStats);

module.exports = router;