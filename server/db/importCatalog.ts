// Brings MounTech's real courses into the academy. The text is copied from the
// company website (see ./../data/mountechCatalog.json); a course that already
// exists is left alone, so an admin's edits survive every restart.
import catalog from "../data/mountechCatalog.json";
import { courses as sampleCourses } from "../../src/courses";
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

  hideSamplesOnce(db);
}

// Runs a single time, so a sample an admin publishes again stays published.
function hideSamplesOnce(db: any) {
  if (db.prepare("SELECT 1 FROM site_settings WHERE key = 'samples_hidden'").get()) return;
  const now = new Date().toISOString();
  const hide = db.prepare("UPDATE courses SET is_locked = 1 WHERE id = ?");
  for (const c of sampleCourses) hide.run(c.id);

  // A saved home page still points at the samples; keep only its banner
  const home = db.prepare("SELECT value FROM site_settings WHERE key = 'home'").get() as { value: string } | undefined;
  if (home) {
    const settings = { ...HOME_DEFAULTS, banner: JSON.parse(home.value).banner };
    db.prepare("UPDATE site_settings SET value = ?, updated_at = ? WHERE key = 'home'").run(JSON.stringify(settings), now);
  }

  db.prepare("INSERT OR IGNORE INTO site_settings (key, value, updated_by, updated_at) VALUES ('samples_hidden', '1', 'system', ?)").run(now);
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
      AND id NOT IN (SELECT lesson_id FROM exams WHERE lesson_id IS NOT NULL)
      AND EXISTS (
        SELECT 1 FROM lessons first
        WHERE first.course_id = lessons.course_id AND first.order_index = lessons.order_index
          AND first.title = lessons.title AND first.id < lessons.id
      )
  `).run(...imported);
}
