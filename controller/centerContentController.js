
const mongoose = require("mongoose");

const Center = require("../models/Center");
const TeacherLesson = require("../models/TeacherLesson");
const TeacherPost = require("../models/TeacherPost");
const TeacherQuiz = require("../models/TeacherQuiz");

// ============================================
// HELPER: VALIDATE CENTER OWNER ACCESS
// ============================================

const getOwnedCenter = async (centerId, ownerId) => {
  if (!mongoose.isValidObjectId(centerId)) {
    return null;
  }

  return Center.findOne({
    _id: centerId,
    owner: ownerId
  }).select("_id name subjects status isActive");
};

// ============================================
// HELPER: PAGINATION
// ============================================

const getPagination = (query) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);

  const limit = Math.min(
    Math.max(parseInt(query.limit, 10) || 10, 1),
    100
  );

  return {
    page,
    limit,
    skip: (page - 1) * limit
  };
};

// ============================================
// HELPER: ESCAPE REGEX
// ============================================

const escapeRegex = (value) => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

// ============================================
// HELPER: VALIDATE COMMON FILTERS
// ============================================

const applyCommonFilters = (
  req,
  res,
  center,
  filter,
  allowedStatuses,
  contentType
) => {
  // SUBJECT FILTER
  if (req.query.subject) {
    if (!center.subjects.includes(req.query.subject)) {
      res.status(400).json({
        success: false,
        message: "Invalid subject for this center."
      });

      return false;
    }

    filter.subject = req.query.subject;
  }

  // STATUS FILTER
  if (req.query.status) {
    if (!allowedStatuses.includes(req.query.status)) {
      res.status(400).json({
        success: false,
        message: `Invalid ${contentType} status filter.`
      });

      return false;
    }

    filter.status = req.query.status;
  }

  // TEACHER FILTER
  if (req.query.teacherId) {
    if (!mongoose.isValidObjectId(req.query.teacherId)) {
      res.status(400).json({
        success: false,
        message: "Invalid teacher ID."
      });

      return false;
    }

    filter.teacher = req.query.teacherId;
  }

  return true;
};

// ============================================
// HELPER: VALIDATE SEARCH
// ============================================

const getSearchTerm = (req, res) => {
  if (!req.query.search) {
    return null;
  }

  const search = req.query.search.trim();

  if (search.length > 200) {
    res.status(400).json({
      success: false,
      message: "Search term is too long."
    });

    return false;
  }

  return search ? escapeRegex(search) : null;
};

// ============================================
// GET CENTER LESSONS
// GET /api/v1/center-content/:centerId/lessons
// ============================================

const getCenterLessons = async (req, res) => {
  try {
    const { centerId } = req.params;

    if (!mongoose.isValidObjectId(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    const center = await getOwnedCenter(
      centerId,
      req.user.userId
    );

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center not found or you do not have access."
      });
    }

    const { page, limit, skip } = getPagination(req.query);

    const filter = {
      center: centerId
    };

    const validFilters = applyCommonFilters(
      req,
      res,
      center,
      filter,
      ["draft", "published", "archived"],
      "lesson"
    );

    if (!validFilters) return;

    const search = getSearchTerm(req, res);

    if (search === false) return;

    if (search) {
      filter.title = {
        $regex: search,
        $options: "i"
      };
    }

    const [lessons, total] = await Promise.all([
      TeacherLesson.find(filter)
        .populate("teacher", "fullName email phone avatar")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      TeacherLesson.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      message: "Center lessons retrieved successfully.",
      data: {
        center,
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
    console.error("Get Center Lessons Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center lessons."
    });
  }
};

// ============================================
// GET CENTER POSTS
// GET /api/v1/center-content/:centerId/posts
// ============================================

const getCenterPosts = async (req, res) => {
  try {
    const { centerId } = req.params;

    if (!mongoose.isValidObjectId(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    const center = await getOwnedCenter(
      centerId,
      req.user.userId
    );

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center not found or you do not have access."
      });
    }

    const { page, limit, skip } = getPagination(req.query);

    const filter = {
      center: centerId
    };

    const validFilters = applyCommonFilters(
      req,
      res,
      center,
      filter,
      ["draft", "published", "archived"],
      "post"
    );

    if (!validFilters) return;

    const search = getSearchTerm(req, res);

    if (search === false) return;

    // SEARCH BY TITLE OR CONTENT
    if (search) {
      filter.$or = [
        {
          title: {
            $regex: search,
            $options: "i"
          }
        },
        {
          content: {
            $regex: search,
            $options: "i"
          }
        }
      ];
    }

    const [posts, total] = await Promise.all([
      TeacherPost.find(filter)
        .populate("teacher", "fullName email phone avatar")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      TeacherPost.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      message: "Center posts retrieved successfully.",
      data: {
        center,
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
    console.error("Get Center Posts Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center posts."
    });
  }
};

// ============================================
// GET CENTER QUIZZES
// GET /api/v1/center-content/:centerId/quizzes
// ============================================

const getCenterQuizzes = async (req, res) => {
  try {
    const { centerId } = req.params;

    if (!mongoose.isValidObjectId(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    const center = await getOwnedCenter(
      centerId,
      req.user.userId
    );

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center not found or you do not have access."
      });
    }

    const { page, limit, skip } = getPagination(req.query);

    const filter = {
      center: centerId
    };

    const validFilters = applyCommonFilters(
      req,
      res,
      center,
      filter,
      ["draft", "published", "closed", "archived"],
      "quiz"
    );

    if (!validFilters) return;

    const search = getSearchTerm(req, res);

    if (search === false) return;

    if (search) {
      filter.title = {
        $regex: search,
        $options: "i"
      };
    }

    const [quizzes, total] = await Promise.all([
      TeacherQuiz.find(filter)
        .populate("teacher", "fullName email avatar")
        .populate("lesson", "title")
        .select(
          [
            "teacher",
            "center",
            "subject",
            "lesson",
            "title",
            "description",
            "questions",
            "totalPoints",
            "duration",
            "passingScore",
            "maxAttempts",
            "startAt",
            "endAt",
            "shuffleQuestions",
            "shuffleOptions",
            "showResultImmediately",
            "showCorrectAnswers",
            "targetAudience",
            "students",
            "status",
            "publishedAt",
            "createdAt",
            "updatedAt"
          ].join(" ")
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      TeacherQuiz.countDocuments(filter)
    ]);

    // Do not expose question documents or student records.
    const formattedQuizzes = quizzes.map((quiz) => {
      const questionCount = Array.isArray(quiz.questions)
        ? quiz.questions.length
        : 0;

      const studentCount = Array.isArray(quiz.students)
        ? quiz.students.length
        : 0;

      const {
        questions,
        students,
        ...safeQuiz
      } = quiz;

      return {
        ...safeQuiz,
        questionCount,
        studentCount
      };
    });

    return res.status(200).json({
      success: true,
      message: "Center quizzes retrieved successfully.",
      data: {
        center,
        quizzes: formattedQuizzes,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error("Get Center Quizzes Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center quizzes."
    });
  }
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  getCenterLessons,
  getCenterPosts,
  getCenterQuizzes
};
