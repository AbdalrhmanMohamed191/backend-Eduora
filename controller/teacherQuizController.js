
const mongoose = require("mongoose");

const TeacherQuiz = require("../models/TeacherQuiz");
const TeacherQuestion = require("../models/TeacherQuestion");
const TeacherLesson = require("../models/TeacherLesson");
const CenterTeacher = require("../models/CenterTeacher");
const Center = require("../models/Center");
const CenterStudent = require("../models/CenterStudent");
const User = require("../models/User");
const QuizAttempt = require("../models/QuizAttempt");

const {
  createBulkNotifications
} = require("../utils/createNotification");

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

const ALLOWED_STATUSES = [
  "draft",
  "published",
  "closed",
  "archived"
];

const isValidSubject = (subject) =>
  ALLOWED_SUBJECTS.includes(subject);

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
      message: "Invalid teacher or center ID."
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
// VALIDATE OPTIONAL LESSON
// ============================================

const validateQuizLesson = async (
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
// VALIDATE QUIZ QUESTIONS
// ============================================

const validateQuizQuestions = async (
  questions,
  teacherId,
  centerId,
  subject
) => {
  if (!Array.isArray(questions) || questions.length === 0) {
    return {
      valid: false,
      status: 400,
      message: "A quiz must contain at least one question."
    };
  }

  const questionIds = [];

  for (const item of questions) {
    if (
      !item ||
      !mongoose.Types.ObjectId.isValid(item.question)
    ) {
      return {
        valid: false,
        status: 400,
        message: "Every quiz question must have a valid question ID."
      };
    }

    if (
      item.points !== undefined &&
      (
        !Number.isFinite(Number(item.points)) ||
        Number(item.points) < 0.5
      )
    ) {
      return {
        valid: false,
        status: 400,
        message: "Each question must have at least 0.5 points."
      };
    }

    if (
      item.order !== undefined &&
      (
        !Number.isInteger(Number(item.order)) ||
        Number(item.order) < 0
      )
    ) {
      return {
        valid: false,
        status: 400,
        message: "Question order must be a non-negative integer."
      };
    }

    questionIds.push(item.question.toString());
  }

  if (new Set(questionIds).size !== questionIds.length) {
    return {
      valid: false,
      status: 400,
      message: "A question cannot be added to the same quiz more than once."
    };
  }

  const foundQuestions = await TeacherQuestion.find({
    _id: { $in: questionIds },
    teacher: teacherId,
    center: centerId || null,
    subject,
    status: "active"
  });

  if (foundQuestions.length !== questionIds.length) {
    return {
      valid: false,
      status: 400,
      message: "One or more questions are invalid, inactive, or do not belong to this workspace."
    };
  }

  const questionMap = new Map(
    foundQuestions.map((question) => [
      question._id.toString(),
      question
    ])
  );

  const validatedQuestions = questions.map((item, index) => {
    const question = questionMap.get(item.question.toString());

    return {
      question: question._id,
      points:
        item.points !== undefined
          ? Number(item.points)
          : question.points,
      order:
        item.order !== undefined
          ? Number(item.order)
          : index
    };
  });

  const totalPoints = validatedQuestions.reduce(
    (total, item) => total + item.points,
    0
  );

  return {
    valid: true,
    questions: validatedQuestions,
    totalPoints
  };
};

// ============================================
// VALIDATE STUDENT ACCOUNTS
// ============================================

const validateStudentAccounts = async (students) => {
  if (!Array.isArray(students) || students.length === 0) {
    return {
      valid: false,
      status: 400,
      message: "Please select at least one student."
    };
  }

  const studentIds = [];

  for (const studentId of students) {
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      return {
        valid: false,
        status: 400,
        message: "One or more student IDs are invalid."
      };
    }

    studentIds.push(studentId.toString());
  }

  const uniqueStudentIds = [...new Set(studentIds)];

  if (uniqueStudentIds.length !== studentIds.length) {
    return {
      valid: false,
      status: 400,
      message: "Duplicate students are not allowed."
    };
  }

  const activeStudents = await User.distinct("_id", {
    _id: { $in: uniqueStudentIds },
    role: "student",
    isActive: true
  });

  if (activeStudents.length !== uniqueStudentIds.length) {
    return {
      valid: false,
      status: 400,
      message: "One or more selected student accounts are unavailable."
    };
  }

  return {
    valid: true,
    students: activeStudents
  };
};

// ============================================
// VALIDATE SELECTED CENTER STUDENTS
// ============================================

const validateSelectedCenterStudents = async (
  students,
  centerId
) => {
  const studentValidation = await validateStudentAccounts(students);

  if (!studentValidation.valid) {
    return studentValidation;
  }

  const activeEnrollments = await CenterStudent.distinct("student", {
    center: centerId,
    student: { $in: studentValidation.students },
    status: "active"
  });

  if (activeEnrollments.length !== studentValidation.students.length) {
    return {
      valid: false,
      status: 400,
      message: "All selected students must have active enrollments in this center."
    };
  }

  return {
    valid: true,
    students: studentValidation.students
  };
};

// ============================================
// VALIDATE QUIZ AUDIENCE
// ============================================

const validateQuizAudience = async ({
  targetAudience,
  students,
  centerId
}) => {
  if (centerId) {
    if (
      !["all_center_students", "selected_students"].includes(
        targetAudience
      )
    ) {
      return {
        valid: false,
        status: 400,
        message: "Invalid target audience for a center quiz."
      };
    }

    if (targetAudience === "selected_students") {
      return validateSelectedCenterStudents(students, centerId);
    }

    if (!Array.isArray(students) || students.length > 0) {
      return {
        valid: false,
        status: 400,
        message: "Students must be empty when targeting all center students."
      };
    }

    return {
      valid: true,
      students: []
    };
  }

  // Personal Workspace
  if (
    !["all_students", "selected_students"].includes(targetAudience)
  ) {
    return {
      valid: false,
      status: 400,
      message: "Invalid target audience for a personal quiz."
    };
  }

  if (targetAudience === "selected_students") {
    return validateStudentAccounts(students);
  }

  if (!Array.isArray(students) || students.length > 0) {
    return {
      valid: false,
      status: 400,
      message: "Students must be empty when targeting all students."
    };
  }

  return {
    valid: true,
    students: []
  };
};

// ============================================
// VALIDATE QUIZ SETTINGS
// ============================================

const validateQuizSettings = (data) => {
  if (
    data.duration !== undefined &&
    (
      !Number.isInteger(Number(data.duration)) ||
      Number(data.duration) < 1
    )
  ) {
    return "Quiz duration must be at least one minute.";
  }

  if (
    data.passingScore !== undefined &&
    (
      !Number.isFinite(Number(data.passingScore)) ||
      Number(data.passingScore) < 0 ||
      Number(data.passingScore) > 100
    )
  ) {
    return "Passing score must be between 0 and 100.";
  }

  if (
    data.maxAttempts !== undefined &&
    (
      !Number.isInteger(Number(data.maxAttempts)) ||
      Number(data.maxAttempts) < 1
    )
  ) {
    return "Maximum attempts must be a positive integer.";
  }

  const booleanFields = [
    "shuffleQuestions",
    "shuffleOptions",
    "showResultImmediately",
    "showCorrectAnswers"
  ];

  for (const field of booleanFields) {
    if (
      data[field] !== undefined &&
      typeof data[field] !== "boolean"
    ) {
      return `${field} must be true or false.`;
    }
  }

  const startAt =
    data.startAt === undefined ||
    data.startAt === null ||
    data.startAt === ""
      ? null
      : new Date(data.startAt);

  const endAt =
    data.endAt === undefined ||
    data.endAt === null ||
    data.endAt === ""
      ? null
      : new Date(data.endAt);

  if (startAt && Number.isNaN(startAt.getTime())) {
    return "Invalid quiz start date.";
  }

  if (endAt && Number.isNaN(endAt.getTime())) {
    return "Invalid quiz end date.";
  }

  if (startAt && endAt && endAt <= startAt) {
    return "Quiz end date must be after its start date.";
  }

  return null;
};

// ============================================
// NOTIFY QUIZ STUDENTS
// ============================================

const notifyQuizStudents = async ({
  quiz,
  center,
  teacherId
}) => {
  try {
    let recipientIds = [];

    if (quiz.targetAudience === "selected_students") {
      recipientIds = quiz.students || [];
    } else if (quiz.center) {
      recipientIds = await CenterStudent.distinct("student", {
        center: quiz.center,
        status: "active"
      });
    } else {
      // Personal quiz targeting all active platform students
      recipientIds = await User.distinct("_id", {
        role: "student",
        isActive: true
      });
    }

    if (!recipientIds.length) {
      return;
    }

    let activeStudents = [];

    if (quiz.center) {
      const activeEnrollments = await CenterStudent.distinct("student", {
        center: quiz.center,
        student: { $in: recipientIds },
        status: "active"
      });

      activeStudents = await User.distinct("_id", {
        _id: { $in: activeEnrollments },
        role: "student",
        isActive: true
      });
    } else {
      activeStudents = await User.distinct("_id", {
        _id: { $in: recipientIds },
        role: "student",
        isActive: true
      });
    }

    if (!activeStudents.length) {
      return;
    }

    const scheduledStart =
      quiz.startAt && new Date(quiz.startAt) > new Date();

    const startMessage = scheduledStart
      ? ` It will be available from ${new Date(
          quiz.startAt
        ).toLocaleString("en-US")}.`
      : " You can access it now.";

    await createBulkNotifications(activeStudents, {
      sender: teacherId,
      ...(quiz.center ? { center: quiz.center } : {}),
      type: "new_quiz",
      title: "New Quiz Published",
      message: quiz.center
        ? `A new quiz "${quiz.title}" has been published in ${center.name}.${startMessage}`
        : `A new personal quiz "${quiz.title}" has been published.${startMessage}`,
      relatedModel: "TeacherQuiz",
      relatedId: quiz._id,
      actionUrl: `/quizzes/${quiz._id}`,
      priority: "high",
      metadata: {
        quizId: quiz._id,
        quizTitle: quiz.title,
        subject: quiz.subject,
        centerId: quiz.center || null,
        centerName: center?.name || null,
        startAt: quiz.startAt,
        endAt: quiz.endAt,
        targetAudience: quiz.targetAudience
      },
      deduplicationKey: `quiz_published_${quiz._id}`
    });
  } catch (error) {
    console.error("Notify Quiz Students Error:", error.message);
  }
};

// ============================================
// CREATE QUIZ
// ============================================

const createTeacherQuiz = async (req, res) => {
  try {
    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body."
      });
    }

    const {
      subject,
      lesson,
      title,
      description,
      questions,
      duration,
      passingScore,
      maxAttempts,
      startAt,
      endAt,
      shuffleQuestions,
      shuffleOptions,
      showResultImmediately,
      showCorrectAnswers,
      targetAudience,
      students = [],
      status
    } = req.body;

    const centerId = req.params.centerId || null;

    if (
      !isValidSubject(subject) ||
      typeof title !== "string" ||
      title.trim().length < 3 ||
      title.trim().length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid subject and quiz title are required."
      });
    }

    if (duration === undefined || duration === null) {
      return res.status(400).json({
        success: false,
        message: "Quiz duration is required."
      });
    }

    if (status && status !== "draft") {
      return res.status(400).json({
        success: false,
        message: "New quizzes must be created as drafts. Publish them separately."
      });
    }

    let center = null;

    if (centerId) {
      const access = await validateTeacherCenterAccess(
        req.user.userId,
        centerId,
        subject
      );

      if (!access.valid) {
        return res.status(access.status).json({
          success: false,
          message: access.message
        });
      }

      center = access.center;
    }

    const settingsError = validateQuizSettings({
      duration,
      passingScore,
      maxAttempts,
      startAt,
      endAt,
      shuffleQuestions,
      shuffleOptions,
      showResultImmediately,
      showCorrectAnswers
    });

    if (settingsError) {
      return res.status(400).json({
        success: false,
        message: settingsError
      });
    }

    if (
      description !== undefined &&
      (
        typeof description !== "string" ||
        description.length > 3000
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Quiz description must be a string and cannot exceed 3000 characters."
      });
    }

    const audience = targetAudience || (
      centerId ? "all_center_students" : "all_students"
    );

    const audienceValidation = await validateQuizAudience({
      targetAudience: audience,
      students,
      centerId
    });

    if (!audienceValidation.valid) {
      return res.status(audienceValidation.status).json({
        success: false,
        message: audienceValidation.message
      });
    }

    const lessonValidation = await validateQuizLesson(
      lesson,
      req.user.userId,
      centerId,
      subject
    );

    if (!lessonValidation.valid) {
      return res.status(lessonValidation.status).json({
        success: false,
        message: lessonValidation.message
      });
    }

    const questionValidation = await validateQuizQuestions(
      questions,
      req.user.userId,
      centerId,
      subject
    );

    if (!questionValidation.valid) {
      return res.status(questionValidation.status).json({
        success: false,
        message: questionValidation.message
      });
    }

    const quiz = await TeacherQuiz.create({
      teacher: req.user.userId,
      center: centerId,
      subject,
      lesson: lesson || null,
      title: title.trim(),
      description: description || "",
      questions: questionValidation.questions,
      totalPoints: questionValidation.totalPoints,
      duration: Number(duration),
      passingScore:
        passingScore === undefined ? 50 : Number(passingScore),
      maxAttempts:
        maxAttempts === undefined ? 1 : Number(maxAttempts),
      startAt: startAt || null,
      endAt: endAt || null,
      shuffleQuestions: shuffleQuestions === true,
      shuffleOptions: shuffleOptions === true,
      showResultImmediately:
        showResultImmediately === undefined
          ? true
          : showResultImmediately,
      showCorrectAnswers: showCorrectAnswers === true,
      targetAudience: audience,
      students: audienceValidation.students,
      status: "draft",
      publishedAt: null
    });

    return res.status(201).json({
      success: true,
      message: "Quiz created successfully as a draft.",
      data: quiz
    });
  } catch (error) {
    console.error("Create quiz error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to create quiz."
    });
  }
};

// ============================================
// GET MY QUIZZES
// ============================================

const getMyTeacherQuizzes = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, parseInt(req.query.limit, 10) || 20)
    );

    const filter = {
      teacher: req.user.userId
    };

    if (req.query.scope === "personal" && req.query.centerId) {
      return res.status(400).json({
        success: false,
        message: "Choose either personal scope or a center."
      });
    }

    if (req.query.scope && req.query.scope !== "personal") {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz scope."
      });
    }

    if (req.query.scope === "personal") {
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

    if (
      req.query.subject &&
      !isValidSubject(req.query.subject)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz subject."
      });
    }

    if (req.query.subject) {
      filter.subject = req.query.subject;
    }

   if (
  req.query.status &&
  req.query.status !== "all"
) {
  if (!ALLOWED_STATUSES.includes(req.query.status)) {
    return res.status(400).json({
      success: false,
      message: "Invalid quiz status."
    });
  }

  filter.status = req.query.status;
}

    const [quizzes, total] = await Promise.all([
      TeacherQuiz.find(filter)
        .populate("center", "name")
        .populate("lesson", "title")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),

      TeacherQuiz.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      count: quizzes.length,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      },
      data: quizzes
    });
  } catch (error) {
    console.error("Get quizzes error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve quizzes."
    });
  }
};

// ============================================
// GET SINGLE QUIZ
// ============================================

const getTeacherQuizById = async (req, res) => {
  try {
    const { quizId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(quizId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz ID."
      });
    }

    const quiz = await TeacherQuiz.findOne({
      _id: quizId,
      teacher: req.user.userId
    })
      .populate("center", "name")
      .populate("lesson", "title")
      .populate({
        path: "questions.question",
        select: "questionText questionImage type options correctAnswer explanation difficulty points"
      });

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found."
      });
    }

    return res.status(200).json({
      success: true,
      data: quiz
    });
  } catch (error) {
    console.error("Get quiz error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve quiz."
    });
  }
};

// ============================================
// UPDATE QUIZ
// ============================================

const updateTeacherQuiz = async (req, res) => {
  try {
    const { quizId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(quizId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz ID."
      });
    }

    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body."
      });
    }

    const quiz = await TeacherQuiz.findOne({
      _id: quizId,
      teacher: req.user.userId
    });

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found."
      });
    }

    if (quiz.status === "archived" || quiz.status === "closed") {
      return res.status(400).json({
        success: false,
        message: "Closed or archived quizzes cannot be updated."
      });
    }

    const attemptsCount = await QuizAttempt.countDocuments({
      quiz: quiz._id
    });

    if (attemptsCount > 0) {
      return res.status(409).json({
        success: false,
        message: "This quiz cannot be edited because students have already started attempting it. Archive it and create a new quiz instead."
      });
    }

    const allowedFields = [
      "title",
      "description",
      "subject",
      "lesson",
      "questions",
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
      "students"
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields were provided for update."
      });
    }

    if (
      updates.title !== undefined &&
      (
        typeof updates.title !== "string" ||
        updates.title.trim().length < 3 ||
        updates.title.trim().length > 200
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Quiz title must contain between 3 and 200 characters."
      });
    }

    if (updates.title !== undefined) {
      updates.title = updates.title.trim();
    }

    if (
      updates.description !== undefined &&
      (
        typeof updates.description !== "string" ||
        updates.description.length > 3000
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Quiz description must be a string and cannot exceed 3000 characters."
      });
    }

    const settingsError = validateQuizSettings({
      duration: updates.duration ?? quiz.duration,
      passingScore: updates.passingScore ?? quiz.passingScore,
      maxAttempts: updates.maxAttempts ?? quiz.maxAttempts,
      startAt: updates.startAt !== undefined
        ? updates.startAt
        : quiz.startAt,
      endAt: updates.endAt !== undefined
        ? updates.endAt
        : quiz.endAt,
      shuffleQuestions: updates.shuffleQuestions ?? quiz.shuffleQuestions,
      shuffleOptions: updates.shuffleOptions ?? quiz.shuffleOptions,
      showResultImmediately:
        updates.showResultImmediately ?? quiz.showResultImmediately,
      showCorrectAnswers:
        updates.showCorrectAnswers ?? quiz.showCorrectAnswers
    });

    if (settingsError) {
      return res.status(400).json({
        success: false,
        message: settingsError
      });
    }

    const nextSubject =
      updates.subject !== undefined
        ? updates.subject
        : quiz.subject;

    if (!isValidSubject(nextSubject)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz subject."
      });
    }

    // Center access is required only for center quizzes.
    if (quiz.center) {
      const access = await validateTeacherCenterAccess(
        req.user.userId,
        quiz.center,
        nextSubject
      );

      if (!access.valid) {
        return res.status(access.status).json({
          success: false,
          message: access.message
        });
      }
    }

    const nextLesson =
      updates.lesson !== undefined
        ? updates.lesson
        : quiz.lesson;

    const lessonValidation = await validateQuizLesson(
      nextLesson,
      req.user.userId,
      quiz.center,
      nextSubject
    );

    if (!lessonValidation.valid) {
      return res.status(lessonValidation.status).json({
        success: false,
        message: lessonValidation.message
      });
    }

    if (updates.questions !== undefined) {
      const questionValidation = await validateQuizQuestions(
        updates.questions,
        req.user.userId,
        quiz.center,
        nextSubject
      );

      if (!questionValidation.valid) {
        return res.status(questionValidation.status).json({
          success: false,
          message: questionValidation.message
        });
      }

      updates.questions = questionValidation.questions;
      updates.totalPoints = questionValidation.totalPoints;
    } else if (nextSubject !== quiz.subject) {
      return res.status(400).json({
        success: false,
        message: "When changing the quiz subject, submit its questions again."
      });
    }

    const nextAudience =
      updates.targetAudience !== undefined
        ? updates.targetAudience
        : quiz.targetAudience;

    const nextStudents =
      updates.students !== undefined
        ? updates.students
        : quiz.students;

    const audienceValidation = await validateQuizAudience({
      targetAudience: nextAudience,
      students: nextStudents,
      centerId: quiz.center
    });

    if (!audienceValidation.valid) {
      return res.status(audienceValidation.status).json({
        success: false,
        message: audienceValidation.message
      });
    }

    updates.students = audienceValidation.students;

    Object.assign(quiz, updates);

    await quiz.save();

    return res.status(200).json({
      success: true,
      message: "Quiz updated successfully.",
      data: quiz
    });
  } catch (error) {
    console.error("Update quiz error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to update quiz."
    });
  }
};

// ============================================
// PUBLISH QUIZ
// ============================================

const publishTeacherQuiz = async (req, res) => {
  try {
    const { quizId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(quizId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz ID."
      });
    }

    const quiz = await TeacherQuiz.findOne({
      _id: quizId,
      teacher: req.user.userId
    });

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found."
      });
    }

    if (quiz.status !== "draft") {
      return res.status(400).json({
        success: false,
        message: "Only draft quizzes can be published."
      });
    }

    let center = null;

    if (quiz.center) {
      const access = await validateTeacherCenterAccess(
        req.user.userId,
        quiz.center,
        quiz.subject
      );

      if (!access.valid) {
        return res.status(access.status).json({
          success: false,
          message: access.message
        });
      }

      center = access.center;
    }

    const lessonValidation = await validateQuizLesson(
      quiz.lesson,
      req.user.userId,
      quiz.center,
      quiz.subject
    );

    if (!lessonValidation.valid) {
      return res.status(lessonValidation.status).json({
        success: false,
        message: lessonValidation.message
      });
    }

    const questionValidation = await validateQuizQuestions(
      quiz.questions,
      req.user.userId,
      quiz.center,
      quiz.subject
    );

    if (!questionValidation.valid) {
      return res.status(questionValidation.status).json({
        success: false,
        message: questionValidation.message
      });
    }

    const audienceValidation = await validateQuizAudience({
      targetAudience: quiz.targetAudience,
      students: quiz.students,
      centerId: quiz.center
    });

    if (!audienceValidation.valid) {
      return res.status(audienceValidation.status).json({
        success: false,
        message: audienceValidation.message
      });
    }

    quiz.students = audienceValidation.students;
    quiz.questions = questionValidation.questions;
    quiz.totalPoints = questionValidation.totalPoints;
    quiz.status = "published";
    quiz.publishedAt = new Date();

    await quiz.save();

    await notifyQuizStudents({
      quiz,
      center,
      teacherId: req.user.userId
    });

    return res.status(200).json({
      success: true,
      message: "Quiz published successfully.",
      data: quiz
    });
  } catch (error) {
    console.error("Publish quiz error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to publish quiz."
    });
  }
};

// ============================================
// ARCHIVE QUIZ
// ============================================

const archiveTeacherQuiz = async (req, res) => {
  try {
    const { quizId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(quizId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz ID."
      });
    }

    const quiz = await TeacherQuiz.findOne({
      _id: quizId,
      teacher: req.user.userId
    });

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found."
      });
    }

    if (quiz.status === "archived") {
      return res.status(400).json({
        success: false,
        message: "Quiz is already archived."
      });
    }

    quiz.status = "archived";

    await quiz.save();

    return res.status(200).json({
      success: true,
      message: "Quiz archived successfully."
    });
  } catch (error) {
    console.error("Archive quiz error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to archive quiz."
    });
  }
};

// ============================================
// DELETE DRAFT QUIZ
// ============================================

const deleteTeacherQuiz = async (req, res) => {
  try {
    const { quizId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(quizId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz ID."
      });
    }

    const quiz = await TeacherQuiz.findOne({
      _id: quizId,
      teacher: req.user.userId
    });

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found."
      });
    }

    if (quiz.status !== "draft") {
      return res.status(400).json({
        success: false,
        message: "Only draft quizzes can be deleted. Archive published quizzes instead."
      });
    }

    const attemptsCount = await QuizAttempt.countDocuments({
      quiz: quiz._id
    });

    if (attemptsCount > 0) {
      return res.status(409).json({
        success: false,
        message: "This quiz has student attempts and cannot be deleted."
      });
    }

    await quiz.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Quiz deleted successfully."
    });
  } catch (error) {
    console.error("Delete quiz error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to delete quiz."
    });
  }
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  createTeacherQuiz,
  getMyTeacherQuizzes,
  getTeacherQuizById,
  updateTeacherQuiz,
  publishTeacherQuiz,
  archiveTeacherQuiz,
  deleteTeacherQuiz
};
