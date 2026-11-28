
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  getStudentDashboard
} = require("../controller/studentDashboardController");

// Protect all routes
router.use(protect);

// Students only
router.use(authorizeRoles("student"));

// GET STUDENT DASHBOARD
router.get("/", getStudentDashboard);

module.exports = router;
