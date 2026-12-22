// Adds a course of its own, once, next to an existing course that stays exactly as it is.
// The new course takes its fee, category, icon and instructor from the existing one. Its notes, slides links, Colab
// links and quizzes arrive unpublished through importDrafts, which runs right after this.
export interface NewCourseFields {
  description: string;
  fullDescription: string;
  duration: string;
  lessonCount: string;
  skills: string[];
  requirements: string[];
  syllabus: { chapter: string; title: string; description: string }[];
}

export function importNewCourse(db: any, o: { setting: string; firstId: string; id: string; title: string; fields: NewCourseFields }) {
  const first = db.prepare("SELECT * FROM courses WHERE id = ?").get(o.firstId) as any;
  if (!first) return;
  const claim = db.prepare("INSERT OR IGNORE INTO site_settings (key, value, updated_by, updated_at) VALUES (?, '1', 'system', ?)")
    .run(o.setting, new Date().toISOString());
  if (!claim.changes) return;

  const f = o.fields;
  db.transaction(() => {
    db.prepare(`
      INSERT OR IGNORE INTO courses (
        id, title, type, difficulty, topic, description, fullDescription,
        instructorName, instructorTitle, duration, lessonCount, rating, enrolledCount,
        partnerName, skillsAcquired, requirements, syllabus, thumbnailBg, thumbnailIconCode,
        isPaid, price, price_label, is_locked
      ) VALUES (?, ?, ?, '', ?, ?, ?, ?, '', ?, ?, 0, '', NULL, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      o.id, o.title, first.type, first.topic, f.description, f.fullDescription, first.instructorName,
      f.duration, f.lessonCount, JSON.stringify(f.skills), JSON.stringify(f.requirements), JSON.stringify(f.syllabus),
      first.thumbnailBg, first.thumbnailIconCode, first.isPaid, first.price, first.price_label,
    );
    const insert = db.prepare(`
      INSERT INTO lessons (course_id, chapter, title, description, order_index)
      SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM lessons WHERE course_id = ? AND order_index = ?)
    `);
    f.syllabus.forEach((m, i) => insert.run(o.id, m.chapter, m.title, m.description, i + 1, o.id, i + 1));
    db.prepare(`
      INSERT OR IGNORE INTO course_instructors (course_id, instructor_profile_id, display_order)
      SELECT ?, instructor_profile_id, display_order FROM course_instructors WHERE course_id = ?
    `).run(o.id, o.firstId);
  })();
}
