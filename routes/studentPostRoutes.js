
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  getStudentPosts,
  getStudentPostById
} = require("../controller/studentPostController");

// Student access only
router.use(protect);
router.use(authorizeRoles("student"));

// GET /api/v1/student-posts
router.get("/", getStudentPosts);

// GET /api/v1/student-posts/:postId
router.get("/:postId", getStudentPostById);

module.exports = router;
