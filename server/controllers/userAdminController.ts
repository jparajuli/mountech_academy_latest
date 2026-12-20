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
import { sendInstructorEmail, sendPaymentApprovedEmail } from "../utils/notifications.js";
import { createInviteLink, INVITE_DAYS } from "../utils/invite.js";
import { courseProblem, setProfileCourses } from "../utils/instructors.js";
import { deleteProblem } from "../utils/accountRules.js";

type Role = "admin" | "instructor" | "student";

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

export function describe(row: any) {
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
    canDelete: row.is_active === 0 && row.isVerified !== 1 && deleteProblem(row) === null,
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
  if (role === "instructor") {
    const problem = courseProblem(courseIds, teachingCourseIds({ email, role }));
    if (problem) throw new AccessError(problem);
    return;
  }
  for (const courseId of courseIds) {
    if (!db.prepare("SELECT 1 FROM courses WHERE id = ?").get(courseId)) throw new AccessError(`Unknown course: ${courseId}`);
  }
}

const profileOf = (email: string) =>
  db.prepare("SELECT id FROM instructor_profiles WHERE LOWER(user_email) = ?").get(email) as { id: number } | undefined;

// Returns the courses the instructor did not already have
function assignCourses(email: string, name: string, courseIds: string[]): string[] {
  db.prepare(`
    INSERT OR IGNORE INTO instructor_profiles (user_email, full_name, academic_title, short_bio)
    VALUES (?, ?, 'Instructor', '')
  `).run(email, name);
  return setProfileCourses(profileOf(email)!.id, courseIds);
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

function applyCourses(email: string, name: string, role: Role, courseIds: string[] | undefined): string[] {
  const profile = profileOf(email);
  if (role !== "instructor" && profile) setProfileCourses(profile.id, []);
  if (courseIds === undefined) return [];
  if (role === "instructor") return assignCourses(email, name, courseIds);
  if (role === "student") enrollCourses(email, name, courseIds);
  return [];
}

// Emails a set-your-password link. The link is returned only if it could not be sent.
async function invite(email: string, name: string) {
  const link = createInviteLink(email);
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

// Removes accounts that were never verified and hold no records. The sign-in log keeps a note of each removal.
export const deleteUsers = catchAsync(async (req: Request, res: Response) => {
  const emails = [...new Set((req.body.emails as string[]).map((e) => e.trim().toLowerCase()))];
  const deleted: string[] = [];
  const skipped: { email: string; reason: string }[] = [];
  for (const email of emails) {
    const user = UserRepository.findByEmail(email) as any;
    if (!user) { skipped.push({ email, reason: "User not found." }); continue; }
    const reason = email === req.user!.email.trim().toLowerCase() ? "You can't delete yourself." : deleteProblem(user);
    if (reason) { skipped.push({ email, reason }); continue; }
    db.prepare("DELETE FROM users WHERE LOWER(email) = ?").run(email);
    audit(req, email, user.name, "Account deleted (never verified, no records)");
    deleted.push(email);
  }
  return res.json({ deleted, skipped });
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
    let newCourses: string[] = [];
    db.transaction(() => {
      UserRepository.createStudent({ email: normalized, name: name.trim(), passwordHash, role: finalRole, isVerified: 0 });
      newCourses = applyCourses(normalized, name.trim(), finalRole, courseIds);
    })();
    audit(req, normalized, name.trim(), `Added as ${finalRole}`);

    // An instructor's email says so, and carries the same set-your-password link
    const result = finalRole === "instructor"
      ? await sendInstructorEmail(normalized, newCourses)
      : await invite(normalized, name.trim());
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

    let newCourses: string[] = [];
    db.transaction(() => {
      if (roleChanges) db.prepare("UPDATE users SET role = ? WHERE email = ?").run(newRole, normalized);
      if (activeChanges) db.prepare("UPDATE users SET is_active = ? WHERE email = ?").run(active ? 1 : 0, normalized);
      newCourses = applyCourses(normalized, user.name, newRole, courseIds);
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

    const toTell = newRole === "instructor" && (roleChanges || newCourses.length > 0) && UserRepository.findByEmail(normalized)!.is_active !== 0;
    const told = toTell ? await sendInstructorEmail(normalized, newCourses) : null;
    const note = !told ? "" : told.emailSent ? ` We emailed ${normalized}.`
      : told.inviteLink ? " The email could not be sent. Send them this link yourself:" : " The email to them could not be sent.";

    return res.json({
      success: true,
      message: `Saved access for ${user.name}.${note}`,
      ...told,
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
