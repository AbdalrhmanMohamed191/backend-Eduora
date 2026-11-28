
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  getStudentLessons,
  getStudentPosts,
  getStudentLessonById
} = require("../controller/studentContentController");

router.use(protect);
router.use(authorizeRoles("student"));

// GET STUDENT LESSONS
router.get("/lessons", getStudentLessons);

// GET STUDENT POSTS
router.get("/posts", getStudentPosts);

// GET SINGLE STUDENT LESSON
router.get("/lessons/:lessonId", getStudentLessonById);

module.exports = router;
