
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  getQuizAttempts,
  getQuizAttemptDetails,
  gradeQuizAttempt,
  releaseQuizResults
} = require("../controller/teacherQuizResultController");

router.use(protect);
router.use(authorizeRoles("teacher"));

router.get("/:quizId", getQuizAttempts);

router.patch("/:quizId/release", releaseQuizResults);

router.get("/:quizId/:attemptId", getQuizAttemptDetails);

router.patch("/:quizId/:attemptId/grade", gradeQuizAttempt);

module.exports = router;
