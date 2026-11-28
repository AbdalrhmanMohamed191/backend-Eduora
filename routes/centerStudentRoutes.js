
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  addStudentToCenter,
  getCenterStudents,
  updateCenterStudentStatus,
  removeStudentFromCenter,
  getMyEnrolledCenters
  
} = require("../controller/centerStudentController");

// ============================================
// MIDDLEWARES
// ============================================

router.use(protect);


// Get my enrolled centers
router.get("/my-enrolled-centers", getMyEnrolledCenters);

router.use(authorizeRoles("centerOwner"));

// ============================================
// STUDENT MANAGEMENT
// ============================================

// Add student to center
router.post("/:centerId/students", addStudentToCenter);

// Get center students
router.get("/:centerId/students", getCenterStudents);



// Update student enrollment status
router.patch(
  "/:centerId/students/:studentId/status",
  updateCenterStudentStatus
);


// Remove student from center
router.delete(
  "/:centerId/students/:studentId",
  removeStudentFromCenter
);

module.exports = router;
