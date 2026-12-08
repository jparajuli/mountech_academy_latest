// Puts draft teaching material into the academy, once. Everything arrives
// unpublished, and anything already written for the course is left alone.
import { agenticAi } from "../data/drafts/agenticAi";
import { genAi } from "../data/drafts/genAi";
import { mlEngineering } from "../data/drafts/mlEngineering";
import type { CourseDraft, Question } from "../data/drafts/types";

export const DRAFTS: CourseDraft[] = [agenticAi, genAi, mlEngineering];

export function importDrafts(db: any) {
  for (const draft of DRAFTS) importOne(db, draft);
}

function importOne(db: any, { courseId: COURSE_ID, title: courseTitle, modules, finalExam }: CourseDraft) {
  const lessons = db.prepare("SELECT id, chapter, title, order_index FROM lessons WHERE course_id = ?").all(COURSE_ID) as any[];
  if (!lessons.length) return;

  // Claiming the marker first stops two servers starting together adding it twice
  const claim = db.prepare("INSERT OR IGNORE INTO site_settings (key, value, updated_by, updated_at) VALUES (?, '1', 'system', ?)")
    .run(`drafts:${COURSE_ID}`, new Date().toISOString());
  if (!claim.changes) return;

  const hasExams = !!db.prepare("SELECT 1 FROM exams WHERE course_id = ?").get(COURSE_ID);
  const addExam = (title: string, type: "lesson" | "final", lesson: any, questions: Question[], shown: number, pass: number, minutes: number) => {
    if (hasExams) return;
    const exam = db.prepare(`
      INSERT INTO exams (course_id, title, description, is_published, questions_to_display, passing_score_percentage, duration_minutes, exam_type, lesson_id, chapter_id, lesson_reference)
      VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      COURSE_ID, title, lesson ? "Check your understanding of this module." : "Covers all four modules of the course.",
      shown, pass, minutes, type, lesson?.id ?? null, lesson?.chapter ?? null, lesson?.title ?? null,
    );
    questions.forEach(([question, options, answer], n) => {
      // Move the right answer round the choices so its position gives nothing away
      const shown = [...options];
      const at = n % shown.length;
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
    if (module.quiz) addExam(`Module ${i + 1} quiz: ${module.title}`, "lesson", lesson, module.quiz, module.quiz.length, 75, 10);
  });
  addExam(`${courseTitle} final exam`, "final", null, finalExam, 10, 70, 25);
}
