import { Request, Response } from "express";
import db from "../db/database.js";
import { emailAssignedInstructors } from "../utils/notifications.js";
import { sessionUser } from "../middlewares/auth.js";
import { teachingCourseIds } from "../utils/access.js";
import { deleteDraft, draftConflict, getDraft, isNewer, needsDraft, saveDraft } from "../utils/drafts.js";
import { keepOriginal, lessonChangeProblem, recordRevision, syncLessonText } from "../utils/syllabusRules.js";


// Lesson material: a video, a document, published slides or a scheduled class
const HAS_CONTENT = `(
  EXISTS (SELECT 1 FROM lessons l WHERE l.course_id = c.id AND (l.video_playback_id IS NOT NULL OR l.document_key IS NOT NULL))
  OR EXISTS (SELECT 1 FROM instructor_slides s WHERE s.lesson_id = c.id)
  OR EXISTS (SELECT 1 FROM lesson_notes n JOIN lessons l ON l.id = n.lesson_id WHERE l.course_id = c.id AND n.published = 1)
  OR EXISTS (SELECT 1 FROM lesson_resources r JOIN lessons l ON l.id = r.lesson_id WHERE l.course_id = c.id)
  OR EXISTS (SELECT 1 FROM live_sessions ls WHERE ls.course_id = c.id AND datetime(ls.end_time) > datetime('now'))
)`;

// The next cohort that has not started: dates, and whether any seat is left
function upcomingCohort(courseId: string) {
  const row = db.prepare(`
    SELECT k.start_date AS startDate, k.end_date AS endDate,
           (SELECT COUNT(DISTINCT LOWER(e.email)) FROM enrollments e WHERE e.cohort_id = k.id) >= k.seats AS full
    FROM cohorts k WHERE k.course_id = ? AND k.start_date >= date('now')
    ORDER BY k.start_date LIMIT 1
  `).get(courseId) as { startDate: string; endDate: string; full: number } | undefined;
  return row ? { startDate: row.startDate, endDate: row.endDate, full: !!row.full } : null;
}

// A hidden course stays visible to the people already registered on it or teaching it
function ownHiddenCourseIds(req: Request): string[] {
  const user = sessionUser(req);
  if (!user) return [];
  const enrolled = db.prepare("SELECT courseId FROM enrollments WHERE LOWER(email) = ?").all(user.email) as { courseId: string }[];
  return [...enrolled.map((e) => e.courseId), ...teachingCourseIds(user)];
}

// Published courses, plus the caller's own hidden ones
export function listCourses(req: Request, res: Response) {
  try {
    const rows = db.prepare(`
      SELECT c.*,
             (SELECT name FROM users WHERE users.email = c.syllabus_last_updated_by) AS syllabus_last_updated_by_name,
             ${HAS_CONTENT} AS has_content,
             json_group_array(
               json_object(
                 'id', ip.id,
                 'name', ip.full_name,
                 'title', ip.academic_title,
                 'avatar', ip.avatar_url,
                 'bio', ip.short_bio,
                 'display_order', ci.display_order
               )
             ) AS instructors_json
      FROM courses c
      LEFT JOIN course_instructors ci ON c.id = ci.course_id
      LEFT JOIN instructor_profiles ip ON ci.instructor_profile_id = ip.id
      WHERE c.is_locked = 0 OR c.id IN (SELECT value FROM json_each(?))
      GROUP BY c.id
    `).all(JSON.stringify(ownHiddenCourseIds(req))) as any[];
    const courses = rows.map((r) => {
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
        syllabus_content: r.syllabus_content,
        syllabus_last_updated_at: r.syllabus_last_updated_at,
        syllabus_last_updated_by_name: r.syllabus_last_updated_by_name,
        thumbnailBg: r.thumbnailBg,
        thumbnailIconCode: r.thumbnailIconCode,
        isPaid: r.isPaid === 1,
        price: r.price,
        priceLabel: r.price_label,
        hasContent: !!r.has_content,
        delivery: r.delivery,
        nextCohort: upcomingCohort(r.id),
        isLocked: r.is_locked === 1,
        instructors: instructors.map(i => ({ id: i.id, name: i.name, title: i.title, avatar: i.avatar, bio: i.bio })),
        instructor: primaryInst ? {
          name: primaryInst.name,
          title: primaryInst.title,
          avatar: primaryInst.avatar
        } : null
      };
    });
    return res.json({ success: true, courses });
  } catch (err: any) {
    console.error("[GET COURSES ERR]", err);
    return res.status(500).json({ error: "Failed to retrieve courses database index: " + err.message });
  }
}

// List all courses for Admin (Returns all courses including locked ones)
export function listAdminCourses(req: Request, res: Response) {
  try {
    const rows = db.prepare(`
      SELECT c.*,
             (SELECT name FROM users WHERE users.email = c.syllabus_last_updated_by) AS syllabus_last_updated_by_name,
             ${HAS_CONTENT} AS has_content,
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
    const courses = rows.map((r) => {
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
        syllabus_content: r.syllabus_content,
        syllabus_last_updated_at: r.syllabus_last_updated_at,
        syllabus_last_updated_by: r.syllabus_last_updated_by,
        syllabus_last_updated_by_name: r.syllabus_last_updated_by_name,
        thumbnailBg: r.thumbnailBg,
        thumbnailIconCode: r.thumbnailIconCode,
        isPaid: r.isPaid === 1,
        price: r.price,
        priceLabel: r.price_label,
        hasContent: !!r.has_content,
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
    console.error("[GET ADMIN COURSES ERR]", err);
    return res.status(500).json({ error: "Failed to retrieve admin courses: " + err.message });
  }
}

// PUT /api/courses/:courseId/syllabus - Shared Syllabus editing controller
export function updateSharedSyllabus(req: Request, res: Response) {
  const { courseId } = req.params;
  const { syllabus_content, syllabus, clientLastUpdatedAt } = req.body;
  const user = (req as any).user;

  if (!user) {
    return res.status(401).json({ error: "Unauthorized access: login required." });
  }

  try {
    const courseRecord = db.prepare("SELECT syllabus_last_updated_at FROM courses WHERE id = ?").get(courseId) as any;
    if (!courseRecord) {
      return res.status(404).json({ error: "Target course record not found." });
    }

    const dbLastUpdatedAt = courseRecord.syllabus_last_updated_at;

    if (dbLastUpdatedAt) {
      // Compare DB timestamp against the clientLastUpdatedAt timestamp.
      // If clientLastUpdatedAt is missing or is helper timestamp strictly less than database, trigger conflict
      const isConflict = !clientLastUpdatedAt || new Date(dbLastUpdatedAt).getTime() > new Date(clientLastUpdatedAt).getTime();
      
      if (isConflict) {
        return res.status(409).json({ 
          error: "Conflict: Another user has updated this syllabus since you opened it.",
          code: "CONCURRENCY_CONFLICT",
          dbLastUpdatedAt
        });
      }
    }

    // Retrieve user database identifier (email)
    let userId = user.email;

    const problem = lessonChangeProblem(courseId, syllabus);
    if (problem) return res.status(409).json({ error: problem, code: "LESSONS_IN_USE" });

    keepOriginal(courseId);
    if (needsDraft(user.role, courseId)) {
      if (draftConflict(courseId, userId, clientLastUpdatedAt)) {
        return res.status(409).json({ error: "Conflict: Another instructor saved a draft since you opened this syllabus.", code: "CONCURRENCY_CONFLICT" });
      }
      const draftAt = saveDraft(courseId, syllabus_content, syllabus, userId);
      recordRevision(courseId, syllabus_content, syllabus, userId, "draft");
      return res.json({
        success: true,
        draft: true,
        message: "Draft saved. Students see it after an admin publishes it.",
        syllabus_content,
        syllabus_last_updated_at: draftAt,
        syllabus_last_updated_by_name: user.name || "Unknown Author",
      });
    }

    // An admin who opened the draft is publishing it with this save
    const pending = getDraft(courseId);
    if (user.role === "admin" && pending && clientLastUpdatedAt && !isNewer(pending.updated_at, clientLastUpdatedAt)) {
      deleteDraft(courseId);
    }

    const lastUpdatedInstant = new Date().toISOString();

    if (syllabus && Array.isArray(syllabus)) {
      db.prepare(`
        UPDATE courses 
        SET syllabus_content = ?, 
            syllabus = ?,
            syllabus_last_updated_at = ?, 
            syllabus_last_updated_by = ? 
        WHERE id = ?
      `).run(syllabus_content || "", JSON.stringify(syllabus), lastUpdatedInstant, userId, courseId);
    } else {
      db.prepare(`
        UPDATE courses 
        SET syllabus_content = ?, 
            syllabus_last_updated_at = ?, 
            syllabus_last_updated_by = ? 
        WHERE id = ?
      `).run(syllabus_content || "", lastUpdatedInstant, userId, courseId);
    }
    recordRevision(courseId, syllabus_content, syllabus, userId, "saved");
    if (Array.isArray(syllabus)) syncLessonText(courseId, syllabus);

    // Retrieve the user name of the updater to render in the client directly
    const updaterName = user.name || "Unknown Author";

    return res.json({
      success: true,
      message: "Academic course syllabus unified successfully.",
      syllabus_content,
      syllabus_last_updated_at: lastUpdatedInstant,
      syllabus_last_updated_by: userId,
      syllabus_last_updated_by_name: updaterName
    });
  } catch (err: any) {
    console.error("[SHARED SYLLABUS EDIT ERR]", err);
    return res.status(500).json({ error: "Failed to update unified syllabus node: " + err.message });
  }
}

// Update an existing course
export async function updateCourse(req: Request, res: Response) {
  const { id } = req.params;
  const {
    title,
    type,
    difficulty,
    topic,
    description,
    fullDescription,
    instructorName,
    instructorTitle,
    duration,
    lessonCount,
    partnerName,
    skillsAcquired,
    requirements,
    syllabus,
    thumbnailBg,
    thumbnailIconCode,
    isPaid,
    price,
    priceLabel,
    instructor_ids
  } = req.body;

  try {
    const existing = db.prepare("SELECT syllabus FROM courses WHERE id = ?").get(id) as { syllabus: string } | undefined;
    if (!existing) {
      return res.status(404).json({ error: "Course not found" });
    }

    const resolvedInstructorIds = Array.isArray(instructor_ids)
      ? instructor_ids.filter((x): x is string | number => x !== null && x !== undefined && x !== "")
      : [];

    let finalInstructorName = (instructorName || "").trim();
    let finalInstructorTitle = (instructorTitle || "").trim();

    if (resolvedInstructorIds.length > 0) {
      const primaryProfile = db.prepare("SELECT full_name, academic_title FROM instructor_profiles WHERE id = ?").get(Number(resolvedInstructorIds[0])) as any;
      if (primaryProfile) {
        finalInstructorName = primaryProfile.full_name;
        finalInstructorTitle = primaryProfile.academic_title;
      }
    }

    let added: number[] = [];
    db.transaction(() => {
      db.prepare(`
        UPDATE courses SET
          title = ?,
          type = ?,
          difficulty = ?,
          topic = ?,
          description = ?,
          fullDescription = ?,
          instructorName = ?,
          instructorTitle = ?,
          duration = ?,
          lessonCount = ?,
          partnerName = ?,
          skillsAcquired = ?,
          requirements = ?,
          syllabus = ?,
          thumbnailBg = ?,
          thumbnailIconCode = ?,
          isPaid = ?,
          price = ?,
          price_label = COALESCE(?, price_label),
          instructor_profile_id = NULL
        WHERE id = ?
      `).run(
        title.trim(),
        type,
        difficulty,
        topic,
        description.trim(),
        fullDescription.trim(),
        finalInstructorName,
        finalInstructorTitle,
        duration,
        lessonCount,
        partnerName ? partnerName.trim() : null,
        JSON.stringify(skillsAcquired || []),
        JSON.stringify(requirements || []),
        JSON.stringify(syllabus || []),
        thumbnailBg,
        thumbnailIconCode,
        isPaid ? 1 : 0,
        price ? Number(price) : 0,
        priceLabel ?? null,
        id
      );

      // A changed syllabus makes any waiting instructor draft out of date
      if (JSON.stringify(syllabus || []) !== existing.syllabus) {
        db.prepare("UPDATE courses SET syllabus_last_updated_at = ?, syllabus_last_updated_by = ? WHERE id = ?")
          .run(new Date().toISOString(), req.user!.email, id);
        syncLessonText(id, syllabus || []);
      }

      const before = db.prepare("SELECT instructor_profile_id AS id FROM course_instructors WHERE course_id = ?").all(id) as { id: number }[];
      added = resolvedInstructorIds.map(Number).filter((profileId) => !before.some((b) => b.id === profileId));

      db.prepare("DELETE FROM course_instructors WHERE course_id = ?").run(id);

      const insertCI = db.prepare(`
        INSERT INTO course_instructors (course_id, instructor_profile_id, display_order)
        VALUES (?, ?, ?)
      `);

      for (let i = 0; i < resolvedInstructorIds.length; i++) {
        insertCI.run(id, Number(resolvedInstructorIds[i]), i);
      }
    })();

    const updatedRow = db.prepare(`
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
      WHERE c.id = ?
      GROUP BY c.id
    `).get(id) as any;

    let instructors: any[] = [];
    try {
      const parsed = JSON.parse(updatedRow.instructors_json);
      if (Array.isArray(parsed)) {
        instructors = parsed.filter((inst: any) => inst && inst.id !== null);
        instructors.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
      }
    } catch (err) {
      instructors = [];
    }

    const primaryInst = instructors[0] || null;

    const updatedCourse = {
      id: updatedRow.id,
      title: updatedRow.title,
      type: updatedRow.type,
      difficulty: updatedRow.difficulty,
      topic: updatedRow.topic,
      description: updatedRow.description,
      fullDescription: updatedRow.fullDescription,
      instructorName: primaryInst ? primaryInst.name : updatedRow.instructorName,
      instructorTitle: primaryInst ? primaryInst.title : updatedRow.instructorTitle,
      duration: updatedRow.duration,
      lessonCount: updatedRow.lessonCount,
      rating: updatedRow.rating,
      enrolledCount: updatedRow.enrolledCount,
      partnerName: updatedRow.partnerName,
      skillsAcquired: JSON.parse(updatedRow.skillsAcquired || "[]"),
      requirements: JSON.parse(updatedRow.requirements || "[]"),
      syllabus: JSON.parse(updatedRow.syllabus || "[]"),
      thumbnailBg: updatedRow.thumbnailBg,
      thumbnailIconCode: updatedRow.thumbnailIconCode,
      isPaid: updatedRow.isPaid === 1,
      price: updatedRow.price,
      priceLabel: updatedRow.price_label,
      isLocked: updatedRow.is_locked === 1,
      instructors: instructors.map(i => ({ id: i.id, name: i.name, title: i.title, avatar: i.avatar })),
      instructor: primaryInst ? {
        name: primaryInst.name,
        title: primaryInst.title,
        avatar: primaryInst.avatar
      } : null
    };

    return res.json({
      success: true,
      message: `Course "${title}" successfully updated.`,
      course: updatedCourse,
      emailFailed: await emailAssignedInstructors(added, id)
    });
  } catch (err: any) {
    console.error("[UPDATE COURSE ERR]", err);
    return res.status(500).json({ error: "Failed to update course: " + err.message });
  }
}

// Toggle course locked status (Patch id/lock)
export function toggleCourseLock(req: Request, res: Response) {
  const { id } = req.params;
  const { isLocked } = req.body || {};

  try {
    const course = db.prepare("SELECT title, is_locked FROM courses WHERE id = ?").get(id) as any;
    if (!course) {
      return res.status(404).json({ error: "Course not found" });
    }

    let targetLock: number;
    if (typeof isLocked === "boolean") {
      targetLock = isLocked ? 1 : 0;
    } else {
      // Toggle if no explicit boolean provided
      targetLock = course.is_locked === 1 ? 0 : 1;
    }

    db.prepare("UPDATE courses SET is_locked = ? WHERE id = ?").run(targetLock, id);

    return res.json({
      success: true,
      message: `Course "${course.title}" lock status updated.`,
      isLocked: targetLock === 1
    });
  } catch (err: any) {
    console.error("[TOGGLE LOCK ERR]", err);
    return res.status(500).json({ error: "Failed to update course lock state: " + err.message });
  }
}

// Anything a learner has done in the course. A course with any of it can only be hidden, never deleted.
const LEARNER_RECORDS: [string, string][] = [
  ["enrolments", "SELECT COUNT(*) AS n FROM enrollments WHERE courseId = ?"],
  ["exam attempts", "SELECT COUNT(*) AS n FROM exam_attempts a JOIN exams e ON e.id = a.exam_id WHERE e.course_id = ?"],
  ["submissions", "SELECT COUNT(*) AS n FROM submissions WHERE course_id = ?"],
  ["certificates", "SELECT COUNT(*) AS n FROM certificates WHERE course_id = ?"],
  ["progress records", "SELECT COUNT(*) AS n FROM course_progress WHERE course_id = ?"],
  ["ratings", "SELECT COUNT(*) AS n FROM ratings WHERE courseId = ?"],
  ["class attendance", "SELECT COUNT(*) AS n FROM attendance a JOIN live_sessions s ON s.id = a.session_id WHERE s.course_id = ?"],
];

export function learnerRecordsIn(courseId: string): string[] {
  return LEARNER_RECORDS.filter(([, sql]) => ((db.prepare(sql).get(courseId) as any)?.n ?? 0) > 0).map(([name]) => name);
}

// Delete a course nobody has used (DELETE /admin/courses/:id). The server decides, whatever the page showed.
export function deleteUnusedCourse(req: Request, res: Response) {
  const { id } = req.params;
  try {
    const course = db.prepare("SELECT id, title FROM courses WHERE id = ?").get(id) as any;
    if (!course) return res.status(404).json({ error: "Course not found" });

    const used = learnerRecordsIn(id);
    if (used.length) {
      return res.status(409).json({
        error: `This course has ${used.join(", ")}, so it cannot be deleted. Hide it from learners instead.`,
        used,
      });
    }

    const lessons = "SELECT id FROM lessons WHERE course_id = ?";
    const sessions = "SELECT id FROM live_sessions WHERE course_id = ?";
    db.transaction(() => {
      db.prepare(`DELETE FROM material_progress WHERE material_id IN (SELECT id FROM materials WHERE lesson_id IN (${lessons}))`).run(id);
      for (const t of ["materials", "lesson_resources", "lesson_notes"]) {
        db.prepare(`DELETE FROM ${t} WHERE lesson_id IN (${lessons})`).run(id);
      }
      for (const t of ["instructor_slides", "slide_revisions"]) {
        db.prepare(`DELETE FROM ${t} WHERE CAST(lesson_id AS TEXT) IN (SELECT CAST(id AS TEXT) FROM lessons WHERE course_id = ?)`).run(id);
      }
      for (const t of ["attendance", "class_joins", "attendance_log"]) {
        db.prepare(`DELETE FROM ${t} WHERE session_id IN (${sessions})`).run(id);
      }
      for (const t of ["cohorts", "course_announcements", "course_drafts", "syllabus_revisions", "course_progress", "submissions", "certificates"]) {
        db.prepare(`DELETE FROM ${t} WHERE course_id = ?`).run(id);
      }
      db.prepare("DELETE FROM ratings WHERE courseId = ?").run(id);
      // exams, questions, lessons, problems, sessions, materials rows and instructor links go with the course (ON DELETE CASCADE)
      db.prepare("DELETE FROM courses WHERE id = ?").run(id);
      db.prepare("INSERT OR REPLACE INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)")
        .run(`deleted-course:${id}`, course.title, (req as any).user?.email || "admin", new Date().toISOString());
    })();

    return res.json({ success: true, message: `Course "${course.title}" was deleted.` });
  } catch (err: any) {
    console.error("[DELETE COURSE ERR]", err);
    return res.status(500).json({ error: "Failed to delete the course." });
  }
}

// Create a new course and content from the frontend
export async function createCourse(req: Request, res: Response) {
  const user = (req as any).user;
  const {
    title,
    type,
    difficulty,
    topic,
    description,
    fullDescription,
    instructorName,
    instructorTitle,
    duration,
    lessonCount,
    partnerName,
    skillsAcquired,
    requirements,
    syllabus,
    thumbnailBg,
    thumbnailIconCode,
    isPaid,
    price,
    priceLabel,
    instructor_ids
  } = req.body;

  if (!title || !description || !fullDescription) {
    return res.status(400).json({ error: "Missing required core course parameters (title, description, fullDescription)." });
  }

  try {
    const slug = title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    
    // Check if distinct course ID is already taken
    let targetId = slug;
    const existing = db.prepare("SELECT id FROM courses WHERE id = ?").get(targetId);
    if (existing) {
      targetId = `${slug}-${Math.random().toString(36).substring(2, 5)}`;
    }

    // An admin who deliberately makes a course with the id of a deleted one is allowed to
    db.prepare("DELETE FROM site_settings WHERE key = ?").run(`deleted-course:${targetId}`);

    const resolvedInstructorIds = Array.isArray(instructor_ids)
      ? instructor_ids.filter((x): x is string | number => x !== null && x !== undefined && x !== "")
      : [];

    let finalInstructorName = (instructorName || "").trim();
    let finalInstructorTitle = (instructorTitle || "").trim();

    if (resolvedInstructorIds.length > 0) {
      const primaryProfile = db.prepare("SELECT full_name, academic_title FROM instructor_profiles WHERE id = ?").get(Number(resolvedInstructorIds[0])) as any;
      if (primaryProfile) {
        finalInstructorName = primaryProfile.full_name;
        finalInstructorTitle = primaryProfile.academic_title;
      }
    }

    const courseRecord = {
      id: targetId,
      title: title.trim(),
      type: type || 'Short Course',
      difficulty: difficulty ?? 'Beginner',
      topic: topic || 'AI Essentials',
      description: description.trim(),
      fullDescription: fullDescription.trim(),
      instructorName: finalInstructorName,
      instructorTitle: finalInstructorTitle,
      duration: duration || "",
      lessonCount: lessonCount || "",
      rating: 0,
      enrolledCount: "",
      partnerName: partnerName ? partnerName.trim() : null,
      skillsAcquired: Array.isArray(skillsAcquired) ? skillsAcquired : [],
      requirements: Array.isArray(requirements) ? requirements : [],
      syllabus: Array.isArray(syllabus) ? syllabus : [],
      thumbnailBg: thumbnailBg || "bg-slate-900 text-slate-100",
      thumbnailIconCode: thumbnailIconCode || "default",
      isPaid: isPaid ? 1 : 0,
      price: price ? Number(price) : 0,
      priceLabel: (priceLabel || "").trim()
    };

    db.transaction(() => {
      db.prepare(`
        INSERT INTO courses (
          id, title, type, difficulty, topic, description, fullDescription,
          instructorName, instructorTitle, duration, lessonCount, rating, enrolledCount,
          partnerName, skillsAcquired, requirements, syllabus, thumbnailBg, thumbnailIconCode, isPaid, price, price_label, instructor_profile_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
      `).run(
        courseRecord.id,
        courseRecord.title,
        courseRecord.type,
        courseRecord.difficulty,
        courseRecord.topic,
        courseRecord.description,
        courseRecord.fullDescription,
        courseRecord.instructorName,
        courseRecord.instructorTitle,
        courseRecord.duration,
        courseRecord.lessonCount,
        courseRecord.rating,
        courseRecord.enrolledCount,
        courseRecord.partnerName,
        JSON.stringify(courseRecord.skillsAcquired),
        JSON.stringify(courseRecord.requirements),
        JSON.stringify(courseRecord.syllabus),
        courseRecord.thumbnailBg,
        courseRecord.thumbnailIconCode,
        courseRecord.isPaid,
        courseRecord.price,
        courseRecord.priceLabel
      );

      const insertCI = db.prepare(`
        INSERT INTO course_instructors (course_id, instructor_profile_id, display_order)
        VALUES (?, ?, ?)
      `);

      for (let i = 0; i < resolvedInstructorIds.length; i++) {
        insertCI.run(courseRecord.id, Number(resolvedInstructorIds[i]), i);
      }
    })();

    console.log(`[COURSE CREATED] Course "${courseRecord.title}" successfully persisted in SQLite with ID: ${courseRecord.id}`);

    const createdRow = db.prepare(`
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
      WHERE c.id = ?
      GROUP BY c.id
    `).get(courseRecord.id) as any;

    let instructors: any[] = [];
    try {
      const parsed = JSON.parse(createdRow.instructors_json);
      if (Array.isArray(parsed)) {
        instructors = parsed.filter((inst: any) => inst && inst.id !== null);
        instructors.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
      }
    } catch (err) {
      instructors = [];
    }

    const primaryInst = instructors[0] || null;

    const returnedCourse = {
      id: createdRow.id,
      title: createdRow.title,
      type: createdRow.type,
      difficulty: createdRow.difficulty,
      topic: createdRow.topic,
      description: createdRow.description,
      fullDescription: createdRow.fullDescription,
      instructorName: primaryInst ? primaryInst.name : createdRow.instructorName,
      instructorTitle: primaryInst ? primaryInst.title : createdRow.instructorTitle,
      duration: createdRow.duration,
      lessonCount: createdRow.lessonCount,
      rating: createdRow.rating,
      enrolledCount: createdRow.enrolledCount,
      partnerName: createdRow.partnerName,
      skillsAcquired: JSON.parse(createdRow.skillsAcquired || "[]"),
      requirements: JSON.parse(createdRow.requirements || "[]"),
      syllabus: JSON.parse(createdRow.syllabus || "[]"),
      thumbnailBg: createdRow.thumbnailBg,
      thumbnailIconCode: createdRow.thumbnailIconCode,
      isPaid: createdRow.isPaid === 1,
      price: createdRow.price,
      priceLabel: createdRow.price_label,
      isLocked: createdRow.is_locked === 1,
      instructors: instructors.map(i => ({ id: i.id, name: i.name, title: i.title, avatar: i.avatar })),
      instructor: primaryInst ? {
        name: primaryInst.name,
        title: primaryInst.title,
        avatar: primaryInst.avatar
      } : null
    };

    return res.status(201).json({
      success: true,
      message: `Course "${courseRecord.title}" successfully initialized and created.`,
      course: returnedCourse,
      emailFailed: await emailAssignedInstructors(resolvedInstructorIds.map(Number), courseRecord.id)
    });
  } catch (err: any) {
    console.error("[CREATE COURSE DB ERR]", err);
    return res.status(500).json({ error: "Failed to persist new course: " + err.message });
  }
}
