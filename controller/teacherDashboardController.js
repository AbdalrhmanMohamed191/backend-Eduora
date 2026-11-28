
const mongoose = require("mongoose");

const CenterTeacher = require("../models/CenterTeacher");
const CenterStudent = require("../models/CenterStudent");
const TeacherInvitation = require("../models/TeacherInvitation");

const TeacherLesson = require("../models/TeacherLesson");
const TeacherPost = require("../models/TeacherPost");
const TeacherQuiz = require("../models/TeacherQuiz");

// ============================================
// GET TEACHER DASHBOARD STATISTICS
// GET /api/v1/teacher-dashboard/stats
// ============================================

const getTeacherDashboardStats = async (req, res) => {
  try {
    const teacherId = req.user.userId;

    // ========================================
    // VALIDATE TEACHER ID
    // ========================================

    if (!mongoose.Types.ObjectId.isValid(teacherId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid teacher ID."
      });
    }

    const teacherObjectId = new mongoose.Types.ObjectId(teacherId);
    const now = new Date();

    // ========================================
    // UPDATE EXPIRED INVITATIONS
    // ========================================

    await TeacherInvitation.updateMany(
      {
        teacher: teacherObjectId,
        status: "pending",
        expiresAt: { $lte: now }
      },
      {
        $set: {
          status: "expired"
        }
      }
    );

    // ========================================
    // GET ACTIVE CENTER RELATIONSHIPS
    // ========================================

    const relationships = await CenterTeacher.find({
      teacher: teacherObjectId,
      status: "active"
    })
      .populate({
        path: "center",
        match: {
          isActive: true,
          status: "approved"
        },
        select: "name subjects logo coverImage address"
      })
      .sort({ joinedAt: -1 })
      .lean();

    const activeRelationships = relationships.filter(
      (relationship) => relationship.center
    );

    const centerIds = activeRelationships.map(
      (relationship) => relationship.center._id
    );

    // ========================================
    // GET INVITATION STATISTICS
    // ========================================

    const invitationStats = await TeacherInvitation.aggregate([
      {
        $match: {
          teacher: teacherObjectId
        }
      },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 }
        }
      }
    ]);

    const invitations = {
      pending: 0,
      accepted: 0,
      rejected: 0,
      expired: 0,
      cancelled: 0,
      total: 0
    };

    invitationStats.forEach((item) => {
      if (
        Object.prototype.hasOwnProperty.call(
          invitations,
          item._id
        )
      ) {
        invitations[item._id] = item.count;
        invitations.total += item.count;
      }
    });

    // ========================================
    // CALCULATE UNIQUE SUBJECTS
    // ========================================

    const uniqueSubjects = new Set();

    activeRelationships.forEach((relationship) => {
      (relationship.subjects || []).forEach((subject) => {
        uniqueSubjects.add(subject);
      });
    });

    // ========================================
    // DEFAULT STATISTICS
    // ========================================

    const students = {
      totalEnrollments: 0,
      uniqueStudents: 0
    };

    const lessons = {
      total: 0,
      published: 0,
      draft: 0,
      archived: 0
    };

    const posts = {
      total: 0,
      published: 0,
      draft: 0,
      archived: 0
    };

    const quizzes = {
      total: 0,
      published: 0,
      draft: 0,
      closed: 0,
      archived: 0
    };

    // ========================================
    // GET STUDENT STATISTICS
    // ========================================

    if (centerIds.length > 0) {
      const [studentStats] = await CenterStudent.aggregate([
        {
          $match: {
            center: { $in: centerIds },
            status: "active"
          }
        },
        {
          $group: {
            _id: null,
            totalEnrollments: { $sum: 1 },
            uniqueStudents: {
              $addToSet: "$student"
            }
          }
        },
        {
          $project: {
            _id: 0,
            totalEnrollments: 1,
            uniqueStudents: {
              $size: "$uniqueStudents"
            }
          }
        }
      ]);

      if (studentStats) {
        students.totalEnrollments = studentStats.totalEnrollments;
        students.uniqueStudents = studentStats.uniqueStudents;
      }
    }

    // ========================================
    // GET CONTENT STATISTICS
    // ========================================

    const [lessonStats, postStats, quizStats] =
      await Promise.all([
        TeacherLesson.aggregate([
          {
            $match: {
              teacher: teacherObjectId,
              center: { $in: centerIds }
            }
          },
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 }
            }
          }
        ]),

        TeacherPost.aggregate([
          {
            $match: {
              teacher: teacherObjectId,
              center: { $in: centerIds }
            }
          },
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 }
            }
          }
        ]),

        TeacherQuiz.aggregate([
          {
            $match: {
              teacher: teacherObjectId,
              center: { $in: centerIds }
            }
          },
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 }
            }
          }
        ])
      ]);

    // ========================================
    // FORMAT LESSON STATISTICS
    // ========================================

    lessonStats.forEach((item) => {
      if (
        Object.prototype.hasOwnProperty.call(
          lessons,
          item._id
        )
      ) {
        lessons[item._id] = item.count;
        lessons.total += item.count;
      }
    });

    // ========================================
    // FORMAT POST STATISTICS
    // ========================================

    postStats.forEach((item) => {
      if (
        Object.prototype.hasOwnProperty.call(
          posts,
          item._id
        )
      ) {
        posts[item._id] = item.count;
        posts.total += item.count;
      }
    });

    // ========================================
    // FORMAT QUIZ STATISTICS
    // ========================================

    quizStats.forEach((item) => {
      if (
        Object.prototype.hasOwnProperty.call(
          quizzes,
          item._id
        )
      ) {
        quizzes[item._id] = item.count;
        quizzes.total += item.count;
      }
    });

    // ========================================
    // GET RECENT ACTIVITY
    // ========================================

    const [recentLessons, recentPosts, recentQuizzes] =
      await Promise.all([
        TeacherLesson.find({
          teacher: teacherObjectId,
          center: { $in: centerIds }
        })
          .select("title subject status createdAt publishedAt center")
          .populate("center", "name")
          .sort({ createdAt: -1 })
          .limit(10)
          .lean(),

        TeacherPost.find({
          teacher: teacherObjectId,
          center: { $in: centerIds }
        })
          .select("title subject status createdAt publishedAt center")
          .populate("center", "name")
          .sort({ createdAt: -1 })
          .limit(10)
          .lean(),

        TeacherQuiz.find({
          teacher: teacherObjectId,
          center: { $in: centerIds }
        })
          .select("title subject status createdAt publishedAt center")
          .populate("center", "name")
          .sort({ createdAt: -1 })
          .limit(10)
          .lean()
      ]);

    const recentActivity = [
      ...recentLessons.map((item) => ({
        id: item._id,
        type: "lesson",
        title: item.title,
        subject: item.subject,
        status: item.status,
        center: item.center,
        createdAt: item.createdAt,
        publishedAt: item.publishedAt
      })),

      ...recentPosts.map((item) => ({
        id: item._id,
        type: "post",
        title: item.title,
        subject: item.subject,
        status: item.status,
        center: item.center,
        createdAt: item.createdAt,
        publishedAt: item.publishedAt
      })),

      ...recentQuizzes.map((item) => ({
        id: item._id,
        type: "quiz",
        title: item.title,
        subject: item.subject,
        status: item.status,
        center: item.center,
        createdAt: item.createdAt,
        publishedAt: item.publishedAt
      }))
    ]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() -
          new Date(a.createdAt).getTime()
      )
      .slice(0, 10);

    // ========================================
    // PREPARE CENTER DATA
    // ========================================

    const centers = activeRelationships.map((relationship) => ({
      relationshipId: relationship._id,
      center: relationship.center,
      subjects: [...new Set(relationship.subjects || [])],
      joinedAt: relationship.joinedAt
    }));

    // ========================================
    // RESPONSE
    // ========================================

    return res.status(200).json({
      success: true,
      message: "Teacher dashboard statistics retrieved successfully.",
      data: {
        statistics: {
          totalCenters: activeRelationships.length,
          totalSubjects: uniqueSubjects.size,
          students,
          lessons,
          posts,
          quizzes,
          invitations
        },
        centers,
        recentActivity
      }
    });

  } catch (error) {
    console.error("Get Teacher Dashboard Stats Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve teacher dashboard statistics."
    });
  }
};

module.exports = {
  getTeacherDashboardStats
};
