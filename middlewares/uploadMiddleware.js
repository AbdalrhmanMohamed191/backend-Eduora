
const multer = require("multer");

// ============================================
// STORAGE
// ============================================

const storage = multer.memoryStorage();

// ============================================
// ALLOWED FILE TYPES
// ============================================

const allowedMimeTypes = [
  // Images
  "image/jpeg",
  "image/png",
  "image/webp",

  // PDF
  "application/pdf",

  // Documents
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",

  // Excel
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",

  // PowerPoint
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation"
];

const allowedVideoMimeTypes = [
  "video/mp4",
  "video/webm",
  "video/quicktime"
];

// ============================================
// FILE FILTERS
// ============================================

const fileFilter = (req, file, callback) => {
  if (!allowedMimeTypes.includes(file.mimetype)) {
    const error = new Error(
      "Invalid file type. Only images, PDF and Office documents are allowed."
    );

    error.status = 400;
    return callback(error, false);
  }

  callback(null, true);
};

const videoFileFilter = (req, file, callback) => {
  if (!allowedVideoMimeTypes.includes(file.mimetype)) {
    const error = new Error(
      "Only MP4, WebM and MOV videos are allowed."
    );

    error.status = 400;
    return callback(error, false);
  }

  callback(null, true);
};

// ============================================
// MULTER CONFIGURATIONS
// ============================================

// Regular files: images and documents
const upload = multer({
  storage,
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB
    files: 5
  },
  fileFilter
});

// Videos
const videoUpload = multer({
  storage,
  limits: {
    fileSize: 1024 * 1024 * 1024, // 1 GB
    files: 1
  },
  fileFilter: videoFileFilter
});

// ============================================
// MULTER ERROR HANDLER
// ============================================

const handleUpload = (uploadMiddleware, type = "file") => {
  return (req, res, next) => {
    uploadMiddleware(req, res, (error) => {
      if (!error) {
        return next();
      }

      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
          error.status = 413;
          error.message =
            type === "video"
              ? "Video size must not exceed 1 GB."
              : "File size must not exceed 15 MB.";
        } else if (error.code === "LIMIT_FILE_COUNT") {
          error.status = 400;
          error.message =
            type === "video"
              ? "You can upload only one video."
              : "You can upload a maximum of 5 files.";
        } else {
          error.status = 400;
        }
      }

      next(error);
    });
  };
};

// ============================================
// UPLOAD SINGLE FILE
// ============================================

const uploadSingle = (fieldName) => {
  return handleUpload(upload.single(fieldName));
};

// ============================================
// UPLOAD MULTIPLE FILES
// ============================================

const uploadMultiple = (fieldName, maxCount = 5) => {
  return handleUpload(upload.array(fieldName, maxCount));
};

// ============================================
// UPLOAD MULTIPLE FIELDS
// ============================================

const uploadFields = (fields) => {
  return handleUpload(upload.fields(fields));
};

// ============================================
// UPLOAD SINGLE VIDEO
// ============================================

const uploadVideoSingle = (fieldName = "video") => {
  return handleUpload(
    videoUpload.single(fieldName),
    "video"
  );
};


// ============================================
// DYNAMIC IMAGE UPLOAD (CENTERS)
// ============================================

const centerImageUpload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB per image
    files: 50
  },
  fileFilter: (req, file, callback) => {
    const imageTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!imageTypes.includes(file.mimetype)) {
      const error = new Error(
        "Center files must be JPG, PNG or WEBP images."
      );

      error.status = 400;
      return callback(error, false);
    }

    callback(null, true);
  }
});

const uploadCenterImages = handleUpload(
  centerImageUpload.any()
);


// ============================================
// EXPORTS
// ============================================

module.exports = {
  uploadSingle,
  uploadMultiple,
  uploadFields,
  uploadVideoSingle,
  uploadCenterImages
};
