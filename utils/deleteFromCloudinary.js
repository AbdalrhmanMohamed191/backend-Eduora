
const cloudinary = require("../config/cloudinary");

// ============================================
// DELETE FILE FROM CLOUDINARY
// ============================================

const deleteFromCloudinary = async (
  publicId,
  resourceType = "image"
) => {
  try {
    if (!publicId || typeof publicId !== "string") {
      throw new Error("A valid Cloudinary public ID is required.");
    }

    const allowedResourceTypes = [
      "image",
      "video",
      "raw"
    ];

    if (!allowedResourceTypes.includes(resourceType)) {
      throw new Error("Invalid Cloudinary resource type.");
    }

    const result = await cloudinary.uploader.destroy(
      publicId,
      {
        resource_type: resourceType,
        invalidate: true
      }
    );

    if (result.result !== "ok" && result.result !== "not found") {
      throw new Error("Cloudinary could not delete the file.");
    }

    return {
      success: true,
      result: result.result,
      publicId
    };
  } catch (error) {
    throw new Error(`Cloudinary deletion failed: ${error.message}`);
  }
};

module.exports = deleteFromCloudinary;
