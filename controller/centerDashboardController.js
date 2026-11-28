
const Center = require("../models/Center");
const CenterTeacher = require("../models/CenterTeacher");
const CenterStudent = require("../models/CenterStudent");
const TeacherInvitation = require("../models/TeacherInvitation");
const TeacherLesson = require("../models/TeacherLesson");
const TeacherPost = require("../models/TeacherPost");
const TeacherQuiz = require("../models/TeacherQuiz");

// ============================================
// GET CENTER OWNER DASHBOARD
// GET /api/v1/center-dashboard/:centerId
// ============================================

const getCenterOwnerDashboard = async (req, res) => {
  try {
    const { centerId } = req.params;
    const ownerId = req.user.userId;

    if (!centerId.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    // Verify center ownership
    const center = await Center.findOne({
      _id: centerId,
      owner: ownerId
    })
      .select(
        "name description logo coverImage status isActive subjects address createdAt"
      )
      .lean();

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center not found or you do not own this center."
      });
    }

    // Get dashboard statistics
    const [
      totalTeachers,
      totalStudents,
      totalLessons,
      totalPosts,
      totalQuizzes,
      publishedQuizzes,
      pendingInvitations,
      recentLessons,
      recentPosts,
      recentQuizzes
    ] = await Promise.all([
      CenterTeacher.countDocuments({
        center: centerId,
        status: "active"
      }),

      CenterStudent.countDocuments({
        center: centerId,
        status: "active"
      }),

      TeacherLesson.countDocuments({
        center: centerId,
        status: "published"
      }),

      TeacherPost.countDocuments({
        center: centerId,
        status: "published"
      }),

      TeacherQuiz.countDocuments({
        center: centerId
      }),

      TeacherQuiz.countDocuments({
        center: centerId,
        status: "published"
      }),

      TeacherInvitation.countDocuments({
        center: centerId,
        status: "pending",
        expiresAt: { $gt: new Date() }
      }),

      TeacherLesson.find({
        center: centerId,
        status: "published"
      })
        .select("title subject teacher publishedAt createdAt")
        .populate("teacher", "fullName avatar")
        .sort({ publishedAt: -1, createdAt: -1 })
        .limit(5)
        .lean(),

      TeacherPost.find({
        center: centerId,
        status: "published"
      })
        .select("title subject teacher publishedAt createdAt")
        .populate("teacher", "fullName avatar")
        .sort({ publishedAt: -1, createdAt: -1 })
        .limit(5)
        .lean(),

      TeacherQuiz.find({
        center: centerId
      })
        .select("title subject status teacher createdAt")
        .populate("teacher", "fullName avatar")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean()
    ]);

    return res.status(200).json({
      success: true,
      data: {
        center,

        stats: {
          totalTeachers,
          totalStudents,
          totalLessons,
          totalPosts,
          totalQuizzes,
          publishedQuizzes,
          pendingInvitations
        },

        recentLessons,
        recentPosts,
        recentQuizzes
      }
    });
  } catch (error) {
    console.error("Center Owner Dashboard Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center dashboard."
    });
  }
};

module.exports = {
  getCenterOwnerDashboard
};
