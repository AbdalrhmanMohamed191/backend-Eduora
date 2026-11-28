
const mongoose = require("mongoose");

// ============================================
// NOTIFICATION SCHEMA
// ============================================

const notificationSchema = new mongoose.Schema(
  {
    // User who receives the notification
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Notification recipient is required"]
    },

    // User who triggered the notification
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    // Related center
    center: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Center",
      default: null
    },

    // Notification type
    type: {
      type: String,
      required: [true, "Notification type is required"],
      enum: [
        // Teacher invitations
        "teacher_invitation",
        "invitation_accepted",
        "invitation_rejected",
        "invitation_cancelled",

        // Educational content
        "new_lesson",
        "new_post",
        "new_quiz",
        "quiz_updated",
        "quiz_reminder",
        "quiz_result",
        "quiz_graded",

        // Student activities
        "student_enrolled",
        "student_removed",
        "student_suspended",

        // Center activities
        "center_approved",
        "center_rejected",
        "center_suspended",
        "center_announcement",

        // Account activities
        "account_activated",
        "account_deactivated",
        "role_updated",

        // General
        "system",
        "general"
      ]
    },

    // Notification title
    title: {
      type: String,
      required: [true, "Notification title is required"],
      trim: true,
      minlength: 2,
      maxlength: 200
    },

    // Notification message
    message: {
      type: String,
      required: [true, "Notification message is required"],
      trim: true,
      minlength: 2,
      maxlength: 1000
    },

    // Related database document
    relatedModel: {
      type: String,
      enum: [
        "TeacherInvitation",
        "TeacherLesson",
        "TeacherPost",
        "TeacherQuiz",
        "QuizAttempt",
        "Center",
        "CenterStudent",
        "CenterTeacher",
        "User"
      ],
      default: null
    },

    relatedId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },

    // Frontend navigation path
    actionUrl: {
      type: String,
      trim: true,
      default: "",
      maxlength: 500,
      validate: {
        validator: function (value) {
          if (!value) return true;

          // Only allow internal application paths
          return value.startsWith("/") && !value.startsWith("//");
        },
        message: "Action URL must be an internal application path."
      }
    },

    // Notification priority
    priority: {
      type: String,
      enum: ["low", "normal", "high", "urgent"],
      default: "normal"
    },

    // Additional flexible information
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({})
    },

    // Read status
    isRead: {
      type: Boolean,
      default: false
    },

    readAt: {
      type: Date,
      default: null
    },

    // Archive status
    isArchived: {
      type: Boolean,
      default: false
    },

    archivedAt: {
      type: Date,
      default: null
    },

    // Optional deduplication key
    deduplicationKey: {
      type: String,
      trim: true,
      default: null,
      maxlength: 200
    },

    // Optional expiration date
    expiresAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false,
    strict: true
  }
);

// ============================================
// INDEXES
// ============================================

// Get user's notifications, newest first
notificationSchema.index({
  recipient: 1,
  createdAt: -1
});

// Get unread notifications
notificationSchema.index({
  recipient: 1,
  isRead: 1,
  createdAt: -1
});

// Get user's non-archived notifications
notificationSchema.index({
  recipient: 1,
  isArchived: 1,
  createdAt: -1
});

// Optional deduplication per recipient
notificationSchema.index(
  {
    recipient: 1,
    deduplicationKey: 1
  },
  {
    unique: true,
    partialFilterExpression: {
      deduplicationKey: { $type: "string" }
    }
  }
);

// Automatically remove expired notifications
notificationSchema.index(
  { expiresAt: 1 },
  {
    expireAfterSeconds: 0,
    partialFilterExpression: {
      expiresAt: { $type: "date" }
    }
  }
);

// ============================================
// INSTANCE METHODS
// ============================================

notificationSchema.methods.markAsRead = function () {
  if (!this.isRead) {
    this.isRead = true;
    this.readAt = new Date();
  }

  return this.save();
};

notificationSchema.methods.archive = function () {
  if (!this.isArchived) {
    this.isArchived = true;
    this.archivedAt = new Date();
  }

  return this.save();
};

// ============================================
// EXPORT MODEL
// ============================================

module.exports = mongoose.model(
  "Notification",
  notificationSchema
);
