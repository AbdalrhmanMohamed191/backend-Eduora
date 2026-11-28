
const mongoose = require("mongoose");

const CenterStudent = require("../models/CenterStudent");
const Center = require("../models/Center");
const TeacherLesson = require("../models/TeacherLesson");
const TeacherPost = require("../models/TeacherPost");

// ============================================
// HELPERS
// ============================================

const getStudentCenterIds = async (studentId) => {
  const enrollments = await CenterStudent.find({
    student: studentId,
    status: "active"
  }).select("center").lean();

  const centerIds = enrollments.map((item) => item.center);

  if (!centerIds.length) return [];

  return Center.distinct("_id", {
    _id: { $in: centerIds },
    isActive: true,
    status: "approved"
  });
};

const validateFilters = (req, res) => {
  const { centerId, subject } = req.query;

  if (centerId && !mongoose.Types.ObjectId.isValid(centerId)) {
    res.status(400).json({
      success: false,
      message: "Invalid center ID."
    });
    return null;
  }

  const allowedSubjects = [
    "chemistry",
    "mathematics",
    "arabic",
    "biology",
    "physics",
    "english",
    "other"
  ];

  if (subject && !allowedSubjects.includes(subject)) {
    res.status(400).json({
      success: false,
      message: "Invalid subject."
    });
    return null;
  }

  return { centerId, subject };
};

const getPagination = (query) => {
  const pageValue = Number(query.page);
  const limitValue = Number(query.limit);

  const page = Number.isFinite(pageValue)
    ? Math.max(1, Math.floor(pageValue))
    : 1;

  const limit = Number.isFinite(limitValue)
    ? Math.min(50, Math.max(1, Math.floor(limitValue)))
    : 10;

  return {
    page,
    limit,
    skip: (page - 1) * limit
  };
};

// ============================================
// GET STUDENT LESSONS
// GET /api/v1/student-content/lessons
// ============================================

const getStudentLessons = async (req, res) => {
  try {
    const filters = validateFilters(req, res);
    if (!filters) return;

    const { page, limit, skip } = getPagination(req.query);

    const centerIds = await getStudentCenterIds(req.user.userId);

    let allowedCenterIds = centerIds;

    if (filters.centerId) {
      const isEnrolled = centerIds.some(
        (id) => id.toString() === filters.centerId
      );

      if (!isEnrolled) {
        return res.status(403).json({
          success: false,
          message: "You are not enrolled in this center."
        });
      }

      allowedCenterIds = [filters.centerId];
    }

    if (!allowedCenterIds.length) {
      return res.status(200).json({
        success: true,
        data: {
          lessons: [],
          pagination: {
            total: 0,
            page,
            limit,
            totalPages: 0
          }
        }
      });
    }

    const query = {
      center: { $in: allowedCenterIds },
      status: "published"
    };

    if (filters.subject) {
      query.subject = filters.subject;
    }

    const [lessons, total] = await Promise.all([
      TeacherLesson.find(query)
        .select(
          "title description subject videoUrl video attachments order duration teacher center publishedAt createdAt"
        )
        .populate("teacher", "fullName avatar")
        .populate("center", "name logo")
        .sort({ publishedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      TeacherLesson.countDocuments(query)
    ]);

    return res.status(200).json({
      success: true,
      data: {
        lessons,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error("Get Student Lessons Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve lessons."
    });
  }
};

// ============================================
// GET STUDENT POSTS
// GET /api/v1/student-content/posts
// ============================================

const getStudentPosts = async (req, res) => {
  try {
    const filters = validateFilters(req, res);
    if (!filters) return;

    const { page, limit, skip } = getPagination(req.query);

    const centerIds = await getStudentCenterIds(req.user.userId);

    let allowedCenterIds = centerIds;

    if (filters.centerId) {
      const isEnrolled = centerIds.some(
        (id) => id.toString() === filters.centerId
      );

      if (!isEnrolled) {
        return res.status(403).json({
          success: false,
          message: "You are not enrolled in this center."
        });
      }

      allowedCenterIds = [filters.centerId];
    }

    if (!allowedCenterIds.length) {
      return res.status(200).json({
        success: true,
        data: {
          posts: [],
          pagination: {
            total: 0,
            page,
            limit,
            totalPages: 0
          }
        }
      });
    }

    const query = {
      center: { $in: allowedCenterIds },
      status: "published"
    };

    if (filters.subject) {
      query.subject = filters.subject;
    }

    const [posts, total] = await Promise.all([
      TeacherPost.find(query)
        .select(
          "title content subject teacher center publishedAt createdAt"
        )
        .populate("teacher", "fullName avatar")
        .populate("center", "name logo")
        .sort({ publishedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      TeacherPost.countDocuments(query)
    ]);

    return res.status(200).json({
      success: true,
      data: {
        posts,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error("Get Student Posts Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve posts."
    });
  }
};


// ============================================
// GET SINGLE STUDENT LESSON
// GET /api/v1/student-content/lessons/:lessonId
// ============================================

const getStudentLessonById = async (req, res) => {
  try {
    const { lessonId } = req.params;

    if (!mongoose.isValidObjectId(lessonId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID."
      });
    }

    const lesson = await TeacherLesson.findOne({
      _id: lessonId,
      status: "published",
      center: { $ne: null }
    })
      .select(
         "title description subject videoUrl video attachments order duration teacher center publishedAt createdAt"
        )
      .populate("teacher", "fullName avatar")
      .populate("center", "name logo")
      .lean();

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found."
      });
    }

    const enrollment = await CenterStudent.findOne({
      student: req.user.userId,
      center: lesson.center._id,
      status: "active"
    });

    if (!enrollment) {
      return res.status(403).json({
        success: false,
        message: "You are not enrolled in this center."
      });
    }

    const center = await Center.findOne({
      _id: lesson.center._id,
      isActive: true,
      status: "approved"
    });

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center is unavailable."
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        lesson
      }
    });
  } catch (error) {
    console.error("Get Student Lesson Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve lesson."
    });
  }
};


// ============================================
// EXPORTS
// ============================================

module.exports = {
  getStudentLessons,
  getStudentPosts,
  getStudentLessonById
};
