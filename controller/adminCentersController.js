
const mongoose = require("mongoose");

const Center = require("../models/Center");
const User = require("../models/User");

const uploadToCloudinary = require("../utils/uploadToCloudinary");
const cloudinary = require("../config/cloudinary");
// const uploadCenterImages = require("../middlewares/uploadMiddleware").uploadCenterImages;

// ==============================
// ADMIN CREATE CENTER
// POST /api/v1/centers/admin
// ==============================
const adminCreateCenter = async (req, res) => {
  try {
    const {
      owner,
      name,
      description,
      contactPhone,
      contactEmail,
      address,
      subjects
    } = req.body;

    // ==============================
    // VALIDATE OWNER ID
    // ==============================
    if (!owner || !mongoose.isValidObjectId(owner)) {
      return res.status(400).json({
        success: false,
        message: "A valid center owner ID is required."
      });
    }

    // ==============================
    // CHECK CENTER OWNER
    // ==============================
    const centerOwner = await User.findById(owner);

    if (!centerOwner) {
      return res.status(404).json({
        success: false,
        message: "Center owner account not found."
      });
    }

    if (centerOwner.role !== "centerOwner") {
      return res.status(400).json({
        success: false,
        message: "Selected user is not a center owner."
      });
    }

    if (!centerOwner.isActive) {
      return res.status(400).json({
        success: false,
        message: "Cannot assign an inactive account as center owner."
      });
    }

    // ==============================
    // VALIDATE REQUIRED FIELDS
    // ==============================
    if (!name || typeof name !== "string" || name.trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: "Center name must be at least 3 characters."
      });
    }

    if (name.trim().length > 150) {
      return res.status(400).json({
        success: false,
        message: "Center name cannot exceed 150 characters."
      });
    }

    if (
      !contactPhone ||
      typeof contactPhone !== "string" ||
      !contactPhone.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Contact phone is required."
      });
    }

    if (!address || typeof address !== "object" || Array.isArray(address)) {
      return res.status(400).json({
        success: false,
        message: "Center address is required."
      });
    }

    if (!address.city || !address.city.trim()) {
      return res.status(400).json({
        success: false,
        message: "Center city is required."
      });
    }

    // ==============================
    // VALIDATE EMAIL
    // ==============================
    let normalizedEmail = null;

    if (contactEmail && contactEmail.trim()) {
      normalizedEmail = contactEmail.trim().toLowerCase();

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!emailRegex.test(normalizedEmail)) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid contact email."
        });
      }
    }

    // ==============================
    // VALIDATE SUBJECTS
    // ==============================
    const allowedSubjects = [
      "chemistry",
      "mathematics",
      "arabic",
      "biology",
      "physics",
      "english",
      "other"
    ];

    const centerSubjects = subjects || [];

    if (!Array.isArray(centerSubjects)) {
      return res.status(400).json({
        success: false,
        message: "Subjects must be an array."
      });
    }

    const invalidSubjects = centerSubjects.filter(
      (subject) => !allowedSubjects.includes(subject)
    );

    if (invalidSubjects.length > 0) {
      return res.status(400).json({
        success: false,
        message: "One or more subjects are invalid.",
        invalidSubjects
      });
    }

    // ==============================
    // CREATE CENTER
    // ==============================
    const center = await Center.create({
      owner: centerOwner._id,
      name: name.trim(),
      description: description?.trim() || "",
      contactPhone: contactPhone.trim(),
      contactEmail: normalizedEmail,

      address: {
        city: address.city.trim(),
        area: address.area?.trim() || "",
        street: address.street?.trim() || "",
        details: address.details?.trim() || ""
      },

      subjects: centerSubjects,

      // Admin-created centers are approved immediately
      status: "approved",
      isActive: true,

      approvedAt: new Date(),
      approvedBy: req.user.userId
    });

    // ==============================
    // POPULATE OWNER
    // ==============================
    await center.populate(
      "owner",
      "fullName email phone avatar role"
    );

    await center.populate(
      "approvedBy",
      "fullName email"
    );

    return res.status(201).json({
      success: true,
      message: "Center created successfully.",
      data: {
        center
      }
    });

  } catch (error) {
    console.error("Admin Create Center Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create center."
    });
  }
};


// ==============================
// GET CENTER OWNERS
// GET /api/v1/centers/admin/owners
// ==============================
const getCenterOwners = async (req, res) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);

    const limit = Math.min(
      Math.max(Number(req.query.limit) || 10, 1),
      100
    );

    const skip = (page - 1) * limit;

    const filter = {
      role: "centerOwner",
      isActive: true
    };

    if (req.query.search?.trim()) {
      const search = req.query.search.trim();

      const escapedSearch = search.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.$or = [
        { fullName: { $regex: escapedSearch, $options: "i" } },
        { email: { $regex: escapedSearch, $options: "i" } }
      ];
    }

    const [owners, totalOwners] = await Promise.all([
      User.find(filter)
        .select("fullName email phone avatar role isActive")
        .sort({ fullName: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      User.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(totalOwners / limit);

    return res.status(200).json({
      success: true,
      message: "Center owners retrieved successfully.",
      data: {
        owners,
        pagination: {
          currentPage: page,
          limit,
          totalOwners,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1
        }
      }
    });
  } catch (error) {
    console.error("Get Center Owners Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve center owners."
    });
  }
};


// ============================================
// ADMIN CREATE CENTER OWNER WITH MULTIPLE CENTERS
// POST /api/v1/centers/admin/create-owner-with-centers
// ============================================

const adminCreateOwnerWithCenters = async (req, res) => {
  let createdOwner = null;
  const createdCenterIds = [];
  const uploadedAssets = [];

  try {
    // ------------------------------------------
    // PARSE FORM DATA
    // ------------------------------------------

    let ownerData;
    let centersData;

    try {
      ownerData =
        typeof req.body.owner === "string"
          ? JSON.parse(req.body.owner)
          : req.body.owner;

      centersData =
        typeof req.body.centers === "string"
          ? JSON.parse(req.body.centers)
          : req.body.centers;
    } catch {
      return res.status(400).json({
        success: false,
        message: "Invalid owner or centers data."
      });
    }

    // ------------------------------------------
    // VALIDATE OWNER
    // ------------------------------------------

    const fullName =
      typeof ownerData?.fullName === "string"
        ? ownerData.fullName.trim()
        : "";

    const email =
      typeof ownerData?.email === "string"
        ? ownerData.email.trim().toLowerCase()
        : "";

    const phone =
      typeof ownerData?.phone === "string"
        ? ownerData.phone.trim()
        : "";

    const password =
      typeof ownerData?.password === "string"
        ? ownerData.password
        : "";

    if (!fullName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Owner name, email and password are required."
      });
    }

    if (fullName.length < 3 || fullName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Owner name must be between 3 and 100 characters."
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid owner email."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters."
      });
    }

    if (phone.length > 20) {
      return res.status(400).json({
        success: false,
        message: "Owner phone number is too long."
      });
    }

    // ------------------------------------------
    // VALIDATE CENTERS
    // ------------------------------------------

    if (!Array.isArray(centersData) || centersData.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one center is required."
      });
    }

    if (centersData.length > 25) {
      return res.status(400).json({
        success: false,
        message: "You can create a maximum of 25 centers per request."
      });
    }

    const allowedSubjects = [
      "chemistry",
      "mathematics",
      "arabic",
      "biology",
      "physics",
      "english",
      "other"
    ];

    for (let index = 0; index < centersData.length; index++) {
      const center = centersData[index];

      if (
        !center.name ||
        typeof center.name !== "string" ||
        center.name.trim().length < 3 ||
        center.name.trim().length > 150
      ) {
        return res.status(400).json({
          success: false,
          message: `Center ${index + 1}: Name must be between 3 and 150 characters.`
        });
      }

      if (
        !center.contactPhone ||
        typeof center.contactPhone !== "string" ||
        !center.contactPhone.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: `Center ${index + 1}: Contact phone is required.`
        });
      }

      if (
        !center.address ||
        typeof center.address !== "object" ||
        Array.isArray(center.address) ||
        typeof center.address.city !== "string" ||
        !center.address.city.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: `Center ${index + 1}: A valid city is required.`
        });
      }

      if (
        center.contactEmail &&
        typeof center.contactEmail !== "string"
      ) {
        return res.status(400).json({
          success: false,
          message: `Center ${index + 1}: Invalid contact email.`
        });
      }

      if (center.contactEmail?.trim()) {
        const centerEmail = center.contactEmail.trim();

        if (!emailRegex.test(centerEmail)) {
          return res.status(400).json({
            success: false,
            message: `Center ${index + 1}: Invalid contact email.`
          });
        }
      }

      const subjects = center.subjects || [];

      if (!Array.isArray(subjects)) {
        return res.status(400).json({
          success: false,
          message: `Center ${index + 1}: Subjects must be an array.`
        });
      }

      const invalidSubjects = subjects.filter(
        (subject) => !allowedSubjects.includes(subject)
      );

      if (invalidSubjects.length > 0) {
        return res.status(400).json({
          success: false,
          message: `Center ${index + 1}: Invalid subjects.`,
          invalidSubjects
        });
      }
    }

    // ------------------------------------------
    // VALIDATE FILE FIELDS
    // ------------------------------------------

    const files = req.files || [];
    const allowedFileFields = new Set();

    centersData.forEach((center, index) => {
      allowedFileFields.add(`center_${index}_logo`);
      allowedFileFields.add(`center_${index}_coverImage`);
    });

    for (const file of files) {
      if (!allowedFileFields.has(file.fieldname)) {
        return res.status(400).json({
          success: false,
          message: `Unexpected image field: ${file.fieldname}`
        });
      }
    }

    // ------------------------------------------
    // CHECK DUPLICATE EMAIL
    // ------------------------------------------

    const existingOwner = await User.findOne({ email });

    if (existingOwner) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered."
      });
    }

    // ------------------------------------------
    // CREATE CENTER OWNER
    // ------------------------------------------

    createdOwner = await User.create({
      fullName,
      email,
      phone: phone || undefined,
      password,
      role: "centerOwner",
      isEmailVerified: true,
      isActive: true
    });

    // ------------------------------------------
    // CREATE CENTERS
    // ------------------------------------------

    const createdCenters = [];

    for (let index = 0; index < centersData.length; index++) {
      const centerData = centersData[index];

      const logoFile = files.find(
        (file) => file.fieldname === `center_${index}_logo`
      );

      const coverFile = files.find(
        (file) => file.fieldname === `center_${index}_coverImage`
      );

      let logo;
      let coverImage;

      // Upload logo
      if (logoFile) {
        const uploadedLogo = await uploadToCloudinary(
          logoFile.buffer,
          {
            folder: "eduora/centers/logos",
            resourceType: "image"
          }
        );

        uploadedAssets.push(uploadedLogo.publicId);

        logo = {
          publicId: uploadedLogo.publicId,
          url: uploadedLogo.url
        };
      }

      // Upload cover image
      if (coverFile) {
        const uploadedCover = await uploadToCloudinary(
          coverFile.buffer,
          {
            folder: "eduora/centers/covers",
            resourceType: "image"
          }
        );

        uploadedAssets.push(uploadedCover.publicId);

        coverImage = {
          publicId: uploadedCover.publicId,
          url: uploadedCover.url
        };
      }

      const centerPayload = {
        owner: createdOwner._id,

        name: centerData.name.trim(),
        description:
          typeof centerData.description === "string"
            ? centerData.description.trim()
            : "",

        contactPhone: centerData.contactPhone.trim(),

        contactEmail: centerData.contactEmail?.trim()
          ? centerData.contactEmail.trim().toLowerCase()
          : null,

        address: {
          city: centerData.address.city.trim(),
          area: centerData.address.area?.trim() || "",
          street: centerData.address.street?.trim() || "",
          details: centerData.address.details?.trim() || ""
        },

        subjects: centerData.subjects || [],

        status: "approved",
        isActive: true,

        approvedAt: new Date(),
        approvedBy: req.user.userId
      };

      if (logo) {
        centerPayload.logo = logo;
      }

      if (coverImage) {
        centerPayload.coverImage = coverImage;
      }

      const center = await Center.create(centerPayload);

      createdCenterIds.push(center._id);
      createdCenters.push(center);
    }

    // ------------------------------------------
    // POPULATE RESPONSE
    // ------------------------------------------

    await Promise.all(
      createdCenters.map(async (center) => {
        await center.populate(
          "owner",
          "fullName email phone avatar role"
        );

        await center.populate(
          "approvedBy",
          "fullName email"
        );
      })
    );

    return res.status(201).json({
      success: true,
      message: "Center owner and centers created successfully.",
      data: {
        owner: {
          id: createdOwner._id,
          fullName: createdOwner.fullName,
          email: createdOwner.email,
          phone: createdOwner.phone,
          role: createdOwner.role,
          isActive: createdOwner.isActive,
          isEmailVerified: createdOwner.isEmailVerified
        },
        centers: createdCenters,
        totalCenters: createdCenters.length
      }
    });

  } catch (error) {
    console.error(
      "Admin Create Owner With Centers Error:",
      error
    );

    // ------------------------------------------
    // ROLLBACK DATABASE CHANGES
    // ------------------------------------------

    try {
      if (createdCenterIds.length > 0) {
        await Center.deleteMany({
          _id: { $in: createdCenterIds }
        });
      }

      if (createdOwner?._id) {
        await User.deleteOne({
          _id: createdOwner._id
        });
      }
    } catch (rollbackError) {
      console.error(
        "Database Rollback Error:",
        rollbackError
      );
    }

    // ------------------------------------------
    // ROLLBACK CLOUDINARY UPLOADS
    // ------------------------------------------

    for (const publicId of uploadedAssets) {
      try {
        await cloudinary.uploader.destroy(publicId, {
          resource_type: "image"
        });
      } catch (cloudinaryError) {
        console.error(
          "Cloudinary Rollback Error:",
          cloudinaryError.message
        );
      }
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered."
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create center owner and centers."
    });
  }
};


module.exports = {
  adminCreateCenter,
  getCenterOwners,
  adminCreateOwnerWithCenters
};
