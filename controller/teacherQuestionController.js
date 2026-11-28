
const mongoose = require("mongoose");

const TeacherQuestion = require("../models/TeacherQuestion");
const TeacherLesson = require("../models/TeacherLesson");
const CenterTeacher = require("../models/CenterTeacher");
const Center = require("../models/Center");

// ============================================
// CONSTANTS
// ============================================

const ALLOWED_SUBJECTS = [
  "chemistry",
  "mathematics",
  "arabic",
  "biology",
  "physics",
  "english",
  "other"
];

const ALLOWED_TYPES = [
  "mcq",
  "true_false",
  "short_answer",
  "essay"
];

const ALLOWED_DIFFICULTIES = [
  "easy",
  "medium",
  "hard"
];

const ALLOWED_STATUSES = [
  "draft",
  "active",
  "archived"
];

// ============================================
// VALIDATE TEACHER ACCESS TO CENTER
// ============================================

const validateTeacherCenterAccess = async (
  teacherId,
  centerId,
  subject
) => {
  if (
    !mongoose.Types.ObjectId.isValid(teacherId) ||
    !mongoose.Types.ObjectId.isValid(centerId)
  ) {
    return {
      valid: false,
      status: 400,
      message: "Invalid center or teacher ID."
    };
  }

  const relationship = await CenterTeacher.findOne({
    teacher: teacherId,
    center: centerId,
    status: "active"
  });

  if (!relationship) {
    return {
      valid: false,
      status: 403,
      message: "You are not an active teacher in this center."
    };
  }

  const center = await Center.findOne({
    _id: centerId,
    isActive: true,
    status: "approved"
  });

  if (!center) {
    return {
      valid: false,
      status: 404,
      message: "Center not found or not available."
    };
  }

  if (
    !center.subjects.includes(subject) ||
    !relationship.subjects.includes(subject)
  ) {
    return {
      valid: false,
      status: 403,
      message: "You are not assigned to teach this subject."
    };
  }

  return {
    valid: true,
    relationship,
    center
  };
};

// ============================================
// VALIDATE SUBJECT
// ============================================

const validateSubject = (subject) => {
  return (
    typeof subject === "string" &&
    ALLOWED_SUBJECTS.includes(subject)
  );
};

// ============================================
// VALIDATE QUESTION DATA
// ============================================

const validateQuestionData = (data) => {
  const {
    type,
    options,
    correctAnswer
  } = data;

  if (!ALLOWED_TYPES.includes(type)) {
    return "Invalid question type.";
  }

  if (type === "mcq") {
    if (!Array.isArray(options) || options.length < 2) {
      return "MCQ questions must have at least two options.";
    }

    const invalidOption = options.some(
      (option) =>
        !option ||
        typeof option.text !== "string" ||
        !option.text.trim()
    );

    if (invalidOption) {
      return "Every option must have valid text.";
    }

    const correctOptions = options.filter(
      (option) => option.isCorrect === true
    );

    if (correctOptions.length !== 1) {
      return "MCQ questions must have exactly one correct option.";
    }
  }

  if (type === "true_false") {
    if (
      typeof correctAnswer !== "string" ||
      !["true", "false"].includes(correctAnswer)
    ) {
      return 'True/False questions require correctAnswer to be "true" or "false".';
    }
  }

  if (type === "short_answer") {
    if (
      typeof correctAnswer !== "string" ||
      !correctAnswer.trim()
    ) {
      return "Short answer questions require a correct answer.";
    }
  }

  if (type === "essay" && options?.length > 0) {
    return "Essay questions cannot have multiple-choice options.";
  }

  return null;
};

// ============================================
// VALIDATE OPTIONAL LESSON
// ============================================

const validateQuestionLesson = async (
  lessonId,
  teacherId,
  centerId,
  subject
) => {
  if (!lessonId) {
    return { valid: true };
  }

  if (!mongoose.Types.ObjectId.isValid(lessonId)) {
    return {
      valid: false,
      status: 400,
      message: "Invalid lesson ID."
    };
  }

  const lesson = await TeacherLesson.findOne({
    _id: lessonId,
    teacher: teacherId,
    center: centerId || null,
    subject,
    status: { $ne: "archived" }
  });

  if (!lesson) {
    return {
      valid: false,
      status: 404,
      message: "Lesson not found or does not belong to this workspace and subject."
    };
  }

  return { valid: true };
};

// ============================================
// VALIDATE QUESTION POINTS
// ============================================

const validatePoints = (points) => {
  return (
    Number.isFinite(Number(points)) &&
    Number(points) >= 0.5
  );
};

// ============================================
// CREATE QUESTION
// ============================================

const createTeacherQuestion = async (req, res) => {
  try {
    const {
      subject,
      lesson,
      questionText,
      questionImage,
      type,
      options,
      correctAnswer,
      explanation,
      difficulty,
      points,
      status
    } = req.body;

    const teacherId = req.user.userId;

    // ----------------------------------------
    // BASIC VALIDATION
    // ----------------------------------------

    if (!validateSubject(subject)) {
      return res.status(400).json({
        success: false,
        message: "Invalid or missing subject."
      });
    }

    if (
      typeof questionText !== "string" ||
      questionText.trim().length < 3
    ) {
      return res.status(400).json({
        success: false,
        message: "Question text must contain at least 3 characters."
      });
    }

    // ----------------------------------------
    // DETERMINE WORKSPACE
    // ----------------------------------------

    const centerId =
      req.params.centerId ||
      req.body.centerId ||
      null;

    // ----------------------------------------
    // CENTER WORKSPACE ACCESS
    // ----------------------------------------

    if (centerId) {
      const access = await validateTeacherCenterAccess(
        teacherId,
        centerId,
        subject
      );

      if (!access.valid) {
        return res.status(access.status).json({
          success: false,
          message: access.message
        });
      }
    }

    // ----------------------------------------
    // QUESTION VALIDATION
    // ----------------------------------------

    const validationError = validateQuestionData({
      type,
      options,
      correctAnswer
    });

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError
      });
    }

    // ----------------------------------------
    // OPTIONAL LESSON VALIDATION
    // ----------------------------------------

    const lessonValidation = await validateQuestionLesson(
      lesson,
      teacherId,
      centerId,
      subject
    );

    if (!lessonValidation.valid) {
      return res.status(lessonValidation.status).json({
        success: false,
        message: lessonValidation.message
      });
    }

    // ----------------------------------------
    // OTHER VALIDATIONS
    // ----------------------------------------

    if (
      difficulty &&
      !ALLOWED_DIFFICULTIES.includes(difficulty)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid question difficulty."
      });
    }

    if (
      status &&
      !ALLOWED_STATUSES.includes(status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid question status."
      });
    }

    if (
      points !== undefined &&
      !validatePoints(points)
    ) {
      return res.status(400).json({
        success: false,
        message: "Question points must be at least 0.5."
      });
    }

    // ----------------------------------------
    // CREATE QUESTION
    // ----------------------------------------

    const question = await TeacherQuestion.create({
      teacher: teacherId,
      center: centerId,
      subject,
      lesson: lesson || null,

      questionText: questionText.trim(),

      questionImage: questionImage || undefined,

      type,

      options: type === "mcq" ? options : [],

      correctAnswer:
        type === "mcq" || type === "essay"
          ? null
          : correctAnswer.trim(),

      explanation: explanation || "",

      difficulty: difficulty || "medium",

      points: points === undefined ? 1 : Number(points),

      status: status || "active"
    });

    return res.status(201).json({
      success: true,
      message: "Question created successfully.",
      data: question
    });
  } catch (error) {
    console.error("Create question error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create question."
    });
  }
};

// ============================================
// GET MY QUESTIONS
// ============================================

const getMyTeacherQuestions = async (req, res) => {
  try {
    const page = Math.max(
      1,
      parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(1, parseInt(req.query.limit, 10) || 20)
    );

    const filter = {
      teacher: req.user.userId
    };

    // ----------------------------------------
    // WORKSPACE FILTER
    // ----------------------------------------

    if (req.query.scope === "personal") {
      if (req.query.centerId) {
        return res.status(400).json({
          success: false,
          message: "Personal scope cannot be combined with centerId."
        });
      }

      filter.center = null;
    } else if (req.query.centerId) {
      if (!mongoose.Types.ObjectId.isValid(req.query.centerId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid center ID."
        });
      }

      filter.center = req.query.centerId;
    }

    // ----------------------------------------
    // OPTIONAL FILTERS
    // ----------------------------------------

    if (req.query.subject) {
      if (!validateSubject(req.query.subject)) {
        return res.status(400).json({
          success: false,
          message: "Invalid subject."
        });
      }

      filter.subject = req.query.subject;
    }

    if (req.query.type) {
      if (!ALLOWED_TYPES.includes(req.query.type)) {
        return res.status(400).json({
          success: false,
          message: "Invalid question type."
        });
      }

      filter.type = req.query.type;
    }

    if (req.query.difficulty) {
      if (!ALLOWED_DIFFICULTIES.includes(req.query.difficulty)) {
        return res.status(400).json({
          success: false,
          message: "Invalid question difficulty."
        });
      }

      filter.difficulty = req.query.difficulty;
    }

    
if (req.query.status && req.query.status !== "all") {
  if (!ALLOWED_STATUSES.includes(req.query.status)) {
    return res.status(400).json({
      success: false,
      message: "Invalid question status."
    });
  }

  filter.status = req.query.status;
}


    // ----------------------------------------
    // FETCH QUESTIONS
    // ----------------------------------------

    const [questions, total] = await Promise.all([
      TeacherQuestion.find(filter)
        .populate("center", "name")
        .populate("lesson", "title")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),

      TeacherQuestion.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      count: questions.length,

      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      },

      data: questions
    });
  } catch (error) {
    console.error("Get questions error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve questions."
    });
  }
};

// ============================================
// GET SINGLE QUESTION
// ============================================

const getTeacherQuestionById = async (req, res) => {
  try {
    const { questionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid question ID."
      });
    }

    const question = await TeacherQuestion.findOne({
      _id: questionId,
      teacher: req.user.userId
    })
      .populate("center", "name")
      .populate("lesson", "title");

    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Question not found."
      });
    }

    return res.status(200).json({
      success: true,
      data: question
    });
  } catch (error) {
    console.error("Get question error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve question."
    });
  }
};

// ============================================
// UPDATE QUESTION
// ============================================

const updateTeacherQuestion = async (req, res) => {
  try {
    const { questionId } = req.params;
    const teacherId = req.user.userId;

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid question ID."
      });
    }

    const question = await TeacherQuestion.findOne({
      _id: questionId,
      teacher: teacherId
    });

    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Question not found."
      });
    }

    // ----------------------------------------
    // ALLOWED FIELDS
    // ----------------------------------------

    const allowedFields = [
      "subject",
      "lesson",
      "questionText",
      "questionImage",
      "type",
      "options",
      "correctAnswer",
      "explanation",
      "difficulty",
      "points",
      "status"
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    const subject =
      updates.subject !== undefined
        ? updates.subject
        : question.subject;

    if (!validateSubject(subject)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject."
      });
    }

    // ----------------------------------------
    // WORKSPACE ACCESS
    // ----------------------------------------

    // Personal questions do not need center access.
    // Center questions must still belong to an active
    // center and the teacher must still teach the subject.

    if (question.center) {
      const access = await validateTeacherCenterAccess(
        teacherId,
        question.center,
        subject
      );

      if (!access.valid) {
        return res.status(access.status).json({
          success: false,
          message: access.message
        });
      }
    }

    // ----------------------------------------
    // LESSON VALIDATION
    // ----------------------------------------

    const lessonId =
      updates.lesson !== undefined
        ? updates.lesson
        : question.lesson;

    const lessonValidation = await validateQuestionLesson(
      lessonId,
      teacherId,
      question.center,
      subject
    );

    if (!lessonValidation.valid) {
      return res.status(lessonValidation.status).json({
        success: false,
        message: lessonValidation.message
      });
    }

    // ----------------------------------------
    // QUESTION DATA VALIDATION
    // ----------------------------------------

    const nextType =
      updates.type !== undefined
        ? updates.type
        : question.type;

    const nextOptions =
      updates.options !== undefined
        ? updates.options
        : question.options;

    const nextCorrectAnswer =
      updates.correctAnswer !== undefined
        ? updates.correctAnswer
        : question.correctAnswer;

    const validationError = validateQuestionData({
      type: nextType,
      options: nextOptions,
      correctAnswer: nextCorrectAnswer
    });

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError
      });
    }

    // ----------------------------------------
    // TEXT VALIDATION
    // ----------------------------------------

    if (
      updates.questionText !== undefined &&
      (
        typeof updates.questionText !== "string" ||
        updates.questionText.trim().length < 3
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Question text must contain at least 3 characters."
      });
    }

    // ----------------------------------------
    // DIFFICULTY VALIDATION
    // ----------------------------------------

    if (
      updates.difficulty !== undefined &&
      !ALLOWED_DIFFICULTIES.includes(updates.difficulty)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid question difficulty."
      });
    }

    // ----------------------------------------
    // STATUS VALIDATION
    // ----------------------------------------

    if (
      updates.status !== undefined &&
      !ALLOWED_STATUSES.includes(updates.status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid question status."
      });
    }

    // ----------------------------------------
    // POINTS VALIDATION
    // ----------------------------------------

    if (
      updates.points !== undefined &&
      !validatePoints(updates.points)
    ) {
      return res.status(400).json({
        success: false,
        message: "Question points must be at least 0.5."
      });
    }

    // ----------------------------------------
    // APPLY UPDATES
    // ----------------------------------------

    Object.assign(question, updates);

    if (updates.questionText !== undefined) {
      question.questionText = updates.questionText.trim();
    }

    if (updates.points !== undefined) {
      question.points = Number(updates.points);
    }

    // Clear options when question is not MCQ.
    if (nextType !== "mcq") {
      question.options = [];
    }

    // MCQ answers are stored in options.
    if (nextType === "mcq" || nextType === "essay") {
      question.correctAnswer = null;
    } else if (updates.correctAnswer !== undefined) {
      question.correctAnswer = updates.correctAnswer.trim();
    }

    await question.save();

    return res.status(200).json({
      success: true,
      message: "Question updated successfully.",
      data: question
    });
  } catch (error) {
    console.error("Update question error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update question."
    });
  }
};

// ============================================
// DELETE QUESTION
// ============================================

const deleteTeacherQuestion = async (req, res) => {
  try {
    const { questionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid question ID."
      });
    }

    const question = await TeacherQuestion.findOneAndDelete({
      _id: questionId,
      teacher: req.user.userId
    });

    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Question not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Question deleted successfully."
    });
  } catch (error) {
    console.error("Delete question error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete question."
    });
  }
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  createTeacherQuestion,
  getMyTeacherQuestions,
  getTeacherQuestionById,
  updateTeacherQuestion,
  deleteTeacherQuestion
};
