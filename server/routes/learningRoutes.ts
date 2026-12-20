import express, { Router } from "express";
import { requireAuth, requireRole, checkCourseSunset } from "../middlewares/auth.js";
import { requireCourseAccess, requireCourseManage } from "../middlewares/rbac.js";
import { validateRequest } from "../middlewares/validate.js";
import { logChange } from "../middlewares/changeLog.js";
import { ClassDetailsSchema } from "../schemas/course.js";
import {
  AttendanceSchema,
  CohortLearnerSchema,
  CohortSchema,
  DeliverySchema,
  GradeSchema,
  MaterialLinkSchema,
  MaterialUpdateSchema,
  NotesSchema,
  ProgressSchema,
  ResourceSchema,
  SubmissionSchema,
  UploadRequestSchema,
} from "../schemas/learning.js";
import {
  addResource,
  createCohort,
  deleteClass,
  deleteCohort,
  exportAttendance,
  getAttendance,
  previewAttendanceImport,
  updateClass,
  getManage,
  removeResource,
  saveAttendance,
  saveNotes,
  setDelivery,
  publishDrafts,
  setLearnerCohort,
  updateCohort,
} from "../controllers/cohortController.js";
import {
  addLink,
  checkVideo,
  completeUpload,
  openMaterial,
  reportFailure,
  requestUpload,
  saveProgress,
  updateMaterial,
} from "../controllers/materialController.js";
import { serveSlides, slidesLogo } from "../controllers/slidesController.js";
import {
  exportGradebook,
  getClassroom,
  getGradebook,
  gradeSubmission,
  setWithdrawn,
  submitWork,
  verifyCertificate,
} from "../controllers/completionController.js";

const router = Router();
const admin = requireRole(["admin"]);
const staff = [requireAuth, requireRole(["instructor", "admin"]), requireCourseManage];

// Learners
router.get("/courses/:courseId/classroom", requireAuth, requireCourseAccess, getClassroom);
router.get("/courses/:courseId/materials/:materialId/open", requireAuth, requireCourseAccess, checkCourseSunset, openMaterial);
// Lecture slides: no login header can travel with a plain page address, so these check their own short-lived link
router.get("/courses/:courseId/slides/:materialId", serveSlides);
router.get("/slides/logo.png", slidesLogo);
router.put("/courses/:courseId/materials/:materialId/progress", requireAuth, requireCourseAccess, checkCourseSunset, validateRequest(ProgressSchema), saveProgress);
router.post("/courses/:courseId/submissions", requireAuth, requireCourseAccess, checkCourseSunset, validateRequest(SubmissionSchema), submitWork);

// Course instructors and admins
router.get("/courses/:courseId/manage", ...staff, getManage);
router.get("/courses/:courseId/gradebook", ...staff, getGradebook);
router.get("/courses/:courseId/attendance.csv", ...staff, exportAttendance);
router.get("/courses/:courseId/sessions/:sessionId/attendance", ...staff, getAttendance);
// The report is sent as plain text so it can be larger than the usual request limit
router.post("/courses/:courseId/sessions/:sessionId/attendance/import", ...staff, express.text({ type: "*/*", limit: "1mb" }), previewAttendanceImport);
router.put("/courses/:courseId/sessions/:sessionId", ...staff, validateRequest(ClassDetailsSchema), logChange("Edited a class"), updateClass);
router.put("/courses/:courseId/sessions/:sessionId/attendance", ...staff, validateRequest(AttendanceSchema), logChange("Marked attendance"), saveAttendance);
router.put("/courses/:courseId/submissions/:submissionId/grade", ...staff, validateRequest(GradeSchema), logChange("Graded a submission"), gradeSubmission);
router.put("/courses/:courseId/lessons/:lessonId/notes", ...staff, validateRequest(NotesSchema), logChange("Saved lesson notes"), saveNotes);
router.post("/courses/:courseId/lessons/:lessonId/materials/upload", ...staff, validateRequest(UploadRequestSchema), logChange("Started a material upload"), requestUpload);
router.post("/courses/:courseId/lessons/:lessonId/materials/link", ...staff, validateRequest(MaterialLinkSchema), logChange("Added a material link"), addLink);
router.post("/courses/:courseId/materials/:materialId/complete", ...staff, logChange("Finished a material upload"), completeUpload);
router.post("/courses/:courseId/materials/:materialId/failed", ...staff, reportFailure);
router.post("/courses/:courseId/materials/:materialId/check", ...staff, checkVideo);
router.patch("/courses/:courseId/materials/:materialId", ...staff, validateRequest(MaterialUpdateSchema), logChange("Changed a material"), updateMaterial);
router.post("/courses/:courseId/lessons/:lessonId/resources", ...staff, validateRequest(ResourceSchema), logChange("Added a lesson link"), addResource);
router.delete("/courses/:courseId/resources/:resourceId", ...staff, logChange("Removed a lesson link"), removeResource);

// Admins only
router.put("/admin/courses/:courseId/delivery", requireAuth, admin, validateRequest(DeliverySchema), logChange("Changed how a course is delivered"), setDelivery);
router.post("/admin/courses/:courseId/publish-drafts", requireAuth, admin, logChange("Published all drafts of a course"), publishDrafts);
router.post("/admin/courses/:courseId/cohorts", requireAuth, admin, validateRequest(CohortSchema), logChange("Created a cohort"), createCohort);
router.put("/admin/courses/:courseId/cohorts/:cohortId", requireAuth, admin, validateRequest(CohortSchema), logChange("Edited a cohort"), updateCohort);
router.delete("/admin/courses/:courseId/cohorts/:cohortId", requireAuth, admin, logChange("Removed a cohort"), deleteCohort);
router.put("/admin/courses/:courseId/learners", requireAuth, admin, validateRequest(CohortLearnerSchema), logChange("Changed a learner's cohort"), setLearnerCohort);
router.delete("/admin/courses/:courseId/sessions/:sessionId", requireAuth, admin, logChange("Removed a class"), deleteClass);
router.get("/admin/courses/:courseId/gradebook.csv", requireAuth, admin, exportGradebook);
router.post("/admin/certificates/:code/withdraw", requireAuth, admin, logChange("Withdrew a certificate"), setWithdrawn(true));
router.post("/admin/certificates/:code/restore", requireAuth, admin, logChange("Restored a certificate"), setWithdrawn(false));

// Anyone with a code
router.get("/certificates/:code", verifyCertificate);

export default router;
