
const uploadToCloudinary = require("../utils/uploadToCloudinary");

// ============================================
// UPLOAD SINGLE FILE
// ============================================

const uploadSingleFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a file to upload."
      });
    }

    const resourceType = req.file.mimetype.startsWith("image/")
      ? "image"
      : "raw";

    const uploadedFile = await uploadToCloudinary(
      req.file.buffer,
      {
        folder: "eduora/uploads",
        resourceType
      }
    );

    return res.status(201).json({
      success: true,
      message: "File uploaded successfully.",
      data: {
        ...uploadedFile,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size
      }
    });
  } catch (error) {
    console.error("Single file upload error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to upload file."
    });
  }
};

// ============================================
// UPLOAD MULTIPLE FILES
// ============================================

const uploadMultipleFiles = async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please select at least one file to upload."
      });
    }

    const uploadedFiles = await Promise.all(
      req.files.map(async (file) => {
        const resourceType = file.mimetype.startsWith("image/")
          ? "image"
          : "raw";

        const uploadedFile = await uploadToCloudinary(
          file.buffer,
          {
            folder: "eduora/uploads",
            resourceType
          }
        );

        return {
          ...uploadedFile,
          originalName: file.originalname,
          mimeType: file.mimetype,
          size: file.size
        };
      })
    );

    return res.status(201).json({
      success: true,
      message: "Files uploaded successfully.",
      count: uploadedFiles.length,
      data: uploadedFiles
    });
  } catch (error) {
    console.error("Multiple files upload error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to upload files."
    });
  }
};

module.exports = {
  uploadSingleFile,
  uploadMultipleFiles
};
