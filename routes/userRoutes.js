
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  getMe,
  updateMe,
  getMyTeachingCenters,
  changePassword
} = require("../controller/userController");

// ========================================
// AUTHENTICATED USER ROUTES
// ========================================

router.use(protect);

// GET CURRENT USER
router.get("/me", getMe);

// UPDATE PROFILE
router.patch("/me", updateMe);

// CHANGE PASSWORD
router.patch("/change-password", changePassword);

// ========================================
// TEACHER ROUTES
// ========================================

// GET MY TEACHING CENTERS
router.get(
  "/my-teaching-centers",
  authorizeRoles("teacher"),
  getMyTeachingCenters
);

module.exports = router;
