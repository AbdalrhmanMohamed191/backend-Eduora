
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  createTeacherQuiz,
  getMyTeacherQuizzes,
  getTeacherQuizById,
  updateTeacherQuiz,
  publishTeacherQuiz,
  archiveTeacherQuiz,
  deleteTeacherQuiz
} = require("../controller/teacherQuizController");

// ============================================
// AUTHENTICATION & AUTHORIZATION
// ============================================

router.use(protect);
router.use(authorizeRoles("teacher"));

// ============================================
// GET MY QUIZZES
// ============================================

router.get("/my-quizzes", getMyTeacherQuizzes);

// ============================================
// CREATE PERSONAL QUIZ
// ============================================

router.post("/personal", createTeacherQuiz);

// ============================================
// CREATE CENTER QUIZ
// ============================================

router.post("/:centerId", createTeacherQuiz);

// ============================================
// PUBLISH QUIZ
// ============================================

router.patch("/:quizId/publish", publishTeacherQuiz);

// ============================================
// ARCHIVE QUIZ
// ============================================

router.patch("/:quizId/archive", archiveTeacherQuiz);

// ============================================
// GET SINGLE QUIZ
// ============================================

router.get("/:quizId", getTeacherQuizById);

// ============================================
// UPDATE QUIZ
// ============================================

router.patch("/:quizId", updateTeacherQuiz);

// ============================================
// DELETE DRAFT QUIZ
// ============================================

router.delete("/:quizId", deleteTeacherQuiz);

module.exports = router;
