
const mongoose = require("mongoose");
const Center = require("../models/Center");
const CenterTeacher = require("../models/CenterTeacher");

const allowedSubjects = [
  "chemistry",
  "mathematics",
  "arabic",
  "biology",
  "physics",
  "english",
  "other"
];

// ======================================
// HELPER: GET OWNED CENTER
// ======================================

const getOwnedCenter = async (centerId, ownerId) => {
  if (!mongoose.Types.ObjectId.isValid(centerId)) {
    return { error: "INVALID_ID" };
  }

  const center = await Center.findOne({
    _id: centerId,
    owner: ownerId
  });

  if (!center) {
    return { error: "NOT_FOUND" };
  }

  if (center.status !== "approved" || !center.isActive) {
    return { error: "CENTER_NOT_ACTIVE" };
  }

  return { center };
};

// ======================================
// GET CENTER SUBJECTS
// ======================================
// GET /api/v1/centers/:centerId/subjects
// Center Owner only
// ======================================

const getCenterSubjects = async (req, res) => {
  try {
    const result = await getOwnedCenter(
      req.params.centerId,
      req.user.userId
    );

    if (result.error === "INVALID_ID") {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    if (result.error === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Center not found or you do not own this center."
      });
    }

    if (result.error === "CENTER_NOT_ACTIVE") {
      return res.status(403).json({
        success: false,
        message: "Only active and approved centers can manage subjects."
      });
    }

    const center = result.center;

    const teacherCounts = await CenterTeacher.aggregate([
      {
        $match: {
          center: center._id,
          status: "active"
        }
      },
      {
        $unwind: "$subjects"
      },
      {
        $group: {
          _id: "$subjects",
          teacherCount: { $sum: 1 }
        }
      }
    ]);

    const countsMap = new Map(
      teacherCounts.map((item) => [
        item._id,
        item.teacherCount
      ])
    );

    const subjects = center.subjects.map((subject) => ({
      name: subject,
      teacherCount: countsMap.get(subject) || 0
    }));

    return res.status(200).json({
      success: true,
      message: "Center subjects retrieved successfully.",
      data: {
        centerId: center._id,
        subjects,
        totalSubjects: subjects.length
      }
    });

  } catch (error) {
    console.error("Get Center Subjects Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center subjects."
    });
  }
};

// ======================================
// ADD CENTER SUBJECT
// ======================================
// POST /api/v1/centers/:centerId/subjects
// Body: { subject: "chemistry" }
// Center Owner only
// ======================================

const addCenterSubject = async (req, res) => {
  try {
    const result = await getOwnedCenter(
      req.params.centerId,
      req.user.userId
    );

    if (result.error === "INVALID_ID") {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    if (result.error === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Center not found or you do not own this center."
      });
    }

    if (result.error === "CENTER_NOT_ACTIVE") {
      return res.status(403).json({
        success: false,
        message: "Only active and approved centers can manage subjects."
      });
    }

    const { subject } = req.body || {};

    if (
      typeof subject !== "string" ||
      !allowedSubjects.includes(subject)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject."
      });
    }

    const center = result.center;

    if (center.subjects.includes(subject)) {
      return res.status(409).json({
        success: false,
        message: "This subject already exists in the center."
      });
    }

    center.subjects.push(subject);

    await center.save();

    return res.status(201).json({
      success: true,
      message: "Subject added successfully.",
      data: {
        subject,
        centerSubjects: center.subjects
      }
    });

  } catch (error) {
    console.error("Add Center Subject Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to add subject."
    });
  }
};

// ======================================
// REMOVE CENTER SUBJECT
// ======================================
// DELETE /api/v1/centers/:centerId/subjects/:subject
// Center Owner only
// ======================================

const removeCenterSubject = async (req, res) => {
  try {
    const result = await getOwnedCenter(
      req.params.centerId,
      req.user.userId
    );

    if (result.error === "INVALID_ID") {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    if (result.error === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Center not found or you do not own this center."
      });
    }

    if (result.error === "CENTER_NOT_ACTIVE") {
      return res.status(403).json({
        success: false,
        message: "Only active and approved centers can manage subjects."
      });
    }

    const { subject } = req.params;

    if (!allowedSubjects.includes(subject)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject."
      });
    }

    const center = result.center;

    if (!center.subjects.includes(subject)) {
      return res.status(404).json({
        success: false,
        message: "Subject not found in this center."
      });
    }

    const assignedTeacher = await CenterTeacher.exists({
      center: center._id,
      status: "active",
      subjects: subject
    });

    if (assignedTeacher) {
      return res.status(409).json({
        success: false,
        message: "Cannot remove this subject because active teachers are assigned to it."
      });
    }

    center.subjects = center.subjects.filter(
      (item) => item !== subject
    );

    await center.save();

    return res.status(200).json({
      success: true,
      message: "Subject removed successfully.",
      data: {
        removedSubject: subject,
        centerSubjects: center.subjects
      }
    });

  } catch (error) {
    console.error("Remove Center Subject Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to remove subject."
    });
  }
};

module.exports = {
  getCenterSubjects,
  addCenterSubject,
  removeCenterSubject
};
