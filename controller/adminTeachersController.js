const User = require("../models/User");

// ========================================
// ADMIN CREATE TEACHER
// ========================================

const adminCreateTeacher = async (req, res) => {
  try {
    const fullName =
      typeof req.body.fullName === "string"
        ? req.body.fullName.trim()
        : "";

    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";

    const phone =
      typeof req.body.phone === "string"
        ? req.body.phone.trim()
        : "";

    const password =
      typeof req.body.password === "string"
        ? req.body.password
        : "";

    // Validate required fields
    if (!fullName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Full name, email and password are required."
      });
    }

    if (fullName.length < 3 || fullName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Full name must be between 3 and 100 characters."
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters."
      });
    }

    if (phone && phone.length > 20) {
      return res.status(400).json({
        success: false,
        message: "Phone number is too long."
      });
    }

    // Check duplicate email
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered."
      });
    }

    // Create teacher account
    const teacher = await User.create({
      fullName,
      email,
      phone: phone || undefined,
      password,
      role: "teacher",
      isEmailVerified: true,
      isActive: true
    });

    return res.status(201).json({
      success: true,
      message: "Teacher account created successfully.",
      data: {
        teacher: {
          id: teacher._id,
          fullName: teacher.fullName,
          email: teacher.email,
          phone: teacher.phone,
          role: teacher.role,
          isActive: teacher.isActive,
          isEmailVerified: teacher.isEmailVerified,
          createdAt: teacher.createdAt
        }
      }
    });

  } catch (error) {
    console.error("Admin Create Teacher Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered."
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    return res.status(500).json({
      success: false,
      message: "Could not create teacher account."
    });
  }
};

module.exports = {
  adminCreateTeacher
};