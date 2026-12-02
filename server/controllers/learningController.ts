import { Request, Response } from "express";
import db from "../db/database.js";

// GET /api/courses/:courseId/student-exams - List published exams for student in a course
export function getCourseExamsForStudent(req: Request, res: Response) {
  const { courseId } = req.params;
  const user = (req as any).user;
  const email = user.email.trim().toLowerCase();

  try {
    // Check enrollment
    const enrollment = db.prepare(`
      SELECT 1 FROM enrollments WHERE email = ? AND courseId = ? AND (payment_status IS NULL OR payment_status != 'pending')
    `).get(email, courseId);

    if (!enrollment && user.role !== "admin") {
      return res.status(403).json({ error: "Access Denied: You must be enrolled in this course to view exams." });
    }

    const exams = db.prepare(`
      SELECT id, course_id, title, description, questions_to_display, passing_score_percentage, duration_minutes, exam_type, lesson_reference, lesson_id 
      FROM exams 
      WHERE course_id = ? AND is_published = 1
    `).all(courseId) as any[];

    // For each exam, attach the student's highest score attempt if any
    const examsWithAttempts = exams.map(exam => {
      const attempts = db.prepare(`
        SELECT id, score, passed, started_at, completed_at 
        FROM exam_attempts 
        WHERE exam_id = ? AND LOWER(user_id) = ? 
        ORDER BY completed_at DESC, id DESC
      `).all(exam.id, email) as any[];

      const passed = attempts.some(a => a.passed === 1);
      const bestAttempt = attempts.reduce((best, current) => {
        if (!current.completed_at) return best;
        if (!best) return current;
        return (current.score || 0) > (best.score || 0) ? current : best;
      }, null as any);

      // Determine isLocked progression logic
      let isLocked = false;
      if (exam.exam_type === 'final') {
        // Final Exam is locked if there are ANY lesson-type exams in this course that is published and the student lacks a passing attempt (passed = 1)
        const lessonExams = db.prepare(`
          SELECT id FROM exams WHERE course_id = ? AND exam_type = 'lesson' AND is_published = 1
        `).all(courseId) as { id: number }[];

        for (const le of lessonExams) {
          const passCheck = db.prepare(`
            SELECT 1 FROM exam_attempts WHERE exam_id = ? AND LOWER(user_id) = ? AND passed = 1 LIMIT 1
          `).get(le.id, email);
          if (!passCheck) {
            isLocked = true;
            break;
          }
        }
      } else if (exam.exam_type === 'lesson' && exam.lesson_id) {
        // Sequentially lock lessons: if the developer has preceding lesson and the preceding lesson's quiz is not passed
        const currentLesson = db.prepare(`
          SELECT order_index FROM lessons WHERE id = ?
        `).get(exam.lesson_id) as { order_index: number } | undefined;

        if (currentLesson && currentLesson.order_index > 1) {
          const prevLesson = db.prepare(`
            SELECT id FROM lessons WHERE course_id = ? AND order_index = ?
          `).get(courseId, currentLesson.order_index - 1) as { id: number } | undefined;

          if (prevLesson) {
            const prevLessonExams = db.prepare(`
              SELECT id FROM exams WHERE course_id = ? AND exam_type = 'lesson' AND lesson_id = ? AND is_published = 1
            `).all(courseId, prevLesson.id) as { id: number }[];

            for (const prevEx of prevLessonExams) {
              const passCheck = db.prepare(`
                SELECT 1 FROM exam_attempts WHERE exam_id = ? AND LOWER(user_id) = ? AND passed = 1 LIMIT 1
              `).get(prevEx.id, email);
              if (!passCheck) {
                isLocked = true;
                break;
              }
            }
          }
        }
      }

      return {
        ...exam,
        attempts,
        passed,
        bestAttempt,
        isLocked
      };
    });

    return res.json({
      success: true,
      exams: examsWithAttempts
    });
  } catch (err: any) {
    console.error("[GET STUDENT EXAMS ERR]", err);
    return res.status(500).json({ error: "Failed to retrieve student exams: " + err.message });
  }
}

// GET /api/courses/:courseId/chapters/:chapterId/access
export function getChapterAccessStatus(req: Request, res: Response) {
  const { courseId, chapterId } = req.params;
  const user = (req as any).user;
  const email = user.email.trim().toLowerCase();

  try {
    // Check enrollment
    const enrollment = db.prepare(`
      SELECT 1 FROM enrollments WHERE email = ? AND courseId = ? AND (payment_status IS NULL OR payment_status != 'pending')
    `).get(email, courseId);

    if (!enrollment && user.role !== "admin" && user.role !== "instructor") {
      return res.status(403).json({ error: "Access Denied: You must be enrolled in this course to view chapters." });
    }

    // Find the current lesson/chapter
    const currentLesson = db.prepare(`
      SELECT * FROM lessons WHERE course_id = ? AND (id = ? OR LOWER(chapter) = LOWER(?))
    `).get(courseId, chapterId, chapterId) as any;

    if (!currentLesson) {
      return res.status(404).json({ error: "Lesson/Chapter not found." });
    }

    // Find exam for this chapter/lesson
    const exam = db.prepare(`
      SELECT * FROM exams WHERE course_id = ? AND (lesson_id = ? OR LOWER(chapter_id) = LOWER(?)) LIMIT 1
    `).get(courseId, currentLesson.id, currentLesson.chapter) as any;

    // Check locking if order_index > 1
    let isLocked = false;
    let failingExamDetails = null;

    if (currentLesson.order_index > 1) {
      // Find the previous lesson in sequence
      const prevLesson = db.prepare(`
        SELECT * FROM lessons WHERE course_id = ? AND order_index = ?
      `).get(courseId, currentLesson.order_index - 1) as any;

      if (prevLesson) {
        // Find exams for that previous lesson
        const prevLessonExams = db.prepare(`
          SELECT * FROM exams WHERE course_id = ? AND exam_type = 'lesson' AND (lesson_id = ? OR LOWER(chapter_id) = LOWER(?)) AND is_published = 1
        `).all(courseId, prevLesson.id, prevLesson.chapter) as any[];

        for (const ex of prevLessonExams) {
          const attempt = db.prepare(`
            SELECT passed, score FROM exam_attempts
            WHERE exam_id = ? AND LOWER(user_id) = ? AND passed = 1
            ORDER BY score DESC LIMIT 1
          `).get(ex.id, email) as any;

          if (!attempt) {
            isLocked = true;
            failingExamDetails = {
              exam_id: ex.id,
              title: ex.title,
              passing_score_percentage: ex.passing_score_percentage
            };
            break;
          }
        }
      }
    }

    if (isLocked) {
      return res.status(403).json({
        success: false,
        locked: true,
        error: "Access Locked: You must pass the previous chapter's assessment before accessing this chapter.",
        failingExam: failingExamDetails
      });
    }

    return res.json({
      success: true,
      locked: false,
      payload: {
        lesson: currentLesson,
        exam: exam ? {
          id: exam.id,
          title: exam.title,
          description: exam.description,
          duration_minutes: exam.duration_minutes,
          passing_score_percentage: exam.passing_score_percentage,
          exam_type: exam.exam_type,
          quiz_data: exam.quiz_data
        } : null
      }
    });

  } catch (err: any) {
    console.error("[GET CHAPTER ACCESS ERR]", err);
    return res.status(500).json({ error: "Failed to determine chapter access: " + err.message });
  }
}

// GET /api/courses/:courseId/lessons - List lessons for a student with isLocked calculated
export function getCourseLessonsForStudent(req: Request, res: Response) {
  const { courseId } = req.params;
  const user = (req as any).user;
  const email = user.email.trim().toLowerCase();

  try {
    // Check enrollment
    const enrollment = db.prepare(`
      SELECT 1 FROM enrollments WHERE email = ? AND courseId = ? AND (payment_status IS NULL OR payment_status != 'pending')
    `).get(email, courseId);

    if (!enrollment && user.role !== "admin" && user.role !== "instructor") {
      return res.status(403).json({ error: "Access Denied: You must be enrolled in this course to view syllabus progression." });
    }

    const lessons = db.prepare(`
      SELECT id, course_id, chapter, title, description, order_index, youtube_channel_id, is_chosen_for_recording, document_key, video_playback_id
      FROM lessons
      WHERE course_id = ?
      ORDER BY order_index ASC
    `).all(courseId) as any[];

    const lessonsWithStatus = lessons.map((lesson, idx) => {
      if (idx === 0) {
        return { ...lesson, isLocked: false };
      }

      const prevLesson = lessons[idx - 1];
      const prevLessonExams = db.prepare(`
        SELECT id FROM exams WHERE course_id = ? AND exam_type = 'lesson' AND lesson_id = ? AND is_published = 1
      `).all(courseId, prevLesson.id) as any[];

      let isLocked = false;
      if (prevLessonExams.length > 0) {
        for (const exam of prevLessonExams) {
          const attempt = db.prepare(`
            SELECT 1 FROM exam_attempts
            WHERE exam_id = ? AND LOWER(user_id) = ? AND passed = 1
            LIMIT 1
          `).get(exam.id, email);

          if (!attempt) {
            isLocked = true;
            break;
          }
        }
      }

      return {
        ...lesson,
        isLocked
      };
    });

    return res.json({
      success: true,
      lessons: lessonsWithStatus
    });
  } catch (err: any) {
    console.error("[GET SYLLABUS LESSONS ERR]", err);
    return res.status(500).json({ error: "Failed to load syllabus lessons: " + err.message });
  }
}

// POST /api/courses/:courseId/exams/:examId/start - Start a student exam
export function startStudentExam(req: Request, res: Response) {
  const { courseId, examId } = req.params;
  const user = (req as any).user;
  const email = user.email.trim().toLowerCase();

  try {
    // 1. Verify enrollment
    const enrollment = db.prepare(`
      SELECT 1 FROM enrollments WHERE email = ? AND courseId = ? AND (payment_status IS NULL OR payment_status != 'pending')
    `).get(email, courseId);

    if (!enrollment && user.role !== "admin") {
      return res.status(403).json({ error: "Access Denied: You must be enrolled in this course to take this exam." });
    }

    // 2. Fetch exam and verify it exists & is published
    const exam = db.prepare(`
      SELECT id, title, description, questions_to_display, passing_score_percentage, is_published, duration_minutes, chapter_id, quiz_data
      FROM exams
      WHERE id = ? AND course_id = ?
    `).get(examId, courseId) as any;

    if (!exam) {
      return res.status(404).json({ error: "Exam not found or does not belong to this course." });
    }

    if (exam.is_published !== 1 && user.role !== "admin") {
      return res.status(403).json({ error: "Access Denied: This exam is not currently published." });
    }

    // A. 3-Hour Cooldown restriction for course final exams/generic exams (where chapter_id is null, empty string or 'final')
    const isFinalExam = !exam.chapter_id || exam.chapter_id === 'final' || exam.chapter_id === '';
    if (isFinalExam && user.role !== "admin") {
      const lastAttempt = db.prepare(`
        SELECT started_at, completed_at 
        FROM exam_attempts 
        WHERE exam_id = ? AND user_id = ? 
        ORDER BY id DESC LIMIT 1
      `).get(Number(examId), email) as any;

      if (lastAttempt) {
        const lastTimeStr = lastAttempt.completed_at || lastAttempt.started_at;
        const lastTime = new Date(lastTimeStr).getTime();
        const now = Date.now();
        const cooldownMs = 3 * 60 * 60 * 1000;
        if (now - lastTime < cooldownMs) {
          const remainingMs = cooldownMs - (now - lastTime);
          const remainingHours = Math.floor(remainingMs / (1000 * 60 * 60));
          const remainingMinutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));
          const remainingSeconds = Math.floor((remainingMs % (1000 * 60)) / 1000);
          return res.status(403).json({
            error: `Final Exam Cooldown active. Please wait ${remainingHours}h ${remainingMinutes}m ${remainingSeconds}s before starting your next retake node.`
          });
        }
      }
    }

    // B. Requisite Checks for syllabus chapters completed
    const course = db.prepare("SELECT syllabus FROM courses WHERE id = ?").get(courseId) as any;
    if (course) {
      try {
        const syllabus = JSON.parse(course.syllabus || "[]") as { chapter: string; title: string }[];
        let targetIndex = syllabus.length;
        if (!isFinalExam) {
          const matchIndex = syllabus.findIndex(
            item => item.chapter && item.chapter.trim().toLowerCase() === exam.chapter_id.trim().toLowerCase()
          );
          if (matchIndex !== -1) {
            targetIndex = matchIndex + 1;
          }
        }

        if (targetIndex > 0) {
          const completedIndices = req.body.completedLessons || [];
          const missingChapters = [];
          for (let i = 0; i < targetIndex; i++) {
            if (!completedIndices.includes(i)) {
              missingChapters.push(syllabus[i].chapter || `Unit ${i + 1}`);
            }
          }

          if (missingChapters.length > 0 && user.role !== "admin") {
            return res.status(403).json({
              error: `Prerequisite Locked: In order to take this chapter assessment, you must first review and mark all preceding modules as completed. Missing: ${missingChapters.join(', ')}`
            });
          }
        }
      } catch (syllabusError) {
        console.error("Syllabus parse error:", syllabusError);
      }
    }

    // 3. Create exam attempt in database
    const insertAttempt = db.prepare(`
      INSERT INTO exam_attempts (exam_id, user_id, score, passed, started_at)
      VALUES (?, ?, NULL, NULL, datetime('now'))
    `).run(Number(examId), email);

    const attemptId = insertAttempt.lastInsertRowid;

    // 4. Query random subset of questions
    const limitCount = exam.questions_to_display || 5;
    let questions: any[] = [];
    if (exam.quiz_data) {
      try {
        const allQuestions = JSON.parse(exam.quiz_data);
        // Shuffle and take subset
        questions = allQuestions.sort(() => 0.5 - Math.random()).slice(0, limitCount);
      } catch (e) {
        questions = [];
      }
    } else {
      questions = db.prepare(`
        SELECT id, question_text, question_type, options, points 
        FROM exam_questions 
        WHERE exam_id = ? 
        ORDER BY RANDOM() 
        LIMIT ?
      `).all(Number(examId), limitCount) as any[];
    }

    // 5. Structure/Parse questions block (JSON options and stripping answer for security)
    const secureQuestions = questions.map((q, qIdx) => {
      let parsedOptions = [];
      try {
        parsedOptions = typeof q.options === "string" ? JSON.parse(q.options) : q.options || [];
      } catch (e) {
        parsedOptions = q.options || [];
      }
      return {
        id: q.id !== undefined ? q.id : qIdx,
        question_text: q.question_text || q.questionText || "",
        question_type: q.question_type || q.questionType || "multiple_choice",
        options: parsedOptions,
        points: q.points !== undefined ? q.points : 1
      };
    });

    return res.json({
      success: true,
      message: "Exam attempt started successfully.",
      attemptId,
      exam: {
        id: exam.id,
        title: exam.title,
        description: exam.description,
        questions_to_display: exam.questions_to_display,
        passing_score_percentage: exam.passing_score_percentage,
        duration_minutes: exam.duration_minutes
      },
      questions: secureQuestions
    });
  } catch (err: any) {
    console.error("[START STUDENT EXAM ERR]", err);
    return res.status(500).json({ error: "Failed to initiate exam: " + err.message });
  }
}

// POST /api/attempts/:attemptId/submit - Grade and save exam results
export function submitStudentExamResponse(req: Request, res: Response) {
  const { attemptId } = req.params;
  const { answers } = req.body; // Expects array: [{ questionId: number, answer: string }] 
  const user = (req as any).user;
  const email = user.email.trim().toLowerCase();

  try {
    // 1. Retrieve & verify attempt
    const attempt = db.prepare(`
      SELECT * FROM exam_attempts WHERE id = ?
    `).get(Number(attemptId)) as any;

    if (!attempt) {
      return res.status(404).json({ error: "Exam attempt not found." });
    }

    if (attempt.user_id.toLowerCase() !== email && user.role !== "admin") {
      return res.status(403).json({ error: "Access Denied: You do not own this exam attempt." });
    }

    if (attempt.completed_at) {
      return res.status(400).json({ error: "This exam attempt has already been submitted and graded." });
    }

    // 2. Fetch exam config (for passing score percentage)
    const exam = db.prepare(`
      SELECT * FROM exams WHERE id = ?
    `).get(attempt.exam_id) as any;

    if (!exam) {
      return res.status(404).json({ error: "Associated exam no longer exists." });
    }

    // Normalize incoming answers to map easily by questionId or question_id
    const answersList = Array.isArray(answers) ? answers : [];
    
    // 3. For each answered question, fetch correct_answer, check correctness, and log
    let earnedPoints = 0;
    let totalPoints = 0;
    const gradedQuestions: any[] = [];

    // Check if score is submitted pre-calculated from client
    let percentage = req.body.score;
    let passed = req.body.passed ? 1 : 0;

    if (percentage !== undefined) {
      percentage = Math.round(percentage);
      passed = percentage >= (exam.passing_score_percentage || 70) ? 1 : 0;
    } else {
      if (exam.quiz_data) {
        let allQuestions = [];
        try {
          allQuestions = JSON.parse(exam.quiz_data);
        } catch (e) {
          allQuestions = [];
        }

        // Grade using quiz_data list
        allQuestions.forEach((q: any, idx: number) => {
          if (q.id === undefined) q.id = idx;
        });

        for (const ans of answersList) {
          const qId = ans.questionId !== undefined ? ans.questionId : ans.question_id;
          const submittedValue = (ans.answer !== undefined ? ans.answer : ans.submitted_answer || "").toString().trim();

          const question = allQuestions.find((q: any) => q.id === Number(qId) || q.id === qId);
          if (!question) continue;

          const correctAnswer = (question.correct_answer || question.correctAnswer || "").toString().trim();
          const isCorrect = submittedValue.toLowerCase() === correctAnswer.toLowerCase();
          const qPoints = question.points !== undefined ? question.points : 1;

          totalPoints += qPoints;
          if (isCorrect) {
            earnedPoints += qPoints;
          }

          gradedQuestions.push({
            id: question.id,
            question_text: question.question_text || question.questionText || "",
            question_type: question.question_type || question.questionType || "multiple_choice",
            submitted_answer: submittedValue,
            correct_answer: correctAnswer,
            is_correct: isCorrect,
            points: qPoints
          });
        }
      } else {
        // Grade using legacy DB tables
        for (const ans of answersList) {
          const qId = ans.questionId !== undefined ? ans.questionId : ans.question_id;
          const submittedValue = (ans.answer !== undefined ? ans.answer : ans.submitted_answer || "").toString().trim();

          const question = db.prepare(`
            SELECT id, question_text, question_type, correct_answer, points, options
            FROM exam_questions
            WHERE id = ? AND exam_id = ?
          `).get(Number(qId), attempt.exam_id) as any;

          if (!question) continue;

          const isCorrect = submittedValue.toLowerCase() === question.correct_answer.toString().trim().toLowerCase();
          totalPoints += question.points;
          if (isCorrect) {
            earnedPoints += question.points;
          }

          db.prepare(`
            INSERT INTO student_answers (attempt_id, question_id, submitted_answer, is_correct)
            VALUES (?, ?, ?, ?)
          `).run(Number(attemptId), question.id, submittedValue, isCorrect ? 1 : 0);

          gradedQuestions.push({
            id: question.id,
            question_text: question.question_text,
            question_type: question.question_type,
            submitted_answer: submittedValue,
            correct_answer: question.correct_answer,
            is_correct: isCorrect,
            points: question.points
          });
        }
      }

      if (totalPoints === 0) {
        totalPoints = 1;
      }
      percentage = Math.round((earnedPoints / totalPoints) * 100);
      passed = percentage >= (exam.passing_score_percentage || 70) ? 1 : 0;
    }

    // 4. Update core attempt entry
    db.prepare(`
      UPDATE exam_attempts
      SET score = ?, passed = ?, completed_at = datetime('now')
      WHERE id = ?
    `).run(percentage, passed, Number(attemptId));

    // Update course_completed_at if passing final exam
    const isFinalExam = !exam.chapter_id || exam.chapter_id === 'final' || exam.chapter_id === '' || exam.exam_type === 'final';
    if (passed === 1 && isFinalExam) {
      try {
        db.prepare(`
          UPDATE enrollments
          SET course_completed_at = datetime('now')
          WHERE LOWER(email) = ? AND courseId = ? AND course_completed_at IS NULL
        `).run(attempt.user_id.trim().toLowerCase(), exam.course_id);
      } catch (completionErr: any) {
        console.error("Failed to mark course completion timestamp in DB:", completionErr.message);
      }
    }

    return res.json({
      success: true,
      message: "Exam graded successfully.",
      attempt: {
        id: Number(attemptId),
        exam_id: attempt.exam_id,
        score: percentage,
        passed: passed === 1,
        started_at: attempt.started_at,
        completed_at: new Date().toISOString()
      },
      earnedPoints,
      totalPoints,
      percentage,
      passed: passed === 1,
      passing_score_percentage: exam.passing_score_percentage || 70,
      questions: gradedQuestions
    });

  } catch (err: any) {
    console.error("[SUBMIT EXAM RESPONSE ERR]", err);
    return res.status(500).json({ error: "Failed to grade exam submission: " + err.message });
  }
}

// GET /api/lessons/:lessonId/problems - Fetch problems for a student lesson workspace
export function getLessonProblems(req: Request, res: Response) {
  const { lessonId } = req.params;
  try {
    const problems = db.prepare(`
      SELECT id, lesson_id, title, description_markdown, starter_code
      FROM lesson_problems
      WHERE lesson_id = ?
    `).all(Number(lessonId)) as any[];

    return res.json({ problems });
  } catch (err: any) {
    console.error("[GET LESSON PROBLEMS ERR]", err);
    return res.status(500).json({ error: "Failed to retrieve lesson problems: " + err.message });
  }
}

// GET /api/lessons/:lessonId - Retrieve dynamic configuration and details for a given lesson
export function getLessonDetail(req: Request, res: Response) {
  const { lessonId } = req.params;
  try {
    const lesson = db.prepare(`
      SELECT id, course_id, chapter, title, description, order_index, youtube_channel_id, is_chosen_for_recording, document_key, video_playback_id
      FROM lessons
      WHERE id = ?
    `).get(Number(lessonId)) as any;

    if (!lesson) {
      return res.status(404).json({ error: "Lesson not found." });
    }

    return res.json({ lesson });
  } catch (err: any) {
    console.error("[GET LESSON DETAIL ERR]", err);
    return res.status(500).json({ error: "Failed to retrieve lesson detail: " + err.message });
  }
}

// PATCH /api/admin/lessons/:lessonId/config - Update lessons configuration (e.g., youtube_channel_id, is_chosen_for_recording) for parallel instructors
export function updateLessonConfig(req: Request, res: Response) {
  const { lessonId } = req.params;
  const { youtube_channel_id, is_chosen_for_recording } = req.body;

  try {
    let updateResult;
    if (is_chosen_for_recording !== undefined) {
      const isChosenNum = is_chosen_for_recording ? 1 : 0;
      updateResult = db.prepare(`
        UPDATE lessons
        SET youtube_channel_id = ?, is_chosen_for_recording = ?
        WHERE id = ?
      `).run(
        youtube_channel_id === undefined ? null : youtube_channel_id,
        isChosenNum,
        Number(lessonId)
      );
    } else {
      updateResult = db.prepare(`
        UPDATE lessons
        SET youtube_channel_id = ?
        WHERE id = ?
      `).run(youtube_channel_id === undefined ? null : youtube_channel_id, Number(lessonId));
    }

    if (updateResult.changes === 0) {
      return res.status(404).json({ error: "Lesson not found or no changes made." });
    }

    return res.json({
      success: true,
      message: "Lesson configuration updated successfully to support parallel live broadcasts.",
      youtube_channel_id,
      is_chosen_for_recording
    });
  } catch (err: any) {
    console.error("[PATCH LESSON CONFIG ERR]", err);
    return res.status(500).json({ error: "Failed to update lesson configuration: " + err.message });
  }
}
