
const mongoose = require("mongoose");

const centerStudentSchema = new mongoose.Schema(
  {
    center: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Center",
      required: true
    },

    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    enrolledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    status: {
      type: String,
      enum: ["active", "suspended", "removed"],
      default: "active"
    },

    enrolledAt: {
      type: Date,
      default: Date.now
    },

    removedAt: {
      type: Date,
      default: null
    },

    removedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    }
  },
  {
    timestamps: true
  }
);

// ============================================
// INDEXES
// ============================================

// A student can only have one enrollment record per center
centerStudentSchema.index(
  {
    center: 1,
    student: 1
  },
  {
    unique: true
  }
);

// Get active students in a center
centerStudentSchema.index({
  center: 1,
  status: 1,
  enrolledAt: -1
});

// Get all centers of a student
centerStudentSchema.index({
  student: 1,
  status: 1
});

// ============================================
// MODEL
// ============================================

module.exports = mongoose.model(
  "CenterStudent",
  centerStudentSchema
);
