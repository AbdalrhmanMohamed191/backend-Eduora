
const TeacherPost = require("../models/TeacherPost");
const CenterStudent = require("../models/CenterStudent");

// GET ALL POSTS AVAILABLE FOR STUDENT
const getStudentPosts = async (req, res) => {
  try {
    const studentId = req.user.userId;

    const {
      page = 1,
      limit = 10,
      subject,
      search
    } = req.query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.min(50, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageLimit;

    // Get student's active center enrollments
    const enrollments = await CenterStudent.find({
      student: studentId,
      status: "active"
    }).select("center");

    const centerIds = enrollments.map((enrollment) => enrollment.center);

    // No active centers = no center posts
    if (!centerIds.length) {
      return res.status(200).json({
        success: true,
        message: "No posts available",
        data: {
          posts: [],
          pagination: {
            currentPage,
            totalPages: 0,
            totalPosts: 0,
            limit: pageLimit
          }
        }
      });
    }

    // Build posts filter
    const filter = {
      center: { $in: centerIds },
      status: "published"
    };

    if (subject) {
      filter.subject = subject;
    }

    if (search && search.trim()) {
      filter.$or = [
        { title: { $regex: search.trim(), $options: "i" } },
        { content: { $regex: search.trim(), $options: "i" } }
      ];
    }

    const [posts, totalPosts] = await Promise.all([
      TeacherPost.find(filter)
        .populate("teacher", "fullName avatar")
        .populate("center", "name logo")
        .sort({ publishedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(pageLimit)
        .lean(),

      TeacherPost.countDocuments(filter)
    ]);

    return res.status(200).json({
      success: true,
      message: "Student posts retrieved successfully",
      data: {
        posts,
        pagination: {
          currentPage,
          totalPages: Math.ceil(totalPosts / pageLimit),
          totalPosts,
          limit: pageLimit
        }
      }
    });
  } catch (error) {
    console.error("Get Student Posts Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve student posts",
      error: error.message
    });
  }
};

// GET SINGLE POST
const getStudentPostById = async (req, res) => {
  try {
    const studentId = req.user.userId;
    const { postId } = req.params;

    const enrollments = await CenterStudent.find({
      student: studentId,
      status: "active"
    }).select("center");

    const centerIds = enrollments.map((enrollment) => enrollment.center);

    const post = await TeacherPost.findOne({
      _id: postId,
      center: { $in: centerIds },
      status: "published"
    })
      .populate("teacher", "fullName avatar")
      .populate("center", "name logo")
      .lean();

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found or unavailable"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Post retrieved successfully",
      data: { post }
    });
  } catch (error) {
    console.error("Get Student Post Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve post",
      error: error.message
    });
  }
};

module.exports = {
  getStudentPosts,
  getStudentPostById
};
