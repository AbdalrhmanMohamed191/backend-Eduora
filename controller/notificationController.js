
const mongoose = require("mongoose");
const Notification = require("../models/Notification");

// ============================================
// HELPERS
// ============================================

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const getPagination = (query) => {
  const pageValue = Number(query.page);
  const limitValue = Number(query.limit);

  const page = Number.isFinite(pageValue)
    ? Math.max(1, Math.floor(pageValue))
    : 1;

  const limit = Number.isFinite(limitValue)
    ? Math.min(50, Math.max(1, Math.floor(limitValue)))
    : 20;

  return {
    page,
    limit,
    skip: (page - 1) * limit
  };
};

// ============================================
// GET MY NOTIFICATIONS
// GET /api/v1/notifications
// ============================================

const getMyNotifications = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { page, limit, skip } = getPagination(req.query);

    const query = {
      recipient: userId,
      isArchived: false
    };

    // Filter by read status
    if (req.query.isRead !== undefined) {
      if (!["true", "false"].includes(req.query.isRead)) {
        return res.status(400).json({
          success: false,
          message: "isRead must be true or false."
        });
      }

      query.isRead = req.query.isRead === "true";
    }

    // Filter by notification type
    if (req.query.type) {
      query.type = req.query.type;
    }

    // Filter by priority
    if (req.query.priority) {
      const allowedPriorities = ["low", "normal", "high", "urgent"];

      if (!allowedPriorities.includes(req.query.priority)) {
        return res.status(400).json({
          success: false,
          message: "Invalid notification priority."
        });
      }

      query.priority = req.query.priority;
    }

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(query)
        .populate("sender", "fullName avatar")
        .populate("center", "name logo")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Notification.countDocuments(query),

      Notification.countDocuments({
        recipient: userId,
        isRead: false,
        isArchived: false
      })
    ]);

    return res.status(200).json({
      success: true,
      data: {
        notifications,
        unreadCount,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error("Get My Notifications Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve notifications."
    });
  }
};

// ============================================
// GET UNREAD NOTIFICATIONS COUNT
// GET /api/v1/notifications/unread-count
// ============================================

const getUnreadNotificationsCount = async (req, res) => {
  try {
    const unreadCount = await Notification.countDocuments({
      recipient: req.user.userId,
      isRead: false,
      isArchived: false
    });

    return res.status(200).json({
      success: true,
      data: {
        unreadCount
      }
    });
  } catch (error) {
    console.error("Get Unread Count Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve unread notifications count."
    });
  }
};

// ============================================
// MARK NOTIFICATION AS READ
// PATCH /api/v1/notifications/:notificationId/read
// ============================================

const markNotificationAsRead = async (req, res) => {
  try {
    const { notificationId } = req.params;

    if (!isValidId(notificationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID."
      });
    }

    const notification = await Notification.findOneAndUpdate(
      {
        _id: notificationId,
        recipient: req.user.userId,
        isArchived: false
      },
      {
        $set: {
          isRead: true,
          readAt: new Date()
        }
      },
      {
        new: true,
        runValidators: true
      }
    )
      .populate("sender", "fullName avatar")
      .populate("center", "name logo");

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification marked as read.",
      data: {
        notification
      }
    });
  } catch (error) {
    console.error("Mark Notification As Read Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update notification."
    });
  }
};

// ============================================
// MARK ALL NOTIFICATIONS AS READ
// PATCH /api/v1/notifications/read-all
// ============================================

const markAllNotificationsAsRead = async (req, res) => {
  try {
    const result = await Notification.updateMany(
      {
        recipient: req.user.userId,
        isRead: false,
        isArchived: false
      },
      {
        $set: {
          isRead: true,
          readAt: new Date()
        }
      }
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read.",
      data: {
        modifiedCount: result.modifiedCount
      }
    });
  } catch (error) {
    console.error("Mark All Notifications Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update notifications."
    });
  }
};

// ============================================
// ARCHIVE NOTIFICATION
// PATCH /api/v1/notifications/:notificationId/archive
// ============================================

const archiveNotification = async (req, res) => {
  try {
    const { notificationId } = req.params;

    if (!isValidId(notificationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID."
      });
    }

    const notification = await Notification.findOneAndUpdate(
      {
        _id: notificationId,
        recipient: req.user.userId,
        isArchived: false
      },
      {
        $set: {
          isArchived: true,
          archivedAt: new Date()
        }
      },
      {
        new: true
      }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification archived successfully."
    });
  } catch (error) {
    console.error("Archive Notification Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to archive notification."
    });
  }
};

// ============================================
// DELETE NOTIFICATION
// DELETE /api/v1/notifications/:notificationId
// ============================================

const deleteNotification = async (req, res) => {
  try {
    const { notificationId } = req.params;

    if (!isValidId(notificationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID."
      });
    }

    const notification = await Notification.findOneAndDelete({
      _id: notificationId,
      recipient: req.user.userId
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification deleted successfully."
    });
  } catch (error) {
    console.error("Delete Notification Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete notification."
    });
  }
};

// ============================================
// DELETE ALL READ NOTIFICATIONS
// DELETE /api/v1/notifications/read
// ============================================

const deleteReadNotifications = async (req, res) => {
  try {
    const result = await Notification.deleteMany({
      recipient: req.user.userId,
      isRead: true
    });

    return res.status(200).json({
      success: true,
      message: "Read notifications deleted successfully.",
      data: {
        deletedCount: result.deletedCount
      }
    });
  } catch (error) {
    console.error("Delete Read Notifications Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete read notifications."
    });
  }
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  getMyNotifications,
  getUnreadNotificationsCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  archiveNotification,
  deleteNotification,
  deleteReadNotifications
};
