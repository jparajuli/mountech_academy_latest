// Puts draft teaching material into the academy, once. Everything arrives
// unpublished, and anything already written for the course is left alone.
import { agenticAi } from "../data/drafts/agenticAi";
import { genAi } from "../data/drafts/genAi";
import { genaiProduction } from "../data/drafts/genaiProduction";
import { mlEngineering } from "../data/drafts/mlEngineering";
import { pythonFirstSteps } from "../data/drafts/pythonFirstSteps";
import type { CourseDraft, Question } from "../data/drafts/types";
import { linkProvider } from "../utils/materialRules";
import { OLD_PUBLIC_SLIDES, PYTHON_SLIDES, PYTHON_SLIDES_COURSE_ID, SLIDES_TITLE } from "../data/drafts/pythonSlides";
import { SLIDES_PROVIDER, parseSlidesMarker } from "../utils/slidesRules";
import { importAgentic } from "./importAgentic";
import { importGenAi } from "./importGenAi";

export const DRAFTS: CourseDraft[] = [agenticAi, genaiProduction, genAi, mlEngineering, pythonFirstSteps];

export function importDrafts(db: any) {
  importGenAi(db);
  importAgentic(db); // before the drafts, so the new 8-module outline is in place when its notes are added
  for (const draft of DRAFTS) importOne(db, draft);
  addPythonSlideLinks(db);
  protectPythonSlideLinks(db);
}

// Adds one "Lecture slides" link under each module of the Python course, once, also where the course was
// imported earlier. A new link is shown or hidden like the notebook link already under that module.
function addPythonSlideLinks(db: any) {
  const lessons = db.prepare("SELECT id, order_index FROM lessons WHERE course_id = ? ORDER BY order_index").all(PYTHON_SLIDES_COURSE_ID) as any[];
  if (lessons.length !== PYTHON_SLIDES.length) return;
  const claim = db.prepare("INSERT OR IGNORE INTO site_settings (key, value, updated_by, updated_at) VALUES (?, '1', 'system', ?)")
    .run(`slides:${PYTHON_SLIDES_COURSE_ID}`, new Date().toISOString());
  if (!claim.changes) return;
  lessons.forEach((lesson, i) => {
    const url = PYTHON_SLIDES[i];
    if (db.prepare("SELECT 1 FROM materials WHERE lesson_id = ? AND url = ?").get(lesson.id, url)) return;
    const near = db.prepare("SELECT published, MAX(position) AS last FROM materials WHERE lesson_id = ? AND kind = 'link'").get(lesson.id) as any;
    db.prepare(`
      INSERT INTO materials (lesson_id, kind, title, status, published, position, url, link_type, provider, created_by, created_at)
      VALUES (?, 'link', ?, 'ready', ?, ?, ?, 'document', ?, 'draft', ?)
    `).run(lesson.id, SLIDES_TITLE, near?.published ?? 0, (near?.last ?? 0) + 1, url, SLIDES_PROVIDER, new Date().toISOString());
  });
}

// Links added earlier pointed at pages anyone could open. Once, each is moved to the protected slideshow of its module.
function protectPythonSlideLinks(db: any) {
  const claim = db.prepare("INSERT OR IGNORE INTO site_settings (key, value, updated_by, updated_at) VALUES (?, '1', 'system', ?)")
    .run(`slides-protected:${PYTHON_SLIDES_COURSE_ID}`, new Date().toISOString());
  if (!claim.changes) return;
  const move = db.prepare(`
    UPDATE materials SET url = ?, provider = ?, updated_at = ?, updated_by = 'system'
    WHERE url = ? AND kind = 'link' AND lesson_id IN (SELECT id FROM lessons WHERE course_id = ?)
  `);
  OLD_PUBLIC_SLIDES.forEach((old, i) => move.run(PYTHON_SLIDES[i], SLIDES_PROVIDER, new Date().toISOString(), old, PYTHON_SLIDES_COURSE_ID));
}

// A course that is not in the academy yet is added hidden, so nobody sees it until an admin shows it.
// Two servers starting together cannot add it twice: the course id and each module position are unique.
function createHiddenCourse(db: any, { courseId, title, course, modules }: CourseDraft) {
  if (!course || db.prepare("SELECT 1 FROM courses WHERE id = ?").get(courseId)) return;
  const syllabus = modules.map((m, i) => ({ chapter: m.chapter ?? `Module ${i + 1}`, title: m.title, description: m.summary ?? "" }));
  db.prepare(`
    INSERT OR IGNORE INTO courses (
      id, title, type, difficulty, topic, description, fullDescription,
      instructorName, instructorTitle, duration, lessonCount, rating, enrolledCount,
      partnerName, skillsAcquired, requirements, syllabus, thumbnailBg, thumbnailIconCode,
      isPaid, price, price_label, is_locked
    ) VALUES (?, ?, ?, ?, ?, ?, ?, '', '', ?, ?, 0, '', NULL, ?, ?, ?, 'bg-slate-900 text-slate-100', 'default', 0, 0, '', 1)
  `).run(
    courseId, title, course.type, course.difficulty, course.topic, course.description, course.fullDescription,
    course.duration, course.lessonCount, JSON.stringify(course.skills), JSON.stringify(course.requirements), JSON.stringify(syllabus),
  );
  const addLesson = db.prepare(`
    INSERT INTO lessons (course_id, chapter, title, description, order_index)
    SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM lessons WHERE course_id = ? AND order_index = ?)
  `);
  syllabus.forEach((m, i) => addLesson.run(courseId, m.chapter, m.title, m.description, i + 1, courseId, i + 1));
}

function importOne(db: any, draft: CourseDraft) {
  createHiddenCourse(db, draft);
  const { courseId: COURSE_ID, title: courseTitle, modules, finalExam } = draft;
  const lessons = db.prepare("SELECT id, chapter, title, order_index FROM lessons WHERE course_id = ?").all(COURSE_ID) as any[];
  if (!lessons.length) return;

  // Claiming the marker first stops two servers starting together adding it twice
  const claim = db.prepare("INSERT OR IGNORE INTO site_settings (key, value, updated_by, updated_at) VALUES (?, '1', 'system', ?)")
    .run(`drafts:${COURSE_ID}`, new Date().toISOString());
  if (!claim.changes) return;

  const hasExams = !!db.prepare("SELECT 1 FROM exams WHERE course_id = ?").get(COURSE_ID);
  let placed = 0; // counts questions across the whole course, so every place gets the right answer equally often
  const addExam = (title: string, type: "lesson" | "final", lesson: any, questions: Question[], shown: number, pass: number, minutes: number) => {
    if (hasExams) return;
    const exam = db.prepare(`
      INSERT INTO exams (course_id, title, description, is_published, questions_to_display, passing_score_percentage, duration_minutes, exam_type, lesson_id, chapter_id, lesson_reference)
      VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      COURSE_ID, title, lesson ? "Check your understanding of this module." : "Covers all the modules of the course.",
      shown, pass, minutes, type, lesson?.id ?? null, lesson?.chapter ?? null, lesson?.title ?? null,
    );
    questions.forEach(([question, options, answer]) => {
      // Move the right answer round the choices so its position gives nothing away
      const shown = [...options];
      const at = placed++ % shown.length;
      [shown[at], shown[answer]] = [shown[answer], shown[at]];
      db.prepare("INSERT INTO exam_questions (exam_id, question_text, question_type, options, correct_answer, points) VALUES (?, ?, 'multiple_choice', ?, ?, 1)")
        .run(Number(exam.lastInsertRowid), question, JSON.stringify(shown), options[answer]);
    });
  };

  modules.forEach((module, i) => {
    const lesson = lessons.find((l) => l.order_index === i + 1 && l.title === module.title);
    if (!lesson) return;
    db.prepare("INSERT OR IGNORE INTO lesson_notes (lesson_id, body, published, updated_by, updated_at) VALUES (?, ?, 0, 'draft', ?)")
      .run(lesson.id, module.notes, new Date().toISOString());
    if (module.quiz) addExam(`${module.chapter ?? `Module ${i + 1}`} quiz: ${module.title}`, "lesson", lesson, module.quiz, module.quiz.length, 75, 10);
    module.links?.forEach((link, n) => {
      if (db.prepare("SELECT 1 FROM materials WHERE lesson_id = ? AND url = ?").get(lesson.id, link.url)) return;
      db.prepare(`
        INSERT INTO materials (lesson_id, kind, title, status, published, position, url, link_type, provider, created_by, created_at)
        VALUES (?, 'link', ?, 'ready', 0, ?, ?, 'document', ?, 'draft', ?)
      `).run(lesson.id, link.title, n + 1, link.url, parseSlidesMarker(link.url) ? SLIDES_PROVIDER : linkProvider(link.url), new Date().toISOString());
    });
  });
  if (finalExam?.length) addExam(`${courseTitle} final exam`, "final", null, finalExam, 10, 70, 25);
}
