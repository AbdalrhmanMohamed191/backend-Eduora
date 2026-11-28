
const mongoose = require("mongoose");
const Center = require("../models/Center");
const User = require("../models/User");

const allowedSubjects = [
  "chemistry",
  "mathematics",
  "arabic",
  "biology",
  "physics",
  "english",
  "other"
];

const editableFields = [
  "name",
  "description",
  "contactPhone",
  "contactEmail",
  "address"
];

// ======================================
// HELPERS
// ======================================

const isValidObject = (value) => {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
};

const handleValidationError = (error, res) => {
  if (error.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: "Validation failed.",
      errors: Object.values(error.errors).map(
        (item) => item.message
      )
    });
  }

  return null;
};

// ======================================
// CREATE CENTER
// ======================================
// POST /api/v1/centers
// centerOwner only
// ======================================

const createCenter = async (req, res) => {
  try {
    if (!isValidObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body."
      });
    }

    const allowedFields = [
      "name",
      "description",
      "contactPhone",
      "contactEmail",
      "address",
      "subjects"
    ];

    const invalidFields = Object.keys(req.body).filter(
      (field) => !allowedFields.includes(field)
    );

    if (invalidFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "You cannot provide these fields.",
        errors: invalidFields
      });
    }

    const {
      name,
      description,
      contactPhone,
      contactEmail,
      address,
      subjects = []
    } = req.body;

    if (
      typeof name !== "string" ||
      name.trim().length < 3 ||
      name.trim().length > 150
    ) {
      return res.status(400).json({
        success: false,
        message: "Center name must be between 3 and 150 characters."
      });
    }

    if (
      typeof contactPhone !== "string" ||
      !contactPhone.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Contact phone is required."
      });
    }

    if (
      !isValidObject(address) ||
      typeof address.city !== "string" ||
      !address.city.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid address with city is required."
      });
    }

    if (
      !Array.isArray(subjects) ||
      !subjects.every((subject) =>
        allowedSubjects.includes(subject)
      ) ||
      new Set(subjects).size !== subjects.length
    ) {
      return res.status(400).json({
        success: false,
        message: "One or more subjects are invalid or duplicated."
      });
    }

    if (
      contactEmail !== undefined &&
      contactEmail !== null &&
      contactEmail !== "" &&
      (
        typeof contactEmail !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid contact email."
      });
    }

    if (
      description !== undefined &&
      typeof description !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Description must be a string."
      });
    }

    const owner = await User.findById(req.user.userId)
      .select("_id role isActive");

    if (
      !owner ||
      owner.role !== "centerOwner" ||
      !owner.isActive
    ) {
      return res.status(403).json({
        success: false,
        message: "Only active center owners can create centers."
      });
    }

    const center = await Center.create({
      name: name.trim(),
      description:
        typeof description === "string"
          ? description.trim()
          : "",
      owner: owner._id,
      contactPhone: contactPhone.trim(),
      contactEmail: contactEmail?.trim() || null,
      address,
      subjects
    });

    return res.status(201).json({
      success: true,
      message: "Center created successfully and is waiting for admin approval.",
      data: { center }
    });

  } catch (error) {
    console.error("Create Center Error:", error);

    const validationResponse = handleValidationError(
      error,
      res
    );

    if (validationResponse) return validationResponse;

    return res.status(500).json({
      success: false,
      message: "Failed to create center."
    });
  }
};

// ======================================
// GET MY CENTERS
// ======================================
// GET /api/v1/centers/my-centers
// centerOwner only
// ======================================

const getMyCenters = async (req, res) => {
  try {
    const page = Math.max(
      parseInt(req.query.page, 10) || 1,
      1
    );

    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 10, 1),
      100
    );

    const skip = (page - 1) * limit;

    const filter = {
      owner: req.user.userId
    };

    const [centers, totalCenters] = await Promise.all([
      Center.find(filter)
        .populate("teachers", "fullName email phone avatar")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Center.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      message: "Your centers retrieved successfully.",
      data: {
        centers,
        pagination: {
          currentPage: page,
          limit,
          totalCenters,
          totalPages: Math.ceil(totalCenters / limit),
          hasNextPage: page < Math.ceil(totalCenters / limit),
          hasPreviousPage: page > 1
        }
      }
    });

  } catch (error) {
    console.error("Get My Centers Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve your centers."
    });
  }
};

// ======================================
// GET ALL CENTERS
// ======================================
// GET /api/v1/centers
// Admin only
// ======================================

const getAllCenters = async (req, res) => {
  try {
    const page = Math.max(
      parseInt(req.query.page, 10) || 1,
      1
    );

    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 10, 1),
      100
    );

    const skip = (page - 1) * limit;

    const { search, status } = req.query;

    const filter = {};

    if (search && search.trim()) {
      const escapedSearch = search.trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.name = {
        $regex: escapedSearch,
        $options: "i"
      };
    }

    const allowedStatuses = [
      "pending",
      "approved",
      "rejected",
      "suspended"
    ];

    if (status) {
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid center status."
        });
      }

      filter.status = status;
    }

    const [centers, totalCenters] = await Promise.all([
      Center.find(filter)
        .populate("owner", "fullName email phone")
        .populate("teachers", "fullName email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Center.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      message: "Centers retrieved successfully.",
      data: {
        centers,
        pagination: {
          currentPage: page,
          limit,
          totalCenters,
          totalPages: Math.ceil(totalCenters / limit),
          hasNextPage: page < Math.ceil(totalCenters / limit),
          hasPreviousPage: page > 1
        }
      }
    });

  } catch (error) {
    console.error("Get All Centers Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve centers."
    });
  }
};

// ======================================
// GET CENTER BY ID
// ======================================
// GET /api/v1/centers/:centerId
// Admin or center owner of this center
// ======================================

const getCenterById = async (req, res) => {
  try {
    const { centerId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    const center = await Center.findById(centerId)
      .populate("owner", "fullName email phone")
      .populate("teachers", "fullName email phone avatar");

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center not found."
      });
    }

    const isAdmin = req.user.role === "admin";

    const isOwner =
      center.owner._id.toString() === req.user.userId;

    if (!isAdmin && !isOwner) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view this center."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Center retrieved successfully.",
      data: { center }
    });

  } catch (error) {
    console.error("Get Center By ID Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center."
    });
  }
};

// ======================================
// UPDATE MY CENTER
// ======================================
// PATCH /api/v1/centers/:centerId
// centerOwner only
// Subjects are managed through subject routes.
// ======================================


const updateMyCenter = async (req, res) => {
  try {
    const { centerId } = req.params;

    // Validate Center ID
    if (!mongoose.Types.ObjectId.isValid(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    // Validate request body
    if (!isValidObject(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body."
      });
    }

    const requestedFields = Object.keys(req.body);

    // Validate editable fields
    const invalidFields = requestedFields.filter(
      (field) => !editableFields.includes(field)
    );

    if (invalidFields.length > 0) {
      return res.status(400).json({
        success: false,
        message:
          "You cannot update these fields. Manage subjects through the subjects endpoints.",
        errors: invalidFields
      });
    }

    if (requestedFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide at least one field to update."
      });
    }

    // Find center owned by current user
    const center = await Center.findOne({
      _id: centerId,
      owner: req.user.userId
    });

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center not found or you do not own this center."
      });
    }

    // Suspended centers cannot be updated
    if (center.status === "suspended") {
      return res.status(403).json({
        success: false,
        message: "Suspended centers cannot be updated."
      });
    }

    // Validate center name
    if (
      req.body.name !== undefined &&
      (
        typeof req.body.name !== "string" ||
        req.body.name.trim().length < 3 ||
        req.body.name.trim().length > 150
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Center name must be between 3 and 150 characters."
      });
    }

    // Validate contact phone
    if (
      req.body.contactPhone !== undefined &&
      (
        typeof req.body.contactPhone !== "string" ||
        !req.body.contactPhone.trim()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Contact phone is invalid."
      });
    }

    // Validate contact email
    if (
      req.body.contactEmail !== undefined &&
      req.body.contactEmail !== null &&
      req.body.contactEmail !== ""
    ) {
      if (
        typeof req.body.contactEmail !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
          req.body.contactEmail.trim()
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid contact email."
        });
      }
    }

    // Validate address
    if (req.body.address !== undefined) {
      if (
        !isValidObject(req.body.address) ||
        typeof req.body.address.city !== "string" ||
        !req.body.address.city.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "A valid address with city is required."
        });
      }
    }

    // Update allowed fields only
    for (const field of requestedFields) {
      const value = req.body[field];

      if (field === "name" || field === "contactPhone") {
        center[field] = value.trim();
      } else if (field === "description") {
        if (typeof value !== "string") {
          return res.status(400).json({
            success: false,
            message: "Description must be a string."
          });
        }

        center.description = value.trim();
      } else if (field === "contactEmail") {
        center.contactEmail = value?.trim() || null;
      } else if (field === "address") {
        center.address = {
          city: value.city.trim(),
          area: value.area?.trim() || "",
          street: value.street?.trim() || "",
          details: value.details?.trim() || ""
        };
      }
    }

    // IMPORTANT:
    // Do not change center.status here.
    // Approval status is managed by Admin only.

    await center.save();

    return res.status(200).json({
      success: true,
      message: "Center updated successfully.",
      data: {
        center
      }
    });

  } catch (error) {
    console.error("Update Center Error:", error);

    const validationResponse = handleValidationError(
      error,
      res
    );

    if (validationResponse) return validationResponse;

    return res.status(500).json({
      success: false,
      message: "Failed to update center."
    });
  }
};


// ======================================
// REVIEW CENTER
// ======================================
// PATCH /api/v1/centers/:centerId/review
// Admin only
// ======================================

const reviewCenter = async (req, res) => {
  try {
    const { centerId } = req.params;
    const { status, rejectionReason } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(centerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid center ID."
      });
    }

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be approved or rejected."
      });
    }

    if (
      status === "rejected" &&
      (
        typeof rejectionReason !== "string" ||
        !rejectionReason.trim()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason is required."
      });
    }

    const center = await Center.findById(centerId);

    if (!center) {
      return res.status(404).json({
        success: false,
        message: "Center not found."
      });
    }

    if (center.status === "suspended") {
      return res.status(400).json({
        success: false,
        message: "Suspended centers cannot be reviewed."
      });
    }

    const owner = await User.findById(center.owner)
      .select("_id role isActive");

    if (
      !owner ||
      owner.role !== "centerOwner" ||
      !owner.isActive
    ) {
      return res.status(400).json({
        success: false,
        message: "The center owner must have an active center owner account."
      });
    }

    center.status = status;

    if (status === "approved") {
      center.approvedAt = new Date();
      center.approvedBy = req.user.userId;
      center.rejectionReason = null;
    } else {
      center.approvedAt = null;
      center.approvedBy = null;
      center.rejectionReason = rejectionReason.trim();
    }

    await center.save();

    return res.status(200).json({
      success: true,
      message: `Center ${status} successfully.`,
      data: { center }
    });

  } catch (error) {
    console.error("Review Center Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to review center."
    });
  }
};


// ======================================
// DISCOVER CENTERS
// ======================================
// GET /api/v1/centers/discover
// Student only
// ======================================

const discoverCenters = async (req, res) => {
  try {
    const page = Math.max(
      1,
      Math.floor(Number(req.query.page) || 1)
    );

    const limit = Math.min(
      100,
      Math.max(1, Math.floor(Number(req.query.limit) || 12))
    );

    const skip = (page - 1) * limit;

    const { search, subject } = req.query;

    // Only approved and active centers
    const filter = {
      status: "approved",
      isActive: true
    };

    // Filter by subject
    if (subject) {
      if (typeof subject !== "string") {
        return res.status(400).json({
          success: false,
          message: "Invalid subject."
        });
      }

      const normalizedSubject = subject.trim().toLowerCase();

      if (!allowedSubjects.includes(normalizedSubject)) {
        return res.status(400).json({
          success: false,
          message: "Invalid subject."
        });
      }

      filter.subjects = normalizedSubject;
    }

    // Search by center name or location
    if (search) {
      if (
        typeof search !== "string" ||
        search.trim().length > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid search query."
        });
      }

      const safeSearch = search.trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      if (safeSearch) {
        filter.$or = [
          {
            name: {
              $regex: safeSearch,
              $options: "i"
            }
          },
          {
            "address.city": {
              $regex: safeSearch,
              $options: "i"
            }
          },
          {
            "address.area": {
              $regex: safeSearch,
              $options: "i"
            }
          }
        ];
      }
    }

    // Get active center owners
    const activeOwners = await User.find({
      role: "centerOwner",
      isActive: true
    }).distinct("_id");

    filter.owner = {
      $in: activeOwners
    };

    const [centers, total] = await Promise.all([
      Center.find(filter)
        .select(
          "name description logo coverImage address subjects contactPhone contactEmail createdAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Center.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      message: "Available centers retrieved successfully.",
      data: {
        centers,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit)
        }
      }
    });

  } catch (error) {
    console.error("Discover Centers Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to discover centers."
    });
  }
};


module.exports = {
  createCenter,
  getMyCenters,
  getAllCenters,
  getCenterById,
  updateMyCenter,
  reviewCenter,
  discoverCenters
};
