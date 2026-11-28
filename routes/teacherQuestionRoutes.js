
const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  createTeacherQuestion,
  getMyTeacherQuestions,
  getTeacherQuestionById,
  updateTeacherQuestion,
  deleteTeacherQuestion
} = require("../controller/teacherQuestionController");

const {
  previewTeacherQuestionsImport,
  importTeacherQuestions
} = require("../controller/teacherQuestionImportController");

// ============================================
// MULTER CONFIGURATION
// ============================================

const storage = multer.memoryStorage();

const allowedExtensions = [
  ".xlsx",
  ".xls",
  ".csv",
  ".docx",
  ".pdf"
];

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    if (!allowedExtensions.includes(extension)) {
      return cb(
        new Error("Only Excel, CSV, Word and PDF files are allowed.")
      );
    }

    cb(null, true);
  }
});

// ============================================
// AUTHENTICATION & AUTHORIZATION
// ============================================

router.use(protect);
router.use(authorizeRoles("teacher"));

// ============================================
// IMPORT QUESTIONS
// ============================================

// Preview uploaded file without saving questions
router.post(
  "/import/preview",
  upload.single("file"),
  previewTeacherQuestionsImport
);

// Save reviewed questions
router.post(
  "/import/confirm",
  importTeacherQuestions
);

// ============================================
// GET MY QUESTIONS
// ============================================

router.get("/my-questions", getMyTeacherQuestions);

// ============================================
// CREATE PERSONAL QUESTION
// ============================================

router.post("/personal", createTeacherQuestion);

// ============================================
// CREATE CENTER QUESTION
// ============================================

router.post("/:centerId", createTeacherQuestion);

// ============================================
// GET SINGLE QUESTION
// ============================================

router.get("/:questionId", getTeacherQuestionById);

// ============================================
// UPDATE QUESTION
// ============================================

router.patch("/:questionId", updateTeacherQuestion);

// ============================================
// DELETE QUESTION
// ============================================

router.delete("/:questionId", deleteTeacherQuestion);

// ============================================
// MULTER ERROR HANDLER
// ============================================

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      message:
        error.code === "LIMIT_FILE_SIZE"
          ? "File size must not exceed 10 MB."
          : error.message
    });
  }

  if (error.message?.includes("Only Excel")) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  next(error);
});

module.exports = router;
