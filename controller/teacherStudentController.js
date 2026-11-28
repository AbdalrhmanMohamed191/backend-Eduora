
const mongoose = require("mongoose");

const Center = require("../models/Center");
const CenterStudent = require("../models/CenterStudent");
const CenterTeacher = require("../models/CenterTeacher");
const TeacherStudent = require("../models/TeacherStudent");
const User = require("../models/User");

const ALLOWED_SUBJECTS = [
  "chemistry",
  "mathematics",
  "arabic",
  "biology",
  "physics",
  "english",
  "other"
];

// ============================================
// STUDENT: GET CENTER TEACHERS
// GET /api/v1/teacher-students/centers/:centerId/teachers
// ============================================

const getCenterTeachersForStudent = async (req, res) => {
  try {
    const { centerId } = req.params;
    const studentId = req.user.userId;

    if (!mongoose.Types.ObjectId.isValid(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID"
      });
    }

    const [student, center, enrollment] = await Promise.all([
      User.findOne({
        _id: studentId,
        role: "student",
        isActive: true
      }).select("_id"),

      Center.findOne({
        _id: centerId,
        isActive: true,
        status: "approved"
      }).select("_id name"),

      CenterStudent.findOne({
        center: centerId,
        student: studentId,
        status: "active"
      }).select("_id")
    ]);

    if (!student) {
      return res.status(403).json({
        success: false,
        message: "Active student account required"
      });
    }

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center not found or unavailable"
      });
    }

    if (!enrollment) {
      return res.status(403).json({
        success: false,
        message: "You must be an active student in this center"
      });
    }

    const teachers = await CenterTeacher.find({
      center: centerId,
      status: "active"
    })
      .populate({
        path: "teacher",
        match: {
          role: "teacher",
          isActive: true
        },
        select: "fullName email avatar"
      })
      .lean();

    const availableTeachers = teachers
      .filter((item) => item.teacher)
      .map((item) => ({
        teacher: item.teacher,
        subjects: item.subjects
      }));

    return res.status(200).json({
      success: true,
      data: {
        center,
        teachers: availableTeachers
      }
    });
  } catch (error) {
    console.error("Get Center Teachers Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center teachers"
    });
  }
};

// ============================================
// STUDENT: REQUEST TO JOIN TEACHER
// POST /api/v1/teacher-students
// ============================================

const requestToJoinTeacher = async (req, res) => {
  try {
    const studentId = req.user.userId;
    const { centerId, teacherId, subject } = req.body;

    if (
      !mongoose.Types.ObjectId.isValid(centerId) ||
      !mongoose.Types.ObjectId.isValid(teacherId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid center or teacher ID"
      });
    }

    if (!ALLOWED_SUBJECTS.includes(subject)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject"
      });
    }

    const [student, center, enrollment, teacher, teacherCenter] =
      await Promise.all([
        User.findOne({
          _id: studentId,
          role: "student",
          isActive: true
        }).select("_id"),

        Center.findOne({
          _id: centerId,
          isActive: true,
          status: "approved"
        }).select("_id"),

        CenterStudent.findOne({
          center: centerId,
          student: studentId,
          status: "active"
        }).select("_id"),

        User.findOne({
          _id: teacherId,
          role: "teacher",
          isActive: true
        }).select("_id"),

        CenterTeacher.findOne({
          center: centerId,
          teacher: teacherId,
          status: "active",
          subjects: subject
        }).select("_id")
      ]);

    if (!student) {
      return res.status(403).json({
        success: false,
        message: "Active student account required"
      });
    }

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center not found or unavailable"
      });
    }

    if (!enrollment) {
      return res.status(403).json({
        success: false,
        message: "You must be an active student in this center"
      });
    }

    if (!teacher || !teacherCenter) {
      return res.status(404).json({
        success: false,
        message: "Teacher does not teach this subject in this center"
      });
    }

    let relationship = await TeacherStudent.findOne({
      center: centerId,
      teacher: teacherId,
      student: studentId,
      subject
    });

    if (relationship && relationship.status === "active") {
      return res.status(409).json({
        success: false,
        message: "You are already enrolled with this teacher"
      });
    }

    if (relationship && relationship.status === "pending") {
      return res.status(409).json({
        success: false,
        message: "You already have a pending request"
      });
    }

    if (relationship) {
      relationship.status = "pending";
      relationship.requestedAt = new Date();
      relationship.respondedAt = null;
      relationship.respondedBy = null;

      await relationship.save();
    } else {
      relationship = await TeacherStudent.create({
        center: centerId,
        teacher: teacherId,
        student: studentId,
        subject
      });
    }

    return res.status(201).json({
      success: true,
      message: "Teacher join request submitted successfully",
      data: {
        relationship
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A relationship already exists for this teacher and subject"
      });
    }

    console.error("Request To Join Teacher Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit teacher join request"
    });
  }
};

// ============================================
// STUDENT: GET MY TEACHERS
// GET /api/v1/teacher-students/my-teachers
// ============================================

const getMyTeachers = async (req, res) => {
  try {
    const relationships = await TeacherStudent.find({
      student: req.user.userId
    })
      .populate("teacher", "fullName email avatar")
      .populate("center", "name logo")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: {
        teachers: relationships
      }
    });
  } catch (error) {
    console.error("Get My Teachers Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve your teachers"
    });
  }
};

// ============================================
// TEACHER: GET JOIN REQUESTS
// GET /api/v1/teacher-students/requests
// ============================================

const getTeacherJoinRequests = async (req, res) => {
  try {
    const {
      status = "pending",
      page = 1,
      limit = 20
    } = req.query;

    if (
      !["pending", "active", "rejected", "removed", "all"].includes(status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid status"
      });
    }

    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.min(100, Math.max(1, Number(limit) || 20));

    const filter = {
      teacher: req.user.userId
    };

    if (status !== "all") {
      filter.status = status;
    }

    const [requests, total] = await Promise.all([
      TeacherStudent.find(filter)
        .populate("student", "fullName email phone avatar")
        .populate("center", "name logo")
        .sort({ requestedAt: -1 })
        .skip((currentPage - 1) * pageLimit)
        .limit(pageLimit)
        .lean(),

      TeacherStudent.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      data: {
        requests,
        pagination: {
          total,
          page: currentPage,
          limit: pageLimit,
          totalPages: Math.ceil(total / pageLimit)
        }
      }
    });
  } catch (error) {
    console.error("Get Teacher Join Requests Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve teacher join requests"
    });
  }
};

// ============================================
// TEACHER: RESPOND TO REQUEST
// PATCH /api/v1/teacher-students/:relationshipId/respond
// ============================================

const respondToTeacherJoinRequest = async (req, res) => {
  try {
    const { relationshipId } = req.params;
    const { status } = req.body;
    const teacherId = req.user.userId;

    if (!mongoose.Types.ObjectId.isValid(relationshipId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid relationship ID"
      });
    }

    if (!["active", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be active or rejected"
      });
    }

    const teacher = await User.findOne({
      _id: teacherId,
      role: "teacher",
      isActive: true
    }).select("_id");

    if (!teacher) {
      return res.status(403).json({
        success: false,
        message: "Active teacher account required"
      });
    }

    const relationship = await TeacherStudent.findOne({
      _id: relationshipId,
      teacher: teacherId,
      status: "pending"
    });

    if (!relationship) {
      return res.status(404).json({
        success: false,
        message: "Pending student request not found"
      });
    }

    const [center, student, enrollment, teacherCenter] =
      await Promise.all([
        Center.findOne({
          _id: relationship.center,
          isActive: true,
          status: "approved"
        }).select("_id"),

        User.findOne({
          _id: relationship.student,
          role: "student",
          isActive: true
        }).select("_id"),

        CenterStudent.findOne({
          center: relationship.center,
          student: relationship.student,
          status: "active"
        }).select("_id"),

        CenterTeacher.findOne({
          center: relationship.center,
          teacher: teacherId,
          status: "active",
          subjects: relationship.subject
        }).select("_id")
      ]);

    if (!center || !student || !enrollment || !teacherCenter) {
      return res.status(400).json({
        success: false,
        message: "Student, center, or teacher assignment is no longer active"
      });
    }

    relationship.status = status;
    relationship.respondedAt = new Date();
    relationship.respondedBy = teacherId;

    await relationship.save();

    return res.status(200).json({
      success: true,
      message: `Student request ${status} successfully`,
      data: {
        relationship
      }
    });
  } catch (error) {
    console.error("Respond To Teacher Request Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to respond to teacher request"
    });
  }
};

// ============================================
// TEACHER: GET MY ACTIVE STUDENTS
// GET /api/v1/teacher-students/my-students
// ============================================

const getMyStudents = async (req, res) => {
  try {
    const { centerId, subject } = req.query;
    const teacherId = req.user.userId;

    if (centerId && !mongoose.Types.ObjectId.isValid(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID"
      });
    }

    if (subject && !ALLOWED_SUBJECTS.includes(subject)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject"
      });
    }

    const teacher = await User.findOne({
      _id: teacherId,
      role: "teacher",
      isActive: true
    }).select("_id");

    if (!teacher) {
      return res.status(403).json({
        success: false,
        message: "Active teacher account required"
      });
    }

    const filter = {
      teacher: teacherId,
      status: "active"
    };

    if (centerId) {
      filter.center = centerId;
    }

    if (subject) {
      filter.subject = subject;
    }

    const relationships = await TeacherStudent.find(filter)
      .populate({
        path: "student",
        match: {
          role: "student",
          isActive: true
        },
        select: "fullName email phone avatar"
      })
      .populate({
        path: "center",
        match: {
          isActive: true,
          status: "approved"
        },
        select: "name logo"
      })
      .sort({ createdAt: -1 })
      .lean();

    // Verify that the student is still enrolled
    // and the teacher is still assigned to the center.
    const validRelationships = await Promise.all(
      relationships.map(async (relationship) => {
        if (!relationship.student || !relationship.center) {
          return null;
        }

        const [enrollment, teacherCenter] = await Promise.all([
          CenterStudent.findOne({
            center: relationship.center._id,
            student: relationship.student._id,
            status: "active"
          }).select("_id"),

          CenterTeacher.findOne({
            center: relationship.center._id,
            teacher: teacherId,
            status: "active",
            subjects: relationship.subject
          }).select("_id")
        ]);

        if (!enrollment || !teacherCenter) {
          return null;
        }

        return relationship;
      })
    );

    return res.status(200).json({
      success: true,
      data: {
        students: validRelationships.filter(Boolean)
      }
    });
  } catch (error) {
    console.error("Get Teacher Students Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve students"
    });
  }
};

module.exports = {
  getCenterTeachersForStudent,
  requestToJoinTeacher,
  getMyTeachers,
  getTeacherJoinRequests,
  respondToTeacherJoinRequest,
  getMyStudents
};
