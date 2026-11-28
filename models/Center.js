
const mongoose = require("mongoose");

const centerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Center name is required"],
      trim: true,
      minlength: 3,
      maxlength: 150
    },

    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ""
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    logo: {
      publicId: {
        type: String,
        default: null
      },
      url: {
        type: String,
        default: null
      }
    },

    coverImage: {
      publicId: {
        type: String,
        default: null
      },
      url: {
        type: String,
        default: null
      }
    },

    contactPhone: {
      type: String,
      trim: true,
      required: [true, "Contact phone is required"]
    },

    contactEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: null
    },

    address: {
      city: {
        type: String,
        trim: true,
        required: true
      },
      area: {
        type: String,
        trim: true,
        default: ""
      },
      street: {
        type: String,
        trim: true,
        default: ""
      },
      details: {
        type: String,
        trim: true,
        default: ""
      }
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
      default: []
    },

    teachers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    ],

    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "suspended"],
      default: "pending",
      index: true
    },

    rejectionReason: {
      type: String,
      trim: true,
      default: null
    },

    isActive: {
      type: Boolean,
      default: true
    },

    approvedAt: {
      type: Date,
      default: null
    },

    approvedBy: {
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

// Indexes
centerSchema.index({ name: "text", description: "text" });
centerSchema.index({ owner: 1, createdAt: -1 });
centerSchema.index({ status: 1, isActive: 1 });

const Center = mongoose.model("Center", centerSchema);

module.exports = Center;
