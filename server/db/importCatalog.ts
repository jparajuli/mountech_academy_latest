// Brings MounTech's real courses into the academy. The text is copied from the
// company website (see ./../data/mountechCatalog.json); a course that already
// exists is left alone, so an admin's edits survive every restart.
import catalog from "../data/mountechCatalog.json";
import { REWRITES } from "../data/shortCourses";
import { courses as formerSamples } from "../../src/courses";
import { DEEP_LEARNING_ID, DEEP_LEARNING_NEW, DEEP_LEARNING_OLD } from "../data/deepLearningCourse";
import type { HomeSettings } from "../../src/types";

export const courseSlug = (title: string) =>
  title.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const slugByKey = new Map<string, string>(
  [...catalog.masterclasses, ...catalog.professions].map((c) => [c.key, courseSlug(c.title)]),
);
const ids = (...keys: string[]) => keys.map((key) => slugByKey.get(key)!);

export const HOME_DEFAULTS: HomeSettings = {
  banner: { enabled: false, text: "", link: "" },
  featuredCourseIds: ids("c01", "c04", "c02"),
  paths: {
    newToAi: ids("c12", "doctors", "lawyers", "retail"),
    developer: ids("c01", "c04", "c05", "c06", "c09"),
    dataMl: ids("c02", "c03", "c08", "c07"),
  },
};

const ICONS: Record<string, string> = {
  "Agentic AI & Systems": "agents",
  "Data & Engineering": "dl",
  "Deep Learning": "dl",
  "Security & Cloud": "systems",
  "Emerging Tech": "default",
};

const toHours = (hours: number | string) => `${parseInt(String(hours), 10)} hours`;

function rows() {
  const masterclasses = catalog.masterclasses.map((c) => ({
    title: c.title,
    type: "Masterclass",
    topic: c.category,
    description: c.subtitle,
    fullDescription: c.method,
    instructorName: c.instructor,
    duration: toHours(c.hours),
    skills: [c.outcome],
    requirements: [] as string[],
    syllabus: c.modules.map((m, i) => ({ chapter: `Module ${i + 1}`, title: m.title, description: m.topics.join(" · ") })),
    icon: ICONS[c.category] ?? "default",
    price: 100,
    priceLabel: c.price,
  }));

  const professions = catalog.professions.map((p) => ({
    title: p.title,
    type: "Professional Programme",
    topic: "AI for Professions",
    description: p.summary,
    fullDescription: `Who it is for: ${p.audience}`,
    instructorName: "",
    duration: toHours(p.hours),
    skills: p.outcomes,
    requirements: [p.level],
    syllabus: p.modules.map((m, i) => ({
      chapter: `Module ${i + 1}`,
      title: m.title,
      description: `${m.topics.join(" · ")} · Output: ${m.output}`,
    })),
    icon: "genai",
    price: 0,
    priceLabel: "Fee on request",
  }));

  return [...masterclasses, ...professions];
}

export function importCatalog(db: any) {
  const insert = db.prepare(`
    INSERT OR IGNORE INTO courses (
      id, title, type, difficulty, topic, description, fullDescription,
      instructorName, instructorTitle, duration, lessonCount, rating, enrolledCount,
      partnerName, skillsAcquired, requirements, syllabus, thumbnailBg, thumbnailIconCode,
      isPaid, price, price_label, is_locked
    ) VALUES (?, ?, ?, '', ?, ?, ?, ?, '', ?, ?, 0, '', NULL, ?, ?, ?, 'bg-slate-900 text-slate-100', ?, 1, ?, ?, 0)
  `);

  for (const c of rows()) {
    const id = courseSlug(c.title);
    insert.run(
      id, c.title, c.type, c.topic, c.description, c.fullDescription, c.instructorName,
      c.duration, `${c.syllabus.length} modules`, JSON.stringify(c.skills), JSON.stringify(c.requirements),
      JSON.stringify(c.syllabus), c.icon, c.price, c.priceLabel,
    );
  }

  openFormerSamplesOnce(db);
  updateDeepLearningOnce(db);
}

// Sets the new fee, category and wording of Deep Learning & Computer Vision on a course imported earlier.
// Runs a single time, and a field an admin has already changed is kept.
export function updateDeepLearningOnce(db: any) {
  const claim = db.prepare("INSERT OR IGNORE INTO site_settings (key, value, updated_by, updated_at) VALUES ('deep-learning-2026-12', '1', 'system', ?)")
    .run(new Date().toISOString());
  if (!claim.changes) return;
  const swap = (column: string, from: string | number, to: string | number) =>
    db.prepare(`UPDATE courses SET ${column} = ? WHERE id = ? AND ${column} = ?`).run(to, DEEP_LEARNING_ID, from);
  swap("topic", DEEP_LEARNING_OLD.topic, DEEP_LEARNING_NEW.topic);
  swap("price_label", DEEP_LEARNING_OLD.priceLabel, DEEP_LEARNING_NEW.priceLabel);
  swap("price", DEEP_LEARNING_OLD.price, DEEP_LEARNING_NEW.price);
  swap("thumbnailIconCode", DEEP_LEARNING_OLD.icon, DEEP_LEARNING_NEW.icon);
  swap("description", DEEP_LEARNING_OLD.description, DEEP_LEARNING_NEW.description);
  swap("fullDescription", DEEP_LEARNING_OLD.fullDescription, DEEP_LEARNING_NEW.fullDescription);
}

// The eight courses that shipped with the app as samples are real courses now.
// Their invented fee, length and lesson count are cleared (a value an admin has
// changed is kept) and their demo exams become unpublished drafts. Runs a single
// time, so what an admin or instructor does afterwards stands.
export function openFormerSamplesOnce(db: any) {
  if (db.prepare("SELECT 1 FROM site_settings WHERE key = 'samples_opened'").get()) return;

  for (const c of formerSamples) {
    db.prepare("UPDATE courses SET is_locked = 0 WHERE id = ?").run(c.id);
    db.prepare("UPDATE courses SET duration = '' WHERE id = ? AND duration = ?").run(c.id, c.duration);
    db.prepare("UPDATE courses SET lessonCount = '' WHERE id = ? AND lessonCount = ?").run(c.id, c.lessonCount);
    db.prepare(`
      UPDATE courses SET isPaid = 1, price = 0, price_label = 'Fee on request'
      WHERE id = ? AND isPaid = ? AND price = ? AND COALESCE(price_label, '') = ''
    `).run(c.id, c.isPaid ? 1 : 0, c.price || 0);
    // Unpublished, not deleted: attempts and scores stay
    db.prepare("UPDATE exams SET is_published = 0 WHERE course_id = ?").run(c.id);
  }

  for (const c of formerSamples) useOwnText(db, c);

  db.prepare("INSERT OR IGNORE INTO site_settings (key, value, updated_by, updated_at) VALUES ('samples_opened', '1', 'system', ?)")
    .run(new Date().toISOString());
}

// Swaps in MounTech's own title and outline. A course an admin has renamed is
// left as it is, and so is any single field they have changed.
function useOwnText(db: any, old: (typeof formerSamples)[number]) {
  const own = REWRITES[old.id];
  const row = db.prepare("SELECT title, syllabus FROM courses WHERE id = ?").get(old.id) as { title: string; syllabus: string } | undefined;
  if (!own || row?.title !== old.title) return;

  const swap = (column: string, from: string, to: string) =>
    db.prepare(`UPDATE courses SET ${column} = ? WHERE id = ? AND ${column} = ?`).run(to, old.id, from);
  swap("title", old.title, own.title);
  swap("description", old.description, own.description);
  swap("fullDescription", old.fullDescription, own.fullDescription);
  swap("skillsAcquired", JSON.stringify(old.skillsAcquired), JSON.stringify(own.skills));
  swap("requirements", JSON.stringify(old.requirements), JSON.stringify(own.requirements));

  const titles = (modules: { title: string }[]) => modules.map((m) => m.title).join("\n");
  if (titles(JSON.parse(row.syllabus || "[]")) === titles(old.syllabus)) {
    const syllabus = own.modules.map(([title, description], i) => ({ chapter: `${own.chapter} ${i + 1}`, title, description }));
    db.prepare("UPDATE courses SET syllabus = ? WHERE id = ?").run(JSON.stringify(syllabus), old.id);
    syllabus.forEach((m, i) => {
      db.prepare("UPDATE lessons SET chapter = ?, title = ?, description = ? WHERE course_id = ? AND order_index = ? AND title = ?")
        .run(m.chapter, m.title, m.description, old.id, i + 1, old.syllabus[i].title);
    });
  }

  db.prepare("UPDATE enrollments SET courseTitle = ? WHERE courseId = ? AND courseTitle = ?").run(own.title, old.id, old.title);
  db.prepare("UPDATE exams SET title = REPLACE(title, ?, ?), description = REPLACE(description, ?, ?) WHERE course_id = ?")
    .run(old.title, own.title, old.title, own.title, old.id);
}

// Two server copies starting at once could both add a course's modules. Remove
// the later copy, unless something has since been attached to it.
export function removeDuplicateLessons(db: any) {
  const imported = [...slugByKey.values()];
  db.prepare(`
    DELETE FROM lessons
    WHERE course_id IN (${imported.map(() => "?").join(",")})
      AND video_playback_id IS NULL AND document_key IS NULL
      AND id NOT IN (SELECT lesson_id FROM lesson_problems)
      AND id NOT IN (SELECT lesson_id FROM lesson_resources)
      AND id NOT IN (SELECT lesson_id FROM lesson_notes)
      AND id NOT IN (SELECT lesson_id FROM exams WHERE lesson_id IS NOT NULL)
      AND EXISTS (
        SELECT 1 FROM lessons first
        WHERE first.course_id = lessons.course_id AND first.order_index = lessons.order_index
          AND first.title = lessons.title AND first.id < lessons.id
      )
  `).run(...imported);
}
