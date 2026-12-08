// The rules for finishing a course, and the certificate that follows.
// Cohort courses: the cohort has ended, at least 80% of its classes attended,
// capstone passed and project submitted. Self-paced courses use lesson
// completion in place of attendance. A published final exam must also be passed.
import db from "../db/database.js";
import { newCertificateCode } from "./certificateCode.js";

export const ATTENDANCE_REQUIRED = 80;

export type Delivery = "cohort" | "self-paced";
export type Kind = "capstone" | "project";

const lower = (email: string) => email.trim().toLowerCase();

export const APPROVED = "(payment_status IS NULL OR payment_status != 'pending')";

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function moduleList(syllabus: string | null | undefined): any[] {
  try {
    const value = JSON.parse(syllabus || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function enrolmentOf(email: string, courseId: string) {
  return db.prepare(`SELECT * FROM enrollments WHERE LOWER(email) = ? AND courseId = ? AND ${APPROVED} ORDER BY id LIMIT 1`)
    .get(lower(email), courseId) as any;
}

export function cohortById(id: number | null | undefined) {
  if (!id) return undefined;
  return db.prepare(`
    SELECT c.*, ip.full_name AS instructor_name
    FROM cohorts c LEFT JOIN instructor_profiles ip ON ip.id = c.instructor_profile_id
    WHERE c.id = ?
  `).get(id) as any;
}

export function completedModules(email: string, courseId: string): number[] {
  const row = db.prepare("SELECT completed_json FROM course_progress WHERE email = ? AND course_id = ?")
    .get(lower(email), courseId) as any;
  return moduleList(row?.completed_json) as number[];
}

export function attendanceOf(email: string, cohortId: number | null | undefined) {
  if (!cohortId) return { classes: 0, present: 0, percent: 0 };
  const row = db.prepare(`
    SELECT COUNT(*) AS classes, COALESCE(SUM(a.present), 0) AS present
    FROM live_sessions s LEFT JOIN attendance a ON a.session_id = s.id AND a.email = ?
    WHERE s.cohort_id = ?
  `).get(lower(email), cohortId) as { classes: number; present: number };
  return {
    classes: row.classes,
    present: row.present,
    percent: row.classes ? Math.floor((row.present * 100) / row.classes) : 0,
  };
}

export function latestSubmission(email: string, courseId: string, kind: Kind) {
  return db.prepare("SELECT * FROM submissions WHERE course_id = ? AND email = ? AND kind = ? ORDER BY id DESC LIMIT 1")
    .get(courseId, lower(email), kind) as any;
}

export function questionCount(exam: { id: number; quiz_data?: string | null }): number {
  if (exam.quiz_data) return moduleList(exam.quiz_data).length;
  return (db.prepare("SELECT COUNT(*) AS n FROM exam_questions WHERE exam_id = ?").get(exam.id) as { n: number }).n;
}

export function completionStatus(email: string, courseId: string) {
  const course = db.prepare("SELECT id, delivery, syllabus FROM courses WHERE id = ?").get(courseId) as any;
  const enrolment = course ? enrolmentOf(email, courseId) : undefined;
  if (!course || !enrolment) return null;

  const delivery: Delivery = course.delivery === "self-paced" ? "self-paced" : "cohort";
  const checks: { key: string; label: string; met: boolean; detail: string }[] = [];

  const total = moduleList(course.syllabus).length;
  const done = completedModules(email, courseId).filter((i) => i < total).length;
  const cohort = cohortById(enrolment.cohort_id);
  const attendance = attendanceOf(email, cohort?.id);

  if (delivery === "self-paced") {
    checks.push({
      key: "lessons",
      label: "All modules completed",
      met: total > 0 && done === total,
      detail: `${done} of ${total} done`,
    });
  } else {
    checks.push({
      key: "attendance",
      label: `At least ${ATTENDANCE_REQUIRED}% of classes attended`,
      met: attendance.classes > 0 && attendance.present * 100 >= ATTENDANCE_REQUIRED * attendance.classes,
      detail: !cohort
        ? "You are not in a cohort yet"
        : attendance.classes
          ? `${attendance.present} of ${attendance.classes} classes (${attendance.percent}%)`
          : "No classes scheduled yet",
    });
    checks.push({
      key: "cohort",
      label: "Cohort finished",
      met: !!cohort && today() > cohort.end_date,
      detail: cohort ? `Ends ${new Date(cohort.end_date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}` : "You are not in a cohort yet",
    });
  }

  const capstone = latestSubmission(email, courseId, "capstone");
  checks.push({
    key: "capstone",
    label: "Capstone passed",
    met: capstone?.status === "passed",
    detail: !capstone ? "Not submitted" : capstone.status === "passed" ? "Passed" : capstone.status === "needs_work" ? "Needs more work" : "Waiting for feedback",
  });
  const project = latestSubmission(email, courseId, "project");
  checks.push({
    key: "project",
    label: "Project submitted",
    met: !!project,
    detail: project ? "Submitted" : "Not submitted",
  });

  // Every published final exam that has questions must be passed
  const finals = (db.prepare("SELECT id, quiz_data FROM exams WHERE course_id = ? AND exam_type = 'final' AND is_published = 1").all(courseId) as any[])
    .filter((e) => questionCount(e) > 0);
  if (finals.length) {
    const passed = finals.filter((e) =>
      db.prepare("SELECT 1 FROM exam_attempts WHERE exam_id = ? AND LOWER(user_id) = ? AND passed = 1").get(e.id, lower(email))
    ).length;
    checks.push({
      key: "exam",
      label: finals.length > 1 ? "Final exams passed" : "Final exam passed",
      met: passed === finals.length,
      detail: finals.length > 1 ? `${passed} of ${finals.length} passed` : passed ? "Passed" : "Not passed yet",
    });
  }

  return { delivery, enrolment, cohort, attendance, modules: { total, done }, checks, eligible: checks.every((c) => c.met) };
}

export function certificateFor(email: string, courseId: string) {
  return db.prepare("SELECT * FROM certificates WHERE email = ? AND course_id = ?").get(lower(email), courseId) as any;
}

// Returns the learner's certificate, creating it the first time the rules are met.
// A withdrawn certificate is returned as it is and never replaced.
export function issueIfEarned(email: string, courseId: string) {
  const existing = certificateFor(email, courseId);
  if (existing) return existing;

  const status = completionStatus(email, courseId);
  if (!status?.eligible) return null;

  const course = db.prepare(`
    SELECT c.title, COALESCE(
      (SELECT ip.full_name FROM course_instructors ci
         JOIN instructor_profiles ip ON ip.id = ci.instructor_profile_id
        WHERE ci.course_id = c.id ORDER BY ci.display_order LIMIT 1),
      c.instructorName
    ) AS instructorName
    FROM courses c WHERE c.id = ?
  `).get(courseId) as any;
  const account = db.prepare("SELECT name FROM users WHERE LOWER(email) = ?").get(lower(email)) as any;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT OR IGNORE INTO certificates (code, email, course_id, learner_name, course_title, instructor_name, issued_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    newCertificateCode(),
    lower(email),
    courseId,
    account?.name || status.enrolment.name,
    course.title,
    status.cohort?.instructor_name || course.instructorName || "",
    now
  );
  db.prepare("UPDATE enrollments SET status = 'Completed', course_completed_at = COALESCE(course_completed_at, ?) WHERE LOWER(email) = ? AND courseId = ?")
    .run(now, lower(email), courseId);

  return certificateFor(email, courseId);
}

// Course materials close 15 days after the certificate is downloaded
export function accessExpired(email: string, courseId: string): boolean {
  const at = enrolmentOf(email, courseId)?.certificate_downloaded_at;
  return !!at && (Date.now() - new Date(at).getTime()) / 86_400_000 > 15;
}
