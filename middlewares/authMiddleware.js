
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");

const protect = async (req, res, next) => {
  try {
    // Check Authorization Header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required. Please login first."
      });
    }

    // Extract Access Token
    const token = authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Access token is missing."
      });
    }

    // Verify Access Token
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    // Validate Token Payload
    if (
      !decoded.userId ||
      !mongoose.Types.ObjectId.isValid(decoded.userId)
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid token payload."
      });
    }

    // Get Current User From Database
    const user = await User.findById(decoded.userId)
      .select("_id role isActive");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User no longer exists."
      });
    }

    // Check Account Status
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account has been disabled."
      });
    }

    // Attach Authenticated User
    req.user = {
      userId: user._id.toString(),
      role: user.role
    };

    return next();

  } catch (error) {
    // JWT Errors
    if (
      error.name === "TokenExpiredError" ||
      error.name === "JsonWebTokenError" ||
      error.name === "NotBeforeError"
    ) {
      return res.status(401).json({
        success: false,
        message:
          error.name === "TokenExpiredError"
            ? "Access token has expired."
            : "Invalid access token."
      });
    }

    console.error("Authentication Middleware Error:", error);

    return res.status(500).json({
      success: false,
      message: "Authentication failed due to a server error."
    });
  }
};

module.exports = protect;
