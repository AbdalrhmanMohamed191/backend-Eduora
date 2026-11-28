
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  createTeacherPost,
  getMyTeacherPosts,
  getTeacherPostById,
  updateTeacherPost,
  deleteTeacherPost
} = require("../controller/teacherPostController");

router.use(protect);
router.use(authorizeRoles("teacher"));

// GET ALL MY POSTS
router.get("/my-posts", getMyTeacherPosts);

// CREATE PERSONAL POST
router.post("/personal", createTeacherPost);

// CREATE CENTER POST
router.post("/:centerId", createTeacherPost);

// GET SINGLE POST
router.get("/:postId", getTeacherPostById);

// UPDATE POST
router.patch("/:postId", updateTeacherPost);

// DELETE POST
router.delete("/:postId", deleteTeacherPost);

module.exports = router;
