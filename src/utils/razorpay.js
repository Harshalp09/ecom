const Razorpay = require('razorpay');

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

// Generate signature for Razorpay webhook
razorpay.generateSignature = (payload, secret) => {
  const crypto = require('crypto');
  return crypto.createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
};

module.exports = razorpay;