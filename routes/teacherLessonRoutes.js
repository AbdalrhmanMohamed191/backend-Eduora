
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  uploadVideoSingle
} = require("../middlewares/uploadMiddleware");

const {
  createTeacherLesson,
  getMyTeacherLessons,
  getTeacherLessonById,
  updateTeacherLesson,
  deleteTeacherLesson
} = require("../controller/teacherLessonController");

// ============================================
// AUTHENTICATION & AUTHORIZATION
// ============================================

router.use(protect);
router.use(authorizeRoles("teacher"));

// ============================================
// GET ALL MY LESSONS
// ============================================

router.get(
  "/my-lessons",
  getMyTeacherLessons
);

// ============================================
// CREATE PERSONAL LESSON
// ============================================

router.post(
  "/personal",
  uploadVideoSingle("video"),
  createTeacherLesson
);

// ============================================
// CREATE CENTER LESSON
// ============================================

router.post(
  "/:centerId",
  uploadVideoSingle("video"),
  createTeacherLesson
);

// ============================================
// GET SINGLE LESSON
// ============================================

router.get(
  "/:lessonId",
  getTeacherLessonById
);

// ============================================
// UPDATE LESSON
// ============================================

router.patch(
  "/:lessonId",
  uploadVideoSingle("video"),
  updateTeacherLesson
);

// ============================================
// DELETE LESSON
// ============================================

router.delete(
  "/:lessonId",
  deleteTeacherLesson
);

// ============================================
// EXPORT
// ============================================

module.exports = router;
