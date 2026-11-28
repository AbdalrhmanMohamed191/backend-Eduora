
const mongoose = require("mongoose");

const TeacherPost = require("../models/TeacherPost");
const CenterTeacher = require("../models/CenterTeacher");
const Center = require("../models/Center");

const notifyCenterStudents = require("../utils/notifyCenterStudents");

// ============================================
// HELPER: VALIDATE TEACHER ACCESS TO CENTER
// ============================================

const validateTeacherCenterAccess = async (teacherId, centerId) => {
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

  return {
    valid: true,
    relationship,
    center
  };
};

// ============================================
// HELPER: VALIDATE SUBJECT
// ============================================

const validatePostSubject = (subject) => {
  const allowedSubjects = [
    "chemistry",
    "mathematics",
    "arabic",
    "biology",
    "physics",
    "english",
    "other"
  ];

  return subject === null ||
    allowedSubjects.includes(subject);
};

// ============================================
// HELPER: NOTIFY CENTER STUDENTS
// ============================================

const notifyStudentsAboutPost = async ({
  post,
  center,
  teacherId
}) => {
  await notifyCenterStudents({
    centerId: center._id,
    senderId: teacherId,
    type: "new_post",
    title: "New Center Announcement",
    message: `A new post "${post.title}" has been published in ${center.name}.`,
    relatedModel: "TeacherPost",
    relatedId: post._id,
    actionUrl: `/posts/${post._id}`,
    priority: "normal",
    metadata: {
      postId: post._id,
      postTitle: post.title,
      subject: post.subject,
      centerId: center._id,
      centerName: center.name
    },
    deduplicationKey: `post_published_${post._id}`
  });
};

// ============================================
// CREATE TEACHER POST
// POST /teacher-posts/personal
// POST /teacher-posts/:centerId
// ============================================

const createTeacherPost = async (req, res) => {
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
      title,
      content,
      subject = null,
      status = "draft"
    } = req.body;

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

    if (
      typeof content !== "string" ||
      content.trim().length < 1 ||
      content.trim().length > 10000
    ) {
      return res.status(400).json({
        success: false,
        message: "Content must be between 1 and 10000 characters."
      });
    }

    if (!["draft", "published"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post status."
      });
    }

    if (!validatePostSubject(subject)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject."
      });
    }

    let center = null;
    let access = null;

    // Center workspace
    if (centerId) {
      access = await validateTeacherCenterAccess(
        req.user.userId,
        centerId
      );

      if (!access.valid) {
        return res.status(access.status).json({
          success: false,
          message: access.message
        });
      }

      center = access.center;

      if (
        subject !== null &&
        !access.relationship.subjects.includes(subject)
      ) {
        return res.status(400).json({
          success: false,
          message: "You are not assigned to teach this subject in this center."
        });
      }
    }

    // Personal workspace does not require center access.
    // A personal post can use any supported subject.

    const post = await TeacherPost.create({
      teacher: req.user.userId,
      center: center ? center._id : null,
      title: title.trim(),
      content: content.trim(),
      subject,
      status,
      publishedAt: status === "published" ? new Date() : null
    });

    // Notify center students only for center posts.
    if (status === "published" && center) {
      try {
        await notifyStudentsAboutPost({
          post,
          center,
          teacherId: req.user.userId
        });
      } catch (notificationError) {
        console.error(
          "Post Notification Error:",
          notificationError
        );
      }
    }

    return res.status(201).json({
      success: true,
      message: "Post created successfully.",
      data: { post }
    });
  } catch (error) {
    console.error("Create Teacher Post Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create post."
    });
  }
};

// ============================================
// GET TEACHER'S POSTS
// GET /teacher-posts/my-posts
// ============================================

const getMyTeacherPosts = async (req, res) => {
  try {
    const page = Math.max(
      parseInt(req.query.page, 10) || 1,
      1
    );

    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 10, 1),
      100
    );

    const { centerId, scope, subject, status } = req.query;

    if (centerId && scope) {
      return res.status(400).json({
        success: false,
        message: "Choose either a workspace scope or a center ID."
      });
    }

    if (scope && !["personal"].includes(scope)) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace scope."
      });
    }

    const filter = {
      teacher: req.user.userId
    };

    if (scope === "personal") {
      filter.center = null;
    } else if (centerId) {
      if (!mongoose.isValidObjectId(centerId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid center ID."
        });
      }

      filter.center = centerId;
    }

    if (subject) {
      if (!validatePostSubject(subject)) {
        return res.status(400).json({
          success: false,
          message: "Invalid subject filter."
        });
      }

      filter.subject = subject;
    }

    if (status) {
      if (!["draft", "published", "archived"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid post status filter."
        });
      }

      filter.status = status;
    }

    const [posts, total] = await Promise.all([
      TeacherPost.find(filter)
        .populate("center", "name logo")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),

      TeacherPost.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      message: "Teacher posts retrieved successfully.",
      results: posts.length,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      },
      data: { posts }
    });
  } catch (error) {
    console.error("Get Teacher Posts Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve teacher posts."
    });
  }
};

// ============================================
// GET SINGLE TEACHER POST
// ============================================

const getTeacherPostById = async (req, res) => {
  try {
    const { postId } = req.params;

    if (!mongoose.isValidObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID."
      });
    }

    const post = await TeacherPost.findOne({
      _id: postId,
      teacher: req.user.userId
    }).populate("center", "name logo");

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Post retrieved successfully.",
      data: { post }
    });
  } catch (error) {
    console.error("Get Teacher Post Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve post."
    });
  }
};

// ============================================
// UPDATE TEACHER POST
// ============================================

const updateTeacherPost = async (req, res) => {
  try {
    const { postId } = req.params;

    if (!mongoose.isValidObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID."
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
      "title",
      "content",
      "subject",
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

    const post = await TeacherPost.findOne({
      _id: postId,
      teacher: req.user.userId
    });

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found."
      });
    }

    let center = null;
    let access = null;

    // Validate center access only for center posts.
    if (post.center) {
      access = await validateTeacherCenterAccess(
        req.user.userId,
        post.center
      );

      if (!access.valid) {
        return res.status(access.status).json({
          success: false,
          message: access.message
        });
      }

      center = access.center;
    }

    const previousStatus = post.status;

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

      post.title = req.body.title.trim();
    }

    if (req.body.content !== undefined) {
      if (
        typeof req.body.content !== "string" ||
        req.body.content.trim().length < 1 ||
        req.body.content.trim().length > 10000
      ) {
        return res.status(400).json({
          success: false,
          message: "Content must be between 1 and 10000 characters."
        });
      }

      post.content = req.body.content.trim();
    }

    if (req.body.subject !== undefined) {
      const subject = req.body.subject;

      if (!validatePostSubject(subject)) {
        return res.status(400).json({
          success: false,
          message: "Invalid subject."
        });
      }

      if (
        center &&
        subject !== null &&
        !access.relationship.subjects.includes(subject)
      ) {
        return res.status(400).json({
          success: false,
          message: "You are not assigned to teach this subject in this center."
        });
      }

      post.subject = subject;
    }

    if (req.body.status !== undefined) {
      if (!["draft", "published", "archived"].includes(req.body.status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid post status."
        });
      }

      post.status = req.body.status;

      if (
        req.body.status === "published" &&
        previousStatus !== "published"
      ) {
        post.publishedAt = new Date();
      }

      if (req.body.status === "draft") {
        post.publishedAt = null;
      }
    }

    await post.save();

    // Notify only when a center post is published for the first time.
    if (
      center &&
      post.status === "published" &&
      previousStatus !== "published"
    ) {
      try {
        await notifyStudentsAboutPost({
          post,
          center,
          teacherId: req.user.userId
        });
      } catch (notificationError) {
        console.error(
          "Post Notification Error:",
          notificationError
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: "Post updated successfully.",
      data: { post }
    });
  } catch (error) {
    console.error("Update Teacher Post Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update post."
    });
  }
};

// ============================================
// DELETE TEACHER POST
// ============================================

const deleteTeacherPost = async (req, res) => {
  try {
    const { postId } = req.params;

    if (!mongoose.isValidObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID."
      });
    }

    const post = await TeacherPost.findOneAndDelete({
      _id: postId,
      teacher: req.user.userId
    });

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Post deleted successfully."
    });
  } catch (error) {
    console.error("Delete Teacher Post Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete post."
    });
  }
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  createTeacherPost,
  getMyTeacherPosts,
  getTeacherPostById,
  updateTeacherPost,
  deleteTeacherPost
};
