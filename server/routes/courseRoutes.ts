import { Router } from "express";
import { EnrollSchema, RatingSchema, AdminCourseSchema, LiveSessionSchema } from "../schemas/course.js";
import { UpdateSyllabusSchema } from "../schemas/instructor.js";
import { validateRequest } from "../middlewares/validate.js";
import { requireAuth, requireRole, requireSyllabusEditAuth, checkCourseSunset } from "../middlewares/auth.js";
import { requireCourseAccess, requireCourseManage } from "../middlewares/rbac.js";
import multer from "multer";
import { getHomeSettings, updateHomeSettings } from "../controllers/siteController.js";
import { HomeSettingsSchema } from "../schemas/site.js";
import { logChange } from "../middlewares/changeLog.js";
import { classCalendar, sendClassReminders } from "../controllers/liveSessionController.js";
import {
  getEnrollments,
  enroll,
  certificateDownload,
  getRatings,
  submitRating,
  listCourses,
  createCourse,
  listAdminCourses,
  updateCourse,
  toggleCourseLock,
  deleteUnusedCourse,
  createLiveSession,
  listLiveSessions,
  joinLiveSession,
  getCourseExamsForStudent,
  getChapterAccessStatus,
  startStudentExam,
  submitStudentExamResponse,
  updateSharedSyllabus,
  getCourseLessonsForStudent,
  getLessonProblems,
  getLessonDetail,
  updateLessonConfig,
  getJaasToken,
  getLessonDocumentPreSignedUrl,
  uploadLessonMedia,
  getLessonVideoToken,
  requestPresignedUrls,
  finalizeLessonMedia,
} from "../controllers/courseController.js";
import { publicCatalog } from "../controllers/publicCatalogController.js";
import { createManualCheckout } from "../controllers/paymentController.js";
import { handleGitLabWebhook } from "../../src/controllers/gitlabController.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024, // 100 MB max limit
  }
});

const router = Router();

router.get("/site/home", getHomeSettings);
router.put("/admin/site/home", requireAuth, requireRole(["admin"]), validateRequest(HomeSettingsSchema), logChange("Changed the home page"), updateHomeSettings);

router.get("/public/courses", publicCatalog);
router.get("/courses", listCourses);
router.get("/admin/courses", requireAuth, requireRole(["admin"]), listAdminCourses);
router.post("/courses", requireAuth, requireRole(["admin"]), logChange("Created a course"), createCourse);
router.put("/admin/courses/:id", requireAuth, requireRole(["admin"]), validateRequest(AdminCourseSchema), logChange("Edited a course"), updateCourse);
router.delete("/admin/courses/:id", requireAuth, requireRole(["admin"]), logChange("Deleted an unused course"), deleteUnusedCourse);
router.patch("/admin/courses/:id/lock", requireAuth, requireRole(["admin"]), logChange("Locked or unlocked a course"), toggleCourseLock);
router.put("/courses/:courseId/syllabus", requireAuth, requireSyllabusEditAuth, validateRequest(UpdateSyllabusSchema), logChange("Changed a syllabus"), updateSharedSyllabus);
router.get("/enrollments", requireAuth, getEnrollments);
router.post("/enroll", requireAuth, validateRequest(EnrollSchema), enroll);
router.post("/checkout/manual", requireAuth, createManualCheckout);
router.get("/certificate/download", certificateDownload);
router.get("/courses/:courseId/certificate", certificateDownload);
router.get("/ratings/:courseId", getRatings);
router.post("/ratings", requireAuth, validateRequest(RatingSchema), submitRating);

// Live Sessions Phase 2 routes
router.post("/admin/courses/:courseId/sessions", requireAuth, requireRole(["admin"]), validateRequest(LiveSessionSchema), logChange("Scheduled a class"), createLiveSession);
router.get("/courses/:courseId/sessions", requireAuth, requireCourseAccess, checkCourseSunset, listLiveSessions);
router.get("/sessions/:sessionId/join", requireAuth, checkCourseSunset, joinLiveSession);
router.get("/sessions/:sessionId/calendar.ics", requireAuth, classCalendar);
router.all("/cron/reminders", sendClassReminders);
router.get("/live-sessions/:lessonId/jaas-token", requireAuth, requireCourseAccess, getJaasToken);

// Student Exams Phase 3 routes
router.get("/courses/:courseId/student-exams", requireAuth, checkCourseSunset, getCourseExamsForStudent);
router.get("/courses/:courseId/chapters/:chapterId/access", requireAuth, checkCourseSunset, getChapterAccessStatus);
router.post("/courses/:courseId/exams/:examId/start", requireAuth, checkCourseSunset, startStudentExam);
router.post("/attempts/:attemptId/submit", requireAuth, checkCourseSunset, submitStudentExamResponse);
router.get("/courses/:courseId/lessons", requireAuth, checkCourseSunset, getCourseLessonsForStudent);
router.get("/lessons/:lessonId/problems", requireAuth, requireCourseAccess, checkCourseSunset, getLessonProblems);
router.get("/lessons/:lessonId", requireAuth, requireCourseAccess, checkCourseSunset, getLessonDetail);
router.patch("/admin/lessons/:lessonId/config", requireAuth, requireRole(["admin", "instructor"]), requireCourseManage, updateLessonConfig);

// Phase 5: R2 & Mux VOD Media Delivery routes
router.get("/lessons/:lessonId/document", requireAuth, requireCourseAccess, checkCourseSunset, getLessonDocumentPreSignedUrl);
router.post(
  "/lessons/:lessonId/media",
  requireAuth,
  requireRole(["admin", "instructor"]),
  requireCourseManage,
  upload.fields([
    { name: "document", maxCount: 1 },
    { name: "video", maxCount: 1 }
  ]),
  uploadLessonMedia
);
router.post("/lessons/:lessonId/presigned-urls", requireAuth, requireRole(["admin", "instructor"]), requireCourseManage, requestPresignedUrls);
router.post("/lessons/:lessonId/finalize-media", requireAuth, requireRole(["admin", "instructor"]), requireCourseManage, finalizeLessonMedia);
router.get("/lessons/:lessonId/video-token", requireAuth, requireCourseAccess, checkCourseSunset, getLessonVideoToken);

// GitLab Webhook Integration Phase 4 route
router.post("/gitlab/webhook", handleGitLabWebhook);

export default router;
