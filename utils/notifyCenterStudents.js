
const CenterStudent = require("../models/CenterStudent");
const User = require("../models/User");

const {
  createBulkNotifications
} = require("./createNotification");

const notifyCenterStudents = async ({
  centerId,
  senderId,
  type,
  title,
  message,
  relatedModel,
  relatedId,
  actionUrl,
  priority = "normal",
  metadata = {},
  deduplicationKey
}) => {
  try {
    const enrollments = await CenterStudent.distinct("student", {
      center: centerId,
      status: "active"
    });

    if (!enrollments.length) {
      return { success: true, createdCount: 0 };
    }

    const activeStudents = await User.distinct("_id", {
      _id: { $in: enrollments },
      role: "student",
      isActive: true
    });

    if (!activeStudents.length) {
      return { success: true, createdCount: 0 };
    }

    return await createBulkNotifications(activeStudents, {
      sender: senderId,
      center: centerId,
      type,
      title,
      message,
      relatedModel,
      relatedId,
      actionUrl,
      priority,
      metadata,
      deduplicationKey
    });
  } catch (error) {
    console.error("Notify Center Students Error:", error.message);

    return {
      success: false,
      error: error.message
    };
  }
};

module.exports = notifyCenterStudents;
