
const { rateLimit } = require("express-rate-limit");

const createAuthLimiter = ({
  windowMs,
  limit,
  message
}) => {
  return rateLimit({
    windowMs,
    limit,

    standardHeaders: true,
    legacyHeaders: false,

    message: {
      success: false,
      message
    },

    handler: (req, res, next, options) => {
      res.status(options.statusCode).json(options.message);
    }
  });
};

// LOGIN: 5 attempts per 15 minutes
const loginLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: "Too many login attempts. Please try again later."
});

// REGISTER: 5 attempts per hour
const registerLimiter = createAuthLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: "Too many registration attempts. Please try again later."
});

// FORGOT PASSWORD: 3 requests per 15 minutes
const forgotPasswordLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  message: "Too many password reset requests. Please try again later."
});

// RESET PASSWORD: 10 attempts per 15 minutes
const resetPasswordLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: "Too many reset attempts. Please try again later."
});

// REFRESH TOKEN: 30 requests per 15 minutes
const refreshTokenLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: "Too many refresh requests. Please try again later."
});

// VERIFY EMAIL: 5 attempts per 15 minutes
const verifyEmailLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: "Too many verification attempts. Please try again later."
});

// RESEND OTP: 3 requests per 15 minutes
const resendOtpLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  message: "Too many verification code requests. Please try again later."
});

module.exports = {
  loginLimiter,
  registerLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
  refreshTokenLimiter,
  verifyEmailLimiter,
  resendOtpLimiter
};
