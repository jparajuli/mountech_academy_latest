// Adds the 8-module course "Agentic Systems & Multi-Agent Systems" as a course of its own, once.
// The first 4-module course (agentic-ai-multi-agent-systems) is not touched: its owner can delete it when ready.
// The new course takes its fee, category, icon and instructor from the first one. Its notes, slides links, Colab
// links and quizzes arrive unpublished through importDrafts, which runs right after this.
import { agenticCourseFields, AGENTIC_COURSE_ID, AGENTIC_COURSE_TITLE, AGENTIC_FIRST_COURSE_ID } from "../data/drafts/agenticAi";

export const AGENTIC_SETTING = "agentic-new-course";

export function importAgentic(db: any) {
  const first = db.prepare("SELECT * FROM courses WHERE id = ?").get(AGENTIC_FIRST_COURSE_ID) as any;
  if (!first) return;
  const claim = db.prepare("INSERT OR IGNORE INTO site_settings (key, value, updated_by, updated_at) VALUES (?, '1', 'system', ?)")
    .run(AGENTIC_SETTING, new Date().toISOString());
  if (!claim.changes) return;

  const id = AGENTIC_COURSE_ID;
  const f = agenticCourseFields;
  db.transaction(() => {
    db.prepare(`
      INSERT OR IGNORE INTO courses (
        id, title, type, difficulty, topic, description, fullDescription,
        instructorName, instructorTitle, duration, lessonCount, rating, enrolledCount,
        partnerName, skillsAcquired, requirements, syllabus, thumbnailBg, thumbnailIconCode,
        isPaid, price, price_label, is_locked
      ) VALUES (?, ?, ?, '', ?, ?, ?, ?, '', ?, ?, 0, '', NULL, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      id, AGENTIC_COURSE_TITLE, first.type, first.topic, f.description, f.fullDescription, first.instructorName,
      f.duration, f.lessonCount, JSON.stringify(f.skills), JSON.stringify(f.requirements), JSON.stringify(f.syllabus),
      first.thumbnailBg, first.thumbnailIconCode, first.isPaid, first.price, first.price_label,
    );
    const insert = db.prepare(`
      INSERT INTO lessons (course_id, chapter, title, description, order_index)
      SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM lessons WHERE course_id = ? AND order_index = ?)
    `);
    f.syllabus.forEach((m, i) => insert.run(id, m.chapter, m.title, m.description, i + 1, id, i + 1));
    db.prepare(`
      INSERT OR IGNORE INTO course_instructors (course_id, instructor_profile_id, display_order)
      SELECT ?, instructor_profile_id, display_order FROM course_instructors WHERE course_id = ?
    `).run(id, AGENTIC_FIRST_COURSE_ID);
  })();
}
