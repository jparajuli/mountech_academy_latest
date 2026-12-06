import { Router } from "express";
import { UpdateRoleSchema, AddUserSchema, UpdateUserSchema } from "../schemas/auth.js";
import { validateRequest } from "../middlewares/validate.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { listUsers, addUser, updateUser, resendInvite } from "../controllers/userAdminController.js";
import { getEnrollments, getAuditLogs, getStudentsOverview } from "../controllers/adminController.js";
import { getPendingPayments, approvePayment } from "../controllers/paymentController.js";

const router = Router();

router.get("/users", requireAuth, requireRole(["admin"]), listUsers);
router.post("/users", requireAuth, requireRole(["admin"]), validateRequest(AddUserSchema), addUser);
router.put("/users", requireAuth, requireRole(["admin"]), validateRequest(UpdateUserSchema), updateUser);
router.post("/users/invite", requireAuth, requireRole(["admin"]), resendInvite);
router.get("/enrollments", requireAuth, requireRole(["admin"]), getEnrollments);
router.get("/students/overview", requireAuth, requireRole(["admin"]), getStudentsOverview);
router.get("/payments/pending", requireAuth, requireRole(["admin"]), getPendingPayments);
router.post("/payments/approve/:enrollmentId", requireAuth, requireRole(["admin"]), approvePayment);
router.get("/audit-logs", requireAuth, requireRole(["admin"]), getAuditLogs);
router.put("/users/role", requireAuth, requireRole(["admin"]), validateRequest(UpdateRoleSchema), updateUser);

export default router;
