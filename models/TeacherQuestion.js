
const mongoose = require("mongoose");

// ============================================
// QUESTION OPTION SCHEMA
// ============================================

const questionOptionSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },

    isCorrect: {
      type: Boolean,
      default: false
    }
  },
  { _id: true }
);

// ============================================
// TEACHER QUESTION SCHEMA
// ============================================

const teacherQuestionSchema = new mongoose.Schema(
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

    questionText: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 5000
    },

    questionImage: {
      url: {
        type: String,
        default: null
      },
      publicId: {
        type: String,
        default: null
      }
    },

    type: {
      type: String,
      required: true,
      enum: [
        "mcq",
        "true_false",
        "short_answer",
        "essay"
      ]
    },

    options: {
      type: [questionOptionSchema],
      default: []
    },

    correctAnswer: {
      type: String,
      trim: true,
      default: null,
      maxlength: 2000
    },

    explanation: {
      type: String,
      trim: true,
      default: "",
      maxlength: 5000
    },

    difficulty: {
      type: String,
      enum: ["easy", "medium", "hard"],
      default: "medium"
    },

    points: {
      type: Number,
      min: 0.5,
      default: 1
    },

    status: {
      type: String,
      enum: ["draft", "active", "archived"],
      default: "active",
      index: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// ============================================
// INDEXES
// ============================================

// Teacher questions filtering
teacherQuestionSchema.index({
  teacher: 1,
  center: 1,
  subject: 1,
  status: 1
});

// Center questions filtering
teacherQuestionSchema.index({
  center: 1,
  subject: 1,
  difficulty: 1
});

// Personal workspace questions
teacherQuestionSchema.index({
  teacher: 1,
  subject: 1,
  status: 1,
  createdAt: -1
});

module.exports = mongoose.model(
  "TeacherQuestion",
  teacherQuestionSchema
);
