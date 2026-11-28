
const mongoose = require("mongoose");

const teacherStudentSchema = new mongoose.Schema(
  {
    center: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Center",
      required: true,
      index: true
    },

    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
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
      required: true
    },

    status: {
      type: String,
      enum: ["pending", "active", "rejected", "removed"],
      default: "pending",
      index: true
    },

    requestedAt: {
      type: Date,
      default: Date.now
    },

    respondedAt: {
      type: Date,
      default: null
    },

    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Prevent duplicate student-teacher relationships
// for the same subject and center.
teacherStudentSchema.index(
  {
    center: 1,
    teacher: 1,
    student: 1,
    subject: 1
  },
  {
    unique: true
  }
);

// Get teacher's students.
teacherStudentSchema.index({
  teacher: 1,
  status: 1,
  createdAt: -1
});

// Get student's teachers.
teacherStudentSchema.index({
  student: 1,
  status: 1,
  createdAt: -1
});

// Get students inside a center.
teacherStudentSchema.index({
  center: 1,
  status: 1,
  createdAt: -1
});

module.exports = mongoose.model(
  "TeacherStudent",
  teacherStudentSchema
);
