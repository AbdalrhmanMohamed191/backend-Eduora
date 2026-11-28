
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");

const {
  getMyNotifications,
  getUnreadNotificationsCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  archiveNotification,
  deleteNotification,
  deleteReadNotifications
} = require("../controller/notificationController");

router.use(protect);

// GET MY NOTIFICATIONS
router.get("/", getMyNotifications);

// GET UNREAD COUNT
router.get("/unread-count", getUnreadNotificationsCount);

// MARK ALL AS READ
router.patch("/read-all", markAllNotificationsAsRead);

// DELETE ALL READ NOTIFICATIONS
router.delete("/read", deleteReadNotifications);

// MARK ONE AS READ
router.patch("/:notificationId/read", markNotificationAsRead);

// ARCHIVE ONE
router.patch("/:notificationId/archive", archiveNotification);

// DELETE ONE
router.delete("/:notificationId", deleteNotification);

module.exports = router;
