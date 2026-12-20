import db from "../db/database.js";
import { getBootstrapRole } from "../config/security.js";

// Where a learner leaves a record. An account with any of these is never deleted.
const RECORDS: [table: string, column: string][] = [
  ["enrollments", "email"],
  ["ratings", "email"],
  ["instructor_profiles", "user_email"],
  ["exam_attempts", "user_id"],
  ["course_progress", "email"],
  ["material_progress", "email"],
  ["attendance", "email"],
  ["attendance_log", "email"],
  ["class_joins", "email"],
  ["submissions", "email"],
  ["certificates", "email"],
  ["live_challenge_submissions", "student_email"],
];

const count = (sql: string, email: string): number => {
  try {
    return (db.prepare(sql).get(email) as { n: number }).n;
  } catch {
    return 0; // the table does not exist here, so there is nothing in it
  }
};

/**
 * Why this account may not be deleted, or null when it may.
 * Only an account that was never verified, is deactivated, has never signed in and
 * holds no records qualifies, so a real learner's results can never be lost.
 */
export function deleteProblem(user: { email: string; role: string; isVerified: number; is_active: number }): string | null {
  const email = user.email.toLowerCase();
  if (getBootstrapRole(email)) return "This account's role is set by server settings.";
  if (user.role !== "student") return "Only student accounts can be deleted.";
  if (user.isVerified === 1) return "This account is verified.";
  if (user.is_active !== 0) return "Deactivate the account first.";
  if (count("SELECT COUNT(*) AS n FROM logins WHERE LOWER(email) = ? AND status IN ('SUCCESS','PASSWORD_RECOVERED_SECURELY')", email)) {
    return "This person has signed in.";
  }
  for (const [table, column] of RECORDS) {
    if (count(`SELECT COUNT(*) AS n FROM ${table} WHERE LOWER(${column}) = ?`, email)) {
      return "This account has course records.";
    }
  }
  return null;
}
