
const mongoose = require("mongoose");

const centerTeacherSchema = new mongoose.Schema(
  {
    center: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Center",
      required: true
    },

    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    subjects: {
      type: [
        {
          type: String,
          enum: [
            "chemistry",
            "mathematics",
            "arabic",
            "biology",
            "physics",
            "english",
            "other"
          ]
        }
      ],
      required: true,
      validate: {
        validator: (subjects) =>
          Array.isArray(subjects) && subjects.length > 0,
        message: "At least one subject is required."
      }
    },

    status: {
      type: String,
      enum: ["active", "removed"],
      default: "active",
      index: true
    },

    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    joinedAt: {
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
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// A teacher can have only one relationship record per center.
centerTeacherSchema.index(
  { center: 1, teacher: 1 },
  { unique: true }
);

// Useful for teacher dashboard.
centerTeacherSchema.index({
  teacher: 1,
  status: 1,
  createdAt: -1
});

// Useful for center owner dashboard.
centerTeacherSchema.index({
  center: 1,
  status: 1,
  createdAt: -1
});

module.exports = mongoose.model("CenterTeacher", centerTeacherSchema);
