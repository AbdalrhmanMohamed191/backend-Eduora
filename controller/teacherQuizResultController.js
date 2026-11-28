
const mongoose = require("mongoose");

const TeacherQuiz = require("../models/TeacherQuiz");
const QuizAttempt = require("../models/QuizAttempt");

// ============================================
// HELPER: CHECK QUIZ OWNERSHIP
// ============================================

const getTeacherQuiz = async (quizId, teacherId) => {
  if (!mongoose.Types.ObjectId.isValid(quizId)) {
    return {
      error: "Invalid quiz ID",
      status: 400
    };
  }

  const quiz = await TeacherQuiz.findOne({
    _id: quizId,
    teacher: teacherId
  });

  if (!quiz) {
    return {
      error: "Quiz not found or you do not have access",
      status: 404
    };
  }

  return { quiz };
};

// ============================================
// HELPER: CHECK IF ESSAY ANSWER IS EMPTY
// ============================================

const isEmptyAnswer = (answer) => {
  return (
    answer === null ||
    answer === undefined ||
    (typeof answer === "string" && answer.trim() === "")
  );
};

// ============================================
// HELPER: RECALCULATE ATTEMPT RESULT
// ============================================

const recalculateAttemptResult = (attempt) => {
  const essayQuestions = attempt.questions.filter(
    (question) => question.type === "essay"
  );

  // Automatically grade unanswered essay questions as zero.
  for (const question of essayQuestions) {
    let answer = attempt.answers.find(
      (item) =>
        item.questionSnapshotId.toString() ===
        question._id.toString()
    );

    if (!answer) {
      attempt.answers.push({
        questionSnapshotId: question._id,
        answer: null,
        isCorrect: false,
        earnedPoints: 0,
        manualFeedback: ""
      });

      continue;
    }

    // Do not overwrite an answer that the teacher already graded.
    if (
      answer.isCorrect === null &&
      isEmptyAnswer(answer.answer)
    ) {
      answer.isCorrect = false;
      answer.earnedPoints = 0;
    }
  }

  const earnedPoints = attempt.answers.reduce(
    (total, answer) => total + (answer.earnedPoints || 0),
    0
  );

  const percentage =
    attempt.totalPoints > 0
      ? (earnedPoints / attempt.totalPoints) * 100
      : 0;

  const allEssaysGraded = essayQuestions.every((question) => {
    const answer = attempt.answers.find(
      (item) =>
        item.questionSnapshotId.toString() ===
        question._id.toString()
    );

    return answer && answer.isCorrect !== null;
  });

  attempt.earnedPoints = Number(earnedPoints.toFixed(2));
  attempt.percentage = Number(percentage.toFixed(2));

  attempt.gradingStatus = allEssaysGraded
    ? "completed"
    : "pending_review";

  attempt.passed = allEssaysGraded
    ? percentage >= attempt.passingScore
    : null;

  return allEssaysGraded;
};

// ============================================
// GET QUIZ ATTEMPTS
// GET /api/v1/teacher-quiz-results/:quizId
// ============================================

const getQuizAttempts = async (req, res) => {
  try {
    const { quizId } = req.params;

    const result = await getTeacherQuiz(
      quizId,
      req.user.userId
    );

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.error
      });
    }

    const page = Math.max(
      1,
      Math.floor(Number(req.query.page) || 1)
    );

    const limit = Math.min(
      100,
      Math.max(1, Math.floor(Number(req.query.limit) || 20))
    );

    const skip = (page - 1) * limit;

    const filter = {
      quiz: quizId
    };

    if (req.query.status) {
      if (
        !["in_progress", "submitted", "expired"].includes(
          req.query.status
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid attempt status filter"
        });
      }

      filter.status = req.query.status;
    }

    if (req.query.gradingStatus) {
      if (
        !["pending", "pending_review", "completed"].includes(
          req.query.gradingStatus
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid grading status filter"
        });
      }

      filter.gradingStatus = req.query.gradingStatus;
    }

    const [attempts, total] = await Promise.all([
      QuizAttempt.find(filter)
        .populate("student", "fullName email avatar")
        .select(
          "student attemptNumber status autoSubmitted totalPoints earnedPoints percentage passed gradingStatus startedAt submittedAt expiresAt resultsReleasedAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      QuizAttempt.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      data: {
        quiz: {
          id: result.quiz._id,
          title: result.quiz.title,
          totalPoints: result.quiz.totalPoints
        },
        attempts,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error("Get Quiz Attempts Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to get quiz attempts"
    });
  }
};

// ============================================
// GET ATTEMPT DETAILS
// GET /api/v1/teacher-quiz-results/:quizId/:attemptId
// ============================================

const getQuizAttemptDetails = async (req, res) => {
  try {
    const { quizId, attemptId } = req.params;

    const result = await getTeacherQuiz(
      quizId,
      req.user.userId
    );

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.error
      });
    }

    if (!mongoose.Types.ObjectId.isValid(attemptId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid attempt ID"
      });
    }

    const attempt = await QuizAttempt.findOne({
      _id: attemptId,
      quiz: quizId
    }).populate("student", "fullName email avatar");

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: "Quiz attempt not found"
      });
    }

    const questions = attempt.questions.map((question) => {
      const answer = attempt.answers.find(
        (item) =>
          item.questionSnapshotId.toString() ===
          question._id.toString()
      );

      return {
        questionId: question._id,
        originalQuestion: question.originalQuestion,
        questionText: question.questionText,
        questionImage: question.questionImage,
        type: question.type,
        options: question.options,
        correctAnswer: question.correctAnswer,
        explanation: question.explanation,
        points: question.points,
        studentAnswer: answer ? answer.answer : null,
        isCorrect: answer ? answer.isCorrect : null,
        earnedPoints: answer ? answer.earnedPoints : 0,
        manualFeedback: answer ? answer.manualFeedback : ""
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        attempt: {
          id: attempt._id,
          student: attempt.student,
          attemptNumber: attempt.attemptNumber,
          status: attempt.status,
          autoSubmitted: attempt.autoSubmitted,
          gradingStatus: attempt.gradingStatus,
          questions,
          totalPoints: attempt.totalPoints,
          earnedPoints: attempt.earnedPoints,
          percentage: attempt.percentage,
          passingScore: attempt.passingScore,
          passed: attempt.passed,
          startedAt: attempt.startedAt,
          submittedAt: attempt.submittedAt,
          expiresAt: attempt.expiresAt,
          resultsReleasedAt: attempt.resultsReleasedAt
        }
      }
    });
  } catch (error) {
    console.error("Get Attempt Details Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to get attempt details"
    });
  }
};

// ============================================
// GRADE ESSAY QUESTIONS
// PATCH /api/v1/teacher-quiz-results/:quizId/:attemptId/grade
// ============================================

const gradeQuizAttempt = async (req, res) => {
  try {
    const { quizId, attemptId } = req.params;
    const { grades } = req.body;

    const result = await getTeacherQuiz(
      quizId,
      req.user.userId
    );

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.error
      });
    }

    if (!mongoose.Types.ObjectId.isValid(attemptId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid attempt ID"
      });
    }

    // An empty array is allowed to finalize unanswered essays as zero.
    if (!Array.isArray(grades)) {
      return res.status(400).json({
        success: false,
        message: "Grades must be an array"
      });
    }

    const attempt = await QuizAttempt.findOne({
      _id: attemptId,
      quiz: quizId
    });

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: "Quiz attempt not found"
      });
    }

    if (
      attempt.status !== "submitted" &&
      attempt.status !== "expired"
    ) {
      return res.status(400).json({
        success: false,
        message: "Only submitted or expired attempts can be graded"
      });
    }

    if (attempt.resultsReleasedAt) {
      return res.status(400).json({
        success: false,
        message: "Cannot modify grades after results have been released"
      });
    }

    if (attempt.gradingStatus === "completed") {
      return res.status(400).json({
        success: false,
        message: "This attempt has already been fully graded"
      });
    }

    const gradedQuestionIds = new Set();

    // Validate all grades before modifying the attempt.
    for (const grade of grades) {
      if (
        !grade ||
        !mongoose.Types.ObjectId.isValid(grade.questionId)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid question ID in grades"
        });
      }

      const questionId = grade.questionId.toString();

      if (gradedQuestionIds.has(questionId)) {
        return res.status(400).json({
          success: false,
          message: "Duplicate question grading is not allowed"
        });
      }

      gradedQuestionIds.add(questionId);

      const question = attempt.questions.find(
        (item) => item._id.toString() === questionId
      );

      if (!question) {
        return res.status(400).json({
          success: false,
          message: "Question does not belong to this attempt"
        });
      }

      if (question.type !== "essay") {
        return res.status(400).json({
          success: false,
          message: "Only essay questions can be manually graded"
        });
      }

      if (
        typeof grade.earnedPoints !== "number" ||
        !Number.isFinite(grade.earnedPoints) ||
        grade.earnedPoints < 0 ||
        grade.earnedPoints > question.points
      ) {
        return res.status(400).json({
          success: false,
          message: `Grade must be between 0 and ${question.points}`
        });
      }

      if (
        grade.feedback !== undefined &&
        (
          typeof grade.feedback !== "string" ||
          grade.feedback.length > 2000
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Feedback must be a string with a maximum of 2000 characters"
        });
      }
    }

    // Apply validated grades.
    for (const grade of grades) {
      const question = attempt.questions.find(
        (item) =>
          item._id.toString() === grade.questionId.toString()
      );

      let answer = attempt.answers.find(
        (item) =>
          item.questionSnapshotId.toString() ===
          question._id.toString()
      );

      if (!answer) {
        attempt.answers.push({
          questionSnapshotId: question._id,
          answer: null,
          isCorrect: null,
          earnedPoints: 0,
          manualFeedback: ""
        });

        answer = attempt.answers[attempt.answers.length - 1];
      }

      answer.earnedPoints = grade.earnedPoints;

      answer.isCorrect =
        grade.earnedPoints === question.points;

      answer.manualFeedback = grade.feedback || "";
    }

    const allEssaysGraded = recalculateAttemptResult(attempt);

    await attempt.save();

    return res.status(200).json({
      success: true,
      message: allEssaysGraded
        ? "Quiz attempt fully graded"
        : "Essay grades saved. Some questions still need grading",
      data: {
        attemptId: attempt._id,
        gradingStatus: attempt.gradingStatus,
        earnedPoints: attempt.earnedPoints,
        totalPoints: attempt.totalPoints,
        percentage: attempt.percentage,
        passed: attempt.passed,
        resultsReleasedAt: attempt.resultsReleasedAt
      }
    });
  } catch (error) {
    console.error("Grade Quiz Attempt Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to grade quiz attempt"
    });
  }
};

// ============================================
// RELEASE QUIZ RESULTS
// PATCH /api/v1/teacher-quiz-results/:quizId/release
// ============================================

const releaseQuizResults = async (req, res) => {
  try {
    const { quizId } = req.params;

    const result = await getTeacherQuiz(
      quizId,
      req.user.userId
    );

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.error
      });
    }

    const attempts = await QuizAttempt.find({
      quiz: quizId,
      status: { $in: ["submitted", "expired"] }
    }).select("gradingStatus resultsReleasedAt");

    if (attempts.length === 0) {
      return res.status(400).json({
        success: false,
        message: "There are no submitted attempts to release"
      });
    }

    const ungradedAttempts = attempts.filter(
      (attempt) => attempt.gradingStatus !== "completed"
    );

    if (ungradedAttempts.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Some attempts still need grading",
        data: {
          ungradedAttempts: ungradedAttempts.length
        }
      });
    }

    const unreleasedAttempts = attempts.filter(
      (attempt) => !attempt.resultsReleasedAt
    );

    if (unreleasedAttempts.length === 0) {
      return res.status(409).json({
        success: false,
        message: "Quiz results have already been released"
      });
    }

    const releasedAt = new Date();

    const updateResult = await QuizAttempt.updateMany(
      {
        quiz: quizId,
        status: { $in: ["submitted", "expired"] },
        gradingStatus: "completed",
        resultsReleasedAt: null
      },
      {
        $set: {
          resultsReleasedAt: releasedAt
        }
      }
    );

    return res.status(200).json({
      success: true,
      message: "Quiz results released successfully",
      data: {
        quizId,
        resultsReleasedAt: releasedAt,
        releasedAttempts: updateResult.modifiedCount
      }
    });
  } catch (error) {
    console.error("Release Quiz Results Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to release quiz results"
    });
  }
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  getQuizAttempts,
  getQuizAttemptDetails,
  gradeQuizAttempt,
  releaseQuizResults
};
