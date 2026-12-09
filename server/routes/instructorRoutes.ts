import { Router } from "express";
import {
  CreateInstructorProfileSchema,
  UpdateInstructorProfileSchema,
  UpdateSyllabusSchema,
  CreateExamSchema,
  CreateQuestionSchema,
} from "../schemas/instructor.js";
import { validateRequest } from "../middlewares/validate.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { requireCourseOwnership, forbidStudentUpload, requireCourseAccess, requireCourseManage } from "../middlewares/rbac.js";
import {
  listInstructors,
  getInstructorByEmail,
  createInstructorProfile,
  updateInstructorProfile,
  saveOwnProfile,
  resendInstructorEmail,
  getInstructorDashboard,
  getCourseStudents,
  getCourseMaterials,
  createCourseMaterial,
  updateCourseSyllabus,
  createCourseExam,
  updateCourseExam,
  listCourseExams,
  createExamQuestion,
  updateExamQuestion,
  deleteCourseExam,
  duplicateCourseExam,
  deleteExamQuestion,
  saveCustomSlides,
  getCustomSlides,
  getSlideRevisions,
  generateSlidesAI,
} from "../controllers/instructorController.js";
import { logChange } from "../middlewares/changeLog.js";

const router = Router();

// Public route to view loaded faculty
router.get("/instructors", listInstructors);

// Helper route to check profile detail by email (for dashboard mapping)
router.get("/instructors/email/:email", requireAuth, getInstructorByEmail);

// Admin-only creation endpoint
router.post(
  "/admin/instructors",
  requireAuth,
  requireRole(["admin"]),
  validateRequest(CreateInstructorProfileSchema),
  logChange("Added an instructor"),
  createInstructorProfile
);

router.post("/admin/instructors/:id/notify", requireAuth, requireRole(["admin"]), logChange("Emailed an instructor"), resendInstructorEmail);

// An instructor's own details (must come before /instructors/:id)
router.put(
  "/instructors/me",
  requireAuth,
  requireRole(["instructor"]),
  validateRequest(UpdateInstructorProfileSchema),
  logChange("Edited their instructor profile"),
  saveOwnProfile
);

// Secure edit route (Middleware requireAuth, checks custom auth in controller)
router.put(
  "/instructors/:id",
  requireAuth,
  validateRequest(UpdateInstructorProfileSchema),
  logChange("Edited an instructor"),
  updateInstructorProfile
);

// --- NEW INSTRUCTOR PORTAL GATEWAYS ---
// Instructor Dashboard
router.get(
  "/instructor/dashboard",
  requireAuth,
  requireRole(["instructor", "admin"]),
  getInstructorDashboard
);

// Students roster for instructor course
router.get(
  "/instructor/courses/:courseId/students",
  requireAuth,
  requireRole(["instructor", "admin"]),
  requireCourseOwnership,
  getCourseStudents
);

// Retrieve Materials for instructor course
router.get(
  "/instructor/courses/:courseId/materials",
  requireAuth,
  requireRole(["instructor", "admin"]),
  requireCourseOwnership,
  getCourseMaterials
);

// Creation endpoint for course materials
router.post(
  "/instructor/courses/:courseId/materials",
  requireAuth,
  forbidStudentUpload,
  requireRole(["instructor", "admin"]),
  requireCourseOwnership,
  createCourseMaterial
);

// --- NEW SYLLABUS AND EXAMS ROUTE SETS ---

// Update Course Syllabus
router.put(
  "/instructor/courses/:courseId/syllabus",
  requireAuth,
  requireRole(["instructor", "admin"]),
  requireCourseOwnership,
  validateRequest(UpdateSyllabusSchema),
  logChange("Changed a syllabus"),
  updateCourseSyllabus
);

// List Course Exams
router.get(
  "/instructor/courses/:courseId/exams",
  requireAuth,
  requireRole(["instructor", "admin"]),
  requireCourseOwnership,
  listCourseExams
);

// Create Course Exam
router.post(
  "/instructor/courses/:courseId/exams",
  requireAuth,
  requireRole(["instructor", "admin"]),
  requireCourseOwnership,
  validateRequest(CreateExamSchema),
  logChange("Created an exam"),
  createCourseExam
);

// Update Course Exam
router.put(
  "/instructor/exams/:examId",
  requireAuth,
  requireRole(["instructor", "admin"]),
  requireCourseOwnership,
  validateRequest(CreateExamSchema),
  logChange("Saved an exam"),
  updateCourseExam
);

router.put(
  "/exams/:examId",
  requireAuth,
  requireRole(["instructor", "admin"]),
  requireCourseOwnership,
  validateRequest(CreateExamSchema),
  logChange("Saved an exam"),
  updateCourseExam
);

// Copy an exam as a new draft
router.post(
  "/instructor/exams/:examId/duplicate",
  requireAuth,
  requireRole(["instructor", "admin"]),
  requireCourseOwnership,
  logChange("Copied an exam"),
  duplicateCourseExam
);

// Delete Exam
router.delete(
  "/instructor/exams/:examId",
  requireAuth,
  requireRole(["instructor", "admin"]),
  requireCourseOwnership,
  logChange("Deleted an exam"),
  deleteCourseExam
);

router.delete(
  "/exams/:examId",
  requireAuth,
  requireRole(["instructor", "admin"]),
  requireCourseOwnership,
  logChange("Deleted an exam"),
  deleteCourseExam
);

// --- ENTERPRISE SLIDE STUDIO PORTAL ENDPOINTS ---

// Retrieve slides for classroom (enrolled students, assigned instructors, admins)
router.get(
  "/lessons/:lessonId/slides",
  requireAuth,
  requireCourseAccess,
  getCustomSlides
);

// Retrieve slide revisions history (accessible to instructors and admins)
router.get(
  "/lessons/:lessonId/slides/revisions",
  requireAuth,
  requireRole(["instructor", "admin"]),
  requireCourseManage,
  getSlideRevisions
);

// Save/publish custom instructor slides
router.post(
  "/lessons/:lessonId/slides",
  requireAuth,
  requireRole(["instructor", "admin"]),
  requireCourseManage,
  saveCustomSlides
);

// Auto-generate slides with Gemini AI Scribe
router.post(
  "/ai/generate-slides",
  requireAuth,
  requireRole(["instructor", "admin"]),
  generateSlidesAI
);

export default router;
