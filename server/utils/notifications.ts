// Account notifications. Everything in them comes from the database, links point
// only at APP_URL, and no payment details are ever included.
import db from "../db/database.js";
import { getBaseUrl } from "./baseUrl.js";
import { teachingCourseIds } from "./access.js";
import { escapeHtml } from "./html.js";
import { sendEmail } from "./mailer.js";
import { createInviteLink, INVITE_DAYS } from "./invite.js";

export interface Recipient {
  email: string;
  name: string;
  role: string;
}

interface PendingPayment {
  title: string;
  price: number | null;
  reference: string | null;
  priceLabel?: string;
}

const siteUrl = () => getBaseUrl().replace(/\/$/, "");

function layout(recipient: Recipient, heading: string, body: string) {
  const url = escapeHtml(`${siteUrl()}/dashboard`);
  return `
    <div style="font-family: system-ui, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111827; line-height: 1.5;">
      <h2 style="color: #163d63; margin: 0 0 16px;">Mountech Academy</h2>
      <h3 style="margin: 0 0 12px;">${heading}</h3>
      <p>Hello ${escapeHtml(recipient.name)},</p>
      ${body}
      <p><a href="${url}" style="color: #163d63;">${url}</a></p>
      <p style="font-size: 12px; color: #6b7280; border-top: 1px solid #e5e7eb; padding-top: 12px;">
        This automatic message was sent to ${escapeHtml(recipient.email)} because of activity on your account.
        We never ask for your password or send bank account details by email.
      </p>
    </div>`;
}

const list = (items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;

function pendingPayments(email: string): PendingPayment[] {
  return db.prepare(`
    SELECT COALESCE(c.title, e.courseTitle) AS title, c.price AS price, c.price_label AS priceLabel, e.payment_reference AS reference
    FROM enrollments e LEFT JOIN courses c ON c.id = e.courseId
    WHERE LOWER(e.email) = ? AND e.payment_status = 'pending'
  `).all(email) as PendingPayment[];
}

function courseSummary(user: Recipient): string {
  if (user.role === "instructor") {
    const items = teachingCourseIds(user).map((id) => {
      const course = db.prepare("SELECT title FROM courses WHERE id = ?").get(id) as { title: string } | undefined;
      const { students } = db.prepare(`
        SELECT COUNT(*) AS students FROM enrollments
        WHERE courseId = ? AND (payment_status IS NULL OR payment_status != 'pending')
      `).get(id) as { students: number };
      return `${escapeHtml(course?.title ?? id)} (${students} enrolled)`;
    });
    return items.length
      ? `<p>Courses you teach:</p>${list(items)}`
      : "<p>No course has been assigned to you yet. An administrator can assign one.</p>";
  }

  const rows = db.prepare(`
    SELECT COALESCE(c.title, e.courseTitle) AS title, e.course_completed_at AS completed
    FROM enrollments e LEFT JOIN courses c ON c.id = e.courseId
    WHERE LOWER(e.email) = ? AND (e.payment_status IS NULL OR e.payment_status != 'pending')
  `).all(user.email) as { title: string; completed: string | null }[];
  return rows.length
    ? `<p>Your courses:</p>${list(rows.map((r) => `${escapeHtml(r.title)}${r.completed ? " (completed)" : ""}`))}`
    : "<p>You have no active courses yet.</p>";
}

export async function sendPaymentPendingEmail(user: Recipient, payments = pendingPayments(user.email)) {
  if (payments.length === 0) return false;
  const items = payments.map((p) =>
    `${escapeHtml(p.title)}${p.priceLabel ? `: ${escapeHtml(p.priceLabel)}` : p.price ? `: $${p.price}` : ""}${p.reference ? `, reference <strong>${escapeHtml(p.reference)}</strong>` : ""}`
  );
  return sendEmail(
    user.email,
    "Payment pending - Mountech Academy",
    layout(user, "Your payment is pending", `
      <p>These registrations are not active yet:</p>${list(items)}
      <p><strong>Please do not send any money yet.</strong> Our team will contact you about how to pay.
      The course opens once an administrator confirms your payment.</p>`)
  );
}

// Sent when an admin opens a course that was waiting for payment.
export async function sendPaymentApprovedEmail(user: Recipient, titles: string[]) {
  if (titles.length === 0) return false;
  return sendEmail(
    user.email,
    "Your course is open - Mountech Academy",
    layout(user, "Your registration is approved", `
      <p>You now have access to:</p>${list(titles.map(escapeHtml))}
      <p>Sign in to start learning.</p>`)
  );
}

// Called after a successful sign-in. A mail problem must never block signing in.
export async function notifySignIn(user: Recipient, method: string) {
  if (user.role !== "student" && user.role !== "instructor") return;
  try {
    const confirmation = sendEmail(
      user.email,
      "You signed in to Mountech Academy",
      layout(user, "Sign-in confirmation", `
        <p>You signed in on ${new Date().toUTCString()} using ${escapeHtml(method)}, as ${user.role === "instructor" ? "an instructor" : "a student"}.</p>
        ${courseSummary(user)}
        <p>If this was not you, reset your password with "Forgot password" on the sign-in page.</p>`)
    );
    await Promise.all([confirmation, user.role === "student" ? sendPaymentPendingEmail(user) : null]);
  } catch (err: any) {
    console.error("[SIGN-IN NOTICE] failed:", err.message);
  }
}

// Tells someone they have been added as an instructor, or given a course to teach.
// An account that was never set up also gets a link to choose a password; that
// link is handed back to the admin only when the email could not be sent.
export async function sendInstructorEmail(email: string, courseIds: string[] = []): Promise<{ emailSent: boolean; inviteLink?: string }> {
  const user = db.prepare("SELECT email, name, role, isVerified, is_active FROM users WHERE LOWER(email) = ?")
    .get(email.toLowerCase()) as (Recipient & { isVerified: number; is_active: number }) | undefined;
  if (!user || user.is_active === 0) return { emailSent: false };

  const courses = courseIds.map((id) => {
    const course = db.prepare("SELECT title FROM courses WHERE id = ?").get(id) as { title: string } | undefined;
    const url = escapeHtml(`${siteUrl()}/courses/${encodeURIComponent(id)}/manage`);
    return `<a href="${url}" style="color: #163d63;">${escapeHtml(course?.title ?? id)}</a>`;
  });
  const link = user.isVerified === 1 ? undefined : createInviteLink(user.email);

  const emailSent = await sendEmail(
    user.email,
    "You have been added as an instructor at Mountech Academy",
    layout(user, "You have been added as an instructor", `
      <p>An administrator has added you as an instructor.</p>
      ${courses.length ? `<p>Courses added for you:</p>${list(courses)}` : "<p>No course has been assigned to you yet.</p>"}
      ${link
        ? `<p>Choose your password to sign in. The link works for ${INVITE_DAYS} days.</p>
           <p><a href="${escapeHtml(link)}" style="background: #163d63; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none;">Set your password</a></p>`
        : "<p>Sign in with this email address to see your courses.</p>"}
      ${user.role === "instructor"
        ? `<p>After signing in, <a href="${escapeHtml(`${siteUrl()}/workspace?tab=instructor-profile`)}" style="color: #163d63;">add your profile details</a> (title, short bio and, if you like, a photo and LinkedIn link). Learners see them on your courses.</p>`
        : ""}
    `),
  );
  return { emailSent, ...(!emailSent && link ? { inviteLink: link } : {}) };
}

// Emails each newly assigned instructor and returns the names of any not reached
export async function emailAssignedInstructors(profileIds: number[], courseId: string): Promise<string[]> {
  const missed: string[] = [];
  for (const id of profileIds) {
    const profile = db.prepare("SELECT user_email, full_name FROM instructor_profiles WHERE id = ?")
      .get(id) as { user_email: string; full_name: string } | undefined;
    if (profile && !(await sendInstructorEmail(profile.user_email, [courseId])).emailSent) missed.push(profile.full_name);
  }
  return missed;
}
