
const mongoose = require("mongoose");

const centerJoinRequestSchema = new mongoose.Schema(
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

    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "cancelled"],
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

// One request per student per center.
centerJoinRequestSchema.index(
  { center: 1, student: 1 },
  { unique: true }
);

centerJoinRequestSchema.index({
  center: 1,
  status: 1,
  requestedAt: -1
});

centerJoinRequestSchema.index({
  student: 1,
  status: 1,
  requestedAt: -1
});

module.exports = mongoose.model(
  "CenterJoinRequest",
  centerJoinRequestSchema
);
