
const cloudinary = require("../config/cloudinary");

// ============================================
// UPLOAD FILE TO CLOUDINARY
// ============================================

const uploadToCloudinary = async (
  fileBuffer,
  options = {}
) => {
  try {
    if (!fileBuffer || !Buffer.isBuffer(fileBuffer)) {
      throw new Error("A valid file buffer is required.");
    }

    const {
      folder = "eduora",
      resourceType = "auto",
      publicId,
      format
    } = options;

    const uploadOptions = {
      folder,
      resource_type: resourceType,
      use_filename: false,
      unique_filename: true,
      overwrite: false
    };

    if (publicId) {
      uploadOptions.public_id = publicId;
    }

    if (format) {
      uploadOptions.format = format;
    }

    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        uploadOptions,
        (error, uploadedFile) => {
          if (error) {
            return reject(error);
          }

          resolve(uploadedFile);
        }
      ).end(fileBuffer);
    });

    return {
      publicId: result.public_id,
      url: result.secure_url,
      resourceType: result.resource_type,
      format: result.format,
      bytes: result.bytes,
      width: result.width || null,
      height: result.height || null
    };
  } catch (error) {
     console.error("CLOUDINARY FULL ERROR:", {
    message: error.message,
    http_code: error.http_code,
    name: error.name,
    response: error.error
  });
    throw new Error(`Cloudinary upload failed: ${error.message}`);
  }
};

module.exports = uploadToCloudinary;
