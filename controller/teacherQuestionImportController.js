
const mongoose = require("mongoose");
const path = require("path");
const XLSX = require("xlsx");
const mammoth = require("mammoth");
const pdfParse = require("pdf-parse");

const TeacherQuestion = require("../models/TeacherQuestion");
const TeacherLesson = require("../models/TeacherLesson");
const CenterTeacher = require("../models/CenterTeacher");
const Center = require("../models/Center");

// ============================================
// CONSTANTS
// ============================================

const ALLOWED_SUBJECTS = [
  "chemistry",
  "mathematics",
  "arabic",
  "biology",
  "physics",
  "english",
  "other"
];

const ALLOWED_TYPES = [
  "mcq",
  "true_false",
  "short_answer",
  "essay"
];

const ALLOWED_DIFFICULTIES = ["easy", "medium", "hard"];
const ALLOWED_STATUSES = ["draft", "active", "archived"];

const MAX_QUESTIONS = 500;

// ============================================
// CENTER ACCESS
// ============================================

const validateCenterAccess = async (teacherId, centerId, subject) => {
  if (!mongoose.Types.ObjectId.isValid(centerId)) {
    return { valid: false, status: 400, message: "Invalid center ID." };
  }

  const relationship = await CenterTeacher.findOne({
    teacher: teacherId,
    center: centerId,
    status: "active"
  });

  if (!relationship) {
    return {
      valid: false,
      status: 403,
      message: "You are not an active teacher in this center."
    };
  }

  const center = await Center.findOne({
    _id: centerId,
    isActive: true,
    status: "approved"
  });

  if (!center) {
    return {
      valid: false,
      status: 404,
      message: "Center not found or not available."
    };
  }

  if (
    !center.subjects.includes(subject) ||
    !relationship.subjects.includes(subject)
  ) {
    return {
      valid: false,
      status: 403,
      message: "You are not assigned to teach this subject."
    };
  }

  return { valid: true };
};

// ============================================
// VALIDATE WORKSPACE
// ============================================

const validateWorkspace = async (teacherId, centerId, subject) => {
  if (!ALLOWED_SUBJECTS.includes(subject)) {
    return {
      valid: false,
      status: 400,
      message: "Invalid or missing subject."
    };
  }

  if (centerId) {
    return validateCenterAccess(teacherId, centerId, subject);
  }

  return { valid: true };
};

// ============================================
// NORMALIZE VALUES
// ============================================

const normalize = (value) =>
  String(value ?? "").trim();

const normalizeHeader = (value) =>
  normalize(value)
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

const parseBoolean = (value) => {
  const normalized = normalize(value).toLowerCase();

  return [
    "true",
    "1",
    "yes",
    "نعم",
    "صح",
    "صحيح"
  ].includes(normalized);
};

const normalizeType = (value) => {
  const type = normalize(value).toLowerCase();

  const types = {
    mcq: "mcq",
    multiplechoice: "mcq",
    "multiple choice": "mcq",
    اختيارمنمتعدد: "mcq",
    truefalse: "true_false",
    "true/false": "true_false",
    "true false": "true_false",
    صحوخطأ: "true_false",
    shortanswer: "short_answer",
    "short answer": "short_answer",
    اجابةقصيرة: "short_answer",
    essay: "essay",
    مقالي: "essay"
  };

  return types[type] || type;
};

const normalizeDifficulty = (value) => {
  const difficulty = normalize(value).toLowerCase();

  const values = {
    easy: "easy",
    سهل: "easy",
    medium: "medium",
    متوسط: "medium",
    hard: "hard",
    صعب: "hard"
  };

  return values[difficulty] || difficulty || "medium";
};

const normalizeStatus = (value) => {
  const status = normalize(value).toLowerCase();

  return ALLOWED_STATUSES.includes(status) ? status : "draft";
};

// ============================================
// PREPARE QUESTION
// ============================================

const prepareQuestion = (raw, index) => {
  const questionText = normalize(
    raw.questionText || raw.question || raw.text || raw["السؤال"]
  );

  const type = normalizeType(
    raw.type || raw["نوع السؤال"]
  );

  const difficulty = normalizeDifficulty(
    raw.difficulty || raw["الصعوبة"]
  );

  const status = normalizeStatus(
    raw.status || raw["الحالة"] || "draft"
  );

  const explanation = normalize(
    raw.explanation || raw["الشرح"]
  );

  const pointsValue = raw.points ?? raw["الدرجة"] ?? 1;
  const points = Number(pointsValue);

  let options = [];

  if (type === "mcq") {
  if (Array.isArray(raw.options)) {
    options = raw.options.map((option) => ({
      text: normalize(option.text),
      isCorrect: option.isCorrect === true
    }));
  } else {
    const optionValues = [
      raw.optionA ?? raw.A ?? raw["اختيار أ"],
      raw.optionB ?? raw.B ?? raw["اختيار ب"],
      raw.optionC ?? raw.C ?? raw["اختيار ج"],
      raw.optionD ?? raw.D ?? raw["اختيار د"]
    ];

    const correct = normalize(
      raw.correctAnswer || raw["الإجابة الصحيحة"]
    ).toUpperCase();

    options = optionValues
      .map((value, optionIndex) => ({
        text: normalize(value),
        isCorrect:
          ["A", "B", "C", "D"][optionIndex] === correct ||
          normalize(value) === normalize(raw.correctAnswer)
      }))
      .filter((option) => option.text);
  }
}

  let correctAnswer = normalize(
    raw.correctAnswer || raw["الإجابة الصحيحة"]
  );

  if (type === "true_false") {
    const answer = correctAnswer.toLowerCase();

    if (["صح", "صحيح", "yes", "1"].includes(answer)) {
      correctAnswer = "true";
    } else if (["خطأ", "خطا", "غلط", "no", "0"].includes(answer)) {
      correctAnswer = "false";
    }
  }

  const question = {
    questionText,
    type,
    options,
    correctAnswer:
      type === "mcq" || type === "essay"
        ? null
        : correctAnswer,
    explanation,
    difficulty,
    points,
    status
  };

  const errors = [];

  if (questionText.length < 3) {
    errors.push("Question text must contain at least 3 characters.");
  }

  if (questionText.length > 5000) {
    errors.push("Question text cannot exceed 5000 characters.");
  }

  if (!ALLOWED_TYPES.includes(type)) {
    errors.push("Invalid question type.");
  }

  if (!ALLOWED_DIFFICULTIES.includes(difficulty)) {
    errors.push("Invalid difficulty.");
  }

  if (!Number.isFinite(points) || points < 0.5) {
    errors.push("Points must be at least 0.5.");
  }

  if (type === "mcq") {
    if (options.length < 2) {
      errors.push("MCQ requires at least two options.");
    }

    if (options.some((option) => !option.text)) {
      errors.push("Every option must have text.");
    }

    if (options.filter((option) => option.isCorrect).length !== 1) {
      errors.push("MCQ must have exactly one correct option.");
    }
  }

  if (
    type === "true_false" &&
    !["true", "false"].includes(correctAnswer)
  ) {
    errors.push("True/False answer must be true or false.");
  }

  if (type === "short_answer" && !correctAnswer) {
    errors.push("Short answer requires a correct answer.");
  }

  if (type === "essay" && options.length > 0) {
    errors.push("Essay questions cannot have options.");
  }

  return {
    index,
    ...question,
    errors,
    valid: errors.length === 0
  };
};

// ============================================
// EXCEL / CSV PARSER
// ============================================

const parseSpreadsheet = (buffer) => {
  const workbook = XLSX.read(buffer, {
    type: "buffer",
    cellDates: false
  });

  const sheet = workbook.Sheets[workbook.SheetNames[0]];

  if (!sheet) {
    throw new Error("The uploaded spreadsheet is empty.");
  }

  const rows = XLSX.utils.sheet_to_json(sheet, {
    defval: "",
    raw: false
  });

  return rows.map((row, index) => {
    const normalizedRow = {};

    Object.entries(row).forEach(([key, value]) => {
      normalizedRow[normalizeHeader(key)] = value;
    });

    return {
      questionText:
        normalizedRow.questiontext ||
        normalizedRow.question ||
        normalizedRow.text ||
        normalizedRow["السؤال"],

      type:
        normalizedRow.type ||
        normalizedRow.questiontype ||
        normalizedRow["نوعالسؤال"],

      optionA:
        normalizedRow.optiona ||
        normalizedRow.a ||
        normalizedRow["اختيارأ"],

      optionB:
        normalizedRow.optionb ||
        normalizedRow.b ||
        normalizedRow["اختيارب"],

      optionC:
        normalizedRow.optionc ||
        normalizedRow.c ||
        normalizedRow["اختيارج"],

      optionD:
        normalizedRow.optiond ||
        normalizedRow.d ||
        normalizedRow["اختيارد"],

      correctAnswer:
        normalizedRow.correctanswer ||
        normalizedRow.answer ||
        normalizedRow["الإجابةالصحيحة"],

      explanation:
        normalizedRow.explanation ||
        normalizedRow["الشرح"],

      difficulty:
        normalizedRow.difficulty ||
        normalizedRow["الصعوبة"],

      points:
        normalizedRow.points ||
        normalizedRow["الدرجة"] ||
        1,

      status:
        normalizedRow.status ||
        normalizedRow["الحالة"] ||
        "draft",

      _row: index + 2
    };
  }).filter((row) => normalize(row.questionText));
};

// ============================================
// WORD / PDF TEXT PARSER
// ============================================

const parseDocumentText = (content) => {
  const blocks = content
    .split(/(?=^\s*(?:Q|QUESTION|سؤال)\s*[:：-])/gim)
    .map((block) => block.trim())
    .filter(Boolean);

  return blocks.map((block) => {
    const lines = block.split(/\r?\n/).map((line) => line.trim());

    const result = {
      questionText: "",
      type: "",
      optionA: "",
      optionB: "",
      optionC: "",
      optionD: "",
      correctAnswer: "",
      explanation: "",
      difficulty: "medium",
      points: 1,
      status: "draft"
    };

    for (const line of lines) {
      const match = line.match(
        /^(Q|QUESTION|سؤال|TYPE|نوع السؤال|A|B|C|D|CORRECT|ANSWER|الإجابة الصحيحة|EXPLANATION|الشرح|DIFFICULTY|الصعوبة|POINTS|الدرجة)\s*[:：-]\s*(.*)$/i
      );

      if (!match) {
        continue;
      }

      const key = match[1].toLowerCase();
      const value = match[2].trim();

      if (["q", "question", "سؤال"].includes(key)) {
        result.questionText = value;
      } else if (["type", "نوع السؤال"].includes(key)) {
        result.type = value;
      } else if (key === "a") {
        result.optionA = value;
      } else if (key === "b") {
        result.optionB = value;
      } else if (key === "c") {
        result.optionC = value;
      } else if (key === "d") {
        result.optionD = value;
      } else if (["correct", "answer", "الإجابة الصحيحة"].includes(key)) {
        result.correctAnswer = value;
      } else if (["explanation", "الشرح"].includes(key)) {
        result.explanation = value;
      } else if (["difficulty", "الصعوبة"].includes(key)) {
        result.difficulty = value;
      } else if (["points", "الدرجة"].includes(key)) {
        result.points = value;
      }
    }

    return result;
  }).filter((question) => question.questionText);
};

// ============================================
// READ UPLOADED FILE
// ============================================

const extractQuestionsFromFile = async (file) => {
  const extension = path.extname(file.originalname).toLowerCase();

  if ([".xlsx", ".xls", ".csv"].includes(extension)) {
    return parseSpreadsheet(file.buffer);
  }

  if (extension === ".docx") {
    const result = await mammoth.extractRawText({
      buffer: file.buffer
    });

    return parseDocumentText(result.value);
  }

  if (extension === ".pdf") {
    const result = await pdfParse(file.buffer);

    if (!result.text.trim()) {
      throw new Error(
        "This PDF contains no extractable text. Scanned PDFs require OCR."
      );
    }

    return parseDocumentText(result.text);
  }

  throw new Error("Unsupported file format.");
};

// ============================================
// PREVIEW IMPORT
// ============================================

const previewTeacherQuestionsImport = async (req, res) => {
  try {
    const file = req.file;
    const teacherId = req.user.userId;

    if (!file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a file."
      });
    }

    const centerId = req.body.centerId || null;
    const subject = req.body.subject;

    const workspaceValidation = await validateWorkspace(
      teacherId,
      centerId,
      subject
    );

    if (!workspaceValidation.valid) {
      return res.status(workspaceValidation.status).json({
        success: false,
        message: workspaceValidation.message
      });
    }

    const rawQuestions = await extractQuestionsFromFile(file);

    if (!rawQuestions.length) {
      return res.status(400).json({
        success: false,
        message: "No questions could be extracted from this file."
      });
    }

    if (rawQuestions.length > MAX_QUESTIONS) {
      return res.status(400).json({
        success: false,
        message: `Maximum allowed questions per file is ${MAX_QUESTIONS}.`
      });
    }

    const questions = rawQuestions.map((question, index) =>
      prepareQuestion(question, index + 1)
    );

    const validCount = questions.filter((q) => q.valid).length;

    return res.status(200).json({
      success: true,
      message: "File processed successfully.",
      data: {
        questions,
        summary: {
          total: questions.length,
          valid: validCount,
          invalid: questions.length - validCount
        }
      }
    });
  } catch (error) {
    console.error("Preview question import error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to process uploaded file."
    });
  }
};

// ============================================
// IMPORT QUESTIONS
// ============================================

const importTeacherQuestions = async (req, res) => {
  try {
    const teacherId = req.user.userId;

    const {
      centerId = null,
      subject,
      lesson = null,
      questions
    } = req.body;

    if (!Array.isArray(questions) || !questions.length) {
      return res.status(400).json({
        success: false,
        message: "No questions were provided."
      });
    }

    if (questions.length > MAX_QUESTIONS) {
      return res.status(400).json({
        success: false,
        message: `Maximum allowed questions is ${MAX_QUESTIONS}.`
      });
    }

    const workspaceValidation = await validateWorkspace(
      teacherId,
      centerId,
      subject
    );

    if (!workspaceValidation.valid) {
      return res.status(workspaceValidation.status).json({
        success: false,
        message: workspaceValidation.message
      });
    }

    if (lesson) {
      if (!mongoose.Types.ObjectId.isValid(lesson)) {
        return res.status(400).json({
          success: false,
          message: "Invalid lesson ID."
        });
      }

      const lessonExists = await TeacherLesson.findOne({
        _id: lesson,
        teacher: teacherId,
        center: centerId || null,
        subject,
        status: { $ne: "archived" }
      });

      if (!lessonExists) {
        return res.status(404).json({
          success: false,
          message: "Lesson does not belong to this workspace and subject."
        });
      }
    }

    const validQuestions = [];
    const rejectedQuestions = [];

    for (let index = 0; index < questions.length; index++) {
      const prepared = prepareQuestion(questions[index], index + 1);

      if (!prepared.valid) {
        rejectedQuestions.push({
          index: index + 1,
          questionText: prepared.questionText,
          errors: prepared.errors
        });

        continue;
      }

      validQuestions.push({
        teacher: teacherId,
        center: centerId || null,
        subject,
        lesson: lesson || null,
        questionText: prepared.questionText,
        type: prepared.type,
        options: prepared.type === "mcq" ? prepared.options : [],
        correctAnswer: prepared.correctAnswer,
        explanation: prepared.explanation,
        difficulty: prepared.difficulty,
        points: prepared.points,
        status: prepared.status
      });
    }

    if (!validQuestions.length) {
      return res.status(400).json({
        success: false,
        message: "No valid questions to import.",
        data: {
          imported: 0,
          rejected: rejectedQuestions.length,
          rejectedQuestions
        }
      });
    }

    const insertedQuestions = await TeacherQuestion.insertMany(
      validQuestions,
      { ordered: false }
    );

    return res.status(201).json({
      success: true,
      message: "Questions imported successfully.",
      data: {
        imported: insertedQuestions.length,
        rejected: rejectedQuestions.length,
        rejectedQuestions
      }
    });
  } catch (error) {
    console.error("Import teacher questions error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to import questions."
    });
  }
};

// ============================================
// EXPORTS
// ============================================

module.exports = {
  previewTeacherQuestionsImport,
  importTeacherQuestions
};
