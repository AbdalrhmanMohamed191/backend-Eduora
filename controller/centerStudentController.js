
const mongoose = require("mongoose");

const Center = require("../models/Center");
const User = require("../models/User");
const CenterStudent = require("../models/CenterStudent");

// ============================================
// HELPER: VALIDATE CENTER OWNER ACCESS
// ============================================

const validateCenterOwnerAccess = async (centerId, ownerId) => {
  if (!mongoose.Types.ObjectId.isValid(centerId)) {
    return {
      error: "Invalid center ID",
      status: 400
    };
  }

  const center = await Center.findOne({
    _id: centerId,
    owner: ownerId,
    isActive: true,
    status: "approved"
  });

  if (!center) {
    return {
      error: "Center not found or you do not have access",
      status: 404
    };
  }

  return { center };
};

// ============================================
// HELPER: ESCAPE REGEX
// ============================================

const escapeRegex = (value) => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

// ============================================
// HELPER: VALIDATE STUDENT ACCOUNT
// ============================================

const validateStudentAccount = async (studentId) => {
  return User.findOne({
    _id: studentId,
    role: "student",
    isActive: true
  }).select("_id fullName email phone avatar role");
};

// ============================================
// ADD STUDENT TO CENTER
// POST /api/v1/centers/:centerId/students
// ============================================

const addStudentToCenter = async (req, res) => {
  try {
    const { centerId } = req.params;
    const { email, notes } = req.body;

    const access = await validateCenterOwnerAccess(
      centerId,
      req.user.userId
    );

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    if (
      !email ||
      typeof email !== "string" ||
      !email.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Student email is required"
      });
    }

    if (
      notes !== undefined &&
      (
        typeof notes !== "string" ||
        notes.length > 1000
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Notes must be a string with a maximum of 1000 characters"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const student = await User.findOne({
      email: normalizedEmail,
      role: "student",
      isActive: true
    }).select("_id fullName email phone avatar role");

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Active student account not found"
      });
    }

    let enrollment = await CenterStudent.findOne({
      center: centerId,
      student: student._id
    });

    if (enrollment && enrollment.status === "active") {
      return res.status(409).json({
        success: false,
        message: "Student is already enrolled in this center"
      });
    }

    const enrollmentNotes =
      notes !== undefined ? notes.trim() : "";

    if (enrollment) {
      // Reactivate previous enrollment
      enrollment.status = "active";
      enrollment.enrolledBy = req.user.userId;
      enrollment.enrolledAt = new Date();
      enrollment.removedAt = null;
      enrollment.removedBy = null;
      enrollment.notes = enrollmentNotes;

      await enrollment.save();
    } else {
      try {
        enrollment = await CenterStudent.create({
          center: centerId,
          student: student._id,
          enrolledBy: req.user.userId,
          notes: enrollmentNotes
        });
      } catch (error) {
        // Handle simultaneous duplicate enrollment requests
        if (error.code === 11000) {
          return res.status(409).json({
            success: false,
            message: "Student is already enrolled in this center"
          });
        }

        throw error;
      }
    }

    await enrollment.populate(
      "student",
      "fullName email phone avatar"
    );

    return res.status(201).json({
      success: true,
      message: "Student added to center successfully",
      data: {
        enrollment
      }
    });
  } catch (error) {
    console.error("Add Student Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to add student to center"
    });
  }
};

// ============================================
// GET CENTER STUDENTS
// GET /api/v1/centers/:centerId/students
// ============================================

const getCenterStudents = async (req, res) => {
  try {
    const { centerId } = req.params;

    const access = await validateCenterOwnerAccess(
      centerId,
      req.user.userId
    );

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    const page = Math.max(
      1,
      Math.floor(Number(req.query.page) || 1)
    );

    const limit = Math.min(
      100,
      Math.max(1, Math.floor(Number(req.query.limit) || 20))
    );

    const skip = (page - 1) * limit;

    const filter = {
      center: centerId
    };

    if (req.query.status !== undefined) {
      if (
        !["active", "suspended", "removed"].includes(
          req.query.status
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid student enrollment status"
        });
      }

      filter.status = req.query.status;
    }

    if (req.query.search !== undefined) {
      if (typeof req.query.search !== "string") {
        return res.status(400).json({
          success: false,
          message: "Search must be a string"
        });
      }

      const search = req.query.search.trim();

      if (search.length > 100) {
        return res.status(400).json({
          success: false,
          message: "Search query is too long"
        });
      }

      if (search) {
        const safeSearch = escapeRegex(search);

        const matchingUsers = await User.find({
          role: "student",
          $or: [
            {
              fullName: {
                $regex: safeSearch,
                $options: "i"
              }
            },
            {
              email: {
                $regex: safeSearch,
                $options: "i"
              }
            }
          ]
        }).select("_id");

        filter.student = {
          $in: matchingUsers.map((user) => user._id)
        };
      }
    }

    const [students, total] = await Promise.all([
      CenterStudent.find(filter)
        .populate(
          "student",
          "fullName email phone avatar isActive"
        )
        .populate("enrolledBy", "fullName email")
        .populate("removedBy", "fullName email")
        .sort({ enrolledAt: -1 })
        .skip(skip)
        .limit(limit),

      CenterStudent.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      data: {
        students,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error("Get Center Students Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to get center students"
    });
  }
};

// ============================================
// UPDATE STUDENT STATUS
// PATCH /api/v1/centers/:centerId/students/:studentId/status
// ============================================

const updateCenterStudentStatus = async (req, res) => {
  try {
    const { centerId, studentId } = req.params;
    const { status } = req.body;

    const access = await validateCenterOwnerAccess(
      centerId,
      req.user.userId
    );

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID"
      });
    }

    if (!["active", "suspended"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be active or suspended"
      });
    }

    const enrollment = await CenterStudent.findOne({
      center: centerId,
      student: studentId
    });

    if (!enrollment || enrollment.status === "removed") {
      return res.status(404).json({
        success: false,
        message: "Student enrollment not found"
      });
    }

    // Do not reactivate an inactive or non-student account
    if (status === "active") {
      const student = await validateStudentAccount(studentId);

      if (!student) {
        return res.status(400).json({
          success: false,
          message: "Student account is inactive or no longer has the student role"
        });
      }
    }

    if (enrollment.status === status) {
      return res.status(200).json({
        success: true,
        message: `Student is already ${status}`,
        data: {
          enrollment
        }
      });
    }

    enrollment.status = status;

    await enrollment.save();

    return res.status(200).json({
      success: true,
      message: `Student status updated to ${status}`,
      data: {
        enrollment
      }
    });
  } catch (error) {
    console.error("Update Student Status Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update student status"
    });
  }
};

// ============================================
// REMOVE STUDENT FROM CENTER
// DELETE /api/v1/centers/:centerId/students/:studentId
// ============================================

const removeStudentFromCenter = async (req, res) => {
  try {
    const { centerId, studentId } = req.params;

    const access = await validateCenterOwnerAccess(
      centerId,
      req.user.userId
    );

    if (access.error) {
      return res.status(access.status).json({
        success: false,
        message: access.error
      });
    }

    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID"
      });
    }

    const enrollment = await CenterStudent.findOne({
      center: centerId,
      student: studentId
    });

    if (!enrollment || enrollment.status === "removed") {
      return res.status(404).json({
        success: false,
        message: "Student enrollment not found"
      });
    }

    enrollment.status = "removed";
    enrollment.removedAt = new Date();
    enrollment.removedBy = req.user.userId;

    await enrollment.save();

    return res.status(200).json({
      success: true,
      message: "Student removed from center successfully"
    });
  } catch (error) {
    console.error("Remove Student Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to remove student from center"
    });
  }
};

// ============================================
// STUDENT: GET MY ENROLLED CENTERS
// GET /api/v1/centers/my-enrollments
// ============================================

const getMyEnrolledCenters = async (req, res) => {
  try {
    const studentId = req.user.userId;

    const student = await validateStudentAccount(studentId);

    if (!student) {
      return res.status(403).json({
        success: false,
        message: "Active student account required"
      });
    }

    const page = Math.max(
      1,
      Math.floor(Number(req.query.page) || 1)
    );

    const limit = Math.min(
      100,
      Math.max(1, Math.floor(Number(req.query.limit) || 20))
    );

    const [enrollments, total] = await Promise.all([
      CenterStudent.find({
        student: studentId,
        status: "active"
      })
        .populate({
          path: "center",
          match: {
            status: "approved",
            isActive: true
          },
          select: "name description logo coverImage address subjects contactPhone contactEmail"
        })
        .sort({ enrolledAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      CenterStudent.countDocuments({
        student: studentId,
        status: "active"
      })
    ]);

    const centers = enrollments.filter(
      (enrollment) => enrollment.center !== null
    );

    return res.status(200).json({
      success: true,
      message: "Your enrolled centers retrieved successfully.",
      data: {
        centers,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error("Get My Enrolled Centers Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve your centers"
    });
  }
};


// ======================================
// DISCOVER CENTERS
// ======================================
// GET /api/v1/centers/discover
// Student only
// ======================================

const discoverCenters = async (req, res) => {
  try {
    const page = Math.max(
      1,
      Math.floor(Number(req.query.page) || 1)
    );

    const limit = Math.min(
      100,
      Math.max(1, Math.floor(Number(req.query.limit) || 12))
    );

    const skip = (page - 1) * limit;

    const { search, subject } = req.query;

    const filter = {
      status: "approved",
      isActive: true
    };

    // Validate subject
    if (subject) {
      if (
        typeof subject !== "string" ||
        !allowedSubjects.includes(subject.toLowerCase())
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid subject."
        });
      }

      filter.subjects = subject.toLowerCase();
    }

    // Search by center name or location
    if (search) {
      if (typeof search !== "string" || search.trim().length > 100) {
        return res.status(400).json({
          success: false,
          message: "Invalid search query."
        });
      }

      const safeSearch = search.trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      if (safeSearch) {
        filter.$or = [
          {
            name: {
              $regex: safeSearch,
              $options: "i"
            }
          },
          {
            "address.city": {
              $regex: safeSearch,
              $options: "i"
            }
          },
          {
            "address.area": {
              $regex: safeSearch,
              $options: "i"
            }
          }
        ];
      }
    }

    // Only show centers owned by active center owners
    const activeOwners = await User.find({
      role: "centerOwner",
      isActive: true
    }).distinct("_id");

    filter.owner = {
      $in: activeOwners
    };

    const [centers, total] = await Promise.all([
      Center.find(filter)
        .select(
          "name description logo coverImage address subjects contactPhone contactEmail createdAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Center.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      message: "Available centers retrieved successfully.",
      data: {
        centers,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      }
    });

  } catch (error) {
    console.error("Discover Centers Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to discover centers."
    });
  }
};


// ============================================
// EXPORTS
// ============================================

module.exports = {
  addStudentToCenter,
  getCenterStudents,
  updateCenterStudentStatus,
  removeStudentFromCenter,
  getMyEnrolledCenters,
  discoverCenters
};
