
const mongoose = require("mongoose");

// ============================================
// QUESTION SNAPSHOT SCHEMA
// ============================================

const attemptQuestionSchema = new mongoose.Schema(
  {
    originalQuestion: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeacherQuestion",
      required: true
    },

    questionText: {
      type: String,
      required: true,
      trim: true
    },

    questionImage: {
      url: {
        type: String,
        default: ""
      },
      publicId: {
        type: String,
        default: ""
      }
    },

    type: {
      type: String,
      enum: ["mcq", "true_false", "short_answer", "essay"],
      required: true
    },

    options: [
      {
        text: {
          type: String,
          required: true
        },
        isCorrect: {
          type: Boolean,
          default: false
        }
      }
    ],

    correctAnswer: {
      type: String,
      default: ""
    },

    explanation: {
      type: String,
      default: ""
    },

    points: {
      type: Number,
      required: true,
      min: 0.5
    },

    order: {
      type: Number,
      required: true,
      min: 0
    }
  },
  {
    timestamps: false
  }
);

// ============================================
// STUDENT ANSWER SCHEMA
// ============================================

const studentAnswerSchema = new mongoose.Schema(
  {
    questionSnapshotId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },

    answer: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },

    isCorrect: {
      type: Boolean,
      default: null
    },

    earnedPoints: {
      type: Number,
      default: 0,
      min: 0
    },

    manualFeedback: {
      type: String,
      default: "",
      trim: true,
      maxlength: 2000
    },

    answeredAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: false
  }
);

// ============================================
// QUIZ ATTEMPT SCHEMA
// ============================================

const quizAttemptSchema = new mongoose.Schema(
  {
    quiz: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeacherQuiz",
      required: true,
      index: true
    },

    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    // null means this attempt belongs to a personal quiz
    center: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Center",
      default: null,
      index: true
    },

    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    // ========================================
    // ATTEMPT INFORMATION
    // ========================================

    attemptNumber: {
      type: Number,
      required: true,
      min: 1
    },

    status: {
      type: String,
      enum: ["in_progress", "submitted", "expired"],
      default: "in_progress",
      index: true
    },

    autoSubmitted: {
      type: Boolean,
      default: false
    },

    lastActivityAt: {
      type: Date,
      default: Date.now
    },

    // ========================================
    // QUESTIONS SNAPSHOT
    // ========================================

    questions: {
      type: [attemptQuestionSchema],
      required: true,
      validate: {
        validator: function (questions) {
          return Array.isArray(questions) && questions.length > 0;
        },
        message: "An attempt must contain at least one question"
      }
    },

    // ========================================
    // STUDENT ANSWERS
    // ========================================

    answers: {
      type: [studentAnswerSchema],
      default: []
    },

    // ========================================
    // RESULT
    // ========================================

    totalPoints: {
      type: Number,
      required: true,
      min: 0
    },

    earnedPoints: {
      type: Number,
      default: 0,
      min: 0
    },

    percentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },

    passingScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100
    },

    passed: {
      type: Boolean,
      default: null
    },

    gradingStatus: {
      type: String,
      enum: ["pending", "pending_review", "completed"],
      default: "pending"
    },

    gradedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
   },

    gradedAt: {
      type: Date,
      default: null
    },

    // ========================================
    // TIME MANAGEMENT
    // ========================================

    startedAt: {
      type: Date,
      default: Date.now,
      required: true
    },

    expiresAt: {
      type: Date,
      required: true
    },

    submittedAt: {
      type: Date,
      default: null
    },

    // ========================================
    // RESULT VISIBILITY
    // ========================================

    showResultImmediately: {
      type: Boolean,
      default: true
    },

    showCorrectAnswers: {
      type: Boolean,
      default: false
    },

    resultsReleasedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// ============================================
// INDEXES
// ============================================

quizAttemptSchema.index(
  {
    quiz: 1,
    student: 1,
    attemptNumber: 1
  },
  {
    unique: true
  }
);

quizAttemptSchema.index({
  student: 1,
  createdAt: -1
});

quizAttemptSchema.index({
  teacher: 1,
  quiz: 1,
  status: 1
});

quizAttemptSchema.index({
  center: 1,
  quiz: 1,
  createdAt: -1
});

quizAttemptSchema.index({
  quiz: 1,
  student: 1,
  status: 1
});

// Only one active attempt per student for each quiz
quizAttemptSchema.index(
  {
    quiz: 1,
    student: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      status: "in_progress"
    }
  }
);

// ============================================
// MODEL
// ============================================

module.exports = mongoose.model("QuizAttempt", quizAttemptSchema);
