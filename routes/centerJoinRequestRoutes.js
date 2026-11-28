
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  requestToJoinCenter,
  getMyCenterJoinRequests,
  cancelCenterJoinRequest,
  getCenterJoinRequests,
  respondToCenterJoinRequest
} = require("../controller/centerJoinRequestController");

// All routes require authentication
router.use(protect);

// ============================================
// STUDENT ROUTES
// ============================================

router.post(
  "/:centerId",
  authorizeRoles("student"),
  requestToJoinCenter
);

router.get(
  "/my-requests",
  authorizeRoles("student"),
  getMyCenterJoinRequests
);

router.patch(
  "/:requestId/cancel",
  authorizeRoles("student"),
  cancelCenterJoinRequest
);

// ============================================
// CENTER OWNER ROUTES
// ============================================

router.get(
  "/centers/:centerId",
  authorizeRoles("centerOwner"),
  getCenterJoinRequests
);

router.patch(
  "/centers/:centerId/:requestId",
  authorizeRoles("centerOwner"),
  respondToCenterJoinRequest
);

module.exports = router;
