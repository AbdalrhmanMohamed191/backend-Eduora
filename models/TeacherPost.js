
const mongoose = require("mongoose");

const teacherPostSchema = new mongoose.Schema(
  {
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    // null means Personal Workspace
    center: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Center",
      default: null,
      index: true
    },

    subject: {
      type: String,
      enum: [
        "chemistry",
        "mathematics",
        "arabic",
        "biology",
        "physics",
        "english",
        "other"
      ],
      default: null
    },

    title: {
      type: String,
      required: [true, "Post title is required."],
      trim: true,
      minlength: 3,
      maxlength: 200
    },

    content: {
      type: String,
      required: [true, "Post content is required."],
      trim: true,
      minlength: 1,
      maxlength: 10000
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

// Center posts
teacherPostSchema.index({
  center: 1,
  status: 1,
  publishedAt: -1
});

// Personal posts
teacherPostSchema.index({
  teacher: 1,
  center: 1,
  status: 1,
  createdAt: -1
});

// Teacher's posts
teacherPostSchema.index({
  teacher: 1,
  createdAt: -1
});

// Filter posts by subject
teacherPostSchema.index({
  center: 1,
  subject: 1,
  status: 1
});

module.exports = mongoose.model("TeacherPost", teacherPostSchema);
