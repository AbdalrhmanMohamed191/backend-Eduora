
const mongoose = require("mongoose");

const Center = require("../models/Center");
const CenterTeacher = require("../models/CenterTeacher");
const CenterStudent = require("../models/CenterStudent");
const TeacherLesson = require("../models/TeacherLesson");
const TeacherPost = require("../models/TeacherPost");
const TeacherQuiz = require("../models/TeacherQuiz");

// ============================================
// HELPERS
// ============================================

const getOwnedCenter = async (centerId, ownerId) => {
  if (!mongoose.Types.ObjectId.isValid(centerId)) {
    return { error: "Invalid center ID.", status: 400 };
  }

  const center = await Center.findOne({
    _id: centerId,
    owner: ownerId,
    status: "approved",
    isActive: true
  }).select("_id name subjects");

  if (!center) {
    return {
      error: "Center not found, inactive, or not available.",
      status: 404
    };
  }

  return { center };
};

const getStatusCounts = async (Model, centerId) => {
  const results = await Model.aggregate([
    {
      $match: {
        center: centerId
      }
    },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 }
      }
    }
  ]);

  return results.reduce((acc, item) => {
    acc[item._id] = item.count;
    return acc;
  }, {});
};

const getActivityTrend = async (
  Model,
  centerId,
  dateField,
  dateFilter,
  dateFormat
) => {
  const match = {
    center: centerId,
    [dateField]: { $ne: null }
  };

  if (dateFilter) {
    match[dateField] = {
      $gte: dateFilter
    };
  }

  return Model.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          $dateToString: {
            format: dateFormat,
            date: `$${dateField}`,
            timezone: "Africa/Cairo"
          }
        },
        count: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);
};

// ============================================
// GET CENTER REPORTS
// ============================================
// GET /api/v1/centers/:centerId/reports
// centerOwner only
// Query: period = 7d | 30d | 90d | all
// ============================================

const getCenterReports = async (req, res) => {
  try {
    const { centerId } = req.params;

    const period = req.query.period || "30d";

    const allowedPeriods = ["7d", "30d", "90d", "all"];

    if (!allowedPeriods.includes(period)) {
      return res.status(400).json({
        success: false,
        message: "Invalid period. Use 7d, 30d, 90d, or all."
      });
    }

    const result = await getOwnedCenter(
      centerId,
      req.user.userId
    );

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.error
      });
    }

    const center = result.center;
    const centerObjectId = center._id;

    // ========================================
    // DATE FILTER
    // ========================================

    let dateFilter = null;
    let dateFormat = "%Y-%m-%d";

    if (period !== "all") {
      const days = Number(period.replace("d", ""));

      dateFilter = new Date(
        Date.now() - days * 24 * 60 * 60 * 1000
      );
    } else {
      // Monthly grouping for all-time reports.
      dateFormat = "%Y-%m";
    }

    // ========================================
    // GENERAL STATISTICS
    // ========================================

    const [
      teacherStatuses,
      studentStatuses,
      lessonStatuses,
      postStatuses,
      quizStatuses
    ] = await Promise.all([
      getStatusCounts(CenterTeacher, centerObjectId),
      getStatusCounts(CenterStudent, centerObjectId),
      getStatusCounts(TeacherLesson, centerObjectId),
      getStatusCounts(TeacherPost, centerObjectId),
      getStatusCounts(TeacherQuiz, centerObjectId)
    ]);

    // ========================================
    // TEACHERS DISTRIBUTION BY SUBJECT
    // ========================================

    const teachersBySubject = await CenterTeacher.aggregate([
      {
        $match: {
          center: centerObjectId,
          status: "active"
        }
      },
      {
        $project: {
          subjects: {
            $setUnion: ["$subjects", []]
          }
        }
      },
      {
        $unwind: "$subjects"
      },
      {
        $group: {
          _id: "$subjects",
          teacherCount: { $sum: 1 }
        }
      },
      {
        $sort: { teacherCount: -1 }
      }
    ]);

    // ========================================
    // CONTENT DISTRIBUTION BY SUBJECT
    // ========================================

    const [
      lessonsBySubject,
      postsBySubject,
      quizzesBySubject
    ] = await Promise.all([
      TeacherLesson.aggregate([
        {
          $match: { center: centerObjectId }
        },
        {
          $group: {
            _id: "$subject",
            count: { $sum: 1 }
          }
        },
        { $sort: { count: -1 } }
      ]),

      TeacherPost.aggregate([
        {
          $match: {
            center: centerObjectId,
            subject: { $ne: null }
          }
        },
        {
          $group: {
            _id: "$subject",
            count: { $sum: 1 }
          }
        },
        { $sort: { count: -1 } }
      ]),

      TeacherQuiz.aggregate([
        {
          $match: { center: centerObjectId }
        },
        {
          $group: {
            _id: "$subject",
            count: { $sum: 1 }
          }
        },
        { $sort: { count: -1 } }
      ])
    ]);

    // ========================================
    // ACTIVITY TRENDS
    // ========================================

    const [
      studentActivity,
      teacherActivity,
      lessonActivity,
      postActivity,
      quizActivity
    ] = await Promise.all([
      getActivityTrend(
        CenterStudent,
        centerObjectId,
        "enrolledAt",
        dateFilter,
        dateFormat
      ),

      getActivityTrend(
        CenterTeacher,
        centerObjectId,
        "joinedAt",
        dateFilter,
        dateFormat
      ),

      getActivityTrend(
        TeacherLesson,
        centerObjectId,
        "createdAt",
        dateFilter,
        dateFormat
      ),

      getActivityTrend(
        TeacherPost,
        centerObjectId,
        "createdAt",
        dateFilter,
        dateFormat
      ),

      getActivityTrend(
        TeacherQuiz,
        centerObjectId,
        "createdAt",
        dateFilter,
        dateFormat
      )
    ]);

    // ========================================
    // RESPONSE
    // ========================================

    return res.status(200).json({
      success: true,
      message: "Center reports retrieved successfully.",

      data: {
        center: {
          id: center._id,
          name: center.name,
          subjects: center.subjects
        },

        period,

        overview: {
          teachers: {
            total:
              (teacherStatuses.active || 0) +
              (teacherStatuses.removed || 0),

            active: teacherStatuses.active || 0,
            removed: teacherStatuses.removed || 0
          },

          students: {
            total:
              (studentStatuses.active || 0) +
              (studentStatuses.suspended || 0) +
              (studentStatuses.removed || 0),

            active: studentStatuses.active || 0,
            suspended: studentStatuses.suspended || 0,
            removed: studentStatuses.removed || 0
          },

          subjects: {
            total: center.subjects.length
          },

          content: {
            lessons: {
              total: Object.values(lessonStatuses).reduce(
                (sum, count) => sum + count,
                0
              ),
              ...lessonStatuses
            },

            posts: {
              total: Object.values(postStatuses).reduce(
                (sum, count) => sum + count,
                0
              ),
              ...postStatuses
            },

            quizzes: {
              total: Object.values(quizStatuses).reduce(
                (sum, count) => sum + count,
                0
              ),
              ...quizStatuses
            }
          }
        },

        distribution: {
          teachersBySubject: teachersBySubject.map((item) => ({
            subject: item._id,
            teacherCount: item.teacherCount
          })),

          lessonsBySubject: lessonsBySubject.map((item) => ({
            subject: item._id,
            count: item.count
          })),

          postsBySubject: postsBySubject.map((item) => ({
            subject: item._id,
            count: item.count
          })),

          quizzesBySubject: quizzesBySubject.map((item) => ({
            subject: item._id,
            count: item.count
          }))
        },

        activity: {
          students: studentActivity,
          teachers: teacherActivity,
          lessons: lessonActivity,
          posts: postActivity,
          quizzes: quizActivity
        }
      }
    });

  } catch (error) {
    console.error("Get Center Reports Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center reports."
    });
  }
};

module.exports = {
  getCenterReports
};
