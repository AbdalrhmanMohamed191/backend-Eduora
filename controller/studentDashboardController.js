
const User = require("../models/User");
const CenterStudent = require("../models/CenterStudent");
const TeacherLesson = require("../models/TeacherLesson");
const TeacherPost = require("../models/TeacherPost");
const TeacherQuiz = require("../models/TeacherQuiz");
const QuizAttempt = require("../models/QuizAttempt");

// ============================================
// GET STUDENT DASHBOARD
// GET /api/v1/student-dashboard
// ============================================

const getStudentDashboard = async (req, res) => {
  try {
    const studentId = req.user.userId;
    const now = new Date();

    // ========================================
    // STUDENT PROFILE
    // ========================================

    const student = await User.findById(studentId).select(
      "fullName email avatar"
    );

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student account not found"
      });
    }

    // ========================================
    // ACTIVE CENTER ENROLLMENTS
    // ========================================

    const enrollments = await CenterStudent.find({
      student: studentId,
      status: "active"
    })
      .populate({
        path: "center",
        match: {
          isActive: true,
          status: "approved"
        },
        select: "name logo coverImage subjects address"
      })
      .sort({ enrolledAt: -1 })
      .lean();

    const activeEnrollments = enrollments.filter(
      (enrollment) => enrollment.center
    );

    const centerIds = activeEnrollments.map(
      (enrollment) => enrollment.center._id
    );

    // ========================================
    // DEFAULT EMPTY DATA
    // ========================================

    let totalLessons = 0;
    let totalPosts = 0;
    let availableQuizzes = 0;

    let recentLessons = [];
    let recentPosts = [];

    // ========================================
    // CONTENT AND QUIZZES
    // ========================================

    if (centerIds.length > 0) {
     const quizAvailabilityFilter = {
        center: { $in: centerIds },
        status: "published",

        $and: [
            {
            $or: [
                { startAt: null },
                { startAt: { $lte: now } }
            ]
            },
            {
            $or: [
                { endAt: null },
                { endAt: { $gte: now } }
            ]
            }
        ],

        $or: [
            { targetAudience: "all_center_students" },
            {
            targetAudience: "selected_students",
            students: studentId
            }
        ]
        };

      const [
        lessonsCount,
        postsCount,
        quizzesCount,
        lessons,
        posts
      ] = await Promise.all([
        TeacherLesson.countDocuments({
          center: { $in: centerIds },
          status: "published"
        }),

        TeacherPost.countDocuments({
          center: { $in: centerIds },
          status: "published"
        }),

        TeacherQuiz.countDocuments(quizAvailabilityFilter),

        TeacherLesson.find({
          center: { $in: centerIds },
          status: "published"
        })
          .populate("teacher", "fullName avatar")
          .populate("center", "name")
          .select(
            "title description subject videoUrl attachments order duration publishedAt createdAt"
          )
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(5)
          .lean(),

        TeacherPost.find({
          center: { $in: centerIds },
          status: "published"
        })
          .populate("teacher", "fullName avatar")
          .populate("center", "name")
          .select(
            "title content subject publishedAt createdAt"
          )
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(5)
          .lean()
      ]);

      totalLessons = lessonsCount;
      totalPosts = postsCount;
      availableQuizzes = quizzesCount;

      recentLessons = lessons;
      recentPosts = posts;
    }

    // ========================================
    // QUIZ ATTEMPTS
    // ========================================

    const [
      totalAttempts,
      completedAttempts,
      recentAttempts
    ] = await Promise.all([
      QuizAttempt.countDocuments({
        student: studentId
      }),

      QuizAttempt.countDocuments({
        student: studentId,
        status: { $in: ["submitted", "expired"] }
      }),

      QuizAttempt.find({
        student: studentId
      })
        .populate("quiz", "title subject")
        .populate("center", "name")
        .select(
          "quiz center attemptNumber status gradingStatus totalPoints earnedPoints percentage passed startedAt submittedAt resultsReleasedAt showResultImmediately"
        )
        .sort({ createdAt: -1 })
        .limit(5)
        .lean()
    ]);

    // ========================================
    // RESPONSE
    // ========================================

    return res.status(200).json({
      success: true,
      message: "Student dashboard retrieved successfully",

      data: {
        student,

        statistics: {
          totalCenters: activeEnrollments.length,
          totalLessons,
          totalPosts,
          availableQuizzes,
          totalAttempts,
          completedAttempts
        },

        centers: activeEnrollments.map((enrollment) => ({
          enrollmentId: enrollment._id,
          center: enrollment.center,
          enrolledAt: enrollment.enrolledAt
        })),

        recentLessons,
        recentPosts,
        recentAttempts
      }
    });
  } catch (error) {
    console.error("Get Student Dashboard Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve student dashboard"
    });
  }
};

module.exports = {
  getStudentDashboard
};
