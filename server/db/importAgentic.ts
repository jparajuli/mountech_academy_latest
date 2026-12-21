// Moves the live "Agentic AI & Multi-Agent Systems" course from its first 4-module outline to the 8-module
// design in server/data/drafts/agenticAi.ts. It runs a single time, and only while it can lose nothing:
// nobody has made progress, sat an exam or been given published material, and nobody has edited the
// outline or the draft text. Otherwise it changes nothing and writes the reason in the setting, so a
// person can see why. The new notes, links and quizzes then arrive unpublished through importDrafts.
import catalog from "../data/mountechCatalog.json";
import { agenticAi, agenticCourseFields, AGENTIC_COURSE_ID } from "../data/drafts/agenticAi";

export const AGENTIC_SETTING = "agentic-8-modules";

export const original = () => {
  const c = catalog.masterclasses.find((m) => m.key === "c01")!;
  return {
    description: c.subtitle,
    fullDescription: c.method,
    skills: JSON.stringify([c.outcome]),
    requirements: JSON.stringify([]),
    syllabus: JSON.stringify(c.modules.map((m, i) => ({ chapter: `Module ${i + 1}`, title: m.title, description: m.topics.join(" · ") }))),
  };
};

const one = (db: any, sql: string, ...args: any[]) => (db.prepare(sql).get(...args) as any)?.n ?? 0;

/** Why the course must not be rebuilt, or null when it is safe. */
export function agenticBlockedReason(db: any, id = AGENTIC_COURSE_ID): string | null {
  const course = db.prepare("SELECT syllabus FROM courses WHERE id = ?").get(id) as { syllabus: string } | undefined;
  if (!course) return "the course does not exist";
  if (course.syllabus !== original().syllabus) return "the outline was changed by a person";
  if (one(db, "SELECT COUNT(*) AS n FROM course_progress WHERE course_id = ? AND completed_json NOT IN ('[]', '')", id)) return "learners have completed lessons";
  if (one(db, "SELECT COUNT(*) AS n FROM exam_attempts a JOIN exams e ON e.id = a.exam_id WHERE e.course_id = ?", id)) return "learners have taken exams";
  // Draft text that was only published is replaced (the new text arrives unpublished); text a person wrote or edited is not
  if (one(db, "SELECT COUNT(*) AS n FROM lesson_notes t JOIN lessons l ON l.id = t.lesson_id WHERE l.course_id = ? AND COALESCE(t.updated_by, '') != 'draft'", id)) return "notes were edited by a person";
  if (one(db, "SELECT COUNT(*) AS n FROM materials m JOIN lessons l ON l.id = m.lesson_id WHERE l.course_id = ? AND COALESCE(m.created_by, '') != 'draft'", id)) return "materials were added by a person";
  if (one(db, `SELECT COUNT(*) AS n FROM material_progress p JOIN materials m ON m.id = p.material_id JOIN lessons l ON l.id = m.lesson_id
    WHERE l.course_id = ? AND p.email NOT IN (SELECT email FROM users WHERE role IN ('admin', 'instructor'))`, id)) return "learners have opened materials";
  if (one(db, "SELECT COUNT(*) AS n FROM lesson_resources r JOIN lessons l ON l.id = r.lesson_id WHERE l.course_id = ?", id)) return "lessons have links";
  if (one(db, "SELECT COUNT(*) AS n FROM lesson_problems p JOIN lessons l ON l.id = p.lesson_id WHERE l.course_id = ?", id)) return "lessons have practice problems";
  if (one(db, "SELECT COUNT(*) AS n FROM lessons WHERE course_id = ? AND (COALESCE(document_key, '') != '' OR COALESCE(video_playback_id, '') != '')", id)) return "lessons have a video or document";
  return null;
}

export function importAgentic(db: any) {
  const id = AGENTIC_COURSE_ID;
  if (!db.prepare("SELECT 1 FROM courses WHERE id = ?").get(id)) return;
  const now0 = new Date().toISOString();
  // A run that was skipped is tried again on later starts, because the reason (say, published draft text) may have been dealt with
  const claim = db.prepare("INSERT OR IGNORE INTO site_settings (key, value, updated_by, updated_at) VALUES (?, 'running', 'system', ?)").run(AGENTIC_SETTING, now0).changes
    || db.prepare("UPDATE site_settings SET value = 'running', updated_at = ? WHERE key = ? AND value LIKE 'skipped%'").run(now0, AGENTIC_SETTING).changes;
  if (!claim) return;
  const finish = (value: string) => db.prepare("UPDATE site_settings SET value = ?, updated_at = ? WHERE key = ?").run(value, new Date().toISOString(), AGENTIC_SETTING);

  const why = agenticBlockedReason(db);
  if (why) { console.warn(`[agentic-8-modules] skipped: ${why}`); return finish(`skipped: ${why}`); }

  const now = new Date().toISOString();
  const was = original();
  try {
    db.transaction(() => {
    // Old draft teaching material goes; it was never published and nobody used it
    db.prepare("DELETE FROM exam_questions WHERE exam_id IN (SELECT id FROM exams WHERE course_id = ?)").run(id);
    db.prepare("DELETE FROM exams WHERE course_id = ?").run(id);
    db.prepare("DELETE FROM material_progress WHERE material_id IN (SELECT m.id FROM materials m JOIN lessons l ON l.id = m.lesson_id WHERE l.course_id = ?)").run(id); // only staff views remain at this point
    db.prepare("DELETE FROM materials WHERE lesson_id IN (SELECT id FROM lessons WHERE course_id = ?)").run(id);
    db.prepare("DELETE FROM lesson_notes WHERE lesson_id IN (SELECT id FROM lessons WHERE course_id = ?)").run(id);
    db.prepare("DELETE FROM site_settings WHERE key = ?").run(`drafts:${id}`);

    // The eight modules: the first four lessons are renamed in place, the rest are added
    const update = db.prepare("UPDATE lessons SET chapter = ?, title = ?, description = ? WHERE course_id = ? AND order_index = ?");
    const insert = db.prepare("INSERT INTO lessons (course_id, chapter, title, description, order_index) VALUES (?, ?, ?, ?, ?)");
    agenticCourseFields.syllabus.forEach((m, i) => {
      if (!update.run(m.chapter, m.title, m.description, id, i + 1).changes) insert.run(id, m.chapter, m.title, m.description, i + 1);
    });

    // Text fields: replaced while they still hold the website's first wording
    const swap = (column: string, from: string, to: string) => db.prepare(`UPDATE courses SET ${column} = ? WHERE id = ? AND ${column} = ?`).run(to, id, from);
    swap("description", was.description, agenticCourseFields.description);
    swap("fullDescription", was.fullDescription, agenticCourseFields.fullDescription);
    swap("skillsAcquired", was.skills, JSON.stringify(agenticCourseFields.skills));
    swap("requirements", was.requirements, JSON.stringify(agenticCourseFields.requirements));
    db.prepare("UPDATE courses SET syllabus = ?, lessonCount = ? WHERE id = ?").run(JSON.stringify(agenticCourseFields.syllabus), agenticCourseFields.lessonCount, id);
    })();
  } catch (e: any) {
    return finish(`failed, nothing changed: ${String(e?.message ?? e).slice(0, 160)}`);
  }
  finish(`done: ${agenticAi.modules.length} modules at ${now}`);
}
