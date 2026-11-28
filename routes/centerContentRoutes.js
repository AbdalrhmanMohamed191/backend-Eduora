
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");


const {
  getCenterLessons,
  getCenterPosts,
  getCenterQuizzes
} = require("../controller/centerContentController");

router.use(protect);
router.use(authorizeRoles("centerOwner"));

// GET CENTER LESSONS
router.get("/:centerId/lessons", getCenterLessons);

// GET CENTER POSTS
router.get("/:centerId/posts", getCenterPosts);

// GET CENTER QUIZZES
router.get("/:centerId/quizzes", getCenterQuizzes);

module.exports = router;
