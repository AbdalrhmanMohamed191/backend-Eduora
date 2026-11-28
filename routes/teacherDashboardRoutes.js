
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  getTeacherDashboardStats
} = require("../controller/teacherDashboardController");

router.use(protect);
router.use(authorizeRoles("teacher"));

router.get("/stats", getTeacherDashboardStats);

module.exports = router;
