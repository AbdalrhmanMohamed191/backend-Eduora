
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  uploadSingle,
  uploadMultiple
} = require("../middlewares/uploadMiddleware");

const {
  uploadSingleFile,
  uploadMultipleFiles
} = require("../controller/uploadController");

// ============================================
// AUTHENTICATION
// ============================================

router.use(protect);

// ============================================
// UPLOAD SINGLE FILE
// ============================================

router.post(
  "/single",
  authorizeRoles("admin", "centerOwner", "teacher", "student"),
  uploadSingle("file"),
  uploadSingleFile
);

// ============================================
// UPLOAD MULTIPLE FILES
// ============================================

router.post(
  "/multiple",
  authorizeRoles("admin", "centerOwner", "teacher", "student"),
  uploadMultiple("files", 5),
  uploadMultipleFiles
);

module.exports = router;
