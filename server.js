const config = require("./config/env");

const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");

const connectDB = require("./config/database");

// ============================================
// ROUTES
// ============================================

const teacherStudentRoutes = require("./routes/teacherStudentRoutes");
const studentPostRoutes = require("./routes/studentPostRoutes");
const centerJoinRequestRoutes = require("./routes/centerJoinRequestRoutes");

// ============================================
// APP INITIALIZATION
// ============================================

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", config.trustProxy);

// ============================================
// SECURITY MIDDLEWARES
// ============================================

app.use(helmet());

// ============================================
// CORS CONFIGURATION
// ============================================

// ============================================
// CORS CONFIGURATION
// ============================================

app.use(
  cors({
    origin: true,
    credentials: true,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS"
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization"
    ],

    optionsSuccessStatus: 204
  })
);

// ============================================
// REQUEST PARSERS
// ============================================

app.use(express.json({ limit: "1mb" }));

app.use(
  express.urlencoded({
    extended: true,
    limit: "5mb"
  })
);

app.use(cookieParser());

// ============================================
// DATABASE CONNECTION
// ============================================

let dbConnectionPromise = null;

const ensureDatabaseConnection = async () => {
  if (dbConnectionPromise) {
    return dbConnectionPromise;
  }

  dbConnectionPromise = connectDB().catch((error) => {
    dbConnectionPromise = null;
    throw error;
  });

  return dbConnectionPromise;
};

// ============================================
// DATABASE MIDDLEWARE
// ============================================

app.use(async (req, res, next) => {
  try {
    await ensureDatabaseConnection();
    next();
  } catch (error) {
    console.error(
      "Database Connection Error:",
      error.message
    );

    return res.status(503).json({
      success: false,
      message: "Database connection failed."
    });
  }
});

// ============================================
// HEALTH CHECK
// ============================================

app.get("/", (req, res) => {
  return res.status(200).json({
    success: true,
    message: "Welcome to Eduora API",
    environment: config.nodeEnv
  });
});

// ============================================
// API TEST
// ============================================

app.get("/api/v1/test", (req, res) => {
  return res.status(200).json({
    success: true,
    message: "EDUORA-NEW-DEPLOYMENT-123",
    version: "v1"
  });
});

// ============================================
// AUTH ROUTES
// ============================================

app.use(
  "/api/v1/auth",
  require("./routes/authRoutes")
);

// ============================================
// USER ROUTES
// ============================================

app.use(
  "/api/v1/users",
  require("./routes/userRoutes")
);

// ============================================
// ADMIN ROUTES
// ============================================

app.use(
  "/api/v1/admin",
  require("./routes/adminRoutes")
);

// ============================================
// CENTER ROUTES
// ============================================

app.use(
  "/api/v1/centers",
  require("./routes/centerRoutes")
);

// ============================================
// TEACHER INVITATIONS
// ============================================

app.use(
  "/api/v1/teacher-invitations",
  require("./routes/teacherInvitationRoutes")
);

// ============================================
// STUDENT POSTS
// ============================================

app.use(
  "/api/v1/student-posts",
  studentPostRoutes
);

// ============================================
// TEACHER DASHBOARD
// ============================================

app.use(
  "/api/v1/teacher-dashboard",
  require("./routes/teacherDashboardRoutes")
);

// ============================================
// TEACHER POSTS
// ============================================

app.use(
  "/api/v1/teacher-posts",
  require("./routes/teacherPostRoutes")
);

// ============================================
// TEACHER LESSONS
// ============================================

app.use(
  "/api/v1/teacher-lessons",
  require("./routes/teacherLessonRoutes")
);

// ============================================
// TEACHER QUESTIONS
// ============================================

app.use(
  "/api/v1/teacher-questions",
  require("./routes/teacherQuestionRoutes")
);

// ============================================
// TEACHER QUIZZES
// ============================================

app.use(
  "/api/v1/teacher-quizzes",
  require("./routes/teacherQuizRoutes")
);

// ============================================
// STUDENT QUIZZES
// ============================================

app.use(
  "/api/v1/student-quizzes",
  require("./routes/studentQuizRoutes")
);

// ============================================
// TEACHER QUIZ RESULTS
// ============================================

app.use(
  "/api/v1/teacher-quiz-results",
  require("./routes/teacherQuizResultRoutes")
);

// ============================================
// STUDENT DASHBOARD
// ============================================

app.use(
  "/api/v1/student-dashboard",
  require("./routes/studentDashboardRoutes")
);

// ============================================
// STUDENT CONTENT
// ============================================

app.use(
  "/api/v1/student-content",
  require("./routes/studentContentRoutes")
);

// ============================================
// CENTER DASHBOARD
// ============================================

app.use(
  "/api/v1/center-dashboard",
  require("./routes/centerDashboardRoutes")
);

// ============================================
// NOTIFICATIONS
// ============================================

app.use(
  "/api/v1/notifications",
  require("./routes/notificationRoutes")
);

// ============================================
// UPLOADS
// ============================================

app.use(
  "/api/v1/uploads",
  require("./routes/uploadRoutes")
);

// ============================================
// CENTER CONTENT
// ============================================

app.use(
  "/api/v1/center-content",
  require("./routes/centerContentRoutes")
);

// ============================================
// TEACHER STUDENTS
// ============================================

app.use(
  "/api/v1/teacher-students",
  teacherStudentRoutes
);

// ============================================
// CENTER JOIN REQUESTS
// ============================================

app.use(
  "/api/v1/center-join-requests",
  centerJoinRequestRoutes
);

// ============================================
// NOT FOUND HANDLER
// ============================================

app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: "API route not found",
    path: req.originalUrl
  });
});

// ============================================
// GLOBAL ERROR HANDLER
// ============================================

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // Invalid JSON
  if (
    err instanceof SyntaxError &&
    err.status === 400 &&
    "body" in err
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON request body."
    });
  }

  // CORS error
  if (err.message === "Origin not allowed by CORS.") {
    return res.status(403).json({
      success: false,
      message: "Origin not allowed."
    });
  }

  const statusCode =
    err.statusCode || err.status || 500;

  console.error("SERVER ERROR:", {
    message: err.message,
    path: req.originalUrl,
    method: req.method
  });

  return res.status(statusCode).json({
    success: false,
    message: config.isProduction
      ? "Internal server error."
      : err.message
  });
});

// ============================================
// LOCAL SERVER
// ============================================

if (require.main === module) {
  const startServer = async () => {
    try {
      await ensureDatabaseConnection();

      const server = app.listen(config.port, () => {
        console.log("--------------------------------");
        console.log("Eduora API Started Successfully");
        console.log(`Environment: ${config.nodeEnv}`);
        console.log(`Port: ${config.port}`);
        console.log("--------------------------------");
      });

      const shutdown = (signal) => {
        console.log(
          `${signal} received. Closing server...`
        );

        server.close(async () => {
          try {
            const mongoose = require("mongoose");

            await mongoose.connection.close();

            process.exit(0);
          } catch (error) {
            console.error(
              "Shutdown Error:",
              error.message
            );

            process.exit(1);
          }
        });
      };

      process.on("SIGTERM", () => shutdown("SIGTERM"));
      process.on("SIGINT", () => shutdown("SIGINT"));

    } catch (error) {
      console.error(
        "Server startup failed:",
        error.message
      );

      process.exit(1);
    }
  };

  startServer();
}

// ============================================
// EXPORT APP
// ============================================

module.exports = app;
