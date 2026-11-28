
const mongoose = require("mongoose");

// ============================================
// TEACHER LESSON SCHEMA
// ============================================

const teacherLessonSchema = new mongoose.Schema(
  {
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    // Optional: null means Personal Lesson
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

    title: {
      type: String,
      required: [true, "Lesson title is required."],
      trim: true,
      minlength: 3,
      maxlength: 200
    },

    description: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: ""
    },

    content: {
      type: String,
      trim: true,
      default: ""
    },

    videoUrl: {
      type: String,
      trim: true,
      default: null
    },

    video: {
    publicId: {
    type: String,
    default: null
    },
    url: {
      type: String,
      default: null
    },
    format: {
      type: String,
      default: null
    },
    size: {
      type: Number,
      min: 0,
      default: 0
    }
  },

    attachments: [
      {
        name: {
          type: String,
          required: true,
          trim: true,
          maxlength: 200
        },

        url: {
          type: String,
          required: true,
          trim: true
        },

        fileType: {
          type: String,
          enum: ["pdf", "image", "document", "other"],
          default: "other"
        },

        size: {
          type: Number,
          min: 0,
          default: 0
        }
      }
    ],

    order: {
      type: Number,
      min: 0,
      default: 0
    },

    duration: {
      type: Number,
      min: 0,
      default: 0
    },

    status: {
      type: String,
      enum: ["draft", "published", "archived"],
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
// INDEXES
// ============================================

teacherLessonSchema.index({
  center: 1,
  subject: 1,
  status: 1,
  order: 1
});

teacherLessonSchema.index({
  teacher: 1,
  center: 1,
  createdAt: -1
});

// Personal lessons filtering
teacherLessonSchema.index({
  teacher: 1,
  subject: 1,
  status: 1,
  createdAt: -1
});

module.exports = mongoose.model(
  "TeacherLesson",
  teacherLessonSchema
);
