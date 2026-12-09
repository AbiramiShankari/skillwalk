const rateLimit = require('express-rate-limit');

const sensitiveRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests, please try again in a minute.',
    },
  },
});

module.exports = {
  sensitiveRateLimiter,
};
