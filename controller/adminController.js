
const mongoose = require("mongoose");
const User = require("../models/User");

// ======================================
// GET ALL USERS
// ======================================
const getAllUsers = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 10, 1),
      100
    );

    const skip = (page - 1) * limit;

    const { search, role, isActive } = req.query;

    const filter = {};

    // Search by name or email
    if (search && search.trim()) {
      const escapedSearch = search.trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.$or = [
        { fullName: { $regex: escapedSearch, $options: "i" } },
        { email: { $regex: escapedSearch, $options: "i" } }
      ];
    }

    // Filter by role
    const allowedRoles = [
      "admin",
      "centerOwner",
      "teacher",
      "student"
    ];

    if (role) {
      if (!allowedRoles.includes(role)) {
        return res.status(400).json({
          success: false,
          message: "Invalid user role."
        });
      }

      filter.role = role;
    }

    // Filter by account status
    if (isActive !== undefined) {
      if (!["true", "false"].includes(isActive)) {
        return res.status(400).json({
          success: false,
          message: "isActive must be true or false."
        });
      }

      filter.isActive = isActive === "true";
    }

    const [users, totalUsers] = await Promise.all([
      User.find(filter)
        .select(
          "fullName email phone role avatar isEmailVerified isActive createdAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      User.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      message: "Users retrieved successfully.",
      data: {
        users,
        pagination: {
          currentPage: page,
          limit,
          totalUsers,
          totalPages: Math.ceil(totalUsers / limit),
          hasNextPage: page < Math.ceil(totalUsers / limit),
          hasPreviousPage: page > 1
        }
      }
    });

  } catch (error) {
    console.error("Get All Users Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve users."
    });
  }
};

// ======================================
// GET USER BY ID
// ======================================
const getUserById = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID."
      });
    }

    const user = await User.findById(userId)
      .select(
        "fullName email phone role avatar isEmailVerified isActive lastLoginAt createdAt updatedAt"
      )
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "User retrieved successfully.",
      data: { user }
    });

  } catch (error) {
    console.error("Get User By ID Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve user."
    });
  }
};

// ======================================
// UPDATE USER STATUS
// ======================================
const updateUserStatus = async (req, res) => {
  try {
    const { userId } = req.params;
    const { isActive } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID."
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be a boolean value."
      });
    }

    if (userId === req.user.userId) {
      return res.status(400).json({
        success: false,
        message: "You cannot change your own account status."
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    if (user.role === "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin accounts cannot be managed through this endpoint."
      });
    }

    user.isActive = isActive;
    await user.save();

    return res.status(200).json({
      success: true,
      message: `User account ${isActive ? "activated" : "deactivated"} successfully.`,
      data: {
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          isActive: user.isActive
        }
      }
    });

  } catch (error) {
    console.error("Update User Status Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update user status."
    });
  }
};

// ======================================
// UPDATE USER ROLE
// ======================================
const updateUserRole = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID."
      });
    }

    const allowedRoles = [
      "centerOwner",
      "teacher",
      "student"
    ];

    if (!allowedRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role. Allowed roles: centerOwner, teacher, student."
      });
    }

    if (userId === req.user.userId) {
      return res.status(400).json({
        success: false,
        message: "You cannot change your own role."
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    if (user.role === "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin roles cannot be changed through this endpoint."
      });
    }

    user.role = role;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "User role updated successfully.",
      data: {
        user: {
          id: user._id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          isActive: user.isActive
        }
      }
    });

  } catch (error) {
    console.error("Update User Role Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update user role."
    });
  }
};


// ======================================
// GET ALL TEACHERS
// ======================================
const getAllTeachers = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 10, 1),
      100
    );

    const skip = (page - 1) * limit;

    const { search, isActive } = req.query;

    // Teachers only
    const filter = {
      role: "teacher"
    };

    // Search by name or email
    if (search && search.trim()) {
      const escapedSearch = search.trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.$or = [
        { fullName: { $regex: escapedSearch, $options: "i" } },
        { email: { $regex: escapedSearch, $options: "i" } }
      ];
    }

    // Filter by account status
    if (isActive !== undefined) {
      if (!["true", "false"].includes(isActive)) {
        return res.status(400).json({
          success: false,
          message: "isActive must be true or false."
        });
      }

      filter.isActive = isActive === "true";
    }

    const [teachers, totalTeachers] = await Promise.all([
      User.find(filter)
        .select(
          "fullName email phone avatar role isActive isEmailVerified createdAt lastLoginAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      User.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(totalTeachers / limit);

    return res.status(200).json({
      success: true,
      message: "Teachers retrieved successfully.",
      data: {
        teachers,
        pagination: {
          currentPage: page,
          limit,
          totalTeachers,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1
        }
      }
    });

  } catch (error) {
    console.error("Get All Teachers Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve teachers."
    });
  }
};


// ==============================
// GET ALL STUDENTS
// ==============================
const getAllStudents = async (req, res) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(
      Math.max(Number(req.query.limit) || 10, 1),
      100
    );

    const skip = (page - 1) * limit;

    const filter = {
      role: "student"
    };

    if (req.query.search?.trim()) {
      const search = req.query.search.trim();

      const escapedSearch = search.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.$or = [
        { fullName: { $regex: escapedSearch, $options: "i" } },
        { email: { $regex: escapedSearch, $options: "i" } }
      ];
    }

    if (req.query.isActive === "true") {
      filter.isActive = true;
    } else if (req.query.isActive === "false") {
      filter.isActive = false;
    }

    const [students, totalStudents] = await Promise.all([
      User.find(filter)
        .select(
          "fullName email phone avatar role isActive isEmailVerified createdAt lastLoginAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      User.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(totalStudents / limit);

    return res.status(200).json({
      success: true,
      message: "Students retrieved successfully.",
      data: {
        students,
        pagination: {
          currentPage: page,
          limit,
          totalStudents,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1
        }
      }
    });
  } catch (error) {
    console.error("Get All Students Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve students."
    });
  }
};



module.exports = {
  getAllUsers,
  getUserById,
  updateUserStatus,
  updateUserRole,
  getAllTeachers,
  getAllStudents
};