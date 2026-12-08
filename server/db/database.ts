import Database from "better-sqlite3";
import Libsql from "libsql";
import path from "path";
import { courses } from "../../src/courses";
import { removeInventedContent } from "./contentCleanup";
import { importCatalog, removeDuplicateLessons } from "./importCatalog";
import { setupLearningSchema } from "./learningSchema.js";

const dbPath = process.env.DATABASE_PATH || path.join(process.cwd(), "mountech.db");
const tursoUrl = process.env.TURSO_DATABASE_URL;

// Vercel Functions keep no local files, so a SQLite file there would lose all data.
if (!tursoUrl && process.env.VERCEL) {
  throw new Error("TURSO_DATABASE_URL is not set. Connect a Turso database to this Vercel project.");
}

// Turso (hosted SQLite) when configured, otherwise a local file. libsql follows the better-sqlite3 API.
const db: Database.Database = tursoUrl
  ? (new Libsql(tursoUrl, { authToken: process.env.TURSO_AUTH_TOKEN } as any) as unknown as Database.Database)
  : new Database(dbPath);

// Enable foreign keys
db.pragma("foreign_keys = ON");
if (!tursoUrl) db.pragma("journal_mode = WAL");

// Setup core SQLite database schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    email TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    passwordHash TEXT NOT NULL,
    passwordAlgorithm TEXT NOT NULL DEFAULT 'sha256', -- 'sha256' or 'bcrypt'
    role TEXT NOT NULL DEFAULT 'student',
    isVerified INTEGER NOT NULL DEFAULT 0, -- 0 for false, 1 for true
    verificationToken TEXT,
    createdAt TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS enrollments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    name TEXT NOT NULL,
    courseId TEXT NOT NULL,
    courseTitle TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Enrolled',
    timestamp TEXT NOT NULL DEFAULT (datetime('now')),
    payment_method TEXT DEFAULT 'stripe',
    payment_status TEXT DEFAULT 'completed',
    payment_reference TEXT,
    certificate_downloaded_at TEXT,
    course_completed_at TEXT,
    FOREIGN KEY(email) REFERENCES users(email) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS logins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL,
    timestamp TEXT NOT NULL DEFAULT (datetime('now')),
    details TEXT
  );

  CREATE TABLE IF NOT EXISTS ratings (
    id TEXT PRIMARY KEY,
    courseId TEXT NOT NULL,
    email TEXT NOT NULL,
    name TEXT NOT NULL,
    rating INTEGER NOT NULL,
    review TEXT,
    timestamp TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(email) REFERENCES users(email) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_enrollments_email ON enrollments(email);
  CREATE INDEX IF NOT EXISTS idx_ratings_course ON ratings(courseId);
  CREATE INDEX IF NOT EXISTS idx_logins_email ON logins(email);

  CREATE TABLE IF NOT EXISTS courses (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    type TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    topic TEXT NOT NULL,
    description TEXT NOT NULL,
    fullDescription TEXT NOT NULL,
    instructorName TEXT NOT NULL,
    instructorTitle TEXT NOT NULL,
    duration TEXT NOT NULL,
    lessonCount TEXT NOT NULL,
    rating REAL NOT NULL DEFAULT 4.5,
    enrolledCount TEXT NOT NULL DEFAULT '0',
    partnerName TEXT,
    skillsAcquired TEXT NOT NULL, -- JSON formatted array
    requirements TEXT NOT NULL, -- JSON formatted array
    syllabus TEXT NOT NULL, -- JSON formatted array
    thumbnailBg TEXT NOT NULL,
    thumbnailIconCode TEXT NOT NULL,
    isPaid INTEGER NOT NULL DEFAULT 0,
    price REAL DEFAULT 0,
    is_locked INTEGER NOT NULL DEFAULT 0,
    instructor_profile_id INTEGER REFERENCES instructor_profiles(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS live_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id TEXT NOT NULL,
    title TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    scheduled_start_time TEXT,
    is_live_scheduled INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_live_sessions_course ON live_sessions(course_id);

  CREATE TABLE IF NOT EXISTS instructor_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    academic_title TEXT NOT NULL,
    short_bio TEXT,
    linkedin_url TEXT,
    avatar_url TEXT,
    FOREIGN KEY(user_email) REFERENCES users(email) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_instructor_profiles_email ON instructor_profiles(user_email);

  CREATE TABLE IF NOT EXISTS course_instructors (
    course_id TEXT NOT NULL,
    instructor_profile_id INTEGER NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (course_id, instructor_profile_id),
    FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY(instructor_profile_id) REFERENCES instructor_profiles(id) ON DELETE CASCADE,
    UNIQUE(course_id, instructor_profile_id)
  );

  CREATE TABLE IF NOT EXISTS course_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id TEXT NOT NULL,
    title TEXT NOT NULL,
    file_url TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
  );
`);

// Dynamic resilient schema upgrades for password reset flows
try {
  db.exec("ALTER TABLE users ADD COLUMN resetToken TEXT;");
} catch (_) {}
try {
  db.exec("ALTER TABLE users ADD COLUMN resetTokenExpires TEXT;");
} catch (_) {}
try {
  db.exec("ALTER TABLE enrollments ADD COLUMN payment_method TEXT DEFAULT 'stripe';");
} catch (_) {}
try {
  db.exec("ALTER TABLE enrollments ADD COLUMN payment_status TEXT DEFAULT 'completed';");
} catch (_) {}
try {
  db.exec("ALTER TABLE enrollments ADD COLUMN payment_reference TEXT;");
} catch (_) {}
try {
  db.exec("ALTER TABLE enrollments ADD COLUMN certificate_downloaded_at TEXT;");
} catch (_) {}
try {
  db.exec("ALTER TABLE enrollments ADD COLUMN course_completed_at TEXT;");
} catch (_) {}
try {
  db.exec("ALTER TABLE courses ADD COLUMN is_locked INTEGER NOT NULL DEFAULT 0;");
} catch (_) {}
try {
  db.exec("ALTER TABLE courses ADD COLUMN price_label TEXT NOT NULL DEFAULT '';");
} catch (_) {}
try {
  db.exec("ALTER TABLE live_sessions ADD COLUMN reminder_sent INTEGER NOT NULL DEFAULT 0;");
} catch (_) {}
try {
  db.exec("ALTER TABLE live_sessions ADD COLUMN scheduled_start_time TEXT;");
} catch (_) {}
try {
  db.exec("ALTER TABLE live_sessions ADD COLUMN is_live_scheduled INTEGER NOT NULL DEFAULT 0;");
} catch (_) {}
try {
  db.exec("ALTER TABLE live_sessions DROP COLUMN meet_url;");
} catch (_) {}
try {
  db.exec("ALTER TABLE courses ADD COLUMN instructor_profile_id INTEGER REFERENCES instructor_profiles(id) ON DELETE SET NULL;");
} catch (_) {}
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS course_instructors (
      course_id TEXT NOT NULL,
      instructor_profile_id INTEGER NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (course_id, instructor_profile_id),
      FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE,
      FOREIGN KEY(instructor_profile_id) REFERENCES instructor_profiles(id) ON DELETE CASCADE,
      UNIQUE(course_id, instructor_profile_id)
    );
  `);
} catch (_) {}

// Small admin-edited settings, such as what the public home page shows
db.exec(`
  CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS course_materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id TEXT NOT NULL,
      title TEXT NOT NULL,
      file_url TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
  `);
} catch (_) {}

try {
  db.exec("ALTER TABLE courses ADD COLUMN syllabus_content TEXT;");
} catch (_) {}

try {
  db.exec("ALTER TABLE courses ADD COLUMN syllabus_last_updated_at TEXT;");
} catch (_) {}

try {
  db.exec("ALTER TABLE courses ADD COLUMN syllabus_last_updated_by INTEGER;");
} catch (_) {}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS exams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id TEXT NOT NULL,
      chapter_id TEXT,
      title TEXT NOT NULL,
      description TEXT,
      is_published INTEGER NOT NULL DEFAULT 0,
      duration_minutes INTEGER NOT NULL DEFAULT 30,
      quiz_data TEXT,
      FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
  `);
} catch (_) {}

try {
  db.exec("ALTER TABLE exams ADD COLUMN quiz_data TEXT;");
} catch (_) {}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS exam_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_id INTEGER NOT NULL,
      question_text TEXT NOT NULL,
      question_type TEXT NOT NULL,
      options TEXT, -- JSON array of options
      correct_answer TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY(exam_id) REFERENCES exams(id) ON DELETE CASCADE
    );
  `);
} catch (_) {}

// Phase 1 Schema Expansion for Attempts and Grading Customization
try {
  db.exec("ALTER TABLE exams ADD COLUMN questions_to_display INTEGER NOT NULL DEFAULT 5;");
} catch (_) {}

try {
  db.exec("ALTER TABLE exams ADD COLUMN passing_score_percentage INTEGER NOT NULL DEFAULT 70;");
} catch (_) {}

try {
  db.exec("ALTER TABLE exams ADD COLUMN duration_minutes INTEGER NOT NULL DEFAULT 30;");
} catch (_) {}

try {
  db.exec("ALTER TABLE exams ADD COLUMN chapter_id TEXT;");
} catch (_) {}

try {
  db.exec("ALTER TABLE exams ADD COLUMN exam_type TEXT NOT NULL DEFAULT 'final';");
} catch (_) {}

try {
  db.exec("ALTER TABLE exams ADD COLUMN lesson_reference TEXT;");
} catch (_) {}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS lessons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id TEXT NOT NULL,
      chapter TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      order_index INTEGER NOT NULL,
      youtube_channel_id TEXT,
      is_chosen_for_recording INTEGER DEFAULT 0,
      document_key TEXT,
      video_playback_id TEXT,
      FOREIGN KEY(course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
  `);
  console.log("[DB SETUP] Dynamic lessons key table guaranteed.");
} catch (e: any) {
  console.error("Failed to create lessons table:", e.message);
}

try {
  db.exec("ALTER TABLE lessons ADD COLUMN youtube_channel_id TEXT;");
  console.log("[DB SETUP] Added youtube_channel_id column to lessons table.");
} catch (_) {}

try {
  db.exec("ALTER TABLE lessons ADD COLUMN is_chosen_for_recording INTEGER DEFAULT 0;");
  console.log("[DB SETUP] Added is_chosen_for_recording column to lessons table.");
} catch (_) {}

try {
  db.exec("ALTER TABLE lessons ADD COLUMN document_key TEXT;");
  console.log("[DB SETUP] Added document_key column to lessons table.");
} catch (_) {}

try {
  db.exec("ALTER TABLE lessons ADD COLUMN video_playback_id TEXT;");
  console.log("[DB SETUP] Added video_playback_id column to lessons table.");
} catch (_) {}

try {
  db.exec("ALTER TABLE exams ADD COLUMN lesson_id INTEGER REFERENCES lessons(id) ON DELETE SET NULL;");
  console.log("[DB SETUP] Added lesson_id foreign key reference to exams.");
} catch (_) {}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS exam_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      score REAL,
      passed INTEGER, -- BOOLEAN: 0 or 1
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT,
      FOREIGN KEY(exam_id) REFERENCES exams(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(email) ON DELETE CASCADE
    );
  `);
} catch (_) {}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS student_answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attempt_id INTEGER NOT NULL,
      question_id INTEGER NOT NULL,
      submitted_answer TEXT,
      is_correct INTEGER, -- BOOLEAN: 0 or 1
      FOREIGN KEY(attempt_id) REFERENCES exam_attempts(id) ON DELETE CASCADE,
      FOREIGN KEY(question_id) REFERENCES exam_questions(id) ON DELETE CASCADE
    );
  `);
} catch (_) {}

try {
  db.exec("ALTER TABLE exam_attempts ADD COLUMN question_ids TEXT;");
} catch (_) {}
try {
  db.exec("ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;");
} catch (_) {}
try {
  db.exec("ALTER TABLE users ADD COLUMN invited_at TEXT;");
} catch (_) {}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS gitlab_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gitlabRepoUrl TEXT NOT NULL UNIQUE,
      status TEXT,
      grade TEXT,
      commitHash TEXT
    );
  `);
} catch (_) {}

// Dynamic baseline database seeding for integrated professional sandbox courses
try {
  const insertCourse = db.prepare(`
    INSERT INTO courses (
      id, title, type, difficulty, topic, description, fullDescription,
      instructorName, instructorTitle, duration, lessonCount, rating, enrolledCount,
      partnerName, skillsAcquired, requirements, syllabus, thumbnailBg, thumbnailIconCode, isPaid, price, is_locked
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `);

  let seededCount = 0;
  for (const c of courses) {
    const existing = db.prepare("SELECT id FROM courses WHERE id = ?").get(c.id) as any;
    if (!existing) {
      console.log(`[DB SEEDER] Inserting baseline course: ${c.title}...`);
      insertCourse.run(
        c.id,
        c.title,
        c.type,
        c.difficulty,
        c.topic,
        c.description,
        c.fullDescription,
        c.instructorName,
        c.instructorTitle,
        c.duration,
        c.lessonCount,
        c.rating,
        c.enrolledCount,
        c.partnerName || null,
        JSON.stringify(c.skillsAcquired),
        JSON.stringify(c.requirements),
        JSON.stringify(c.syllabus),
        c.thumbnailBg,
        c.thumbnailIconCode,
        c.isPaid ? 1 : 0,
        c.price || 0
      );
      seededCount++;
    }
  }
  if (seededCount > 0) {
    console.log(`[DB SEEDER] Successfully populated database with ${seededCount} new course(s).`);
  }

  // Adjust pre-existing JAX chapter exams' exam_type to be 'lesson' instead of 'final'
  try {
    db.exec(`
      UPDATE exams 
      SET exam_type = 'lesson' 
      WHERE course_id = 'build-train-llm-jax' 
        AND chapter_id IS NOT NULL 
        AND chapter_id != '' 
        AND chapter_id != 'final'
    `);
    console.log("[DB SEEDER] Configured chapter assessments to be exam_type = 'lesson'.");
  } catch (err: any) {
    console.error("Failed to update JAX chapter exams type:", err.message);
  }

  try {
    importCatalog(db);
  } catch (err: any) {
    console.error("[CATALOG IMPORT ERROR]", err.message);
  }

  // Sync existing baseline course syllabus elements with lessons table
  try {
    const allCourses = db.prepare("SELECT id, syllabus FROM courses").all() as { id: string; syllabus: string }[];
    for (const course of allCourses) {
      const existingLessonsCount = db.prepare("SELECT COUNT(*) as count FROM lessons WHERE course_id = ?").get(course.id) as { count: number };
      if (existingLessonsCount.count === 0) {
        console.log(`[DB SYNC] Populating lessons for Course: ${course.id}...`);
        const syllabus = JSON.parse(course.syllabus || "[]") as { chapter: string; title: string; description?: string }[];
        const insertLesson = db.prepare(`
          INSERT INTO lessons (course_id, chapter, title, description, order_index)
          SELECT ?, ?, ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM lessons WHERE course_id = ? AND order_index = ?)
        `);
        syllabus.forEach((item, idx) => {
          insertLesson.run(
            course.id,
            item.chapter || `Lesson ${idx + 1}`,
            item.title || "",
            item.description || "",
            idx + 1, // 1-based order_index
            course.id,
            idx + 1
          );
        });
      }
    }

    // Connect pre-seeded JAX exams to their newly compiled lesson rows
    const jaxLessons = db.prepare("SELECT id, chapter FROM lessons WHERE course_id = 'build-train-llm-jax'").all() as { id: number; chapter: string }[];
    for (const lesson of jaxLessons) {
      db.prepare(`
        UPDATE exams 
        SET lesson_id = ? 
        WHERE course_id = 'build-train-llm-jax' AND LOWER(chapter_id) = LOWER(?)
      `).run(lesson.id, lesson.chapter);
    }
    console.log("[DB SYNC] Successfully bound pre-seeded JAX exams to lesson IDs.");
  } catch (syncErr: any) {
    console.error("[DB SYNC ERROR] Failed to synchronize lessons table or map lesson IDs:", syncErr.message);
  }

  // Seed Chapter-specific problems to lesson_problems table
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS lesson_problems (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lesson_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        description_markdown TEXT,
        starter_code TEXT,
        FOREIGN KEY(lesson_id) REFERENCES lessons(id) ON DELETE CASCADE
      );
    `);
    console.log("[DB SETUP] lesson_problems table guaranteed.");

    // Practice exercises belong to the sample courses only
    const allLessons = db
      .prepare(`SELECT id, title FROM lessons WHERE course_id IN (${courses.map(() => "?").join(",")})`)
      .all(...courses.map((c) => c.id)) as { id: number; title: string }[];
    const checkProblems = db.prepare("SELECT count(*) as count FROM lesson_problems WHERE lesson_id = ?");
    const insertProblem = db.prepare(`
      INSERT INTO lesson_problems (lesson_id, title, description_markdown, starter_code)
      VALUES (?, ?, ?, ?)
    `);

    for (const lesson of allLessons) {
      const hasProblems = (checkProblems.get(lesson.id) as { count: number }).count > 0;
      if (!hasProblems) {
        const t = lesson.title.toLowerCase();
        let exercises = [
          {
            title: "Interactive Hello World",
            desc: "Write a script that prints a formatted welcome message to the Mountech Academy Python sandbox, indicating the current chapter runtime is fully functional.",
            starter: "import sys\n\nprint(\"Mountech Canvas Standard Playground\")\nprint(f\"Python Version: {sys.version}\")\n\n# Try writing your code here\n"
          },
          {
            title: "Basic Math Challenge",
            desc: "Write a simple function `multiply(a, b)` that returns the product of two numbers, and test it with several assertion printouts.",
            starter: "def multiply(a, b):\n    # Write logic here\n    return a * b\n\nprint(multiply(5, 7))\n"
          }
        ];

        if (t.includes("performance") || t.includes("jax") || t.includes("transformation") || t.includes("compile") || t.includes("optimization")) {
          exercises = [
            {
              title: "Functional Purity Proof",
              desc: "Demonstrate functional purity by writing a pure function `square_all(numbers)` that takes a list of integers and returns a new list of their squares without mutating the input argument.",
              starter: "def square_all(nums):\n    # Return squared items in a new list\n    return [n ** 2 for n in nums]\n\nmy_data = [1, 2, 3, 4]\nprint(\"Squared arrays:\", square_all(my_data))\nprint(\"Original holds pure:\", my_data)\n"
            },
            {
              title: "Abstract Gradient Mockup",
              desc: "Calculate derivative vectors. Represent a mathematical function $f(x) = 3x^2 + 5x + 2$ and write a helper function `numerical_derivative(f, x, h=0.0001)` to estimate the gradient slope at $x=2.0$.",
              starter: "def f(x):\n    return 3 * (x ** 2) + 5 * x + 2\n\ndef slope_at(func, x, h=1e-5):\n    # Estimate derivative using: (f(x+h) - f(x)) / h\n    return (func(x + h) - func(x)) / h\n\nprint(\"Estimated slope at x=2.0:\", slope_at(f, 2.0))\nprint(\"Analytical exact slope (6x + 5) is:\", 6 * 2.0 + 5)\n"
            }
          ];
        } else if (t.includes("prompt") || t.includes("guideline") || t.includes("chatgpt") || t.includes("instruction") || t.includes("llm")) {
          exercises = [
            {
              title: "Delimiter Formatting Lab",
              desc: "Write a utility function `wrap_xml(tag, text)` that formats content with clean XML delimiters to feed structured instructions safely into generative language models.",
              starter: "def wrap_xml(tag, text):\n    # Return formatted string with tag delimiters\n    return f\"<{tag}>\\n{text}\\n</{tag}>\"\n\nprint(wrap_xml(\"context\", \"MountTech specialized student workspace data\"))\n"
            },
            {
              title: "Few-Shot Prompt Engineering Generator",
              desc: "Create a template-driven function that structures a prompt using few-shot exemplars inside a single Python script. The prompt should teach a sentiment analyzer to classify tech reviews.",
              starter: "def compile_few_shot_prompt(target_review):\n    few_shots = [\n        (\"Code compiles in 2s. Excellent system.\", \"POSITIVE\"),\n        (\"Bug crash in loading Pyodide packages. Frustrated.\", \"NEGATIVE\"),\n    ]\n    \n    prompt_lines = [\"Classify the sentiment of the terminal review as either POSITIVE or NEGATIVE:\\n\"]\n    for text, label in few_shots:\n        prompt_lines.append(f\"Review: {text}\\nSentiment: {label}\\n\")\n    \n    prompt_lines.append(f\"Review: {target_review}\\nSentiment:\")\n    return \"\\n\".join(prompt_lines)\n\nprint(compile_few_shot_prompt(\"Fast, clean WebAssembly Python IDE. Outstanding!\"))\n"
            }
          ];
        } else if (t.includes("token") || t.includes("pipeline") || t.includes("data") || t.includes("preprocess") || t.includes("stream")) {
          exercises = [
            {
              title: "Custom Vocabulary Dictionary split",
              desc: "Simulate a naive space-based whitespace parser that returns structural tokens of a text corpus alongside sequence length counts.",
              starter: "def naive_tokenizer(corpus):\n    words = corpus.strip().split()\n    # Create standard 1-based index vocabs mapping\n    vocab = {word: idx + 1 for idx, word in enumerate(set(words))}\n    encoded = [vocab[w] for w in words]\n    return vocab, encoded\n\nsample = \"JAX compiles pure numerical arrays via XLA machine compile arrays\"\nword_dict, encoded_tokens = naive_tokenizer(sample)\nprint(\"Vocabulary Dictionary:\", word_dict)\nprint(\"Encoded Sequence:\", encoded_tokens)\n"
            }
          ];
        }

        for (const ex of exercises) {
          insertProblem.run(lesson.id, ex.title, ex.desc, ex.starter);
        }
      }
    }
    console.log("[DB SEEDER] lesson_problems populated successfully with chapter-specific exercises.");
  } catch (probErr: any) {
    console.error("[DB SEEDER ERROR] lesson_problems seeding failed:", probErr.message);
  }

  // Create Live Code Push Challenge tables
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS live_challenges (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        live_session_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        description_markdown TEXT,
        starter_code TEXT,
        is_active INTEGER DEFAULT 1,
        duration_seconds INTEGER DEFAULT 120,
        pushed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS live_challenge_submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        live_challenge_id INTEGER NOT NULL,
        student_email TEXT NOT NULL,
        student_name TEXT NOT NULL,
        duration_seconds_taken INTEGER NOT NULL,
        submitted_at TEXT NOT NULL,
        status TEXT NOT NULL,
        submitted_code TEXT
      );
    `);
    console.log("[DB SETUP] live_challenges and live_challenge_submissions tables guaranteed.");
  } catch (err: any) {
    console.error("[DB SETUP ERROR] live_challenges tables creation failed:", err.message);
  }

  // Create instructor_slides table
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS instructor_slides (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        instructor_id TEXT NOT NULL,
        lesson_id TEXT NOT NULL,
        slide_content TEXT NOT NULL,
        format_type TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(instructor_id, lesson_id)
      );
    `);
    console.log("[DB SETUP] instructor_slides table guaranteed.");
  } catch (err: any) {
    console.error("[DB SETUP ERROR] instructor_slides table creation failed:", err.message);
  }

  // Create slide_revisions table
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS slide_revisions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lesson_id TEXT NOT NULL,
        instructor_id TEXT NOT NULL,
        slide_content TEXT NOT NULL,
        format_type TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
    console.log("[DB SETUP] slide_revisions table guaranteed.");
  } catch (err: any) {
    console.error("[DB SETUP ERROR] slide_revisions table creation failed:", err.message);
  }

} catch (seedingError: any) {
  console.error("[DB SEEDER ERROR] Seeding aborted because:", seedingError.message);
}

// Role dashboards: lesson progress, course announcements, unpublished syllabus
// changes and a record of who changed what
db.exec(`
  CREATE TABLE IF NOT EXISTS course_progress (
    email TEXT NOT NULL,
    course_id TEXT NOT NULL,
    completed_json TEXT NOT NULL DEFAULT '[]',
    last_opened_at TEXT NOT NULL,
    PRIMARY KEY (email, course_id)
  );
  CREATE TABLE IF NOT EXISTS course_announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id TEXT NOT NULL,
    body TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS course_drafts (
    course_id TEXT PRIMARY KEY,
    syllabus TEXT,
    syllabus_content TEXT,
    updated_by TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS change_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    subject TEXT,
    at TEXT NOT NULL
  );
`);

setupLearningSchema(db);

try {
  removeInventedContent(db);
  removeDuplicateLessons(db);
} catch (err: any) {
  console.error("[DB SETUP] Content clean-up failed:", err.message);
}

export default db;
