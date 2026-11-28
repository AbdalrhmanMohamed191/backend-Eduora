
const express = require("express");
const router = express.Router();

const {
  register,
  verifyEmail,
  resendVerificationOtp,
  login,
  refreshAccessToken,
  logout
} = require("../controller/authController");

const {
  forgotPassword,
  resetPassword
} = require("../controller/passwordResetController");

const {
  validateRegister,
  validateLogin
} = require("../utils/authValidation");

const {
  loginLimiter,
  registerLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
  refreshTokenLimiter
} = require("../middlewares/authRateLimit");

// ========================================
// VALIDATION HELPERS
// ========================================

const validateEmail = (req, res, next) => {
  const email =
    typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!email || !emailRegex.test(email)) {
    return res.status(400).json({
      success: false,
      message: "Please provide a valid email address."
    });
  }

  req.body.email = email;

  next();
};

// ========================================
// VERIFY EMAIL VALIDATION
// ========================================

const validateEmailVerification = (req, res, next) => {
  const { otp } = req.body || {};

  if (
    typeof otp !== "string" ||
    !/^\d{6}$/.test(otp.trim())
  ) {
    return res.status(400).json({
      success: false,
      message: "Verification code must contain exactly 6 digits."
    });
  }

  req.body.otp = otp.trim();

  next();
};

// ========================================
// RESET PASSWORD VALIDATION
// ========================================

const validateResetPassword = (req, res, next) => {
  const { token } = req.params;
  const { password } = req.body || {};

  if (
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/i.test(token)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid or missing reset token."
    });
  }

  if (typeof password !== "string" || !password) {
    return res.status(400).json({
      success: false,
      message: "New password is required."
    });
  }

  if (
    password.length < 8 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return res.status(400).json({
      success: false,
      message: "Password must be at least 8 characters and not exceed 72 bytes."
    });
  }

  next();
};

// ========================================
// REGISTER
// ========================================

router.post(
  "/register",
  registerLimiter,
  (req, res, next) => {
    const errors = validateRegister(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors
      });
    }

    next();
  },
  register
);

// ========================================
// VERIFY EMAIL
// ========================================

router.post(
  "/verify-email",
  loginLimiter,
  validateEmail,
  validateEmailVerification,
  verifyEmail
);

// ========================================
// RESEND VERIFICATION OTP
// ========================================

router.post(
  "/resend-verification-otp",
  forgotPasswordLimiter,
  validateEmail,
  resendVerificationOtp
);

// ========================================
// LOGIN
// ========================================

router.post(
  "/login",
  loginLimiter,
  (req, res, next) => {
    const errors = validateLogin(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors
      });
    }

    next();
  },
  login
);

// ========================================
// FORGOT PASSWORD
// ========================================

router.post(
  "/forgot-password",
  forgotPasswordLimiter,
  validateEmail,
  forgotPassword
);

// ========================================
// RESET PASSWORD
// ========================================

router.post(
  "/reset-password/:token",
  resetPasswordLimiter,
  validateResetPassword,
  resetPassword
);

// ========================================
// REFRESH TOKEN
// ========================================

router.post(
  "/refresh",
  refreshTokenLimiter,
  refreshAccessToken
);

// ========================================
// LOGOUT
// ========================================

router.post("/logout", logout);

module.exports = router;
