import { Request, Response } from "express";
import db from "../db/database.js";
import bcrypt from "bcrypt";
import crypto from "crypto";
import { generateSlidesFromInstructions } from "../services/geminiService.js";
import * as UserRepository from "../repositories/UserRepository.js";
import * as AuditRepository from "../repositories/AuditRepository.js";
import { getBootstrapRole } from "../config/security.js";
import { sessionUser } from "../middlewares/auth.js";
import { catchAsync } from "../utils/catchAsync.js";
import { courseProblem, profileCourseIds, setProfileCourses } from "../utils/instructors.js";
import { sendInstructorEmail } from "../utils/notifications.js";
import { questionCount } from "../utils/completion.js";
import { draftConflict, needsDraft, saveDraft } from "../utils/drafts.js";
import { keepOriginal, lessonChangeProblem, recordRevision, syncLessonText } from "../utils/syllabusRules.js";

// GET /api/instructors - Return all instructor profiles
export function listInstructors(req: Request, res: Response) {
  try {
    const profiles = db.prepare(`
      SELECT id, user_email, full_name, academic_title, short_bio, linkedin_url, avatar_url
      FROM instructor_profiles
      ORDER BY full_name ASC
    `).all() as any[];

    // Email addresses and assignments are for admins only
    const isAdmin = sessionUser(req)?.role === "admin";
    return res.json({
      success: true,
      profiles: profiles.map(({ user_email, ...shown }) =>
        isAdmin ? { ...shown, user_email, courseIds: profileCourseIds(shown.id) } : shown)
    });
  } catch (err: any) {
    console.error("[LIST INSTRUCTORS ERR]", err);
    return res.status(500).json({ error: "Failed to retrieve instructor profiles: " + err.message });
  }
}

// GET /api/instructors/email/:email - Helper to fetch a profile by email
export function getInstructorByEmail(req: Request, res: Response) {
  const { email } = req.params;
  if (req.user!.role !== "admin" && req.user!.email.trim().toLowerCase() !== email.trim().toLowerCase()) {
    return res.status(403).json({ error: "You can only look up your own profile." });
  }
  try {
    const profile = db.prepare(`
      SELECT id, user_email, full_name, academic_title, short_bio, linkedin_url, avatar_url
      FROM instructor_profiles
      WHERE LOWER(user_email) = ?
    `).get(email.trim().toLowerCase()) as any;

    if (!profile) {
      return res.status(404).json({ error: "Instructor profile not found for this email address." });
    }

    return res.json({
      success: true,
      profile
    });
  } catch (err: any) {
    console.error("[GET INSTRUCTOR BY EMAIL ERR]", err);
    return res.status(500).json({ error: "Failed to query instructor profile: " + err.message });
  }
}

// POST /api/admin/instructors - Admin adds an instructor, who is told by email.
// Someone without an account gets one, with a link to choose a password.
export const createInstructorProfile = catchAsync(async (req: Request, res: Response) => {
  const { user_email, full_name, academic_title, short_bio, linkedin_url, avatar_url } = req.body;
  const email = user_email.trim().toLowerCase();
  const courseIds: string[] = Array.from(new Set<string>(req.body.courseIds ?? []));

  const user = UserRepository.findByEmail(email);
  if (user?.is_active === 0) return res.status(400).json({ error: "This account is deactivated. Reactivate it under Users & Access first." });
  if (db.prepare("SELECT 1 FROM instructor_profiles WHERE LOWER(user_email) = ?").get(email)) {
    return res.status(409).json({ error: "This person is already an instructor. Edit them instead." });
  }
  const problem = courseProblem(courseIds);
  if (problem) return res.status(400).json({ error: problem });

  // Nobody knows this password; the emailed link lets the person choose their own
  const passwordHash = user ? "" : await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
  let profileId: number | bigint = 0;
  db.transaction(() => {
    if (!user) {
      UserRepository.createStudent({ email, name: full_name, passwordHash, role: getBootstrapRole(email) ?? "instructor", isVerified: 0 });
    } else if (user.role === "student") {
      db.prepare("UPDATE users SET role = 'instructor' WHERE email = ?").run(user.email);
    }
    profileId = db.prepare(`
      INSERT INTO instructor_profiles (user_email, full_name, academic_title, short_bio, linkedin_url, avatar_url)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(email, full_name, academic_title, short_bio || "", linkedin_url || "", avatar_url || "").lastInsertRowid;
    setProfileCourses(profileId, courseIds);
  })();
  AuditRepository.logLoginEvent(email, full_name, "ACCESS_CHANGED", `Added as an instructor (by ${req.user!.email})`);

  return res.status(201).json({ success: true, profileId: Number(profileId), ...(await sendInstructorEmail(email, courseIds)) });
});

// POST /api/admin/instructors/:id/notify - Send the instructor email again
export const resendInstructorEmail = catchAsync(async (req: Request, res: Response) => {
  const profile = db.prepare("SELECT id, user_email FROM instructor_profiles WHERE id = ?").get(req.params.id) as
    { id: number; user_email: string } | undefined;
  if (!profile) return res.status(404).json({ error: "Instructor not found." });
  return res.json({ success: true, ...(await sendInstructorEmail(profile.user_email, profileCourseIds(profile.id))) });
});

// PUT /api/instructors/:id - Secure update routing (Admin OR matching Instructor email)
export async function updateInstructorProfile(req: Request, res: Response) {
  const { id } = req.params;
  const { full_name, academic_title, short_bio, linkedin_url, avatar_url } = req.body;
  const courseIds: string[] | undefined = req.body.courseIds && Array.from(new Set<string>(req.body.courseIds));
  const user = (req as any).user;

  try {
    // 1. Fetch profile to inspect ownership
    const profile = db.prepare("SELECT * FROM instructor_profiles WHERE id = ?").get(id) as any;
    if (!profile) {
      return res.status(404).json({ error: "Requested instructor profile session does not exist." });
    }

    // 2. Custom authorization logic checks
    const isAdmin = user.role === "admin";
    const isMatchingInstructor = user.role === "instructor" && user.email.trim().toLowerCase() === profile.user_email.toLowerCase();

    if (!isAdmin && !isMatchingInstructor) {
      return res.status(403).json({
        error: "Access Denied: You do not hold sufficient clearance to modify this instructor credentials profile."
      });
    }

    if (courseIds) {
      if (!isAdmin) return res.status(403).json({ error: "Only an admin can assign courses." });
      const problem = courseProblem(courseIds, profileCourseIds(profile.id));
      if (problem) return res.status(400).json({ error: problem });
    }

    // 3. Complete the update in database
    db.prepare(`
      UPDATE instructor_profiles
      SET full_name = ?, academic_title = ?, short_bio = ?, linkedin_url = ?, avatar_url = ?
      WHERE id = ?
    `).run(
      full_name.trim(),
      academic_title.trim(),
      (short_bio || "").trim(),
      (linkedin_url || "").trim(),
      (avatar_url || "").trim(),
      id
    );

    // Sync full name back to standard users table if matching
    try {
      db.prepare("UPDATE users SET name = ? WHERE LOWER(email) = ?").run(full_name.trim(), profile.user_email.toLowerCase());
    } catch (_) {}

    const newCourses = courseIds ? setProfileCourses(profile.id, courseIds) : [];
    const told = newCourses.length ? await sendInstructorEmail(profile.user_email, newCourses) : null;

    return res.json({
      success: true,
      ...told,
      message: "Instructor profile credentials updated successfully.",
      profile: {
        id: Number(id),
        user_email: profile.user_email,
        full_name: full_name.trim(),
        academic_title: academic_title.trim(),
        short_bio: (short_bio || "").trim(),
        linkedin_url: (linkedin_url || "").trim(),
        avatar_url: (avatar_url || "").trim()
      }
    });

  } catch (err: any) {
    console.error("[UPDATE INSTRUCTOR PROFILE ERR]", err);
    return res.status(500).json({ error: "Failed to persist profile modifications: " + err.message });
  }
}

// PUT /api/instructors/me - An instructor saves their own details. The profile
// is created on the first save; courses can only be assigned by an admin.
export async function saveOwnProfile(req: Request, res: Response) {
  if (req.body.courseIds) return res.status(403).json({ error: "Only an admin can assign courses." });
  if (!req.body.short_bio) return res.status(400).json({ error: "Please write a short bio." });
  const email = req.user!.email.trim().toLowerCase();
  db.prepare(`
    INSERT OR IGNORE INTO instructor_profiles (user_email, full_name, academic_title, short_bio)
    VALUES (?, ?, ?, '')
  `).run(email, req.body.full_name, req.body.academic_title);
  const { id } = db.prepare("SELECT id FROM instructor_profiles WHERE LOWER(user_email) = ?").get(email) as { id: number };
  req.params.id = String(id);
  return updateInstructorProfile(req, res);
}

// GET /api/instructor/dashboard - Return courses assigned to active instructor
export function getInstructorDashboard(req: Request, res: Response) {
  const user = (req as any).user;
  if (!user) {
    return res.status(401).json({ error: "Unauthorized access." });
  }

  try {
    const isAdmin = user.role === "admin";
    let rows: any[] = [];

    if (isAdmin) {
      // Admins see all courses
      rows = db.prepare(`
        SELECT c.*,
               json_group_array(
                 json_object(
                   'id', ip.id,
                   'name', ip.full_name,
                   'title', ip.academic_title,
                   'avatar', ip.avatar_url,
                   'display_order', ci.display_order
                 )
               ) AS instructors_json
        FROM courses c
        LEFT JOIN course_instructors ci ON c.id = ci.course_id
        LEFT JOIN instructor_profiles ip ON ci.instructor_profile_id = ip.id
        GROUP BY c.id
      `).all() as any[];
    } else {
      const profile = db.prepare("SELECT id FROM instructor_profiles WHERE LOWER(user_email) = ?").get(user.email.trim().toLowerCase()) as any;
      if (!profile) {
        return res.json({ success: true, courses: [] });
      }

      rows = db.prepare(`
        SELECT c.*,
               json_group_array(
                 json_object(
                   'id', ip.id,
                   'name', ip.full_name,
                   'title', ip.academic_title,
                   'avatar', ip.avatar_url,
                   'display_order', ci.display_order
                 )
               ) AS instructors_json
        FROM courses c
        LEFT JOIN course_instructors ci ON c.id = ci.course_id
        LEFT JOIN instructor_profiles ip ON ci.instructor_profile_id = ip.id
        WHERE c.id IN (
          SELECT course_id FROM course_instructors WHERE instructor_profile_id = ?
        )
        GROUP BY c.id
      `).all(profile.id) as any[];
    }

    const courses = rows.map((r: any) => {
      let instructors: any[] = [];
      try {
        const parsed = JSON.parse(r.instructors_json);
        if (Array.isArray(parsed)) {
          instructors = parsed.filter((inst: any) => inst && inst.id !== null);
          instructors.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
        }
      } catch (err) {
        instructors = [];
      }

      const primaryInst = instructors[0] || null;

      return {
        id: r.id,
        title: r.title,
        type: r.type,
        difficulty: r.difficulty,
        topic: r.topic,
        description: r.description,
        fullDescription: r.fullDescription,
        instructorName: primaryInst ? primaryInst.name : r.instructorName,
        instructorTitle: primaryInst ? primaryInst.title : r.instructorTitle,
        duration: r.duration,
        lessonCount: r.lessonCount,
        rating: r.rating,
        enrolledCount: r.enrolledCount,
        partnerName: r.partnerName,
        skillsAcquired: JSON.parse(r.skillsAcquired || "[]"),
        requirements: JSON.parse(r.requirements || "[]"),
        syllabus: JSON.parse(r.syllabus || "[]"),
        thumbnailBg: r.thumbnailBg,
        thumbnailIconCode: r.thumbnailIconCode,
        isPaid: r.isPaid === 1,
        price: r.price,
        isLocked: r.is_locked === 1,
        instructors: instructors.map(i => ({ id: i.id, name: i.name, title: i.title, avatar: i.avatar })),
        instructor: primaryInst ? {
          name: primaryInst.name,
          title: primaryInst.title,
          avatar: primaryInst.avatar
        } : null
      };
    });

    return res.json({ success: true, courses });
  } catch (err: any) {
    console.error("[GET INSTRUCTOR DASHBOARD ERR]", err);
    return res.status(500).json({ error: "Failed to retrieve instructor dashboard details: " + err.message });
  }
}

// GET /api/instructor/courses/:courseId/students - Return students for course
export function getCourseStudents(req: Request, res: Response) {
  const { courseId } = req.params;

  try {
    const students = db.prepare(`
      SELECT email, name, timestamp AS enrollmentDate
      FROM enrollments
      WHERE courseId = ?
      ORDER BY timestamp DESC
    `).all(courseId) as any[];

    return res.json({
      success: true,
      students
    });
  } catch (err: any) {
    console.error("[GET COURSE STUDENTS ERR]", err);
    return res.status(500).json({ error: "Failed to query enrolled student records: " + err.message });
  }
}

// GET /api/instructor/courses/:courseId/materials - Return materials for course
export function getCourseMaterials(req: Request, res: Response) {
  const { courseId } = req.params;

  try {
    const materials = db.prepare(`
      SELECT id, course_id, title, file_url, created_at
      FROM course_materials
      WHERE course_id = ?
      ORDER BY created_at DESC
    `).all(courseId) as any[];

    return res.json({
      success: true,
      materials
    });
  } catch (err: any) {
    console.error("[GET COURSE MATERIALS ERR]", err);
    return res.status(500).json({ error: "Failed to query course materials: " + err.message });
  }
}

// POST /api/instructor/courses/:courseId/materials - Add course material
export function createCourseMaterial(req: Request, res: Response) {
  const { courseId } = req.params;
  const { title, file_url } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ error: "Material title is required." });
  }
  if (!file_url || !file_url.trim()) {
    return res.status(400).json({ error: "File URL is required." });
  }

  try {
    const result = db.prepare(`
      INSERT INTO course_materials (course_id, title, file_url)
      VALUES (?, ?, ?)
    `).run(courseId, title.trim(), file_url.trim());

    const newMaterial = db.prepare(`
      SELECT id, course_id, title, file_url, created_at
      FROM course_materials
      WHERE id = ?
    `).get(result.lastInsertRowid) as any;

    return res.status(201).json({
      success: true,
      message: "Course material added successfully.",
      material: newMaterial
    });
  } catch (err: any) {
    console.error("[CREATE COURSE MATERIAL ERR]", err);
    return res.status(500).json({ error: "Failed to persist course material record: " + err.message });
  }
}

// PUT /api/instructor/courses/:courseId/syllabus - Update Syllabus Markdown
export function updateCourseSyllabus(req: Request, res: Response) {
  const { courseId } = req.params;
  const { syllabus_content, syllabus, clientLastUpdatedAt } = req.body;
  const user = req.user!;

  try {
    const problem = lessonChangeProblem(courseId, syllabus);
    if (problem) return res.status(409).json({ error: problem, code: "LESSONS_IN_USE" });

    keepOriginal(courseId);
    if (needsDraft(user.role, courseId)) {
      if (draftConflict(courseId, user.email, clientLastUpdatedAt)) {
        return res.status(409).json({ error: "Conflict: Another instructor saved a draft since you opened this syllabus.", code: "CONCURRENCY_CONFLICT" });
      }
      saveDraft(courseId, syllabus_content, syllabus, user.email);
      recordRevision(courseId, syllabus_content, syllabus, user.email, "draft");
      return res.json({ success: true, draft: true, message: "Draft saved. Students see it after an admin publishes it.", syllabus_content });
    }

    if (syllabus && Array.isArray(syllabus)) {
      db.prepare(`
        UPDATE courses SET syllabus_content = ?, syllabus = ? WHERE id = ?
      `).run(syllabus_content || "", JSON.stringify(syllabus), courseId);
    } else {
      db.prepare(`
        UPDATE courses SET syllabus_content = ? WHERE id = ?
      `).run(syllabus_content || "", courseId);
    }
    db.prepare("UPDATE courses SET syllabus_last_updated_at = ?, syllabus_last_updated_by = ? WHERE id = ?")
      .run(new Date().toISOString(), user.email, courseId);
    recordRevision(courseId, syllabus_content, syllabus, user.email, "saved");
    if (Array.isArray(syllabus)) syncLessonText(courseId, syllabus);

    return res.json({
      success: true,
      message: "Course syllabus updated successfully.",
      syllabus_content
    });
  } catch (err: any) {
    console.error("[UPDATE SYLLABUS ERR]", err);
    return res.status(500).json({ error: "Failed to update course syllabus: " + err.message });
  }
}

const isoOrNull = (value: unknown) => (value ? new Date(String(value)).toISOString() : null);

// POST /api/instructor/exams/:examId/duplicate - Copy an exam and its questions as a new draft
export function duplicateCourseExam(req: Request, res: Response) {
  try {
    const source = db.prepare("SELECT * FROM exams WHERE id = ?").get(req.params.examId) as any;
    if (!source) return res.status(404).json({ error: "Exam not found." });

    let quiz = source.quiz_data as string | null;
    if (!quiz) {
      const legacy = db.prepare("SELECT id, question_text, question_type, options, correct_answer, points FROM exam_questions WHERE exam_id = ? ORDER BY id ASC").all(source.id) as any[];
      quiz = JSON.stringify(legacy.map((q) => ({ ...q, options: JSON.parse(q.options || "[]") })));
    }

    // The copy starts as a draft with no dates, so nothing reaches learners by accident
    const result = db.prepare(`
      INSERT INTO exams (course_id, title, description, is_published, questions_to_display, passing_score_percentage, duration_minutes, exam_type, lesson_reference, lesson_id, quiz_data, max_attempts)
      VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(source.course_id, `Copy of ${source.title}`.slice(0, 200), source.description || "", source.questions_to_display, source.passing_score_percentage, source.duration_minutes, source.exam_type, source.lesson_reference, source.lesson_id, quiz, source.max_attempts);

    return res.status(201).json({ success: true, examId: result.lastInsertRowid });
  } catch (err: any) {
    console.error("[DUPLICATE EXAM ERR]", err);
    return res.status(500).json({ error: "Failed to copy the exam: " + err.message });
  }
}

// POST /api/instructor/courses/:courseId/exams - Create a course exam
export function createCourseExam(req: Request, res: Response) {
  const { courseId } = req.params;
  const { title, description, questions_to_display, passing_score_percentage, duration_minutes, exam_type, lesson_reference, lesson_id, max_attempts, opens_at, closes_at } = req.body;

  try {
    const questionsToDisplayVal = Number(questions_to_display) || 5;
    const passingScoreVal = Number(passing_score_percentage) || 70;
    const durationMinutesVal = Number(duration_minutes) || 30;
    const examTypeVal = (exam_type === "lesson" || exam_type === "final") ? exam_type : "final";
    const lessonRefVal = lesson_reference !== undefined ? (lesson_reference || null) : null;
    const lessonIdVal = lesson_id !== undefined && lesson_id !== null && lesson_id !== "" ? Number(lesson_id) : null;

    const result = db.prepare(`
      INSERT INTO exams (course_id, title, description, is_published, questions_to_display, passing_score_percentage, duration_minutes, exam_type, lesson_reference, lesson_id, max_attempts, opens_at, closes_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(courseId, title.trim(), (description || "").trim(), 0, questionsToDisplayVal, passingScoreVal, durationMinutesVal, examTypeVal, lessonRefVal, lessonIdVal, max_attempts || null, isoOrNull(opens_at), isoOrNull(closes_at));

    return res.status(201).json({
      success: true,
      message: "Course exam created successfully.",
      examId: result.lastInsertRowid
    });
  } catch (err: any) {
    console.error("[CREATE EXAM ERR]", err);
    return res.status(500).json({ error: "Failed to create course exam: " + err.message });
  }
}

// PUT /api/instructor/exams/:examId - Update course exam configurations
export function updateCourseExam(req: Request, res: Response) {
  const { examId } = req.params;
  const { title, description, is_published, questions_to_display, passing_score_percentage, duration_minutes, exam_type, lesson_reference, lesson_id, quiz_data, max_attempts, opens_at, closes_at } = req.body;

  try {
    const publishedVal = (is_published === true || is_published === 1) ? 1 : 0;
    const questionsToDisplayVal = Number(questions_to_display) || 5;
    const passingScoreVal = Number(passing_score_percentage) || 70;
    const durationMinutesVal = Number(duration_minutes) || 30;
    const examTypeVal = (exam_type === "lesson" || exam_type === "final") ? exam_type : "final";
    const lessonRefVal = lesson_reference !== undefined ? (lesson_reference || null) : null;
    const lessonIdVal = lesson_id !== undefined && lesson_id !== null && lesson_id !== "" ? Number(lesson_id) : null;
    const quizDataStr = typeof quiz_data === "string" ? quiz_data : (quiz_data ? JSON.stringify(quiz_data) : null);

    if (publishedVal && !questionCount({ id: Number(examId), quiz_data: quizDataStr })) {
      return res.status(400).json({ error: "Add at least one question before publishing." });
    }

    // A request that leaves these out keeps what is saved; null clears them
    const kept = db.prepare("SELECT max_attempts, opens_at, closes_at FROM exams WHERE id = ?").get(examId) as any;
    const attemptsVal = max_attempts === undefined ? kept?.max_attempts ?? null : max_attempts || null;
    const opensVal = opens_at === undefined ? kept?.opens_at ?? null : isoOrNull(opens_at);
    const closesVal = closes_at === undefined ? kept?.closes_at ?? null : isoOrNull(closes_at);
    if (opensVal && closesVal && new Date(closesVal) <= new Date(opensVal)) {
      return res.status(400).json({ error: "The closing date must be after the opening date." });
    }

    db.prepare(`
      UPDATE exams
      SET title = ?, description = ?, is_published = ?, questions_to_display = ?, passing_score_percentage = ?, duration_minutes = ?, exam_type = ?, lesson_reference = ?, lesson_id = ?, quiz_data = ?, max_attempts = ?, opens_at = ?, closes_at = ?
      WHERE id = ?
    `).run(title.trim(), (description || "").trim(), publishedVal, questionsToDisplayVal, passingScoreVal, durationMinutesVal, examTypeVal, lessonRefVal, lessonIdVal, quizDataStr, attemptsVal, opensVal, closesVal, examId);

    return res.json({
      success: true,
      message: "Exam updated successfully."
    });
  } catch (err: any) {
    console.error("[UPDATE EXAM CFG ERR]", err);
    return res.status(500).json({ error: "Failed to update course exam: " + err.message });
  }
}

// GET /api/instructor/courses/:courseId/exams - List course exams
export function listCourseExams(req: Request, res: Response) {
  const { courseId } = req.params;

  try {
    const exams = db.prepare(`
      SELECT * FROM exams WHERE course_id = ? ORDER BY id DESC
    `).all(courseId) as any[];

    // Hydrate exams with questions
    const hydratedExams = exams.map((exam) => {
      let questions = [];
      if (exam.quiz_data) {
        try {
          questions = typeof exam.quiz_data === "string" ? JSON.parse(exam.quiz_data) : exam.quiz_data || [];
        } catch (e) {
          questions = [];
        }
      } else {
        const legacyQuestions = db.prepare(`
          SELECT * FROM exam_questions WHERE exam_id = ? ORDER BY id ASC
        `).all(exam.id) as any[];
        questions = legacyQuestions.map(q => ({
          ...q,
          options: JSON.parse(q.options || "[]")
        }));
      }

      return {
        ...exam,
        is_published: exam.is_published === 1,
        questions
      };
    });

    return res.json({
      success: true,
      exams: hydratedExams
    });
  } catch (err: any) {
    console.error("[LIST EXAMS ERR]", err);
    return res.status(500).json({ error: "Failed to retrieve course exams: " + err.message });
  }
}

// POST /api/instructor/exams/:examId/questions - Add a question to an exam
export function createExamQuestion(req: Request, res: Response) {
  const { examId } = req.params;
  const { question_text, question_type, options, correct_answer, points } = req.body;

  try {
    const optionsJson = JSON.stringify(options || []);

    const result = db.prepare(`
      INSERT INTO exam_questions (exam_id, question_text, question_type, options, correct_answer, points)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(examId, question_text.trim(), question_type, optionsJson, correct_answer.trim(), points || 1);

    return res.status(201).json({
      success: true,
      message: "Exam question added successfully.",
      questionId: result.lastInsertRowid
    });
  } catch (err: any) {
    console.error("[CREATE QUESTION ERR]", err);
    return res.status(500).json({ error: "Failed to create exam question: " + err.message });
  }
}

// PUT /api/instructor/exams/:examId/questions/:questionId - Edit a question
export function updateExamQuestion(req: Request, res: Response) {
  const { examId, questionId } = req.params;
  const { question_text, question_type, options, correct_answer, points } = req.body;

  try {
    // Verify question matches this exam
    const questionExists = db.prepare("SELECT 1 FROM exam_questions WHERE id = ? AND exam_id = ?").get(questionId, examId);
    if (!questionExists) {
      return res.status(404).json({ error: "Question not found or does not belong to this exam." });
    }

    const optionsJson = JSON.stringify(options || []);

    db.prepare(`
      UPDATE exam_questions
      SET question_text = ?, question_type = ?, options = ?, correct_answer = ?, points = ?
      WHERE id = ? AND exam_id = ?
    `).run(question_text.trim(), question_type, optionsJson, correct_answer.trim(), points || 1, questionId, examId);

    return res.json({
      success: true,
      message: "Exam question updated successfully."
    });
  } catch (err: any) {
    console.error("[UPDATE QUESTION ERR]", err);
    return res.status(500).json({ error: "Failed to updates exam question: " + err.message });
  }
}

// DELETE /api/instructor/exams/:examId - Optional but highly valuable delete exam
export function deleteCourseExam(req: Request, res: Response) {
  const { examId } = req.params;

  try {
    // Results are never deleted: an exam someone has sat can only be unpublished
    if (db.prepare("SELECT 1 FROM exam_attempts WHERE exam_id = ?").get(examId)) {
      return res.status(409).json({ error: "Learners have taken this exam, so it cannot be deleted. Unpublish it instead." });
    }
    db.prepare("DELETE FROM exams WHERE id = ?").run(examId);

    return res.json({
      success: true,
      message: "Exam deleted successfully."
    });
  } catch (err: any) {
    console.error("[DELETE EXAM ERR]", err);
    return res.status(500).json({ error: "Failed to delete exam: " + err.message });
  }
}

// DELETE /api/instructor/exams/:examId/questions/:questionId - Optional but highly valuable delete question
export function deleteExamQuestion(req: Request, res: Response) {
  const { examId, questionId } = req.params;

  try {
    db.prepare("DELETE FROM exam_questions WHERE id = ? AND exam_id = ?").run(questionId, examId);

    return res.json({
      success: true,
      message: "Exam question deleted successfully."
    });
  } catch (err: any) {
    console.error("[DELETE QUESTION ERR]", err);
    return res.status(500).json({ error: "Failed to delete exam question: " + err.message });
  }
}

// POST /api/lessons/:lessonId/slides - Save or update custom slide deck
export function saveCustomSlides(req: Request, res: Response) {
  const { lessonId } = req.params;
  const { slide_content, format_type } = req.body;
  const user = (req as any).user;

  if (!user) {
    return res.status(401).json({ error: "Authentication required." });
  }

  if (!slide_content) {
    return res.status(400).json({ error: "Slide content is required." });
  }

  if (format_type !== "markdown" && format_type !== "json") {
    return res.status(400).json({ error: "Format type must be 'markdown' or 'json'." });
  }

  try {
    const instructorId = user.email.toLowerCase().trim();

    // 1. Insert into slide_revisions first as an immutable log
    db.prepare(`
      INSERT INTO slide_revisions (lesson_id, instructor_id, slide_content, format_type, created_at)
      VALUES (?, ?, ?, ?, datetime('now'))
    `).run(lessonId, instructorId, slide_content, format_type);

    // 2. Update active instructor_slides table
    db.prepare(`
      INSERT INTO instructor_slides (instructor_id, lesson_id, slide_content, format_type, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(instructor_id, lesson_id) DO UPDATE SET
        slide_content = excluded.slide_content,
        format_type = excluded.format_type,
        updated_at = datetime('now')
    `).run(instructorId, lessonId, slide_content, format_type);

    return res.json({
      success: true,
      message: "Slide deck published successfully to course theater database."
    });
  } catch (err: any) {
    console.error("[SAVE CUSTOM SLIDES ERR]", err);
    return res.status(500).json({ error: "Failed to save slide deck: " + err.message });
  }
}

// GET /api/lessons/:lessonId/slides/revisions - Retrieve revision history list
export function getSlideRevisions(req: Request, res: Response) {
  const { lessonId } = req.params;

  try {
    const revisions = db.prepare(`
      SELECT id, lesson_id, instructor_id, slide_content, format_type, created_at
      FROM slide_revisions
      WHERE lesson_id = ?
      ORDER BY created_at DESC
    `).all(lessonId) as any[];

    return res.json({
      success: true,
      revisions
    });
  } catch (err: any) {
    console.error("[GET SLIDE REVISIONS ERR]", err);
    return res.status(500).json({ error: "Failed to retrieve slide revisions: " + err.message });
  }
}

// GET /api/lessons/:lessonId/slides - Retrieve custom slide deck
export function getCustomSlides(req: Request, res: Response) {
  const { lessonId } = req.params;

  try {
    const slideRow = db.prepare(`
      SELECT slide_content, format_type, updated_at
      FROM instructor_slides
      WHERE lesson_id = ?
      ORDER BY updated_at DESC
      LIMIT 1
    `).get(lessonId) as any;

    if (!slideRow) {
      return res.json({
        success: true,
        slides: null
      });
    }

    return res.json({
      success: true,
      slides: {
        slide_content: slideRow.slide_content,
        format_type: slideRow.format_type
      }
    });
  } catch (err: any) {
    console.error("[GET CUSTOM SLIDES ERR]", err);
    return res.status(500).json({ error: "Failed to retrieve custom slides: " + err.message });
  }
}

// POST /api/ai/generate-slides - Auto-generate slides with LLM Scribe
export async function generateSlidesAI(req: Request, res: Response) {
  const { instructions } = req.body;

  if (!instructions || !instructions.trim()) {
    return res.status(400).json({ error: "Lesson instructions or text content are required." });
  }

  try {
    const generatedList = await generateSlidesFromInstructions(instructions);
    return res.json({
      success: true,
      slides: generatedList
    });
  } catch (err: any) {
    console.error("[GENERATE SLIDES AI ERR]", err);
    return res.status(500).json({ error: "Failed to auto-generate slides: " + err.message });
  }
}

