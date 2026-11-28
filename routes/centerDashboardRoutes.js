
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  getCenterOwnerDashboard
} = require("../controller/centerDashboardController");

router.use(protect);
router.use(authorizeRoles("centerOwner"));

router.get("/:centerId", getCenterOwnerDashboard);

module.exports = router;
