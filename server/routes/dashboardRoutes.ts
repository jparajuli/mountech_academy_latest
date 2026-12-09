import { Router } from "express";
import { requireAuth, requireRole, checkCourseSunset } from "../middlewares/auth.js";
import { requireCourseAccess, requireCourseManage } from "../middlewares/rbac.js";
import { validateRequest } from "../middlewares/validate.js";
import { logChange } from "../middlewares/changeLog.js";
import { AnnouncementSchema, ProgressSchema } from "../schemas/dashboard.js";
import {
  createAnnouncement,
  deleteAnnouncement,
  discardDraft,
  getDashboard,
  getProgress,
  listAnnouncements,
  publishDraft,
  readDraft,
  syllabusHistory,
  syllabusRevision,
  saveProgress,
} from "../controllers/dashboardController.js";

const router = Router();
const staff = requireRole(["instructor", "admin"]);

router.get("/dashboard", requireAuth, getDashboard);

router.get("/courses/:courseId/progress", requireAuth, requireCourseAccess, getProgress);
router.put("/courses/:courseId/progress", requireAuth, requireCourseAccess, checkCourseSunset, validateRequest(ProgressSchema), saveProgress);

router.get("/courses/:courseId/announcements", requireAuth, requireCourseAccess, listAnnouncements);
router.post("/courses/:courseId/announcements", requireAuth, staff, requireCourseManage, validateRequest(AnnouncementSchema), logChange("Posted an announcement"), createAnnouncement);
router.delete("/courses/:courseId/announcements/:announcementId", requireAuth, staff, requireCourseManage, logChange("Removed an announcement"), deleteAnnouncement);

router.get("/courses/:courseId/syllabus/history", requireAuth, staff, requireCourseManage, syllabusHistory);
router.get("/courses/:courseId/syllabus/history/:id", requireAuth, staff, requireCourseManage, syllabusRevision);
router.get("/courses/:courseId/draft", requireAuth, staff, requireCourseManage, readDraft);
router.post("/courses/:courseId/draft/publish", requireAuth, requireRole(["admin"]), logChange("Published a syllabus draft"), publishDraft);
router.delete("/courses/:courseId/draft", requireAuth, staff, requireCourseManage, logChange("Discarded a syllabus draft"), discardDraft);

export default router;
