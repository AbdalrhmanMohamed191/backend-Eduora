
const mongoose = require("mongoose");

const teacherInvitationSchema = new mongoose.Schema(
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

    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    subjects: [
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

    status: {
      type: String,
      enum: [
        "pending",
        "accepted",
        "rejected",
        "cancelled",
        "expired"
      ],
      default: "pending",
      index: true
    },

    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    },

    respondedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Useful indexes
teacherInvitationSchema.index({
  teacher: 1,
  status: 1,
  createdAt: -1
});

teacherInvitationSchema.index({
  center: 1,
  teacher: 1,
  status: 1
});

const TeacherInvitation = mongoose.model(
  "TeacherInvitation",
  teacherInvitationSchema
);

module.exports = TeacherInvitation;
