
const mongoose = require("mongoose");

const Center = require("../models/Center");
const CenterTeacher = require("../models/CenterTeacher");

// ============================================
// REMOVE TEACHER FROM CENTER
// DELETE /api/v1/centers/:centerId/teachers/:teacherId
// ============================================

const removeTeacher = async (req, res) => {
  try {
    const { centerId, teacherId } = req.params;

    if (
      !mongoose.isValidObjectId(centerId) ||
      !mongoose.isValidObjectId(teacherId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID or teacher ID."
      });
    }

    const center = await Center.findById(centerId);

    if (!center || !center.isActive) {
      return res.status(404).json({
        success: false,
        message: "Center not found."
      });
    }

    if (center.owner.toString() !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message: "You do not own this center."
      });
    }

    const relationship = await CenterTeacher.findOneAndUpdate(
      {
        center: centerId,
        teacher: teacherId,
        status: "active"
      },
      {
        $set: {
          status: "removed",
          removedAt: new Date(),
          removedBy: req.user.userId
        }
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!relationship) {
      return res.status(404).json({
        success: false,
        message: "This teacher is not currently assigned to this center."
      });
    }

    // Keep legacy Center.teachers synchronized.
    await Center.updateOne(
      { _id: centerId },
      {
        $pull: {
          teachers: teacherId
        }
      }
    );

    return res.status(200).json({
      success: true,
      message: "Teacher removed from center successfully.",
      data: {
        relationship
      }
    });
  } catch (error) {
    console.error("Remove Teacher Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to remove teacher from center."
    });
  }
};

// ============================================
// UPDATE TEACHER SUBJECTS
// PATCH /api/v1/centers/:centerId/teachers/:teacherId/subjects
// ============================================

const updateTeacherSubjects = async (req, res) => {
  try {
    const { centerId, teacherId } = req.params;
    const { subjects } = req.body || {};

    if (
      !mongoose.isValidObjectId(centerId) ||
      !mongoose.isValidObjectId(teacherId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID or teacher ID."
      });
    }

    if (!Array.isArray(subjects) || subjects.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide at least one subject."
      });
    }

    if (
      subjects.some(
        (subject) =>
          typeof subject !== "string" || !subject.trim()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "All subjects must be valid strings."
      });
    }

    const uniqueSubjects = [...new Set(subjects)];

    if (uniqueSubjects.length !== subjects.length) {
      return res.status(400).json({
        success: false,
        message: "Duplicate subjects are not allowed."
      });
    }

    const center = await Center.findById(centerId);

    if (!center || !center.isActive) {
      return res.status(404).json({
        success: false,
        message: "Center not found."
      });
    }

    if (center.owner.toString() !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message: "You do not own this center."
      });
    }

    if (center.status !== "approved") {
      return res.status(400).json({
        success: false,
        message: "Only approved centers can update teacher subjects."
      });
    }

    const invalidSubjects = uniqueSubjects.filter(
      (subject) => !center.subjects.includes(subject)
    );

    if (invalidSubjects.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Some subjects are not available in this center.",
        data: {
          invalidSubjects,
          availableSubjects: center.subjects
        }
      });
    }

    const relationship = await CenterTeacher.findOne({
      center: centerId,
      teacher: teacherId,
      status: "active"
    });

    if (!relationship) {
      return res.status(404).json({
        success: false,
        message: "This teacher is not currently assigned to this center."
      });
    }

    relationship.subjects = uniqueSubjects;

    await relationship.save();

    return res.status(200).json({
      success: true,
      message: "Teacher subjects updated successfully.",
      data: {
        relationship
      }
    });
  } catch (error) {
    console.error("Update Teacher Subjects Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update teacher subjects."
    });
  }
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  removeTeacher,
  updateTeacherSubjects
};
