
const User = require("../models/User");
const Center = require("../models/Center");

const TeacherPost = require("../models/TeacherPost");
const TeacherLesson = require("../models/TeacherLesson");
const TeacherQuestion = require("../models/TeacherQuestion");
const TeacherQuiz = require("../models/TeacherQuiz");
const QuizAttempt = require("../models/QuizAttempt");

// ============================================
// HELPER: GET LAST 12 MONTHS
// ============================================

const getLast12Months = () => {
  const months = [];
  const now = new Date();

  for (let i = 11; i >= 0; i--) {
    const date = new Date(
      now.getFullYear(),
      now.getMonth() - i,
      1
    );

    months.push({
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      label: date.toLocaleString("en-US", {
        month: "short",
        year: "numeric"
      }),
      users: 0
    });
  }

  return months;
};

// ============================================
// ADMIN REPORTS
// GET /api/v1/admin/reports
// ============================================

const getAdminReports = async (req, res) => {
  try {
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setDate(1);
    twelveMonthsAgo.setHours(0, 0, 0, 0);
    twelveMonthsAgo.setMonth(
      twelveMonthsAgo.getMonth() - 11
    );

    const [
      totalUsers,
      activeUsers,
      inactiveUsers,
      usersByRole,
      monthlyRegistrations,

      totalCenters,
      centersByStatus,
      activeCenters,

      totalPosts,
      postsByStatus,

      totalLessons,
      lessonsByStatus,

      totalQuestions,
      questionsByStatus,

      totalQuizzes,
      quizzesByStatus,

      totalAttempts,
      completedAttempts,
      pendingGrading,
      averagePercentage,
      passedAttempts,
      failedAttempts
    ] = await Promise.all([

      // ========================================
      // USERS
      // ========================================

      User.countDocuments(),

      User.countDocuments({
        isActive: true
      }),

      User.countDocuments({
        isActive: false
      }),

      User.aggregate([
        {
          $group: {
            _id: "$role",
            count: { $sum: 1 }
          }
        }
      ]),

      User.aggregate([
        {
          $match: {
            createdAt: {
              $gte: twelveMonthsAgo
            }
          }
        },
        {
          $group: {
            _id: {
              year: {
                $year: "$createdAt"
              },
              month: {
                $month: "$createdAt"
              }
            },
            count: {
              $sum: 1
            }
          }
        },
        {
          $sort: {
            "_id.year": 1,
            "_id.month": 1
          }
        }
      ]),

      // ========================================
      // CENTERS
      // ========================================

      Center.countDocuments(),

      Center.aggregate([
        {
          $group: {
            _id: "$status",
            count: {
              $sum: 1
            }
          }
        }
      ]),

      Center.countDocuments({
        isActive: true,
        status: "approved"
      }),

      // ========================================
      // POSTS
      // ========================================

      TeacherPost.countDocuments(),

      TeacherPost.aggregate([
        {
          $group: {
            _id: "$status",
            count: {
              $sum: 1
            }
          }
        }
      ]),

      // ========================================
      // LESSONS
      // ========================================

      TeacherLesson.countDocuments(),

      TeacherLesson.aggregate([
        {
          $group: {
            _id: "$status",
            count: {
              $sum: 1
            }
          }
        }
      ]),

      // ========================================
      // QUESTIONS
      // ========================================

      TeacherQuestion.countDocuments(),

      TeacherQuestion.aggregate([
        {
          $group: {
            _id: "$status",
            count: {
              $sum: 1
            }
          }
        }
      ]),

      // ========================================
      // QUIZZES
      // ========================================

      TeacherQuiz.countDocuments(),

      TeacherQuiz.aggregate([
        {
          $group: {
            _id: "$status",
            count: {
              $sum: 1
            }
          }
        }
      ]),

      // ========================================
      // QUIZ ATTEMPTS
      // ========================================

      QuizAttempt.countDocuments(),

      QuizAttempt.countDocuments({
        status: {
          $in: ["submitted", "expired"]
        },
        gradingStatus: "completed"
      }),

      QuizAttempt.countDocuments({
        gradingStatus: {
          $in: ["pending", "pending_review"]
        }
      }),

      QuizAttempt.aggregate([
        {
          $match: {
            status: {
              $in: ["submitted", "expired"]
            },
            gradingStatus: "completed"
          }
        },
        {
          $group: {
            _id: null,
            average: {
              $avg: "$percentage"
            }
          }
        }
      ]),

      QuizAttempt.countDocuments({
        status: {
          $in: ["submitted", "expired"]
        },
        gradingStatus: "completed",
        passed: true
      }),

      QuizAttempt.countDocuments({
        status: {
          $in: ["submitted", "expired"]
        },
        gradingStatus: "completed",
        passed: false
      })
    ]);

    // ========================================
    // FORMAT USERS BY ROLE
    // ========================================

    const roleStats = {
      admin: 0,
      centerOwner: 0,
      teacher: 0,
      student: 0
    };

    usersByRole.forEach((item) => {
      roleStats[item._id] = item.count;
    });

    // ========================================
    // FORMAT MONTHLY REGISTRATIONS
    // ========================================

    const monthlyStats = getLast12Months();

    monthlyRegistrations.forEach((item) => {
      const month = monthlyStats.find(
        (m) =>
          m.year === item._id.year &&
          m.month === item._id.month
      );

      if (month) {
        month.users = item.count;
      }
    });

    // ========================================
    // FORMAT CENTER STATUS
    // ========================================

    const centerStats = {
      pending: 0,
      approved: 0,
      rejected: 0,
      suspended: 0
    };

    centersByStatus.forEach((item) => {
      centerStats[item._id] = item.count;
    });

    // ========================================
    // FORMAT CONTENT STATUS
    // ========================================

    const formatStatusStats = (data) => {
      const result = {};

      data.forEach((item) => {
        result[item._id] = item.count;
      });

      return result;
    };

    // ========================================
    // RESPONSE
    // ========================================

    return res.status(200).json({
      success: true,
      message: "Admin reports retrieved successfully.",

      data: {
        users: {
          total: totalUsers,
          active: activeUsers,
          inactive: inactiveUsers,
          byRole: roleStats,
          monthlyRegistrations: monthlyStats
        },

        centers: {
          total: totalCenters,
          active: activeCenters,
          byStatus: centerStats
        },

        content: {
          posts: {
            total: totalPosts,
            byStatus: formatStatusStats(postsByStatus)
          },

          lessons: {
            total: totalLessons,
            byStatus: formatStatusStats(lessonsByStatus)
          },

          questions: {
            total: totalQuestions,
            byStatus: formatStatusStats(questionsByStatus)
          },

          quizzes: {
            total: totalQuizzes,
            byStatus: formatStatusStats(quizzesByStatus)
          }
        },

        quizPerformance: {
          totalAttempts,
          completedAttempts,
          pendingGrading,
          passedAttempts,
          failedAttempts,
          averagePercentage: Number(
            (averagePercentage[0]?.average || 0).toFixed(2)
          )
        }
      }
    });

  } catch (error) {
    console.error("Get Admin Reports Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve admin reports.",
      error: error.message
    });
  }
};

module.exports = {
  getAdminReports
};
