
const crypto = require("crypto");
const mongoose = require("mongoose");
const { Resend } = require("resend");

const User = require("../models/User");
const RefreshToken = require("../models/RefreshToken");
const PasswordResetToken = require("../models/PasswordResetToken");

// ========================================
// CONFIGURATION
// ========================================

const IS_PRODUCTION = process.env.IS_PRODUCTION === "true";

const RESET_TOKEN_EXPIRY = 15 * 60 * 1000;
const RESET_TOKEN_BYTES = 32;

const GENERIC_FORGOT_MESSAGE =
  "If an account exists with this email, a password reset link will be sent.";

const getClientUrl = () => {
  const url = IS_PRODUCTION
    ? process.env.PRODUCTION_CLIENT_URL
    : process.env.LOCAL_CLIENT_URL || "http://localhost:5173";

  if (!url) {
    throw new Error("Client URL is not configured.");
  }

  let parsedUrl;

  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error("Invalid client URL configuration.");
  }

  if (IS_PRODUCTION && parsedUrl.protocol !== "https:") {
    throw new Error("Production client URL must use HTTPS.");
  }

  return parsedUrl.origin;
};

const getResendClient = () => {
  if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY is not configured.");
  }

  return new Resend(process.env.RESEND_API_KEY);
};

const escapeHtml = (value = "") => {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };

    return entities[character];
  });
};

const hashToken = (token) => {
  return crypto.createHash("sha256").update(token).digest("hex");
};

// ========================================
// FORGOT PASSWORD
// ========================================

const forgotPassword = async (req, res) => {
  try {
    console.log("[FORGOT PASSWORD] Request received");

console.log("[FORGOT PASSWORD] Configuration:", {
  mongoConnected: mongoose.connection.readyState === 1,
  hasResendKey: Boolean(process.env.RESEND_API_KEY),
  hasEmailFrom: Boolean(process.env.EMAIL_FROM),
  hasProductionClientUrl: Boolean(process.env.PRODUCTION_CLIENT_URL),
  isProduction: process.env.IS_PRODUCTION
});
    const email =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required."
      });
    }

    const user = await User.findOne({
      email,
      isActive: true
    });

    // Do not reveal whether an account exists.
    if (!user) {
      return res.status(200).json({
        success: true,
        message: GENERIC_FORGOT_MESSAGE
      });
    }

    const clientUrl = getClientUrl();
    const emailFrom = process.env.EMAIL_FROM;

    if (!emailFrom) {
      throw new Error("EMAIL_FROM is not configured.");
    }

    // Generate a cryptographically secure token.
    const resetToken = crypto
      .randomBytes(RESET_TOKEN_BYTES)
      .toString("hex");

    const tokenHash = hashToken(resetToken);

    // Remove previous reset tokens.
    await PasswordResetToken.deleteMany({
      user: user._id
    });

    // Store only the hashed token.
    await PasswordResetToken.create({
      user: user._id,
      tokenHash,
      expiresAt: new Date(Date.now() + RESET_TOKEN_EXPIRY)
    });

    const resetUrl =
      `${clientUrl}/reset-password/${resetToken}`;

    const safeName = escapeHtml(user.fullName);

    try {
      const resend = getResendClient();

      const { error } = await resend.emails.send({
        from: emailFrom,
        to: user.email,
        subject: "Reset Your Eduora Password",
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:30px;color:#222;">
            <h2>Password Reset Request</h2>

            <p>Hello ${safeName},</p>

            <p>
              We received a request to reset your Eduora account password.
            </p>

            <p>
              Click the button below to create a new password.
            </p>

            <a
              href="${resetUrl}"
              style="display:inline-block;padding:14px 24px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:8px;"
            >
              Reset Password
            </a>

            <p style="margin-top:25px;">
              This link expires in 15 minutes.
            </p>

            <p>
              If you did not request a password reset, you can ignore this email.
            </p>

            <p>Eduora Team</p>
          </div>
        `
      });

      // if (error) {
      //   throw new Error("Password reset email could not be sent.");
      // }
      if (error) {
  console.error("[RESEND ERROR]", error);

  throw new Error(
    error.message || "Password reset email could not be sent."
  );
}
    } catch (emailError) {
      await PasswordResetToken.deleteMany({
        user: user._id,
        tokenHash
      });

      throw emailError;
    }

    return res.status(200).json({
      success: true,
      message: GENERIC_FORGOT_MESSAGE
    });
  } catch (error) {
    // console.error("Forgot Password Error:", error.message);
    console.error("[FORGOT PASSWORD FULL ERROR]", {
  message: error.message,
  name: error.name,
  stack: error.stack
});

    return res.status(500).json({
      success: false,
      message: "Could not process your password reset request."
    });
  }
};

// ========================================
// RESET PASSWORD
// ========================================

const resetPassword = async (req, res) => {
  const session = await mongoose.startSession();

  try {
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

    const tokenHash = hashToken(token);

    let resetStatus = "invalid";

    await session.withTransaction(async () => {
      const now = new Date();

      // Atomically consume the token.
      const resetRecord =
        await PasswordResetToken.findOneAndUpdate(
          {
            tokenHash,
            usedAt: null,
            expiresAt: { $gt: now }
          },
          {
            $set: { usedAt: now }
          },
          {
            new: true,
            session
          }
        );

      if (!resetRecord) {
        resetStatus = "invalid";
        return;
      }

      const user = await User.findById(resetRecord.user)
        .select("+password")
        .session(session);

      if (!user || !user.isActive) {
        throw new Error("RESET_ACCOUNT_UNAVAILABLE");
      }

      // User pre-save middleware hashes the password.
      user.password = password;
      await user.save({ session });

      // Revoke all active refresh sessions.
      await RefreshToken.updateMany(
        {
          user: user._id,
          revokedAt: null
        },
        {
          $set: { revokedAt: now }
        },
        { session }
      );

      // Remove all reset tokens belonging to this user.
      await PasswordResetToken.deleteMany(
        { user: user._id },
        { session }
      );

      resetStatus = "success";
    });

    if (resetStatus !== "success") {
      return res.status(400).json({
        success: false,
        message: "Reset link is invalid, expired, or already used."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Password has been reset successfully. Please login again."
    });
  } catch (error) {
    if (error.message === "RESET_ACCOUNT_UNAVAILABLE") {
      return res.status(400).json({
        success: false,
        message: "This account is unavailable."
      });
    }

    console.error("Reset Password Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not reset your password."
    });
  } finally {
    await session.endSession();
  }
};

module.exports = {
  forgotPassword,
  resetPassword
};
