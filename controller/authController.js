
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const RefreshToken = require("../models/RefreshToken");

const { sendVerificationEmail } = require("../utils/emailService");

const {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  REFRESH_TOKEN_MAX_AGE
} = require("../utils/tokenUtils");

// ========================================
// EMAIL VERIFICATION CONFIGURATION
// ========================================

const OTP_EXPIRY_MINUTES = 10;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;

const generateOtp = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

const hashOtp = (otp) => {
  return crypto
    .createHash("sha256")
    .update(otp)
    .digest("hex");
};

const clearOtpFields = (user) => {
  user.emailVerificationOtpHash = null;
  user.emailVerificationOtpExpiresAt = null;
  user.emailVerificationOtpLastSentAt = null;
  user.emailVerificationOtpAttempts = 0;
};

const createAndSendVerificationOtp = async (user) => {
  const otp = generateOtp();

  user.emailVerificationOtpHash = hashOtp(otp);
  user.emailVerificationOtpExpiresAt = new Date(
    Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000
  );
  user.emailVerificationOtpLastSentAt = new Date();
  user.emailVerificationOtpAttempts = 0;

  await user.save();

  try {
    await sendVerificationEmail(
      user.email,
      otp,
      user.fullName
    );
  } catch (error) {
    // Allow the user to request another code immediately
    user.emailVerificationOtpLastSentAt = null;
    await user.save();

    throw error;
  }
};

// ========================================
// COOKIE CONFIGURATION
// ========================================

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api/v1/auth",
  maxAge: REFRESH_TOKEN_MAX_AGE
};

const setRefreshCookie = (res, token) => {
  res.cookie("eduora_refresh_token", token, cookieOptions);
};

const clearRefreshCookie = (res) => {
  res.clearCookie("eduora_refresh_token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/v1/auth"
  });
};

// ========================================
// REGISTER
// ========================================

const register = async (req, res) => {
  try {
    const { fullName, email, password, phone } = req.body;

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered."
      });
    }

    const user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      password,
      phone: phone?.trim() || undefined,
      role: "student",
      isEmailVerified: false
    });

    try {
      await createAndSendVerificationOtp(user);
    } catch (emailError) {
      console.error("Verification Email Error:", emailError);

      return res.status(503).json({
        success: false,
        message: "Your account was created, but we could not send the verification email. Please request a new code.",
        data: {
          userId: user._id,
          email: user.email,
          requiresEmailVerification: true
        }
      });
    }

    return res.status(201).json({
      success: true,
      message: "Account created successfully. A verification code has been sent to your email.",
      data: {
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          isEmailVerified: false
        },
        requiresEmailVerification: true
      }
    });

  } catch (error) {
    console.error("Register Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered."
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: "Invalid registration data."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Something went wrong during registration."
    });
  }
};

// ========================================
// VERIFY EMAIL
// ========================================

const verifyEmail = async (req, res) => {
  try {
    const { email, otp } = req.body;

    const normalizedEmail = email.trim().toLowerCase();

    const user = await User.findOne({
      email: normalizedEmail
    }).select(
      "+emailVerificationOtpHash " +
      "+emailVerificationOtpExpiresAt " +
      "+emailVerificationOtpAttempts"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Account not found."
      });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: "Email is already verified."
      });
    }

    if (
      !user.emailVerificationOtpHash ||
      !user.emailVerificationOtpExpiresAt
    ) {
      return res.status(400).json({
        success: false,
        message: "No active verification code. Please request a new one."
      });
    }

    if (user.emailVerificationOtpExpiresAt <= new Date()) {
      clearOtpFields(user);
      await user.save();

      return res.status(400).json({
        success: false,
        message: "Verification code has expired. Please request a new one."
      });
    }

    if (user.emailVerificationOtpAttempts >= OTP_MAX_ATTEMPTS) {
      clearOtpFields(user);
      await user.save();

      return res.status(429).json({
        success: false,
        message: "Too many incorrect attempts. Please request a new code."
      });
    }

    const submittedOtpHash = hashOtp(String(otp).trim());

    const isOtpValid = crypto.timingSafeEqual(
      Buffer.from(user.emailVerificationOtpHash, "hex"),
      Buffer.from(submittedOtpHash, "hex")
    );

    if (!isOtpValid) {
      user.emailVerificationOtpAttempts += 1;

      const remainingAttempts =
        OTP_MAX_ATTEMPTS - user.emailVerificationOtpAttempts;

      if (remainingAttempts <= 0) {
        clearOtpFields(user);
        await user.save();

        return res.status(429).json({
          success: false,
          message: "Too many incorrect attempts. Please request a new code."
        });
      }

      await user.save();

      return res.status(400).json({
        success: false,
        message: "Invalid verification code.",
        data: {
          remainingAttempts
        }
      });
    }

    // Verify account
    user.isEmailVerified = true;

    clearOtpFields(user);

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Email verified successfully. You can now login.",
      data: {
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          isEmailVerified: true
        }
      }
    });

  } catch (error) {
    console.error("Verify Email Error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong during email verification."
    });
  }
};

// ========================================
// RESEND VERIFICATION OTP
// ========================================

const resendVerificationOtp = async (req, res) => {
  try {
    const { email } = req.body;

    const normalizedEmail = email.trim().toLowerCase();

    const user = await User.findOne({
      email: normalizedEmail
    }).select(
      "+emailVerificationOtpHash " +
      "+emailVerificationOtpExpiresAt " +
      "+emailVerificationOtpLastSentAt " +
      "+emailVerificationOtpAttempts"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Account not found."
      });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: "Email is already verified."
      });
    }

    if (user.emailVerificationOtpLastSentAt) {
      const elapsedSeconds =
        (Date.now() - user.emailVerificationOtpLastSentAt.getTime()) / 1000;

      const remainingSeconds = Math.ceil(
        OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds
      );

      if (remainingSeconds > 0) {
        return res.status(429).json({
          success: false,
          message: `Please wait ${remainingSeconds} seconds before requesting another code.`,
          data: {
            retryAfter: remainingSeconds
          }
        });
      }
    }

    await createAndSendVerificationOtp(user);

    return res.status(200).json({
      success: true,
      message: "A new verification code has been sent to your email."
    });

  } catch (error) {
    console.error("Resend Verification OTP Error:", error);

    return res.status(503).json({
      success: false,
      message: "Could not send verification email. Please try again."
    });
  }
};

// ========================================
// LOGIN
// ========================================

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const normalizedEmail = email.trim().toLowerCase();

    const user = await User.findOne({
  email: normalizedEmail
}).select("+password");

const passwordMatch = user
  ? await user.comparePassword(password)
  : false;

console.log("LOGIN DEBUG:", {
  email: normalizedEmail,
  userFound: Boolean(user),
  passwordExists: Boolean(user?.password),
  passwordMatch
});

if (!user || !passwordMatch) {
  return res.status(401).json({
    success: false,
    message: "Invalid email or password."
  });
}

    if (!user.isEmailVerified) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email before logging in.",
        data: {
          requiresEmailVerification: true,
          email: user.email
        }
      });
    }

    // Generate session family
    const familyId = crypto.randomUUID();

    // Generate tokens
    const refresh = generateRefreshToken(
      user._id,
      familyId
    );

    const accessToken = generateAccessToken(
      user._id,
      user.role
    );

    // Save hashed refresh token
    await RefreshToken.create({
      user: user._id,
      tokenHash: refresh.tokenHash,
      familyId,
      expiresAt: refresh.expiresAt
    });

    user.lastLoginAt = new Date();
    await user.save();

    setRefreshCookie(res, refresh.token);

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      data: {
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          isEmailVerified: user.isEmailVerified
        },
        accessToken
      }
    });

  } catch (error) {
    console.error("Login Error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong during login."
    });
  }
};

// ========================================
// REFRESH ACCESS TOKEN
// ========================================

const refreshAccessToken = async (req, res) => {
  let newRefreshRecord = null;

  try {
    const token = req.cookies?.eduora_refresh_token;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Refresh token is required."
      });
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_REFRESH_SECRET
    );

    if (
      !decoded.userId ||
      !decoded.familyId ||
      !decoded.jti
    ) {
      clearRefreshCookie(res);

      return res.status(401).json({
        success: false,
        message: "Invalid refresh token payload."
      });
    }

    const oldTokenHash = hashToken(token);

    const oldRecord = await RefreshToken.findOne({
      tokenHash: oldTokenHash,
      user: decoded.userId,
      familyId: decoded.familyId
    });

    if (!oldRecord) {
      clearRefreshCookie(res);

      return res.status(401).json({
        success: false,
        message: "Refresh session not found."
      });
    }

    // Detect token reuse
    if (oldRecord.revokedAt) {
      await RefreshToken.updateMany(
        {
          familyId: decoded.familyId,
          revokedAt: null
        },
        {
          $set: {
            revokedAt: new Date()
          }
        }
      );

      clearRefreshCookie(res);

      return res.status(401).json({
        success: false,
        message: "Refresh token reuse detected. Please login again."
      });
    }

    if (oldRecord.expiresAt <= new Date()) {
      clearRefreshCookie(res);

      return res.status(401).json({
        success: false,
        message: "Refresh token has expired."
      });
    }

    const user = await User.findById(decoded.userId)
      .select("_id role isActive isEmailVerified");

    if (!user || !user.isActive || !user.isEmailVerified) {
      await RefreshToken.updateMany(
        {
          familyId: decoded.familyId,
          revokedAt: null
        },
        {
          $set: {
            revokedAt: new Date()
          }
        }
      );

      clearRefreshCookie(res);

      return res.status(403).json({
        success: false,
        message: "Your account is unavailable or your email is not verified."
      });
    }

    // Generate replacement refresh token
    const newRefresh = generateRefreshToken(
      user._id,
      decoded.familyId
    );

    newRefreshRecord = await RefreshToken.create({
      user: user._id,
      tokenHash: newRefresh.tokenHash,
      familyId: decoded.familyId,
      expiresAt: newRefresh.expiresAt
    });

    // Atomically revoke old token
    const rotatedRecord = await RefreshToken.findOneAndUpdate(
      {
        _id: oldRecord._id,
        revokedAt: null,
        expiresAt: { $gt: new Date() }
      },
      {
        $set: {
          revokedAt: new Date(),
          replacedByTokenHash: newRefresh.tokenHash
        }
      },
      {
        new: true
      }
    );

    if (!rotatedRecord) {
      await RefreshToken.deleteOne({
        _id: newRefreshRecord._id
      });

      newRefreshRecord = null;

      const latestRecord = await RefreshToken.findById(
        oldRecord._id
      );

      if (latestRecord?.revokedAt) {
        await RefreshToken.updateMany(
          {
            familyId: decoded.familyId,
            revokedAt: null
          },
          {
            $set: {
              revokedAt: new Date()
            }
          }
        );
      }

      clearRefreshCookie(res);

      return res.status(401).json({
        success: false,
        message: "Refresh session is no longer valid. Please login again."
      });
    }

    newRefreshRecord = null;

    const accessToken = generateAccessToken(
      user._id,
      user.role
    );

    setRefreshCookie(res, newRefresh.token);

    return res.status(200).json({
      success: true,
      message: "Token refreshed successfully.",
      data: {
        accessToken
      }
    });

  } catch (error) {
    if (newRefreshRecord) {
      await RefreshToken.deleteOne({
        _id: newRefreshRecord._id
      }).catch((cleanupError) => {
        console.error("Refresh Cleanup Error:", cleanupError);
      });
    }

    if (
      error.name === "TokenExpiredError" ||
      error.name === "JsonWebTokenError" ||
      error.name === "NotBeforeError"
    ) {
      clearRefreshCookie(res);

      return res.status(401).json({
        success: false,
        message: "Invalid or expired refresh token."
      });
    }

    console.error("Refresh Token Error:", error);

    return res.status(500).json({
      success: false,
      message: "Could not refresh authentication session."
    });
  }
};

// ========================================
// LOGOUT
// ========================================

const logout = async (req, res) => {
  try {
    const token = req.cookies?.eduora_refresh_token;

    if (token) {
      await RefreshToken.updateOne(
        {
          tokenHash: hashToken(token),
          revokedAt: null
        },
        {
          $set: {
            revokedAt: new Date()
          }
        }
      );
    }

    clearRefreshCookie(res);

    return res.status(200).json({
      success: true,
      message: "Logged out successfully."
    });

  } catch (error) {
    console.error("Logout Error:", error);

    return res.status(500).json({
      success: false,
      message: "Logout failed."
    });
  }
};

// ========================================
// EXPORTS
// ========================================

module.exports = {
  register,
  verifyEmail,
  resendVerificationOtp,
  login,
  refreshAccessToken,
  logout
};
