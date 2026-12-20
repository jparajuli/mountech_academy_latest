import { Router } from "express";
import { UpdateRoleSchema, AddUserSchema, UpdateUserSchema, DeleteUsersSchema } from "../schemas/auth.js";
import { validateRequest } from "../middlewares/validate.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { listUsers, addUser, updateUser, resendInvite, deleteUsers } from "../controllers/userAdminController.js";
import { getEnrollments, getAuditLogs, getStudentsOverview } from "../controllers/adminController.js";
import { getCourseOverview, exportCourses, exportUsers, exportEnrolments } from "../controllers/courseAdminController.js";
import { getActivity, exportActivity } from "../controllers/activityController.js";
import { getPendingPayments, approvePayment } from "../controllers/paymentController.js";
import { logChange } from "../middlewares/changeLog.js";

const router = Router();

router.get("/users", requireAuth, requireRole(["admin"]), listUsers);
router.post("/users", requireAuth, requireRole(["admin"]), validateRequest(AddUserSchema), logChange("Added a user"), addUser);
router.put("/users", requireAuth, requireRole(["admin"]), validateRequest(UpdateUserSchema), logChange("Changed a user"), updateUser);
router.post("/users/delete", requireAuth, requireRole(["admin"]), validateRequest(DeleteUsersSchema), logChange("Deleted unverified accounts"), deleteUsers);
router.post("/users/invite", requireAuth, requireRole(["admin"]), resendInvite);
router.get("/enrollments", requireAuth, requireRole(["admin"]), getEnrollments);
router.get("/students/overview", requireAuth, requireRole(["admin"]), getStudentsOverview);
router.get("/payments/pending", requireAuth, requireRole(["admin"]), getPendingPayments);
router.post("/payments/approve/:enrollmentId", requireAuth, requireRole(["admin"]), logChange("Approved a payment"), approvePayment);
router.get("/course-overview", requireAuth, requireRole(["admin"]), getCourseOverview);
router.get("/courses.csv", requireAuth, requireRole(["admin"]), exportCourses);
router.get("/users.csv", requireAuth, requireRole(["admin"]), exportUsers);
router.get("/enrolments.csv", requireAuth, requireRole(["admin"]), exportEnrolments);
router.get("/activity", requireAuth, requireRole(["admin"]), getActivity);
router.get("/activity.csv", requireAuth, requireRole(["admin"]), exportActivity);
router.get("/audit-logs", requireAuth, requireRole(["admin"]), getAuditLogs);
router.put("/users/role", requireAuth, requireRole(["admin"]), validateRequest(UpdateRoleSchema), logChange("Changed a user role"), updateUser);

export default router;
