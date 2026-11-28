
const mongoose = require("mongoose");

// ============================================
// TEACHER QUIZ SCHEMA
// ============================================

const teacherQuizSchema = new mongoose.Schema(
  {
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    // null = Personal Workspace
    // ObjectId = Center Workspace
    center: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Center",
      default: null,
      index: true
    },

    subject: {
      type: String,
      required: true,
      enum: [
        "chemistry",
        "mathematics",
        "arabic",
        "biology",
        "physics",
        "english",
        "other"
      ]
    },

    lesson: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeacherLesson",
      default: null
    },

    title: {
      type: String,
      required: [true, "Quiz title is required."],
      trim: true,
      minlength: 3,
      maxlength: 200
    },

    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 3000
    },

    questions: [
      {
        question: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "TeacherQuestion",
          required: true
        },

        points: {
          type: Number,
          required: true,
          min: 0.5
        },

        order: {
          type: Number,
          min: 0,
          default: 0
        }
      }
    ],

    totalPoints: {
      type: Number,
      min: 0,
      default: 0
    },

    duration: {
      type: Number,
      required: true,
      min: 1
    },

    passingScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 50
    },

    maxAttempts: {
      type: Number,
      min: 1,
      default: 1
    },

    startAt: {
      type: Date,
      default: null
    },

    endAt: {
      type: Date,
      default: null
    },

    shuffleQuestions: {
      type: Boolean,
      default: false
    },

    shuffleOptions: {
      type: Boolean,
      default: false
    },

    showResultImmediately: {
      type: Boolean,
      default: true
    },

    showCorrectAnswers: {
      type: Boolean,
      default: false
    },

    // Center:
    // all_center_students | selected_students
    //
    // Personal:
    // all_students | selected_students
    targetAudience: {
      type: String,
      enum: [
        "all_center_students",
        "all_students",
        "selected_students"
      ],
      default: "all_center_students"
    },

    students: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    ],

    status: {
      type: String,
      enum: ["draft", "published", "closed", "archived"],
      default: "draft",
      index: true
    },

    publishedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// ============================================
// VALIDATION
// ============================================

teacherQuizSchema.pre("validate", function () {
  // Personal workspace cannot target center students
  if (!this.center && this.targetAudience === "all_center_students") {
    this.invalidate(
      "targetAudience",
      "Personal quizzes cannot target center students."
    );
  }

  // Center workspace cannot target all platform students
  if (this.center && this.targetAudience === "all_students") {
    this.invalidate(
      "targetAudience",
      "Center quizzes cannot target all platform students."
    );
  }

  // Selected students must be provided
  if (
    this.targetAudience === "selected_students" &&
    (!this.students || this.students.length === 0)
  ) {
    this.invalidate(
      "students",
      "Select at least one student for this quiz."
    );
  }

  // Validate quiz schedule
  if (this.startAt && this.endAt && this.endAt <= this.startAt) {
    this.invalidate(
      "endAt",
      "Quiz end date must be after its start date."
    );
  }
});

// ============================================
// INDEXES
// ============================================

teacherQuizSchema.index({
  teacher: 1,
  center: 1,
  createdAt: -1
});

teacherQuizSchema.index({
  center: 1,
  subject: 1,
  status: 1
});

teacherQuizSchema.index({
  startAt: 1,
  endAt: 1,
  status: 1
});

teacherQuizSchema.index({
  teacher: 1,
  subject: 1,
  status: 1,
  createdAt: -1
});

// ============================================
// EXPORT MODEL
// ============================================

module.exports = mongoose.model(
  "TeacherQuiz",
  teacherQuizSchema
);
