
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
      minlength: 3,
      maxlength: 100
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true
    },

    phone: {
      type: String,
      trim: true,
      default: null
    },

    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: 8,
      select: false
    },

    role: {
      type: String,
      enum: ["admin", "centerOwner", "teacher", "student"],
      default: "student"
    },

    avatar: {
      publicId: {
        type: String,
        default: null
      },
      url: {
        type: String,
        default: null
      }
    },

    // EMAIL VERIFICATION
    isEmailVerified: {
      type: Boolean,
      default: false
    },

    emailVerificationOtpHash: {
      type: String,
      default: null,
      select: false
    },

    emailVerificationOtpExpiresAt: {
      type: Date,
      default: null,
      select: false
    },

    emailVerificationOtpLastSentAt: {
      type: Date,
      default: null,
      select: false
    },

    emailVerificationOtpAttempts: {
      type: Number,
      default: 0,
      select: false
    },

    isActive: {
      type: Boolean,
      default: true
    },

    lastLoginAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// HASH PASSWORD BEFORE SAVE
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  this.password = await bcrypt.hash(this.password, 12);
});

// COMPARE PASSWORD
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.model("User", userSchema);

module.exports = User;
