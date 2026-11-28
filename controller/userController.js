
const User = require("../models/User");
const RefreshToken = require("../models/RefreshToken");
const CenterTeacher = require("../models/CenterTeacher");

// ========================================
// GET CURRENT USER PROFILE
// ========================================

const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId)
      .select(
        "fullName email phone role avatar isEmailVerified isActive createdAt"
      );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "User profile retrieved successfully.",
      data: { user }
    });
  } catch (error) {
    console.error("Get Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve user profile."
    });
  }
};

// ========================================
// UPDATE CURRENT USER PROFILE
// ========================================

const updateMe = async (req, res) => {
  try {
    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body."
      });
    }

    const { fullName, phone } = req.body;

    const allowedFields = ["fullName", "phone"];
    const requestedFields = Object.keys(req.body);

    const invalidFields = requestedFields.filter(
      (field) => !allowedFields.includes(field)
    );

    if (invalidFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "You cannot update these fields.",
        errors: invalidFields
      });
    }

    if (requestedFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide at least one field to update."
      });
    }

    const user = await User.findById(req.user.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    if (fullName !== undefined) {
      if (
        typeof fullName !== "string" ||
        fullName.trim().length < 3 ||
        fullName.trim().length > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Full name must be between 3 and 100 characters."
        });
      }

      user.fullName = fullName.trim();
    }

    if (phone !== undefined) {
      if (
        phone !== null &&
        (typeof phone !== "string" || phone.trim().length > 20)
      ) {
        return res.status(400).json({
          success: false,
          message: "Phone number is invalid."
        });
      }

      user.phone = phone?.trim() || null;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      data: {
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          role: user.role,
          avatar: user.avatar
        }
      }
    });
  } catch (error) {
    console.error("Update Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update profile."
    });
  }
};

// ========================================
// GET TEACHER'S CENTERS
// ========================================

const getMyTeachingCenters = async (req, res) => {
  try {
    const relationships = await CenterTeacher.find({
      teacher: req.user.userId,
      status: "active"
    })
      .populate({
        path: "center",
        match: {
          isActive: true,
          status: "approved"
        },
        select:
          "name description logo coverImage contactPhone contactEmail address subjects status isActive"
      })
      .sort({ joinedAt: -1 });

    const centers = relationships
      .filter((relationship) => relationship.center)
      .map((relationship) => ({
        relationshipId: relationship._id,
        center: relationship.center,
        subjects: relationship.subjects,
        joinedAt: relationship.joinedAt
      }));

    return res.status(200).json({
      success: true,
      message: "Teaching centers retrieved successfully.",
      results: centers.length,
      data: {
        centers
      }
    });
  } catch (error) {
    console.error("Get Teaching Centers Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve teaching centers."
    });
  }
};

// ========================================
// CHANGE PASSWORD
// ========================================

const changePassword = async (req, res) => {
  try {
    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body."
      });
    }

    const { currentPassword, newPassword } = req.body;

    if (
      typeof currentPassword !== "string" ||
      !currentPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Current password is required."
      });
    }

    if (
      typeof newPassword !== "string" ||
      newPassword.length < 8 ||
      Buffer.byteLength(newPassword, "utf8") > 72
    ) {
      return res.status(400).json({
        success: false,
        message: "New password must be between 8 and 72 bytes."
      });
    }

    const user = await User.findById(req.user.userId)
      .select("+password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    const isPasswordCorrect = await user.comparePassword(
      currentPassword
    );

    if (!isPasswordCorrect) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect."
      });
    }

    const isSamePassword = await user.comparePassword(
      newPassword
    );

    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different from current password."
      });
    }

    user.password = newPassword;
    await user.save();

    await RefreshToken.updateMany(
      {
        user: user._id,
        revokedAt: null
      },
      {
        $set: {
          revokedAt: new Date()
        }
      }
    );

    return res.status(200).json({
      success: true,
      message:
        "Password changed successfully. Please log in again on all devices."
    });
  } catch (error) {
    console.error("Change Password Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to change password."
    });
  }
};

// ========================================
// EXPORTS
// ========================================

module.exports = {
  getMe,
  updateMe,
  getMyTeachingCenters,
  changePassword
};
