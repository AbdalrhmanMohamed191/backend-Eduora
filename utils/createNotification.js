
const Notification = require("../models/Notification");

// ============================================
// CREATE SINGLE NOTIFICATION
// ============================================

const createNotification = async ({
  recipient,
  sender = null,
  center = null,
  type,
  title,
  message,
  relatedModel = null,
  relatedId = null,
  actionUrl = "",
  priority = "normal",
  metadata = {},
  deduplicationKey = null,
  expiresAt = null
}) => {
  try {
    if (!recipient || !type || !title || !message) {
      throw new Error(
        "Recipient, type, title and message are required."
      );
    }

    const notificationData = {
      recipient,
      sender,
      center,
      type,
      title,
      message,
      relatedModel,
      relatedId,
      actionUrl,
      priority,
      metadata,
      deduplicationKey,
      expiresAt
    };

    if (deduplicationKey) {
      const existingNotification = await Notification.findOne({
        recipient,
        deduplicationKey
      });

      if (existingNotification) {
        return {
          success: true,
          created: false,
          notification: existingNotification
        };
      }
    }

    const notification = await Notification.create(notificationData);

    return {
      success: true,
      created: true,
      notification
    };
  } catch (error) {
    if (error.code === 11000 && deduplicationKey) {
      const existingNotification = await Notification.findOne({
        recipient,
        deduplicationKey
      });

      if (existingNotification) {
        return {
          success: true,
          created: false,
          notification: existingNotification
        };
      }
    }

    console.error("Create Notification Error:", error.message);

    return {
      success: false,
      error: error.message
    };
  }
};

// ============================================
// CREATE MULTIPLE NOTIFICATIONS
// ============================================

const createBulkNotifications = async (
  recipients,
  notificationData
) => {
  try {
    if (!Array.isArray(recipients) || recipients.length === 0) {
      return {
        success: true,
        createdCount: 0,
        skippedCount: 0,
        failedCount: 0,
        notifications: []
      };
    }

    const uniqueRecipients = [
      ...new Set(recipients.map((id) => id.toString()))
    ];

    const results = await Promise.all(
      uniqueRecipients.map((recipient) =>
        createNotification({
          ...notificationData,
          recipient
        })
      )
    );

    const createdNotifications = results
      .filter((result) => result.success && result.created)
      .map((result) => result.notification);

    const skippedCount = results.filter(
      (result) => result.success && !result.created
    ).length;

    const failedResults = results.filter(
      (result) => !result.success
    );

    return {
      success: failedResults.length === 0,
      createdCount: createdNotifications.length,
      skippedCount,
      failedCount: failedResults.length,
      notifications: createdNotifications,
      errors: failedResults.map((result) => result.error)
    };
  } catch (error) {
    console.error("Create Bulk Notifications Error:", error.message);

    return {
      success: false,
      createdCount: 0,
      skippedCount: 0,
      failedCount: recipients?.length || 0,
      notifications: [],
      error: error.message
    };
  }
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  createNotification,
  createBulkNotifications
};
