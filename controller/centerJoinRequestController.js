
const mongoose = require("mongoose");

const Center = require("../models/Center");
const User = require("../models/User");
const CenterStudent = require("../models/CenterStudent");
const CenterJoinRequest = require("../models/CenterJoinRequest");

// ============================================
// STUDENT: REQUEST TO JOIN CENTER
// POST /api/v1/center-join-requests/:centerId
// ============================================

const requestToJoinCenter = async (req, res) => {
  try {
    const { centerId } = req.params;
    const studentId = req.user.userId;

    if (!mongoose.Types.ObjectId.isValid(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID"
      });
    }

    const student = await User.findOne({
      _id: studentId,
      role: "student",
      isActive: true
    });

    if (!student) {
      return res.status(403).json({
        success: false,
        message: "Active student account required"
      });
    }

    const center = await Center.findOne({
      _id: centerId,
      isActive: true,
      status: "approved"
    }).select("_id name");

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center not found or unavailable"
      });
    }

    const enrollment = await CenterStudent.findOne({
      center: centerId,
      student: studentId
    });

    if (enrollment && enrollment.status === "active") {
      return res.status(409).json({
        success: false,
        message: "You are already enrolled in this center"
      });
    }

    let joinRequest = await CenterJoinRequest.findOne({
      center: centerId,
      student: studentId
    });

    if (joinRequest && joinRequest.status === "pending") {
      return res.status(409).json({
        success: false,
        message: "You already have a pending request"
      });
    }

    if (joinRequest) {
      joinRequest.status = "pending";
      joinRequest.requestedAt = new Date();
      joinRequest.respondedAt = null;
      joinRequest.respondedBy = null;

      await joinRequest.save();
    } else {
      joinRequest = await CenterJoinRequest.create({
        center: centerId,
        student: studentId
      });
    }

    return res.status(201).json({
      success: true,
      message: "Center join request submitted successfully",
      data: {
        joinRequest
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A join request already exists"
      });
    }

    console.error("Request To Join Center Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit center join request"
    });
  }
};

// ============================================
// STUDENT: GET MY JOIN REQUESTS
// GET /api/v1/center-join-requests/my-requests
// ============================================

const getMyCenterJoinRequests = async (req, res) => {
  try {
    const studentId = req.user.userId;

    const requests = await CenterJoinRequest.find({
      student: studentId
    })
      .populate("center", "name logo coverImage")
      .sort({ requestedAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: {
        requests
      }
    });
  } catch (error) {
    console.error("Get My Center Requests Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center join requests"
    });
  }
};

// ============================================
// STUDENT: CANCEL PENDING REQUEST
// PATCH /api/v1/center-join-requests/:requestId/cancel
// ============================================

const cancelCenterJoinRequest = async (req, res) => {
  try {
    const { requestId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request ID"
      });
    }

    const joinRequest = await CenterJoinRequest.findOne({
      _id: requestId,
      student: req.user.userId,
      status: "pending"
    });

    if (!joinRequest) {
      return res.status(404).json({
        success: false,
        message: "Pending join request not found"
      });
    }

    joinRequest.status = "cancelled";
    joinRequest.respondedAt = new Date();
    joinRequest.respondedBy = req.user.userId;

    await joinRequest.save();

    return res.status(200).json({
      success: true,
      message: "Center join request cancelled successfully"
    });
  } catch (error) {
    console.error("Cancel Center Request Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to cancel center join request"
    });
  }
};

// ============================================
// CENTER OWNER: GET CENTER JOIN REQUESTS
// GET /api/v1/center-join-requests/centers/:centerId
// ============================================

const getCenterJoinRequests = async (req, res) => {
  try {
    const { centerId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID"
      });
    }

    const center = await Center.findOne({
      _id: centerId,
      owner: req.user.userId,
      isActive: true,
      status: "approved"
    });

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center not found or you do not have access"
      });
    }

    const page = Math.max(1, Number(req.query.page) || 1);

    const limit = Math.min(
      100,
      Math.max(1, Number(req.query.limit) || 20)
    );

    const filter = {
      center: centerId
    };

    if (req.query.status) {
      if (
        !["pending", "approved", "rejected", "cancelled"].includes(
          req.query.status
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid request status"
        });
      }

      filter.status = req.query.status;
    }

    const [requests, total] = await Promise.all([
      CenterJoinRequest.find(filter)
        .populate("student", "fullName email phone avatar")
        .populate("respondedBy", "fullName")
        .sort({ requestedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      CenterJoinRequest.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      data: {
        requests,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error("Get Center Join Requests Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center join requests"
    });
  }
};

// ============================================
// CENTER OWNER: RESPOND TO JOIN REQUEST
// PATCH /api/v1/center-join-requests/centers/:centerId/:requestId
// ============================================

const respondToCenterJoinRequest = async (req, res) => {
  try {
    const { centerId, requestId } = req.params;
    const { status } = req.body;

    if (
      !mongoose.Types.ObjectId.isValid(centerId) ||
      !mongoose.Types.ObjectId.isValid(requestId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid center or request ID"
      });
    }

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be approved or rejected"
      });
    }

    const center = await Center.findOne({
      _id: centerId,
      owner: req.user.userId,
      isActive: true,
      status: "approved"
    });

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center not found or you do not have access"
      });
    }

    const joinRequest = await CenterJoinRequest.findOne({
      _id: requestId,
      center: centerId,
      status: "pending"
    });

    if (!joinRequest) {
      return res.status(404).json({
        success: false,
        message: "Pending join request not found"
      });
    }

    if (status === "approved") {
      const student = await User.findOne({
        _id: joinRequest.student,
        role: "student",
        isActive: true
      });

      if (!student) {
        return res.status(400).json({
          success: false,
          message: "Student account is inactive or unavailable"
        });
      }

      let enrollment = await CenterStudent.findOne({
        center: centerId,
        student: joinRequest.student
      });

      if (enrollment) {
        enrollment.status = "active";
        enrollment.enrolledBy = req.user.userId;
        enrollment.enrolledAt = new Date();
        enrollment.removedAt = null;
        enrollment.removedBy = null;

        await enrollment.save();
      } else {
        await CenterStudent.create({
          center: centerId,
          student: joinRequest.student,
          enrolledBy: req.user.userId
        });
      }
    }

    joinRequest.status = status;
    joinRequest.respondedAt = new Date();
    joinRequest.respondedBy = req.user.userId;

    await joinRequest.save();

    return res.status(200).json({
      success: true,
      message: `Center join request ${status} successfully`,
      data: {
        joinRequest
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Student enrollment already exists"
      });
    }

    console.error("Respond To Center Request Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to respond to center join request"
    });
  }
};

module.exports = {
  requestToJoinCenter,
  getMyCenterJoinRequests,
  cancelCenterJoinRequest,
  getCenterJoinRequests,
  respondToCenterJoinRequest
};
