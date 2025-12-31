const express = require("express");
const mongoose = require("mongoose");
const { body, param, validationResult } = require("express-validator");

const { authRequired, requireRole } = require("../middleware/authMiddleware");
const Course = require("../models/Course");
const Lesson = require("../models/Lesson");
const Enrollment = require("../models/Enrollment");

const router = express.Router();

function validate(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res
      .status(400)
      .json({ message: "Validation error", errors: errors.array() });
    return false;
  }
  return true;
}

async function loadCourse(courseId) {
  if (!mongoose.isValidObjectId(courseId)) return null;
  return Course.findById(courseId);
}

function isOwner(course, userId) {
  return String(course.teacherId) === String(userId);
}

// List courses
router.get("/", authRequired, async (req, res) => {
  const role = req.user.role;
  const userId = req.user.sub;

  if (role === "teacher") {
    const courses = await Course.find({ teacherId: userId }).sort({
      createdAt: -1,
    });
    return res.json({ courses });
  }

  // student
  const courses = await Course.find({ isPublished: true }).sort({
    createdAt: -1,
  });
  return res.json({ courses });
});

// Get course details + lessons
router.get(
  "/:courseId",
  authRequired,
  [param("courseId").isString()],
  async (req, res) => {
    if (!validate(req, res)) return;

    const { courseId } = req.params;
    const course = await loadCourse(courseId);
    if (!course) return res.status(404).json({ message: "Course not found" });

    const role = req.user.role;
    const userId = req.user.sub;

    if (role === "teacher") {
      if (!isOwner(course, userId))
        return res.status(403).json({ message: "Forbidden" });
    } else {
      // student
      if (!course.isPublished)
        return res.status(403).json({ message: "Course not published" });
    }

    const lessonQuery =
      role === "student"
        ? { courseId: course._id, isPublished: true }
        : { courseId: course._id };

    const lessons = await Lesson.find(lessonQuery).sort({ order: 1 });

    let enrollment = null;
    if (role === "student") {
      enrollment = await Enrollment.findOne({
        courseId: course._id,
        studentId: userId,
      });
    }

    return res.json({ course, lessons, enrollment });
  }
);

// Teacher creates a course
router.post(
  "/",
  authRequired,
  requireRole("teacher"),
  [
    body("title").isString().trim().isLength({ min: 3, max: 120 }),
    body("subtitle").optional().isString().trim().isLength({ max: 200 }),
    body("about").optional().isString().trim().isLength({ max: 4000 }),
    body("category").optional().isString().trim().isLength({ max: 80 }),
    body("level").optional().isIn(["beginner", "intermediate", "advanced", ""]),
    body("isPublished").optional().isBoolean(),
  ],
  async (req, res) => {
    if (!validate(req, res)) return;

    const teacherId = req.user.sub;
    const course = await Course.create({
      teacherId,
      title: req.body.title,
      subtitle: req.body.subtitle || "",
      about: req.body.about || "",
      category: req.body.category || "",
      level: req.body.level || "",
      isPublished: Boolean(req.body.isPublished),
    });

    return res.status(201).json({ course });
  }
);

// Teacher updates a course
router.patch(
  "/:courseId",
  authRequired,
  requireRole("teacher"),
  [
    param("courseId").isString(),
    body("title").optional().isString().trim().isLength({ min: 3, max: 120 }),
    body("subtitle").optional().isString().trim().isLength({ max: 200 }),
    body("about").optional().isString().trim().isLength({ max: 4000 }),
    body("category").optional().isString().trim().isLength({ max: 80 }),
    body("level").optional().isIn(["beginner", "intermediate", "advanced", ""]),
    body("isPublished").optional().isBoolean(),
  ],
  async (req, res) => {
    if (!validate(req, res)) return;

    const course = await loadCourse(req.params.courseId);
    if (!course) return res.status(404).json({ message: "Course not found" });
    if (!isOwner(course, req.user.sub))
      return res.status(403).json({ message: "Forbidden" });

    const fields = [
      "title",
      "subtitle",
      "about",
      "category",
      "level",
      "isPublished",
    ];
    for (const f of fields) {
      if (Object.prototype.hasOwnProperty.call(req.body, f))
        course[f] = req.body[f];
    }

    await course.save();
    return res.json({ course });
  }
);

// Teacher adds a lesson
router.post(
  "/:courseId/lessons",
  authRequired,
  requireRole("teacher"),
  [
    param("courseId").isString(),
    body("order").isInt({ min: 1 }),
    body("title").isString().trim().isLength({ min: 2, max: 140 }),
    body("duration").optional().isString().trim().isLength({ max: 40 }),
    body("content").optional().isString().trim().isLength({ max: 20000 }),
    body("isPublished").optional().isBoolean(),
  ],
  async (req, res) => {
    if (!validate(req, res)) return;

    const course = await loadCourse(req.params.courseId);
    if (!course) return res.status(404).json({ message: "Course not found" });
    if (!isOwner(course, req.user.sub))
      return res.status(403).json({ message: "Forbidden" });

    try {
      const lesson = await Lesson.create({
        courseId: course._id,
        order: Number(req.body.order),
        title: req.body.title,
        duration: req.body.duration || "",
        content: req.body.content || "",
        isPublished: Object.prototype.hasOwnProperty.call(
          req.body,
          "isPublished"
        )
          ? Boolean(req.body.isPublished)
          : true,
      });

      return res.status(201).json({ lesson });
    } catch (e) {
      // Duplicate lesson order within the same course
      if (e && e.code === 11000) {
        return res.status(409).json({ message: "Lesson order already exists" });
      }
      throw e;
    }
  }
);

// Student enroll
router.post(
  "/:courseId/enroll",
  authRequired,
  requireRole("student"),
  [param("courseId").isString()],
  async (req, res) => {
    if (!validate(req, res)) return;

    const course = await loadCourse(req.params.courseId);
    if (!course) return res.status(404).json({ message: "Course not found" });
    if (!course.isPublished)
      return res.status(403).json({ message: "Course not published" });

    const studentId = req.user.sub;

    const enrollment = await Enrollment.findOneAndUpdate(
      { courseId: course._id, studentId },
      { $setOnInsert: { courseId: course._id, studentId } },
      { upsert: true, new: true }
    );

    return res.status(201).json({ enrollment });
  }
);

// Student toggle lesson completion
router.post(
  "/:courseId/progress/lessons/:lessonId",
  authRequired,
  requireRole("student"),
  [
    param("courseId").isString(),
    param("lessonId").isString(),
    body("completed").isBoolean(),
  ],
  async (req, res) => {
    if (!validate(req, res)) return;

    const course = await loadCourse(req.params.courseId);
    if (!course) return res.status(404).json({ message: "Course not found" });

    const lessonId = req.params.lessonId;
    if (!mongoose.isValidObjectId(lessonId)) {
      return res.status(400).json({ message: "Invalid lessonId" });
    }

    const lesson = await Lesson.findOne({
      _id: lessonId,
      courseId: course._id,
      isPublished: true,
    });
    if (!lesson) return res.status(404).json({ message: "Lesson not found" });

    const enrollment = await Enrollment.findOne({
      courseId: course._id,
      studentId: req.user.sub,
    });
    if (!enrollment) return res.status(403).json({ message: "Not enrolled" });

    const completed = Boolean(req.body.completed);

    const set = new Set(
      (enrollment.completedLessonIds || []).map((x) => String(x))
    );
    if (completed) set.add(String(lesson._id));
    else set.delete(String(lesson._id));

    enrollment.completedLessonIds = Array.from(set);
    enrollment.lastLessonId = lesson._id;

    const lessonsCount = await Lesson.countDocuments({
      courseId: course._id,
      isPublished: true,
    });
    if (
      enrollment.completedLessonIds.length >= lessonsCount &&
      lessonsCount > 0
    ) {
      enrollment.status = "completed";
      enrollment.completedAt = new Date();
    } else {
      enrollment.status = "enrolled";
      enrollment.completedAt = null;
    }

    await enrollment.save();

    return res.json({ enrollment });
  }
);

module.exports = router;
