// Admin "Users & Access": add users, set their role, courses and status.
// See docs/access-management-prompt.md for the access model.
import { Request, Response } from "express";
import crypto from "crypto";
import bcrypt from "bcrypt";
import db from "../db/database.js";
import * as UserRepository from "../repositories/UserRepository.js";
import * as AuditRepository from "../repositories/AuditRepository.js";
import { getBootstrapRole } from "../config/security.js";
import { sendInviteEmail } from "../utils/email.js";
import { teachingCourseIds } from "../utils/access.js";
import { catchAsync } from "../utils/catchAsync.js";
import { getBaseUrl } from "../utils/baseUrl.js";
import { sendPaymentApprovedEmail } from "../utils/notifications.js";

type Role = "admin" | "instructor" | "student";

const INVITE_DAYS = 7;
const MAX_INSTRUCTORS = 3;

class AccessError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const effectiveRole = (user: { email: string; role: Role }): Role => getBootstrapRole(user.email) ?? user.role;

function completedCourseIds(email: string): string[] {
  const rows = db.prepare(`
    SELECT courseId FROM enrollments
    WHERE LOWER(email) = ? AND (status = 'Completed' OR course_completed_at IS NOT NULL OR certificate_downloaded_at IS NOT NULL)
  `).all(email) as { courseId: string }[];
  return rows.map((r) => r.courseId);
}

function enrolledCourseIds(email: string): string[] {
  const rows = db.prepare(`
    SELECT courseId FROM enrollments
    WHERE LOWER(email) = ? AND (payment_status IS NULL OR payment_status != 'pending')
  `).all(email) as { courseId: string }[];
  return rows.map((r) => r.courseId);
}

function describe(row: any) {
  const role = effectiveRole(row);
  const status = row.is_active === 0 ? "deactivated"
    : row.isVerified === 1 ? "active"
    : row.invited_at ? "invited"
    : "unverified";
  return {
    email: row.email,
    name: row.name,
    role,
    status,
    isVerified: row.isVerified === 1,
    roleLocked: getBootstrapRole(row.email) !== null,
    courseIds: role === "instructor" ? teachingCourseIds({ email: row.email, role })
      : role === "student" ? enrolledCourseIds(row.email)
      : [],
    completedCourseIds: role === "student" ? completedCourseIds(row.email) : [],
  };
}

function readCourseIds(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) {
    throw new AccessError("courseIds must be a list of course ids.");
  }
  return Array.from(new Set(value as string[]));
}

// Throws before anything is written, so a refused request changes nothing.
function checkCourses(email: string, role: Role, courseIds: string[]) {
  const current = role === "instructor" ? teachingCourseIds({ email, role }) : [];
  for (const courseId of courseIds) {
    const course = db.prepare("SELECT title FROM courses WHERE id = ?").get(courseId) as { title: string } | undefined;
    if (!course) throw new AccessError(`Unknown course: ${courseId}`);
    if (role === "instructor" && !current.includes(courseId)) {
      const { count } = db.prepare("SELECT COUNT(*) AS count FROM course_instructors WHERE course_id = ?").get(courseId) as { count: number };
      if (count >= MAX_INSTRUCTORS) {
        throw new AccessError(`"${course.title}" already has ${MAX_INSTRUCTORS} instructors.`);
      }
    }
  }
}

function removeAssignments(email: string, keep: string[] = []) {
  const profile = db.prepare("SELECT id FROM instructor_profiles WHERE LOWER(user_email) = ?").get(email) as { id: number } | undefined;
  if (!profile) return;
  const assigned = db.prepare("SELECT course_id FROM course_instructors WHERE instructor_profile_id = ?").all(profile.id) as { course_id: string }[];
  for (const { course_id } of assigned) {
    if (!keep.includes(course_id)) {
      db.prepare("DELETE FROM course_instructors WHERE course_id = ? AND instructor_profile_id = ?").run(course_id, profile.id);
    }
  }
}

function assignCourses(email: string, name: string, courseIds: string[]) {
  db.prepare(`
    INSERT OR IGNORE INTO instructor_profiles (user_email, full_name, academic_title, short_bio)
    VALUES (?, ?, 'Instructor', '')
  `).run(email, name);
  const profile = db.prepare("SELECT id FROM instructor_profiles WHERE LOWER(user_email) = ?").get(email) as { id: number };

  removeAssignments(email, courseIds);
  for (const courseId of courseIds) {
    db.prepare(`
      INSERT OR IGNORE INTO course_instructors (course_id, instructor_profile_id, display_order)
      VALUES (?, ?, (SELECT COALESCE(MAX(display_order), 0) + 1 FROM course_instructors WHERE course_id = ?))
    `).run(courseId, profile.id, courseId);
  }
}

function enrollCourses(email: string, name: string, courseIds: string[]) {
  const finished = completedCourseIds(email);
  for (const courseId of enrolledCourseIds(email)) {
    if (!courseIds.includes(courseId) && !finished.includes(courseId)) {
      db.prepare("DELETE FROM enrollments WHERE LOWER(email) = ? AND courseId = ?").run(email, courseId);
    }
  }
  for (const courseId of courseIds) {
    const existing = db.prepare("SELECT id FROM enrollments WHERE LOWER(email) = ? AND courseId = ?").get(email, courseId);
    if (existing) {
      // An admin adding the course also settles a pending bank transfer.
      db.prepare("UPDATE enrollments SET payment_status = 'completed' WHERE LOWER(email) = ? AND courseId = ?").run(email, courseId);
    } else {
      const course = db.prepare("SELECT title FROM courses WHERE id = ?").get(courseId) as { title: string };
      db.prepare(`
        INSERT INTO enrollments (email, name, courseId, courseTitle, status, timestamp, payment_method, payment_status)
        VALUES (?, ?, ?, ?, 'Enrolled', ?, 'admin', 'completed')
      `).run(email, name, courseId, course.title, new Date().toISOString());
    }
  }
}

function applyCourses(email: string, name: string, role: Role, courseIds: string[] | undefined) {
  if (role !== "instructor") removeAssignments(email);
  if (courseIds === undefined) return;
  if (role === "instructor") assignCourses(email, name, courseIds);
  if (role === "student") enrollCourses(email, name, courseIds);
}

// Emails a set-your-password link. The link is returned only if it could not be sent.
async function invite(email: string, name: string) {
  const token = crypto.randomBytes(32).toString("hex");
  UserRepository.saveResetToken(email, token, new Date(Date.now() + INVITE_DAYS * 86400000).toISOString());
  db.prepare("UPDATE users SET invited_at = datetime('now') WHERE email = ?").run(email);

  const link = `${getBaseUrl().replace(/\/$/, "")}/signin?resetToken=${token}&invite=1`;
  const emailSent = await sendInviteEmail(email, name, link, INVITE_DAYS);
  return { emailSent, ...(emailSent ? {} : { inviteLink: link }) };
}

const audit = (req: Request, email: string, name: string, details: string) =>
  AuditRepository.logLoginEvent(email, name, "ACCESS_CHANGED", `${details} (by ${req.user!.email})`);

function handle(res: Response, err: unknown) {
  if (err instanceof AccessError) return res.status(err.status).json({ error: err.message });
  throw err;
}

export const listUsers = catchAsync(async (_req: Request, res: Response) => {
  const rows = db.prepare("SELECT * FROM users ORDER BY LOWER(name)").all() as any[];
  return res.json({ users: rows.map(describe) });
});

export const addUser = catchAsync(async (req: Request, res: Response) => {
  try {
    const { name, email, role } = req.body;
    const normalized = email.trim().toLowerCase();
    if (UserRepository.findByEmail(normalized)) {
      throw new AccessError("A user with this email already exists. Edit them instead.", 409);
    }
    const finalRole: Role = getBootstrapRole(normalized) ?? role;
    const courseIds = readCourseIds(req.body.courseIds) ?? [];
    checkCourses(normalized, finalRole, courseIds);

    // Nobody knows this password; the invite link lets the person choose their own.
    const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
    db.transaction(() => {
      UserRepository.createStudent({ email: normalized, name: name.trim(), passwordHash, role: finalRole, isVerified: 0 });
      applyCourses(normalized, name.trim(), finalRole, courseIds);
    })();
    audit(req, normalized, name.trim(), `Added as ${finalRole}`);

    const result = await invite(normalized, name.trim());
    return res.status(201).json({ success: true, user: describe(UserRepository.findByEmail(normalized)), ...result });
  } catch (err) {
    return handle(res, err);
  }
});

export const updateUser = catchAsync(async (req: Request, res: Response) => {
  try {
    const { email, role, active } = req.body;
    const normalized = String(email || "").trim().toLowerCase();
    const user = UserRepository.findByEmail(normalized);
    if (!user) throw new AccessError("User not found.", 404);

    const currentRole = effectiveRole(user);
    const newRole: Role = role ?? currentRole;
    const roleChanges = newRole !== currentRole;
    const activeChanges = active !== undefined && active !== (user.is_active !== 0);

    if (roleChanges || activeChanges) {
      if (normalized === req.user!.email.trim().toLowerCase()) {
        throw new AccessError("You can't change your own role or deactivate yourself.");
      }
      if (getBootstrapRole(normalized)) {
        throw new AccessError("This account's role is set by server settings (ADMIN_EMAILS or INSTRUCTOR_EMAILS).");
      }
    }
    const courseIds = readCourseIds(req.body.courseIds);
    if (courseIds) checkCourses(normalized, newRole, courseIds);

    const pendingBefore = db.prepare(
      "SELECT courseId, courseTitle FROM enrollments WHERE LOWER(email) = ? AND payment_status = 'pending'"
    ).all(normalized) as { courseId: string; courseTitle: string }[];

    db.transaction(() => {
      if (roleChanges) db.prepare("UPDATE users SET role = ? WHERE email = ?").run(newRole, normalized);
      if (activeChanges) db.prepare("UPDATE users SET is_active = ? WHERE email = ?").run(active ? 1 : 0, normalized);
      applyCourses(normalized, user.name, newRole, courseIds);
    })();

    const changes = [
      roleChanges ? `role ${currentRole} to ${newRole}` : "",
      activeChanges ? (active ? "reactivated" : "deactivated") : "",
      courseIds ? `courses: ${courseIds.join(", ") || "none"}` : "",
    ].filter(Boolean);
    if (changes.length) audit(req, normalized, user.name, changes.join("; "));

    // Tell the student about any pending registration this change opened.
    const opened = pendingBefore.filter((p) =>
      db.prepare("SELECT 1 FROM enrollments WHERE LOWER(email) = ? AND courseId = ? AND payment_status = 'completed'").get(normalized, p.courseId)
    );
    await sendPaymentApprovedEmail({ email: normalized, name: user.name, role: newRole }, opened.map((p) => p.courseTitle));

    return res.json({
      success: true,
      message: `Saved access for ${user.name}.`,
      user: describe(UserRepository.findByEmail(normalized)),
    });
  } catch (err) {
    return handle(res, err);
  }
});

export const resendInvite = catchAsync(async (req: Request, res: Response) => {
  try {
    const user = UserRepository.findByEmail(String(req.body.email || "").trim().toLowerCase());
    if (!user) throw new AccessError("User not found.", 404);
    if (user.isVerified === 1) throw new AccessError("This user has already set up their account.");
    if (user.is_active === 0) throw new AccessError("Reactivate this user before inviting them again.");
    return res.json({ success: true, ...(await invite(user.email, user.name)) });
  } catch (err) {
    return handle(res, err);
  }
});
