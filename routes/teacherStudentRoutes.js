
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  getCenterTeachersForStudent,
  requestToJoinTeacher,
  getMyTeachers,
  getTeacherJoinRequests,
  respondToTeacherJoinRequest,
  getMyStudents
} = require("../controller/teacherStudentController");

router.use(protect);

// ============================================
// STUDENT ROUTES
// ============================================

// Get teachers available in a center
router.get(
  "/centers/:centerId/teachers",
  authorizeRoles("student"),
  getCenterTeachersForStudent
);

// Request to join a teacher
router.post(
  "/",
  authorizeRoles("student"),
  requestToJoinTeacher
);

// Get student's selected teachers and requests
router.get(
  "/my-teachers",
  authorizeRoles("student"),
  getMyTeachers
);

// ============================================
// TEACHER ROUTES
// ============================================

// Get incoming student requests
router.get(
  "/requests",
  authorizeRoles("teacher"),
  getTeacherJoinRequests
);

// Accept or reject a student request
router.patch(
  "/:relationshipId/respond",
  authorizeRoles("teacher"),
  respondToTeacherJoinRequest
);

// Get teacher's active students
router.get(
  "/my-students",
  authorizeRoles("teacher"),
  getMyStudents
);

module.exports = router;
