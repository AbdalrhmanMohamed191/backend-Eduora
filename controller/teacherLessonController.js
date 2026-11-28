
const mongoose = require("mongoose");

const TeacherLesson = require("../models/TeacherLesson");
const CenterTeacher = require("../models/CenterTeacher");
const Center = require("../models/Center");

const notifyCenterStudents = require("../utils/notifyCenterStudents");
const uploadToCloudinary = require("../utils/uploadToCloudinary");
// ============================================
// CONSTANTS
// ============================================

const ALLOWED_SUBJECTS = [
  "chemistry",
  "mathematics",
  "arabic",
  "biology",
  "physics",
  "english",
  "other"
];

const ALLOWED_STATUSES = ["draft", "published", "archived"];

// ============================================
// HELPER: VALIDATE SUBJECT
// ============================================

const isValidSubject = (subject) => {
  return (
    typeof subject === "string" &&
    ALLOWED_SUBJECTS.includes(subject)
  );
};

// ============================================
// HELPER: VALIDATE TEACHER CENTER ACCESS
// ============================================

const validateTeacherCenterAccess = async (
  teacherId,
  centerId,
  subject
) => {
  if (!mongoose.isValidObjectId(centerId)) {
    return {
      valid: false,
      status: 400,
      message: "Invalid center ID."
    };
  }

  const relationship = await CenterTeacher.findOne({
    teacher: teacherId,
    center: centerId,
    status: "active"
  });

  if (!relationship) {
    return {
      valid: false,
      status: 403,
      message: "You are not an active teacher in this center."
    };
  }

  const center = await Center.findOne({
    _id: centerId,
    isActive: true,
    status: "approved"
  });

  if (!center) {
    return {
      valid: false,
      status: 404,
      message: "Center not found or unavailable."
    };
  }

  if (
    !center.subjects.includes(subject) ||
    !relationship.subjects.includes(subject)
  ) {
    return {
      valid: false,
      status: 403,
      message: "You are not assigned to teach this subject in this center."
    };
  }

  return {
    valid: true,
    relationship,
    center
  };
};

// ============================================
// HELPER: VALIDATE VIDEO URL
// ============================================

const isValidVideoUrl = (url) => {
  if (url === null || url === "") {
    return true;
  }

  if (typeof url !== "string") {
    return false;
  }

  try {
    const parsedUrl = new URL(url);

    return ["http:", "https:"].includes(parsedUrl.protocol);
  } catch {
    return false;
  }
};

// ============================================
// HELPER: NOTIFY CENTER STUDENTS
// ============================================

const notifyStudentsAboutLesson = async ({
  lesson,
  center,
  teacherId
}) => {
  await notifyCenterStudents({
    centerId: center._id,
    senderId: teacherId,
    type: "new_lesson",
    title: "New Lesson Published",
    message: `A new lesson "${lesson.title}" has been published in ${center.name}.`,
    relatedModel: "TeacherLesson",
    relatedId: lesson._id,
    actionUrl: `/lessons/${lesson._id}`,
    priority: "normal",
    metadata: {
      lessonId: lesson._id,
      lessonTitle: lesson.title,
      subject: lesson.subject,
      centerId: center._id,
      centerName: center.name
    },
    deduplicationKey: `lesson_published_${lesson._id}`
  });
};

// ============================================
// HELPER: SAFE NOTIFICATION
// ============================================

const safelyNotifyCenterStudents = async ({
  lesson,
  center,
  teacherId
}) => {
  try {
    await notifyStudentsAboutLesson({
      lesson,
      center,
      teacherId
    });
  } catch (error) {
    // The lesson is already saved.
    // Notification failure should not fail the main operation.
    console.error("Lesson Notification Error:", error);
  }
};

// ============================================
// CREATE TEACHER LESSON
// POST /api/v1/teacher-lessons/personal
// POST /api/v1/teacher-lessons/:centerId
// ============================================



const createTeacherLesson = async (req, res) => {
  let uploadedVideo = null;

  try {
    const { centerId } = req.params;

    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body."
      });
    }

    const {
      subject,
      title,
      description = "",
      content = "",
      videoUrl = null,
      attachments = [],
      order = 0,
      duration = 0,
      status = "draft"
    } = req.body;

    const parsedOrder = Number(order);
    const parsedDuration = Number(duration);

    // Validate subject
    if (!isValidSubject(subject)) {
      return res.status(400).json({
        success: false,
        message: "Invalid or missing lesson subject."
      });
    }

    // Validate title
    if (
      typeof title !== "string" ||
      title.trim().length < 3 ||
      title.trim().length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Title must be between 3 and 200 characters."
      });
    }

    // Validate description
    if (
      typeof description !== "string" ||
      description.length > 5000
    ) {
      return res.status(400).json({
        success: false,
        message: "Description cannot exceed 5000 characters."
      });
    }

    // Validate content
    if (
      typeof content !== "string" ||
      content.length > 50000
    ) {
      return res.status(400).json({
        success: false,
        message: "Lesson content is invalid or too long."
      });
    }

    // Validate external video URL
    if (!isValidVideoUrl(videoUrl)) {
      return res.status(400).json({
        success: false,
        message: "Invalid video URL."
      });
    }

    // Validate attachments
    if (!Array.isArray(attachments)) {
      return res.status(400).json({
        success: false,
        message: "Attachments must be an array."
      });
    }

    // Validate order and duration
    if (
      !Number.isInteger(parsedOrder) ||
      parsedOrder < 0 ||
      !Number.isInteger(parsedDuration) ||
      parsedDuration < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Order and duration must be non-negative integers."
      });
    }

    if (parsedDuration > 90) {
      return res.status(400).json({
        success: false,
        message: "Lesson duration cannot exceed 90 minutes."
      });
    }

    // Validate status
    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson status."
      });
    }

    // Validate teacher center access
    let center = null;

    if (centerId) {
      const access = await validateTeacherCenterAccess(
        req.user.userId,
        centerId,
        subject
      );

      if (!access.valid) {
        return res.status(access.status).json({
          success: false,
          message: access.message
        });
      }

      center = access.center;
    }

    console.log("VIDEO FILE DEBUG:", {
  exists: !!req.file,
  name: req.file?.originalname,
  mimeType: req.file?.mimetype,
  size: req.file?.size,
  hasBuffer: !!req.file?.buffer
});

    // Upload video to Cloudinary if a file was provided

    
    let videoData = {
      publicId: null,
      url: null,
      format: null,
      size: 0
    };

    if (req.file) {
      uploadedVideo = await uploadToCloudinary(
        req.file.buffer,
        {
          folder: "eduora/lessons",
          resourceType: "video"
        }
      );

      videoData = {
        publicId: uploadedVideo.publicId,
        url: uploadedVideo.url,
        format: uploadedVideo.format,
        size: uploadedVideo.bytes || 0
      };
    }

    // Create lesson
    const lesson = await TeacherLesson.create({
      teacher: req.user.userId,
      center: center ? center._id : null,
      subject,
      title: title.trim(),
      description: description.trim(),
      content: content.trim(),

      // Keep support for external video URLs
      videoUrl: videoUrl || null,

      // Cloudinary video data
      video: videoData,

      attachments,
      order: parsedOrder,
      duration: parsedDuration,
      status,
      publishedAt:
        status === "published" ? new Date() : null
    });

    // Notify center students only for published center lessons
    if (center && status === "published") {
      await safelyNotifyCenterStudents({
        lesson,
        center,
        teacherId: req.user.userId
      });
    }

    return res.status(201).json({
      success: true,
      message: center
        ? "Center lesson created successfully."
        : "Personal lesson created successfully.",
      data: {
        lesson
      }
    });

  } catch (error) {
    console.error("Create Teacher Lesson Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Failed to create lesson."
    });
  }
};



// ============================================
// GET TEACHER'S LESSONS
// GET /api/v1/teacher-lessons/my-lessons
//
// Optional query:
// scope=personal
// centerId=...
// subject=...
// status=...
// ============================================

const getMyTeacherLessons = async (req, res) => {
  try {
    const page = Math.max(
      parseInt(req.query.page, 10) || 1,
      1
    );

    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 10, 1),
      100
    );

    const filter = {
      teacher: req.user.userId
    };

    // Personal lessons only
    if (req.query.scope === "personal") {
      filter.center = null;
    }

    // Center lessons only
    if (req.query.centerId) {
      if (!mongoose.isValidObjectId(req.query.centerId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid center ID."
        });
      }

      if (req.query.scope === "personal") {
        return res.status(400).json({
          success: false,
          message: "Personal scope cannot be combined with centerId."
        });
      }

      filter.center = req.query.centerId;
    }

    // Validate subject filter
    if (req.query.subject) {
      if (!isValidSubject(req.query.subject)) {
        return res.status(400).json({
          success: false,
          message: "Invalid subject filter."
        });
      }

      filter.subject = req.query.subject;
    }

    // Validate status filter
    if (req.query.status) {
      if (!ALLOWED_STATUSES.includes(req.query.status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid lesson status filter."
        });
      }

      filter.status = req.query.status;
    }

    const [lessons, total] = await Promise.all([
      TeacherLesson.find(filter)
        .populate("center", "name logo")
        .sort({ order: 1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),

      TeacherLesson.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      message: "Lessons retrieved successfully.",
      results: lessons.length,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      },
      data: {
        lessons
      }
    });
  } catch (error) {
    console.error("Get Teacher Lessons Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve lessons."
    });
  }
};

// ============================================
// GET SINGLE TEACHER LESSON
// GET /api/v1/teacher-lessons/:lessonId
// ============================================

const getTeacherLessonById = async (req, res) => {
  try {
    const { lessonId } = req.params;

    if (!mongoose.isValidObjectId(lessonId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID."
      });
    }

    const lesson = await TeacherLesson.findOne({
      _id: lessonId,
      teacher: req.user.userId
    }).populate("center", "name logo");

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Lesson retrieved successfully.",
      data: {
        lesson
      }
    });
  } catch (error) {
    console.error("Get Teacher Lesson Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve lesson."
    });
  }
};

// ============================================
// UPDATE TEACHER LESSON
// PATCH /api/v1/teacher-lessons/:lessonId
// ============================================


const updateTeacherLesson = async (req, res) => {
  try {
    const { lessonId } = req.params;

    if (!mongoose.isValidObjectId(lessonId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID."
      });
    }

    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body."
      });
    }

    const allowedFields = [
      "subject",
      "title",
      "description",
      "content",
      "videoUrl",
      "attachments",
      "order",
      "duration",
      "status"
    ];

    const requestedFields = Object.keys(req.body);

    const invalidFields = requestedFields.filter(
      (field) => !allowedFields.includes(field)
    );

    if (invalidFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "You cannot update these fields.",
        errors: invalidFields
      });
    }

    if (requestedFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide at least one field to update."
      });
    }

    const lesson = await TeacherLesson.findOne({
      _id: lessonId,
      teacher: req.user.userId
    });

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found."
      });
    }

    const previousStatus = lesson.status;

    const newSubject =
      req.body.subject !== undefined
        ? req.body.subject
        : lesson.subject;

    // Validate subject
    if (!isValidSubject(newSubject)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson subject."
      });
    }

    // Validate center access only for center lessons
    let center = null;

    if (lesson.center) {
      const access = await validateTeacherCenterAccess(
        req.user.userId,
        lesson.center,
        newSubject
      );

      if (!access.valid) {
        return res.status(access.status).json({
          success: false,
          message: access.message
        });
      }

      center = access.center;
    }

    // Validate title
    if (req.body.title !== undefined) {
      if (
        typeof req.body.title !== "string" ||
        req.body.title.trim().length < 3 ||
        req.body.title.trim().length > 200
      ) {
        return res.status(400).json({
          success: false,
          message: "Title must be between 3 and 200 characters."
        });
      }

      lesson.title = req.body.title.trim();
    }

    // Validate description
    if (req.body.description !== undefined) {
      if (
        typeof req.body.description !== "string" ||
        req.body.description.length > 5000
      ) {
        return res.status(400).json({
          success: false,
          message: "Description cannot exceed 5000 characters."
        });
      }

      lesson.description = req.body.description.trim();
    }

    // Validate content
    if (req.body.content !== undefined) {
      if (
        typeof req.body.content !== "string" ||
        req.body.content.length > 50000
      ) {
        return res.status(400).json({
          success: false,
          message: "Lesson content is invalid or too long."
        });
      }

      lesson.content = req.body.content.trim();
    }

    // Update subject
    if (req.body.subject !== undefined) {
      lesson.subject = req.body.subject;
    }

    // Update video URL
    if (req.body.videoUrl !== undefined) {
      if (!isValidVideoUrl(req.body.videoUrl)) {
        return res.status(400).json({
          success: false,
          message: "Invalid video URL."
        });
      }

      lesson.videoUrl = req.body.videoUrl || null;
    }

    // Update attachments
    if (req.body.attachments !== undefined) {
      if (!Array.isArray(req.body.attachments)) {
        return res.status(400).json({
          success: false,
          message: "Attachments must be an array."
        });
      }

      lesson.attachments = req.body.attachments;
    }

    // Update order
    if (req.body.order !== undefined) {
      const order = Number(req.body.order);

      if (
        req.body.order === "" ||
        req.body.order === null ||
        !Number.isInteger(order) ||
        order < 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Order must be a non-negative integer."
        });
      }

      lesson.order = order;
    }

    // Update duration
    if (req.body.duration !== undefined) {
      const duration = Number(req.body.duration);

      if (
        req.body.duration === "" ||
        req.body.duration === null ||
        !Number.isInteger(duration) ||
        duration < 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Duration must be a non-negative integer."
        });
      }

      lesson.duration = duration;
    }

    // Update status
    if (req.body.status !== undefined) {
      if (!ALLOWED_STATUSES.includes(req.body.status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid lesson status."
        });
      }

      lesson.status = req.body.status;

      if (
        req.body.status === "published" &&
        previousStatus !== "published"
      ) {
        lesson.publishedAt = new Date();
      }
    }

    await lesson.save();

    // Notify only when a center lesson becomes published
    if (
      center &&
      lesson.status === "published" &&
      previousStatus !== "published"
    ) {
      await safelyNotifyCenterStudents({
        lesson,
        center,
        teacherId: req.user.userId
      });
    }

    return res.status(200).json({
      success: true,
      message: "Lesson updated successfully.",
      data: {
        lesson
      }
    });

  } catch (error) {
    console.error("Update Teacher Lesson Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update lesson."
    });
  }
};


// ============================================
// DELETE TEACHER LESSON
// DELETE /api/v1/teacher-lessons/:lessonId
// ============================================

const deleteTeacherLesson = async (req, res) => {
  try {
    const { lessonId } = req.params;

    if (!mongoose.isValidObjectId(lessonId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID."
      });
    }

    const lesson = await TeacherLesson.findOneAndDelete({
      _id: lessonId,
      teacher: req.user.userId
    });

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Lesson deleted successfully."
    });
  } catch (error) {
    console.error("Delete Teacher Lesson Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete lesson."
    });
  }
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  createTeacherLesson,
  getMyTeacherLessons,
  getTeacherLessonById,
  updateTeacherLesson,
  deleteTeacherLesson
};
