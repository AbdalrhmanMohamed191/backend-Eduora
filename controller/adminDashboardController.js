
const User = require("../models/User");
const Center = require("../models/Center");
const CenterStudent = require("../models/CenterStudent");
const CenterTeacher = require("../models/CenterTeacher");
const TeacherLesson = require("../models/TeacherLesson");
const TeacherPost = require("../models/TeacherPost");
const TeacherQuiz = require("../models/TeacherQuiz");
const QuizAttempt = require("../models/QuizAttempt");

// ============================================
// GET ADMIN DASHBOARD
// GET /api/v1/admin/dashboard
// ============================================

const getAdminDashboard = async (req, res) => {
  try {
    const [
      totalUsers,
      totalStudents,
      totalTeachers,
      totalCenterOwners,
      totalAdmins,
      activeUsers,
      inactiveUsers,
      totalCenters,
      approvedCenters,
      pendingCenters,
      rejectedCenters,
      suspendedCenters,
      totalEnrollments,
      totalTeacherRelations,
      totalLessons,
      publishedLessons,
      totalPosts,
      publishedPosts,
      totalQuizzes,
      publishedQuizzes,
      totalQuizAttempts,
      recentUsers,
      recentCenters
    ] = await Promise.all([
      User.countDocuments(),

      User.countDocuments({ role: "student" }),
      User.countDocuments({ role: "teacher" }),
      User.countDocuments({ role: "centerOwner" }),
      User.countDocuments({ role: "admin" }),

      User.countDocuments({ isActive: true }),
      User.countDocuments({ isActive: false }),

      Center.countDocuments(),

      Center.countDocuments({ status: "approved", isActive: true }),
      Center.countDocuments({ status: "pending" }),
      Center.countDocuments({ status: "rejected" }),
      Center.countDocuments({ status: "suspended" }),

      CenterStudent.countDocuments({ status: "active" }),
      CenterTeacher.countDocuments({ status: "active" }),

      TeacherLesson.countDocuments(),
      TeacherLesson.countDocuments({ status: "published" }),

      TeacherPost.countDocuments(),
      TeacherPost.countDocuments({ status: "published" }),

      TeacherQuiz.countDocuments(),
      TeacherQuiz.countDocuments({ status: "published" }),

      QuizAttempt.countDocuments(),

      User.find()
        .select("fullName email role avatar isActive createdAt")
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),

      Center.find()
        .select("name logo status owner createdAt")
        .populate("owner", "fullName email")
        .sort({ createdAt: -1 })
        .limit(8)
        .lean()
    ]);

    return res.status(200).json({
      success: true,
      data: {
        overview: {
          totalUsers,
          activeUsers,
          inactiveUsers
        },

        users: {
          totalStudents,
          totalTeachers,
          totalCenterOwners,
          totalAdmins
        },

        centers: {
          totalCenters,
          approvedCenters,
          pendingCenters,
          rejectedCenters,
          suspendedCenters
        },

        platform: {
          totalEnrollments,
          totalTeacherRelations,
          totalLessons,
          publishedLessons,
          totalPosts,
          publishedPosts,
          totalQuizzes,
          publishedQuizzes,
          totalQuizAttempts
        },

        recentUsers,
        recentCenters
      }
    });
  } catch (error) {
    console.error("Admin Dashboard Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve admin dashboard."
    });
  }
};

module.exports = {
  getAdminDashboard
};
