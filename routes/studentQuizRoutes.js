
const express = require("express");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/authorizeRoles");

const {
  getAvailableQuizzes,
  startQuiz,
  saveQuizAnswer,
  submitQuiz,
  getMyQuizAttempts,
  getQuizAttemptResult
} = require("../controller/studentQuizController");

router.use(protect);
router.use(authorizeRoles("student"));

router.get("/available", getAvailableQuizzes);

router.get("/my-attempts", getMyQuizAttempts);

router.post("/:quizId/start", startQuiz);

router.patch(
  "/attempts/:attemptId/answers",
  saveQuizAnswer
);

router.post(
  "/attempts/:attemptId/submit",
  submitQuiz
);

router.get(
  "/attempts/:attemptId/result",
  getQuizAttemptResult
);

module.exports = router;
