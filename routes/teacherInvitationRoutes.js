
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  createTeacherInvitation,
  getCenterInvitations,
  getMyTeacherInvitations,
  respondToTeacherInvitation,
  cancelTeacherInvitation,
  getCenterTeachers
} = require("../controller/teacherInvitationController");

// All routes require authentication
router.use(protect);

// ============================================
// TEACHER ROUTES
// ============================================

// Get invitations received by the logged-in teacher
router.get(
  "/my-invitations",
  authorizeRoles("teacher"),
  getMyTeacherInvitations
);

// Accept or reject an invitation
router.patch(
  "/:invitationId/respond",
  authorizeRoles("teacher"),
  respondToTeacherInvitation
);

// ============================================
// CENTER OWNER ROUTES
// ============================================

// Send invitation to a teacher
router.post(
  "/:centerId",
  authorizeRoles("centerOwner"),
  createTeacherInvitation
);

// Get invitations sent by a center
router.get(
  "/:centerId",
  authorizeRoles("centerOwner"),
  getCenterInvitations
);

// Get teachers belonging to a center
router.get(
  "/:centerId/teachers",
  authorizeRoles("centerOwner"),
  getCenterTeachers
);

// Cancel a pending invitation
router.patch(
  "/:invitationId/cancel",
  authorizeRoles("centerOwner"),
  cancelTeacherInvitation
);

module.exports = router;
