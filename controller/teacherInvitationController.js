
const mongoose = require("mongoose");

const User = require("../models/User");
const Center = require("../models/Center");
const CenterTeacher = require("../models/CenterTeacher");
const TeacherInvitation = require("../models/TeacherInvitation");

const {
  createNotification
} = require("../utils/createNotification");

// ============================================
// CREATE TEACHER INVITATION
// ============================================

const createTeacherInvitation = async (req, res) => {
  try {
    const { centerId } = req.params;
    const { email, subjects } = req.body || {};

    if (!mongoose.isValidObjectId(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    if (!email || typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        success: false,
        message: "Teacher email is required."
      });
    }

    if (!Array.isArray(subjects) || subjects.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please select at least one subject."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const uniqueSubjects = [...new Set(subjects)];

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
        message: "Only approved centers can invite teachers."
      });
    }

    const invalidSubjects = uniqueSubjects.filter(
      (subject) =>
        typeof subject !== "string" ||
        !center.subjects.includes(subject)
    );

    if (invalidSubjects.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Some selected subjects are not available in this center.",
        data: {
          invalidSubjects,
          availableSubjects: center.subjects
        }
      });
    }

    const teacher = await User.findOne({
      email: normalizedEmail
    });

    if (!teacher) {
      return res.status(404).json({
        success: false,
        message: "No user found with this email."
      });
    }

    if (teacher.role !== "teacher") {
      return res.status(400).json({
        success: false,
        message: "This user is not registered as a teacher."
      });
    }

    if (!teacher.isActive) {
      return res.status(400).json({
        success: false,
        message: "This teacher account is inactive."
      });
    }

    const existingRelationship = await CenterTeacher.findOne({
      center: center._id,
      teacher: teacher._id,
      status: "active"
    });

    if (existingRelationship) {
      return res.status(409).json({
        success: false,
        message: "This teacher already belongs to this center."
      });
    }

    const existsInLegacyTeachers = center.teachers.some(
      (teacherId) => teacherId.toString() === teacher._id.toString()
    );

    if (existsInLegacyTeachers) {
      return res.status(409).json({
        success: false,
        message: "This teacher is already assigned to this center."
      });
    }

    const pendingInvitation = await TeacherInvitation.findOne({
      center: center._id,
      teacher: teacher._id,
      status: "pending"
    });

    if (pendingInvitation) {
      if (pendingInvitation.expiresAt > new Date()) {
        return res.status(409).json({
          success: false,
          message: "A pending invitation already exists for this teacher."
        });
      }

      pendingInvitation.status = "expired";
      await pendingInvitation.save();
    }

    const invitation = await TeacherInvitation.create({
      center: center._id,
      teacher: teacher._id,
      invitedBy: req.user.userId,
      subjects: uniqueSubjects
    });

    // Notify teacher
    await createNotification({
      recipient: teacher._id,
      sender: req.user.userId,
      center: center._id,
      type: "teacher_invitation",
      title: "New Center Invitation",
      message: `You have received an invitation to join ${center.name}.`,
      relatedModel: "TeacherInvitation",
      relatedId: invitation._id,
      actionUrl: "/teacher/invitations",
      priority: "high",
      metadata: {
        centerName: center.name,
        subjects: uniqueSubjects
      },
      deduplicationKey: `teacher_invitation_${invitation._id}`
    });

    return res.status(201).json({
      success: true,
      message: "Teacher invitation sent successfully.",
      data: {
        invitation
      }
    });
  } catch (error) {
    console.error("Create Teacher Invitation Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to send teacher invitation."
    });
  }
};

// ============================================
// GET CENTER INVITATIONS
// ============================================

const getCenterInvitations = async (req, res) => {
  try {
    const { centerId } = req.params;

    if (!mongoose.isValidObjectId(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    const center = await Center.findById(centerId);

    if (!center) {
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

    await TeacherInvitation.updateMany(
      {
        center: centerId,
        status: "pending",
        expiresAt: { $lte: new Date() }
      },
      {
        $set: { status: "expired" }
      }
    );

    const invitations = await TeacherInvitation.find({
      center: centerId
    })
      .populate("teacher", "fullName email phone avatar")
      .populate("invitedBy", "fullName email")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Center invitations retrieved successfully.",
      data: {
        invitations,
        totalInvitations: invitations.length
      }
    });
  } catch (error) {
    console.error("Get Center Invitations Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center invitations."
    });
  }
};

// ============================================
// GET MY TEACHER INVITATIONS
// ============================================

const getMyTeacherInvitations = async (req, res) => {
  try {
    await TeacherInvitation.updateMany(
      {
        teacher: req.user.userId,
        status: "pending",
        expiresAt: { $lte: new Date() }
      },
      {
        $set: { status: "expired" }
      }
    );

    const invitations = await TeacherInvitation.find({
      teacher: req.user.userId
    })
      .populate(
        "center",
        "name description logo coverImage address subjects status"
      )
      .populate("invitedBy", "fullName email")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Your teacher invitations retrieved successfully.",
      data: {
        invitations,
        totalInvitations: invitations.length
      }
    });
  } catch (error) {
    console.error("Get My Teacher Invitations Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve your invitations."
    });
  }
};

// ============================================
// RESPOND TO TEACHER INVITATION
// ============================================

const respondToTeacherInvitation = async (req, res) => {
  try {
    const { invitationId } = req.params;
    const { action } = req.body || {};

    if (!mongoose.isValidObjectId(invitationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid invitation ID."
      });
    }

    if (!["accepted", "rejected"].includes(action)) {
      return res.status(400).json({
        success: false,
        message: "Action must be accepted or rejected."
      });
    }

    const invitation = await TeacherInvitation.findOne({
      _id: invitationId,
      teacher: req.user.userId
    });

    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: "Invitation not found."
      });
    }

    if (invitation.status !== "pending") {
      return res.status(400).json({
        success: false,
        message: `This invitation is already ${invitation.status}.`
      });
    }

    if (invitation.expiresAt <= new Date()) {
      invitation.status = "expired";
      await invitation.save();

      return res.status(400).json({
        success: false,
        message: "This invitation has expired."
      });
    }

    const teacher = await User.findById(req.user.userId);

    if (!teacher || teacher.role !== "teacher" || !teacher.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your teacher account is not active."
      });
    }

    const center = await Center.findById(invitation.center);

    if (!center || !center.isActive || center.status !== "approved") {
      return res.status(400).json({
        success: false,
        message: "This center is no longer available."
      });
    }

    if (action === "accepted") {
      await CenterTeacher.findOneAndUpdate(
        {
          center: center._id,
          teacher: teacher._id
        },
        {
          $set: {
            subjects: invitation.subjects,
            status: "active",
            assignedBy: invitation.invitedBy,
            joinedAt: new Date(),
            removedAt: null,
            removedBy: null
          }
        },
        {
          new: true,
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true
        }
      );

      await Center.updateOne(
        { _id: center._id },
        {
          $addToSet: {
            teachers: teacher._id
          }
        }
      );
    }

    invitation.status = action;
    invitation.respondedAt = new Date();

    await invitation.save();

    // Notify center owner
    await createNotification({
      recipient: center.owner,
      sender: teacher._id,
      center: center._id,
      type:
        action === "accepted"
          ? "invitation_accepted"
          : "invitation_rejected",
      title:
        action === "accepted"
          ? "Teacher Accepted Invitation"
          : "Teacher Rejected Invitation",
      message:
        action === "accepted"
          ? `${teacher.fullName} accepted your invitation to join ${center.name}.`
          : `${teacher.fullName} rejected your invitation to join ${center.name}.`,
      relatedModel: "TeacherInvitation",
      relatedId: invitation._id,
      actionUrl: `/centers/${center._id}/teachers`,
      priority: "normal",
      metadata: {
        teacherId: teacher._id,
        teacherName: teacher.fullName,
        centerName: center.name,
        subjects: invitation.subjects,
        invitationStatus: action
      },
      deduplicationKey: `invitation_${action}_${invitation._id}`
    });

    return res.status(200).json({
      success: true,
      message:
        action === "accepted"
          ? "Teacher invitation accepted successfully."
          : "Teacher invitation rejected successfully.",
      data: {
        invitation
      }
    });
  } catch (error) {
    console.error("Respond To Teacher Invitation Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This teacher is already assigned to this center."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to respond to teacher invitation."
    });
  }
};

// ============================================
// CANCEL TEACHER INVITATION
// ============================================

const cancelTeacherInvitation = async (req, res) => {
  try {
    const { invitationId } = req.params;

    if (!mongoose.isValidObjectId(invitationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid invitation ID."
      });
    }

    const invitation = await TeacherInvitation.findById(
      invitationId
    ).populate("center", "owner");

    if (!invitation || !invitation.center) {
      return res.status(404).json({
        success: false,
        message: "Invitation not found."
      });
    }

    if (invitation.center.owner.toString() !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message: "You do not own this center."
      });
    }

    if (invitation.status !== "pending") {
      return res.status(400).json({
        success: false,
        message: "Only pending invitations can be cancelled."
      });
    }

    invitation.status = "cancelled";
    await invitation.save();

    return res.status(200).json({
      success: true,
      message: "Teacher invitation cancelled successfully.",
      data: {
        invitation
      }
    });
  } catch (error) {
    console.error("Cancel Teacher Invitation Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to cancel teacher invitation."
    });
  }
};

// ============================================
// GET CENTER TEACHERS
// ============================================

const getCenterTeachers = async (req, res) => {
  try {
    const { centerId } = req.params;

    if (!mongoose.isValidObjectId(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    const center = await Center.findById(centerId);

    if (!center) {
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

    const teacherRelationships = await CenterTeacher.find({
      center: centerId,
      status: "active"
    })
      .populate(
        "teacher",
        "fullName email phone avatar isActive"
      )
      .populate("assignedBy", "fullName email")
      .sort({ joinedAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Center teachers retrieved successfully.",
      data: {
        teachers: teacherRelationships,
        totalTeachers: teacherRelationships.length
      }
    });
  } catch (error) {
    console.error("Get Center Teachers Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center teachers."
    });
  }
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  createTeacherInvitation,
  getCenterInvitations,
  getMyTeacherInvitations,
  respondToTeacherInvitation,
  cancelTeacherInvitation,
  getCenterTeachers
};
