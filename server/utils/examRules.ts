// When a learner may start an exam: its open and close dates, and how many tries it allows.
import db from "../db/database.js";

export interface ExamAccess {
  id: number;
  opens_at?: string | null;
  closes_at?: string | null;
  max_attempts?: number | null;
}

export type Availability = "open" | "not_open" | "closed";

const time = (iso?: string | null) => (iso ? new Date(iso).getTime() : null);

export function availability(exam: ExamAccess, now = Date.now()): Availability {
  const opens = time(exam.opens_at);
  const closes = time(exam.closes_at);
  if (opens !== null && now < opens) return "not_open";
  if (closes !== null && now >= closes) return "closed";
  return "open";
}

// Every attempt counts, including one that was started and never finished
export const attemptsUsed = (examId: number, email: string) =>
  (db.prepare("SELECT COUNT(*) AS n FROM exam_attempts WHERE exam_id = ? AND LOWER(user_id) = ?").get(examId, email.toLowerCase()) as { n: number }).n;

export const attemptsLeft = (exam: ExamAccess, email: string) =>
  exam.max_attempts ? Math.max(0, exam.max_attempts - attemptsUsed(exam.id, email)) : null;

const utc = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " UTC";

// A message when this learner cannot start the exam now, otherwise null
export function startProblem(exam: ExamAccess, email: string, now = Date.now()): string | null {
  const when = availability(exam, now);
  if (when === "not_open") return `This exam opens on ${utc(exam.opens_at!)}.`;
  if (when === "closed") return `This exam closed on ${utc(exam.closes_at!)}.`;
  if (attemptsLeft(exam, email) === 0) return `You have used all ${exam.max_attempts} attempts allowed for this exam.`;
  return null;
}

// The learner's screen submits when time runs out. The server allows this much extra for the network and clock drift.
export const TIME_GRACE_MS = 2 * 60 * 1000;

// SQLite stores started_at as UTC text without a zone
const startedAtMs = (startedAt: string) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(startedAt) ? startedAt : startedAt.replace(" ", "T") + "Z").getTime();

// True when an attempt is handed in after its time limit plus the grace period
export function isLate(startedAt: string, durationMinutes: number | null | undefined, now = Date.now()): boolean {
  const limit = (durationMinutes || 30) * 60 * 1000 + TIME_GRACE_MS;
  return now - startedAtMs(startedAt) > limit;
}
