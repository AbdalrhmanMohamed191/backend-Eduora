
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

// Admin Controllers
const {
  getAllUsers,
  getUserById,
  updateUserStatus,
  updateUserRole,
  getAllTeachers,
  getAllStudents
} = require("../controller/adminController");

const {
  adminCreateTeacher
} = require("../controller/adminTeachersController");

const {
  getAdminDashboard
} = require("../controller/adminDashboardController");

const {
  getAdminReports
} = require("../controller/adminReportsController");

// ============================================
// AUTHENTICATION & AUTHORIZATION
// ============================================

router.use(protect);
router.use(authorizeRoles("admin"));

// ============================================
// DASHBOARD
// ============================================

router.get("/dashboard", getAdminDashboard);

// ============================================
// REPORTS
// ============================================

router.get("/reports", getAdminReports);

// ============================================
// USERS MANAGEMENT
// ============================================

router.get("/users", getAllUsers);

router.get("/teachers", getAllTeachers);

// CREATE TEACHER
router.post("/teachers", adminCreateTeacher);

router.get("/students", getAllStudents);

router.get("/users/:userId", getUserById);

router.patch("/users/:userId/status", updateUserStatus);

router.patch("/users/:userId/role", updateUserRole);

module.exports = router;
