
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

// ============================================
// IMAGE UPLOAD MIDDLEWARE
// ============================================

const {
  uploadCenterImages
} = require("../middlewares/uploadMiddleware");

// ============================================
// CENTER CONTROLLERS
// ============================================

const {
  createCenter,
  getMyCenters,
  getAllCenters,
  getCenterById,
  updateMyCenter,
  reviewCenter,
  discoverCenters
} = require("../controller/centerController");

// ============================================
// CENTER SUBJECT CONTROLLERS
// ============================================

const {
  getCenterSubjects,
  addCenterSubject,
  removeCenterSubject
} = require("../controller/centerSubjectController");

// ============================================
// CENTER REPORT CONTROLLERS
// ============================================

const {
  getCenterReports
} = require("../controller/centerReportController");

// ============================================
// ADMIN CENTER CONTROLLERS
// ============================================

const {
  adminCreateCenter,
  getCenterOwners,
  adminCreateOwnerWithCenters
} = require("../controller/adminCentersController");

// ============================================
// TEACHER CONTROLLERS
// ============================================

const {
  removeTeacher,
  updateTeacherSubjects
} = require("../controller/teacherController");

// ============================================
// STUDENT CONTROLLERS
// ============================================

const {
  addStudentToCenter,
  getCenterStudents,
  updateCenterStudentStatus,
  removeStudentFromCenter,
  getMyEnrolledCenters
} = require("../controller/centerStudentController");

// ============================================
// AUTHENTICATION
// ============================================

router.use(protect);

// ============================================
// ADMIN ROUTES
// ============================================

// Get all centers
router.get(
  "/",
  authorizeRoles("admin"),
  getAllCenters
);

// Create center for existing owner
router.post(
  "/admin",
  authorizeRoles("admin"),
  adminCreateCenter
);

// Get center owners
router.get(
  "/admin/owners",
  authorizeRoles("admin"),
  getCenterOwners
);

// Create owner account with multiple centers
router.post(
  "/admin/create-owner-with-centers",
  authorizeRoles("admin"),
  uploadCenterImages,
  adminCreateOwnerWithCenters
);

// Review center
router.patch(
  "/:centerId/review",
  authorizeRoles("admin"),
  reviewCenter
);

// ============================================
// CENTER OWNER ROUTES
// ============================================

// Create center
router.post(
  "/",
  authorizeRoles("centerOwner"),
  createCenter
);

// Get my centers
router.get(
  "/my-centers",
  authorizeRoles("centerOwner"),
  getMyCenters
);

// Update my center
router.patch(
  "/:centerId",
  authorizeRoles("centerOwner"),
  updateMyCenter
);

// ============================================
// STUDENT ROUTES
// IMPORTANT: Keep these before /:centerId
// ============================================

// Discover centers
router.get(
  "/discover",
  authorizeRoles("student"),
  discoverCenters
);

// Get my enrolled centers
router.get(
  "/my-enrollments",
  authorizeRoles("student"),
  getMyEnrolledCenters
);

// ============================================
// CENTER SUBJECT MANAGEMENT
// ============================================

// Get center subjects
router.get(
  "/:centerId/subjects",
  authorizeRoles("centerOwner"),
  getCenterSubjects
);

// Add center subject
router.post(
  "/:centerId/subjects",
  authorizeRoles("centerOwner"),
  addCenterSubject
);

// Remove center subject
router.delete(
  "/:centerId/subjects/:subject",
  authorizeRoles("centerOwner"),
  removeCenterSubject
);

// ============================================
// CENTER REPORTS
// ============================================

router.get(
  "/:centerId/reports",
  authorizeRoles("centerOwner"),
  getCenterReports
);

// ============================================
// TEACHER MANAGEMENT
// ============================================

router.delete(
  "/:centerId/teachers/:teacherId",
  authorizeRoles("centerOwner"),
  removeTeacher
);

router.patch(
  "/:centerId/teachers/:teacherId/subjects",
  authorizeRoles("centerOwner"),
  updateTeacherSubjects
);

// ============================================
// STUDENT MANAGEMENT - CENTER OWNER
// ============================================

router.post(
  "/:centerId/students",
  authorizeRoles("centerOwner"),
  addStudentToCenter
);

router.get(
  "/:centerId/students",
  authorizeRoles("centerOwner"),
  getCenterStudents
);

router.patch(
  "/:centerId/students/:studentId/status",
  authorizeRoles("centerOwner"),
  updateCenterStudentStatus
);

router.delete(
  "/:centerId/students/:studentId",
  authorizeRoles("centerOwner"),
  removeStudentFromCenter
);

// ============================================
// GET CENTER DETAILS
// Keep this route after specific routes
// ============================================

router.get(
  "/:centerId",
  authorizeRoles("admin", "centerOwner"),
  getCenterById
);

module.exports = router;
