
const mongoose = require("mongoose");

const TeacherQuiz = require("../models/TeacherQuiz");
const QuizAttempt = require("../models/QuizAttempt");
const CenterStudent = require("../models/CenterStudent");
const Center = require("../models/Center");

// ============================================
// HELPERS
// ============================================

const shuffleArray = (array) => {
  const result = [...array];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
};

const isValidId = (id) =>
  mongoose.Types.ObjectId.isValid(id);

const validateStudentEnrollment = async (studentId, centerId) => {
  const enrollment = await CenterStudent.findOne({
    student: studentId,
    center: centerId,
    status: "active"
  });

  if (!enrollment) {
    return {
      error: "You are not an active student in this center.",
      status: 403
    };
  }

  const center = await Center.findOne({
    _id: centerId,
    isActive: true,
    status: "approved"
  });

  if (!center) {
    return {
      error: "Center is not available.",
      status: 404
    };
  }

  return { enrollment, center };
};

const isStudentEligibleForQuiz = (quiz, studentId) => {
  if (quiz.center) {
    if (quiz.targetAudience === "all_center_students") {
      return true;
    }

    if (quiz.targetAudience === "selected_students") {
      return (quiz.students || []).some(
        (id) => id.toString() === studentId.toString()
      );
    }

    return false;
  }

  if (quiz.targetAudience === "all_students") {
    return true;
  }

  if (quiz.targetAudience === "selected_students") {
    return (quiz.students || []).some(
      (id) => id.toString() === studentId.toString()
    );
  }

  return false;
};

// ============================================
// SAFE QUESTIONS
// ============================================

const getSafeQuestions = (questions) => {
  return questions.map((question) => ({
    questionId: question._id,
    questionText: question.questionText,

    questionImage:
      question.questionImage?.url ||
      (typeof question.questionImage === "string"
        ? question.questionImage
        : ""),

    type: question.type,

    options: (question.options || []).map((option) => ({
      text: option.text
    })),

    points: question.points,
    order: question.order
  }));
};

// ============================================
// SAFE ATTEMPT
// ============================================

const getSafeAttempt = (attempt) => ({
  attemptId: attempt._id,
  quiz: attempt.quiz,
  center: attempt.center,
  status: attempt.status,

  questions: getSafeQuestions(attempt.questions),

  // Return saved answers without exposing correct answers
  answers: (attempt.answers || []).map((item) => ({
    questionId: item.questionSnapshotId,
    answer: item.answer
  })),

  totalPoints: attempt.totalPoints,
  passingScore: attempt.passingScore,
  startedAt: attempt.startedAt,
  expiresAt: attempt.expiresAt,
  timeExpired: new Date() >= attempt.expiresAt
});

// ============================================
// RESULT HELPERS
// ============================================

const isResultAvailable = (attempt) => {
  const isReleased =
    attempt.showResultImmediately === true ||
    Boolean(attempt.resultsReleasedAt);

  return (
    isReleased &&
    attempt.gradingStatus === "completed"
  );
};

const getAttemptResult = (attempt) => {
  const result = {
    attemptId: attempt._id,
    status: attempt.status,
    gradingStatus: attempt.gradingStatus,
    totalPoints: attempt.totalPoints,
    earnedPoints: attempt.earnedPoints,
    percentage: attempt.percentage,
    passed: attempt.passed,
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt,
    resultsReleasedAt: attempt.resultsReleasedAt || null,
    autoSubmitted: attempt.autoSubmitted || false
  };

  if (
    attempt.showCorrectAnswers === true &&
    attempt.gradingStatus === "completed"
  ) {
    result.questions = attempt.questions.map((question) => {
      const studentAnswer = attempt.answers.find(
        (answer) =>
          answer.questionSnapshotId.toString() ===
          question._id.toString()
      );

      return {
        questionId: question._id,
        questionText: question.questionText,

        questionImage:
          question.questionImage?.url ||
          (typeof question.questionImage === "string"
            ? question.questionImage
            : ""),

        type: question.type,
        options: question.options,
        correctAnswer: question.correctAnswer,
        explanation: question.explanation,

        studentAnswer: studentAnswer
          ? studentAnswer.answer
          : null,

        isCorrect: studentAnswer
          ? studentAnswer.isCorrect
          : null,

        earnedPoints: studentAnswer
          ? studentAnswer.earnedPoints
          : 0,

        points: question.points
      };
    });
  }

  return result;
};

// ============================================
// VALIDATE ANSWER FORMAT
// ============================================

const validateAnswerValue = (question, answer) => {
  if (answer === null || answer === undefined) {
    return null;
  }

  if (question.type === "mcq") {
    if (
      !Number.isInteger(answer) ||
      answer < 0 ||
      answer >= question.options.length
    ) {
      return "Invalid MCQ option index.";
    }

    return null;
  }

  if (question.type === "true_false") {
    if (
      typeof answer !== "string" ||
      !["true", "false"].includes(answer.toLowerCase())
    ) {
      return "True/False answer must be true or false.";
    }

    return null;
  }

  if (question.type === "short_answer") {
    if (
      typeof answer !== "string" ||
      answer.length > 1000
    ) {
      return "Short answer must be a string with a maximum of 1000 characters.";
    }

    return null;
  }

  if (question.type === "essay") {
    if (
      typeof answer !== "string" ||
      answer.length > 5000
    ) {
      return "Essay answer must be a string with a maximum of 5000 characters.";
    }

    return null;
  }

  return "Unsupported question type.";
};

// ============================================
// GET AVAILABLE QUIZZES
// GET /api/v1/student-quizzes/available
// ============================================

const getAvailableQuizzes = async (req, res) => {
  try {
    const studentId = req.user.userId;
    const now = new Date();

    // GET STUDENT ACTIVE CENTERS
    const enrollments = await CenterStudent.find({
      student: studentId,
      status: "active"
    }).select("center");

    const centerIds = enrollments.map(
      (enrollment) => enrollment.center
    );

    // GET APPROVED CENTERS
    let approvedCenters = [];

    if (centerIds.length > 0) {
      approvedCenters = await Center.find({
        _id: { $in: centerIds },
        isActive: true,
        status: "approved"
      }).distinct("_id");
    }

    // QUIZ DATE FILTER
    const availabilityFilter = {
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
            { endAt: { $gt: now } }
          ]
        }
      ]
    };

    // GET CENTER QUIZZES
    let centerQuizzes = [];

    if (approvedCenters.length > 0) {
      centerQuizzes = await TeacherQuiz.find({
        center: { $in: approvedCenters },
        status: "published",

        ...availabilityFilter,

        $or: [
          {
            targetAudience: "all_center_students"
          },
          {
            targetAudience: "selected_students",
            students: studentId
          }
        ]
      })
        .select(
          "title description center teacher subject lesson totalPoints duration passingScore maxAttempts startAt endAt publishedAt"
        )
        .populate("center", "name logo")
        .populate("teacher", "fullName avatar")
        .populate("lesson", "title")
        .sort({ publishedAt: -1 })
        .lean();
    }

    // GET PERSONAL QUIZZES
    const personalQuizzes = await TeacherQuiz.find({
      center: null,
      status: "published",

      ...availabilityFilter,

      $or: [
        {
          targetAudience: "all_students"
        },
        {
          targetAudience: "selected_students",
          students: studentId
        }
      ]
    })
      .select(
        "title description center teacher subject lesson totalPoints duration passingScore maxAttempts startAt endAt publishedAt"
      )
      .populate("teacher", "fullName avatar")
      .populate("lesson", "title")
      .sort({ publishedAt: -1 })
      .lean();

    // COMBINE QUIZZES
    const quizzes = [
      ...centerQuizzes,
      ...personalQuizzes
    ].sort(
      (a, b) =>
        new Date(b.publishedAt || 0) -
        new Date(a.publishedAt || 0)
    );

    if (quizzes.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          quizzes: []
        }
      });
    }

    // GET STUDENT ATTEMPTS
    const quizIds = quizzes.map((quiz) => quiz._id);

    const attempts = await QuizAttempt.find({
      student: studentId,
      quiz: { $in: quizIds }
    })
      .select("quiz status attemptNumber")
      .lean();

    const attemptsMap = new Map();

    attempts.forEach((attempt) => {
      const quizId = attempt.quiz.toString();

      if (!attemptsMap.has(quizId)) {
        attemptsMap.set(quizId, []);
      }

      attemptsMap.get(quizId).push(attempt);
    });

    // ATTEMPTS INFORMATION
    const quizzesWithAttempts = quizzes.map((quiz) => {
      const quizAttempts =
        attemptsMap.get(quiz._id.toString()) || [];

      const activeAttempt = quizAttempts.find(
        (attempt) => attempt.status === "in_progress"
      );

      const attemptsUsed = quizAttempts.length;
      const maxAttempts = Number(quiz.maxAttempts) || 1;

      return {
        ...quiz,

        workspace: quiz.center
          ? "center"
          : "personal",

        attemptsUsed,

        attemptsRemaining: Math.max(
          0,
          maxAttempts - attemptsUsed
        ),

        hasActiveAttempt: Boolean(activeAttempt),

        activeAttemptId: activeAttempt
          ? activeAttempt._id
          : null
      };
    });

    return res.status(200).json({
      success: true,
      message: "Available quizzes retrieved successfully.",
      data: {
        quizzes: quizzesWithAttempts
      }
    });
  } catch (error) {
    console.error("Get Available Quizzes Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to get available quizzes."
    });
  }
};

// ============================================
// START QUIZ
// POST /api/v1/student-quizzes/:quizId/start
// ============================================

const startQuiz = async (req, res) => {
  try {
    const { quizId } = req.params;
    const studentId = req.user.userId;

    if (!isValidId(quizId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quiz ID."
      });
    }

    const quiz = await TeacherQuiz.findOne({
      _id: quizId,
      status: "published"
    }).populate("questions.question");

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found or not published."
      });
    }

    // CHECK WORKSPACE ACCESS
    if (quiz.center) {
      const access = await validateStudentEnrollment(
        studentId,
        quiz.center
      );

      if (access.error) {
        return res.status(access.status).json({
          success: false,
          message: access.error
        });
      }
    }

    // CHECK QUIZ AUDIENCE
    if (!isStudentEligibleForQuiz(quiz, studentId)) {
      return res.status(403).json({
        success: false,
        message: "You are not eligible for this quiz."
      });
    }

    const now = new Date();

    // CHECK EXISTING ACTIVE ATTEMPT
    const activeAttempt = await QuizAttempt.findOne({
      quiz: quizId,
      student: studentId,
      status: "in_progress"
    });

    if (activeAttempt) {
      return res.status(200).json({
        success: true,

        message:
          now >= activeAttempt.expiresAt
            ? "Your attempt time has expired. Submit your answers to finalize it."
            : "You already have an active attempt.",

        data: {
          attempt: getSafeAttempt(activeAttempt)
        }
      });
    }

    // CHECK QUIZ AVAILABILITY
    if (quiz.startAt && now < quiz.startAt) {
      return res.status(403).json({
        success: false,
        message: "Quiz has not started yet."
      });
    }

    if (quiz.endAt && now >= quiz.endAt) {
      return res.status(403).json({
        success: false,
        message: "Quiz has already ended."
      });
    }

    // CHECK MAXIMUM ATTEMPTS
    const previousAttempts = await QuizAttempt.countDocuments({
      quiz: quizId,
      student: studentId
    });

    const maxAttempts = Number(quiz.maxAttempts) || 1;

    if (previousAttempts >= maxAttempts) {
      return res.status(403).json({
        success: false,
        message: "You have reached the maximum number of attempts."
      });
    }

    // VALIDATE QUESTIONS
    if (!quiz.questions || quiz.questions.length === 0) {
      return res.status(400).json({
        success: false,
        message: "This quiz has no questions."
      });
    }

    let questions = quiz.questions
      .map((item) => {
        const question = item.question;

        if (!question || question.status !== "active") {
          return null;
        }

        let options = (question.options || []).map((option) => ({
          text: option.text,
          isCorrect: option.isCorrect
        }));

        if (quiz.shuffleOptions) {
          options = shuffleArray(options);
        }

        return {
          originalQuestion: question._id,
          questionText: question.questionText,
          questionImage: question.questionImage,
          type: question.type,
          options,
          correctAnswer: question.correctAnswer || "",
          explanation: question.explanation || "",
          points: item.points,
          order: item.order
        };
      })
      .filter(Boolean);

    if (questions.length !== quiz.questions.length) {
      return res.status(400).json({
        success: false,
        message: "Some quiz questions are no longer available."
      });
    }

    if (quiz.shuffleQuestions) {
      questions = shuffleArray(questions);
    } else {
      questions.sort((a, b) => a.order - b.order);
    }

    // CALCULATE ATTEMPT TIME
    const startedAt = new Date();

    const expiresAt = new Date(
      startedAt.getTime() + quiz.duration * 60 * 1000
    );

    const finalExpiresAt =
      quiz.endAt && quiz.endAt < expiresAt
        ? quiz.endAt
        : expiresAt;

    // CREATE ATTEMPT
    const attempt = await QuizAttempt.create({
      quiz: quiz._id,
      student: studentId,
      center: quiz.center || null,
      teacher: quiz.teacher,
      attemptNumber: previousAttempts + 1,
      status: "in_progress",
      questions,
      answers: [],
      totalPoints: quiz.totalPoints,
      earnedPoints: 0,
      percentage: 0,
      passingScore: quiz.passingScore,
      passed: null,
      gradingStatus: "pending",
      startedAt,
      expiresAt: finalExpiresAt,
      showResultImmediately: quiz.showResultImmediately,
      showCorrectAnswers: quiz.showCorrectAnswers,
      autoSubmitted: false,
      lastActivityAt: startedAt,
      resultsReleasedAt: null
    });

    return res.status(201).json({
      success: true,
      message: "Quiz started successfully.",
      data: {
        attempt: getSafeAttempt(attempt)
      }
    });
  } catch (error) {
    console.error("Start Quiz Error:", error);

    // HANDLE CONCURRENT ACTIVE-ATTEMPT CREATION
    if (error.code === 11000) {
      const existingAttempt = await QuizAttempt.findOne({
        quiz: req.params.quizId,
        student: req.user.userId,
        status: "in_progress"
      });

      if (existingAttempt) {
        return res.status(200).json({
          success: true,
          message: "You already have an active attempt.",
          data: {
            attempt: getSafeAttempt(existingAttempt)
          }
        });
      }

      return res.status(409).json({
        success: false,
        message: "An attempt already exists. Please refresh and try again."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to start quiz."
    });
  }
};

// ============================================
// SAVE QUIZ ANSWER
// PATCH /api/v1/student-quizzes/attempts/:attemptId/answers
// ============================================

const saveQuizAnswer = async (req, res) => {
  try {
    const { attemptId } = req.params;
    const studentId = req.user.userId;
    const { questionId, answer } = req.body;

    if (!isValidId(attemptId) || !isValidId(questionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid attempt ID or question ID."
      });
    }

    const attempt = await QuizAttempt.findOne({
      _id: attemptId,
      student: studentId
    });

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: "Quiz attempt not found."
      });
    }

    if (attempt.status !== "in_progress") {
      return res.status(400).json({
        success: false,
        message: "This quiz attempt is no longer active."
      });
    }

    const now = new Date();

    if (now >= attempt.expiresAt) {
      return res.status(410).json({
        success: false,
        message: "Quiz time has expired. Please submit your attempt."
      });
    }

    const question = attempt.questions.find(
      (item) => item._id.toString() === questionId.toString()
    );

    if (!question) {
      return res.status(400).json({
        success: false,
        message: "Question does not belong to this attempt."
      });
    }

    // EMPTY ANSWERS ARE TREATED AS UNANSWERED
    const normalizedAnswer =
      answer === null ||
      answer === undefined ||
      (typeof answer === "string" && answer.trim() === "")
        ? null
        : answer;

    if (normalizedAnswer !== null) {
      const validationError = validateAnswerValue(
        question,
        normalizedAnswer
      );

      if (validationError) {
        return res.status(400).json({
          success: false,
          message: validationError
        });
      }
    }

    const attemptFilter = {
      _id: attemptId,
      student: studentId,
      status: "in_progress",
      expiresAt: { $gt: now }
    };

    // CLEAR SAVED ANSWER
    if (normalizedAnswer === null) {
      const result = await QuizAttempt.updateOne(
        attemptFilter,
        {
          $pull: {
            answers: {
              questionSnapshotId: question._id
            }
          },
          $set: {
            lastActivityAt: now
          }
        }
      );

      if (result.matchedCount === 0) {
        return res.status(409).json({
          success: false,
          message: "Quiz attempt is no longer available."
        });
      }

      return res.status(200).json({
        success: true,
        message: "Answer cleared successfully.",
        data: {
          questionId,
          answer: null,
          savedAt: now
        }
      });
    }

    // UPDATE EXISTING ANSWER
    const updateResult = await QuizAttempt.updateOne(
      {
        ...attemptFilter,
        "answers.questionSnapshotId": question._id
      },
      {
        $set: {
          "answers.$.answer": normalizedAnswer,
          "answers.$.answeredAt": now,
          lastActivityAt: now
        }
      }
    );

    // INSERT ANSWER IF IT DOES NOT EXIST
    if (updateResult.matchedCount === 0) {
      const insertResult = await QuizAttempt.updateOne(
        {
          ...attemptFilter,
          "answers.questionSnapshotId": {
            $ne: question._id
          }
        },
        {
          $push: {
            answers: {
              questionSnapshotId: question._id,
              answer: normalizedAnswer,
              answeredAt: now
            }
          },
          $set: {
            lastActivityAt: now
          }
        }
      );

      if (insertResult.matchedCount === 0) {
        return res.status(409).json({
          success: false,
          message: "Quiz attempt is no longer available."
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: "Answer saved successfully.",
      data: {
        questionId,
        answer: normalizedAnswer,
        savedAt: now
      }
    });
  } catch (error) {
    console.error("Save Quiz Answer Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save quiz answer."
    });
  }
};

// ============================================
// SUBMIT QUIZ
// POST /api/v1/student-quizzes/attempts/:attemptId/submit
// ============================================

const submitQuiz = async (req, res) => {
  try {
    const { attemptId } = req.params;
    const studentId = req.user.userId;
    const { answers } = req.body;

    if (!isValidId(attemptId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid attempt ID."
      });
    }

    if (!Array.isArray(answers)) {
      return res.status(400).json({
        success: false,
        message: "Answers must be an array."
      });
    }

    const attempt = await QuizAttempt.findOne({
      _id: attemptId,
      student: studentId
    });

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: "Quiz attempt not found."
      });
    }

    if (attempt.status !== "in_progress") {
      return res.status(400).json({
        success: false,
        message: "This attempt has already been submitted or expired."
      });
    }

    const now = new Date();
    const isExpired = now >= attempt.expiresAt;

    // START WITH ANSWERS ALREADY SAVED IN DATABASE
    const submittedAnswersMap = new Map();

    (attempt.answers || []).forEach((savedAnswer) => {
      submittedAnswersMap.set(
        savedAnswer.questionSnapshotId.toString(),
        savedAnswer.answer
      );
    });

    // TRACK DUPLICATES ONLY IN THE CURRENT REQUEST
    const receivedQuestionIds = new Set();

    // VALIDATE AND MERGE NEW ANSWERS
    for (const item of answers) {
      if (!item || !isValidId(item.questionId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid question ID in answers."
        });
      }

      const questionId = item.questionId.toString();

      if (receivedQuestionIds.has(questionId)) {
        return res.status(400).json({
          success: false,
          message: "Duplicate answers are not allowed."
        });
      }

      receivedQuestionIds.add(questionId);

      const question = attempt.questions.find(
        (question) => question._id.toString() === questionId
      );

      if (!question) {
        return res.status(400).json({
          success: false,
          message: "Answer contains a question not included in this attempt."
        });
      }

      const answerValue =
        item.answer === undefined || item.answer === null ||
        (typeof item.answer === "string" && item.answer.trim() === "")
          ? null
          : item.answer;

      const validationError = validateAnswerValue(
        question,
        answerValue
      );

      if (validationError) {
        return res.status(400).json({
          success: false,
          message: validationError
        });
      }

      // New answer overrides saved answer.
      // Null removes the previously saved answer.
      if (answerValue === null) {
        submittedAnswersMap.delete(questionId);
      } else {
        submittedAnswersMap.set(questionId, answerValue);
      }
    }

    // GRADE ANSWERS
    let earnedPoints = 0;
    let hasEssayQuestions = false;

    const savedAnswers = attempt.questions.map((question) => {
      const questionId = question._id.toString();

      const hasSubmittedAnswer =
        submittedAnswersMap.has(questionId);

      const answerValue = hasSubmittedAnswer
        ? submittedAnswersMap.get(questionId)
        : null;

      let isCorrect = null;
      let points = 0;

      if (question.type === "mcq") {
        if (answerValue !== null) {
          isCorrect =
            question.options[answerValue].isCorrect === true;

          points = isCorrect ? question.points : 0;
        }
      } else if (question.type === "true_false") {
        if (answerValue !== null) {
          isCorrect =
            answerValue.toLowerCase() ===
            String(question.correctAnswer).toLowerCase();

          points = isCorrect ? question.points : 0;
        }
      } else if (question.type === "short_answer") {
        if (answerValue !== null) {
          isCorrect =
            answerValue.trim().toLowerCase() ===
            String(question.correctAnswer).trim().toLowerCase();

          points = isCorrect ? question.points : 0;
        }
      } else if (question.type === "essay") {
        if (
          answerValue !== null &&
          answerValue.trim().length > 0
        ) {
          hasEssayQuestions = true;
        }
      }

      earnedPoints += points;

      return {
        questionSnapshotId: question._id,
        answer: answerValue,
        isCorrect,
        earnedPoints: points,
        answeredAt: hasSubmittedAnswer ? now : null
      };
    });

    const percentage =
      attempt.totalPoints > 0
        ? (earnedPoints / attempt.totalPoints) * 100
        : 0;

    const finalStatus = isExpired
      ? "expired"
      : "submitted";

    const finalGradingStatus = hasEssayQuestions
      ? "pending_review"
      : "completed";

    const finalPassed = hasEssayQuestions
      ? null
      : percentage >= attempt.passingScore;

    // ATOMIC UPDATE PREVENTS DUPLICATE SUBMISSIONS
    const updatedAttempt = await QuizAttempt.findOneAndUpdate(
      {
        _id: attemptId,
        student: studentId,
        status: "in_progress"
      },
      {
        $set: {
          answers: savedAnswers,
          earnedPoints,
          percentage: Number(percentage.toFixed(2)),
          passed: finalPassed,
          gradingStatus: finalGradingStatus,
          status: finalStatus,
          submittedAt: now,
          autoSubmitted: isExpired,
          lastActivityAt: now
        }
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!updatedAttempt) {
      return res.status(409).json({
        success: false,
        message: "This attempt has already been submitted."
      });
    }

    const response = {
      attemptId: updatedAttempt._id,
      status: updatedAttempt.status,
      gradingStatus: updatedAttempt.gradingStatus,
      submittedAt: updatedAttempt.submittedAt
    };

    if (isResultAvailable(updatedAttempt)) {
      response.result = getAttemptResult(updatedAttempt);
    } else if (
      updatedAttempt.gradingStatus !== "completed"
    ) {
      response.message =
        "Your answers were submitted and are waiting for teacher review.";
    } else {
      response.message =
        "Your answers have been submitted successfully.";
    }

    return res.status(200).json({
      success: true,

      message: isExpired
        ? "The time limit has passed. The submitted answers have been saved."
        : "Quiz submitted successfully.",

      data: response
    });
  } catch (error) {
    console.error("Submit Quiz Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit quiz."
    });
  }
};

// ============================================
// GET MY QUIZ ATTEMPTS
// GET /api/v1/student-quizzes/my-attempts
// ============================================

const getMyQuizAttempts = async (req, res) => {
  try {
    const studentId = req.user.userId;

    const requestedPage = Number(req.query.page);
    const requestedLimit = Number(req.query.limit);

    const page = Number.isFinite(requestedPage)
      ? Math.max(1, Math.floor(requestedPage))
      : 1;

    const limit = Number.isFinite(requestedLimit)
      ? Math.min(100, Math.max(1, Math.floor(requestedLimit)))
      : 20;

    const skip = (page - 1) * limit;

    const [attempts, total] = await Promise.all([
      QuizAttempt.find({
        student: studentId
      })
        .select(
          "quiz center status attemptNumber totalPoints earnedPoints percentage passed gradingStatus startedAt submittedAt expiresAt showResultImmediately resultsReleasedAt autoSubmitted"
        )
        .populate("quiz", "title subject")
        .populate("center", "name")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      QuizAttempt.countDocuments({
        student: studentId
      })
    ]);

    const safeAttempts = attempts.map((attempt) => {
      const result = { ...attempt };

      const resultAvailable =
        (attempt.showResultImmediately === true ||
          Boolean(attempt.resultsReleasedAt)) &&
        attempt.gradingStatus === "completed";

      if (!resultAvailable) {
        delete result.earnedPoints;
        delete result.percentage;
        delete result.passed;
      }

      delete result.showResultImmediately;

      return result;
    });

    return res.status(200).json({
      success: true,
      message: "Quiz attempts retrieved successfully.",
      data: {
        attempts: safeAttempts,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error("Get My Quiz Attempts Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to get quiz attempts."
    });
  }
};

// ============================================
// GET ATTEMPT RESULT
// GET /api/v1/student-quizzes/attempts/:attemptId/result
// ============================================

const getQuizAttemptResult = async (req, res) => {
  try {
    const { attemptId } = req.params;
    const studentId = req.user.userId;

    if (!isValidId(attemptId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid attempt ID."
      });
    }

    const attempt = await QuizAttempt.findOne({
      _id: attemptId,
      student: studentId
    });

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: "Quiz attempt not found."
      });
    }

    if (attempt.status === "in_progress") {
      return res.status(400).json({
        success: false,
        message: "You must submit the quiz before viewing its result."
      });
    }

    if (attempt.gradingStatus !== "completed") {
      return res.status(403).json({
        success: false,
        message: "Your quiz is waiting for teacher grading."
      });
    }

    if (!isResultAvailable(attempt)) {
      return res.status(403).json({
        success: false,
        message: "The result has not been released yet."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Quiz result retrieved successfully.",
      data: {
        result: getAttemptResult(attempt)
      }
    });
  } catch (error) {
    console.error("Get Quiz Result Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to get quiz result."
    });
  }
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  getAvailableQuizzes,
  startQuiz,
  saveQuizAnswer,
  submitQuiz,
  getMyQuizAttempts,
  getQuizAttemptResult
};
