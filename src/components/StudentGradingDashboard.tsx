import React, { useEffect, useState } from 'react';
import { Award, BookOpen, ChevronDown, ChevronUp, Download, GraduationCap, Lock, TrendingUp } from 'lucide-react';
import { Course, User } from '../types';
import { fetchStudentExams } from '../api';
import { Link } from '../utils/router';
import { button, CONTACT_EMAIL } from './public/PublicLayout';
import { card, Chip, Empty, Stat, textLink, whenZone, Tone } from '../pages/dashboard/ui';
import { ClassroomData, download, getClassroom } from '../pages/learning/api';

interface Attempt {
  id: number;
  score: number;
  passed: number | boolean;
  late?: number | boolean;
  started_at: string;
  completed_at: string | null;
}

interface ExamRow {
  id: number;
  title: string;
  description?: string;
  exam_type?: 'lesson' | 'final';
  lesson_reference?: string | null;
  passing_score_percentage: number;
  max_attempts?: number | null;
  attemptsLeft?: number | null;
  availability?: 'open' | 'not_open' | 'closed';
  isLocked?: number | boolean;
  attempts: Attempt[];
  passed: boolean;
  bestAttempt: Attempt | null;
}

interface CourseRow {
  course: Course;
  exams: ExamRow[] | null;        // null: could not be loaded
  classroom: ClassroomData | null; // null: could not be loaded
}

// SQLite keeps UTC times without a zone
const asUtc = (t: string) => (/[zZ]|[+-]\d\d:?\d\d$/.test(t) ? t : `${t.replace(' ', 'T')}Z`);
const flag = (v: number | boolean | undefined) => v === true || v === 1;

// A late attempt is kept but does not count towards the best score
const bestScore = (e: ExamRow): number | null => {
  const scores = e.attempts.filter((a) => a.completed_at && !flag(a.late)).map((a) => a.score);
  return scores.length ? Math.max(...scores) : null;
};

function examState(e: ExamRow): { tone: Tone; text: string } {
  if (e.passed) return { tone: 'ok', text: 'Passed' };
  if (flag(e.isLocked)) return { tone: 'plain', text: 'Locked until the earlier quizzes are passed' };
  if (e.attempts.some((a) => a.completed_at)) return { tone: 'warn', text: 'Not passed yet' };
  if (e.availability === 'not_open') return { tone: 'plain', text: 'Not open yet' };
  if (e.availability === 'closed') return { tone: 'plain', text: 'Closed' };
  return { tone: 'info', text: 'Not taken yet' };
}

function attemptResult(a: Attempt): string {
  if (!a.completed_at) return 'Not handed in';
  if (flag(a.late)) return 'Handed in after the time limit';
  return flag(a.passed) ? 'Passed' : 'Not passed';
}

function Certificate({ row }: { row: CourseRow }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { course, classroom } = row;
  const cert = classroom?.certificate;

  if (!classroom) {
    return <p className="text-sm text-slate-700">The certificate details could not be loaded. Reload the page to try again.</p>;
  }
  if (cert?.withdrawn) {
    return <p className="text-sm text-amber-950">This certificate has been withdrawn. Questions: <a className={textLink} href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>;
  }

  const get = async (confirm = false): Promise<void> => {
    setMessage('');
    setBusy(true);
    try {
      const url = `/api/courses/${course.id}/certificate${confirm ? '?confirm=true' : ''}`;
      const { again } = await download(url, `MounTech certificate ${cert!.code}.pdf`);
      if (again && window.confirm('You have downloaded this certificate before. Download it again?')) await get(true);
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (cert) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-800">
          Issued {new Date(cert.issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kathmandu' })} · Code <span className="font-mono font-bold">{cert.code}</span>
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" disabled={busy} onClick={() => get()} className={`${button.primary} cursor-pointer disabled:opacity-50`}>
            <Download className="h-4 w-4" aria-hidden="true" /> {busy ? 'Preparing…' : 'Download PDF'}
          </button>
          <Link href={`/certificates/${cert.code}`} className={`${textLink} text-sm`}>Page an employer can check</Link>
        </div>
        {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {classroom.learner && classroom.checks.length > 0 ? (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {classroom.checks.map((c) => (
            <li key={c.key} className="flex flex-wrap justify-between gap-x-4 px-3 py-2 text-sm">
              <span className="font-semibold">{c.met ? '✓' : '○'} {c.label}<span className="sr-only">{c.met ? ' (done)' : ' (not yet)'}</span></span>
              <span className={c.met ? 'text-emerald-800' : 'text-slate-700'}>{c.detail}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-700">No certificate yet.</p>
      )}
      <Link href={`/courses/${course.id}/learn`} className={`${textLink} inline-block text-sm`}>Open the classroom</Link>
    </div>
  );
}

function ExamCard({ exam, courseId }: { exam: ExamRow; courseId: string }) {
  const [open, setOpen] = useState(false);
  const state = examState(exam);
  const best = bestScore(exam);
  const kind = exam.exam_type === 'final' ? 'Final exam' : exam.lesson_reference || 'Quiz';
  const canSit = !exam.passed && !flag(exam.isLocked) && exam.availability !== 'not_open' && exam.availability !== 'closed' && exam.attemptsLeft !== 0;

  return (
    <li className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="font-bold text-slate-900">{exam.title}</h4>
          <p className="text-sm text-slate-700">{kind} · pass mark {exam.passing_score_percentage}%</p>
        </div>
        <Chip tone={state.tone} icon={flag(exam.isLocked) ? Lock : undefined}>{state.text}</Chip>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
        <div><dt className="text-slate-600">Best on-time score</dt><dd className="font-bold">{best !== null ? `${best}%` : '—'}</dd></div>
        <div><dt className="text-slate-600">Attempts</dt><dd className="font-bold">{exam.attempts.filter((a) => a.completed_at).length}{exam.max_attempts ? ` of ${exam.max_attempts}` : ''}</dd></div>
        {exam.attemptsLeft !== null && exam.attemptsLeft !== undefined && (
          <div><dt className="text-slate-600">Left</dt><dd className="font-bold">{exam.attemptsLeft}</dd></div>
        )}
      </dl>

      <div className="flex flex-wrap items-center gap-3">
        {canSit && (
          <Link href={`/courses/${courseId}`} className={button.primary}>{best !== null ? 'Try again on the course page' : 'Take it on the course page'}</Link>
        )}
        {exam.attempts.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            {open ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
            Attempts ({exam.attempts.length})
          </button>
        )}
      </div>

      {open && (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Attempts at {exam.title}</caption>
            <thead className="bg-slate-50 text-slate-700">
              <tr><th scope="col" className="px-3 py-2">Started</th><th scope="col" className="px-3 py-2">Score</th><th scope="col" className="px-3 py-2">Result</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {exam.attempts.map((a) => (
                <tr key={a.id}>
                  <td className="px-3 py-2">{whenZone(asUtc(a.started_at))}</td>
                  <td className="px-3 py-2 font-semibold">{a.completed_at ? `${a.score}%` : '—'}</td>
                  <td className="px-3 py-2">{attemptResult(a)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </li>
  );
}

interface Props {
  enrolledCourseIds: string[];
  user: User;
  coursesList: Course[];
  onSelectCourse: (course: Course) => void;
}

export const StudentGradingDashboard: React.FC<Props> = ({ enrolledCourseIds, coursesList }) => {
  const [rows, setRows] = useState<CourseRow[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const courses = enrolledCourseIds.map((id) => coursesList.find((c) => c.id === id)).filter((c): c is Course => !!c);
    // One failing course must not hide the others
    Promise.all(courses.map(async (course): Promise<CourseRow> => {
      const [exams, classroom] = await Promise.all([
        fetchStudentExams(course.id).then((r) => (r.success ? ((r.exams || []) as unknown as ExamRow[]) : null)).catch(() => null),
        getClassroom(course.id).catch(() => null),
      ]);
      return { course, exams, classroom };
    })).then((r) => { if (!cancelled) setRows(r); });
    return () => { cancelled = true; };
  }, [enrolledCourseIds, coursesList]);

  const all = rows?.flatMap((r) => r.exams || []) ?? [];
  const best = all.map(bestScore).filter((n): n is number => n !== null);
  const average = best.length ? Math.round(best.reduce((a, b) => a + b, 0) / best.length) : null;
  const certificates = rows?.filter((r) => r.classroom?.certificate && !r.classroom.certificate.withdrawn).length ?? 0;

  return (
    <div className="space-y-8" id="student-grading-portal">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-slate-900">
          <GraduationCap className="h-6 w-6 text-[#163d63]" aria-hidden="true" /> My grades and certificates
        </h1>
        <p className="mt-1 text-sm text-slate-700">Your exam scores and attempts for each course, and your certificates once you have earned them.</p>
      </div>

      {!rows ? (
        <p role="status" className="text-sm text-slate-700">Loading your grades…</p>
      ) : rows.length === 0 ? (
        <Empty icon={BookOpen}>You are not enrolled in a course yet. <Link href="/courses" className={textLink}>Browse the courses</Link>.</Empty>
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Summary">
            <li><Stat icon={BookOpen} value={rows.length} label={rows.length === 1 ? 'course' : 'courses'} /></li>
            <li><Stat icon={Award} value={`${all.filter((e) => e.passed).length} of ${all.length}`} label="exams passed" tone={all.some((e) => e.passed) ? 'ok' : 'plain'} /></li>
            <li><Stat icon={TrendingUp} value={average === null ? '—' : `${average}%`} label="average of your best scores" /></li>
            <li><Stat icon={GraduationCap} value={certificates} label={certificates === 1 ? 'certificate earned' : 'certificates earned'} tone={certificates ? 'ok' : 'plain'} /></li>
          </ul>

          <div className="space-y-8" id="dashboard-course-list">
            {rows.map((row) => (
              <section key={row.course.id} className="space-y-4" aria-labelledby={`grades-${row.course.id}`} id={`course-progress-card-${row.course.id}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id={`grades-${row.course.id}`} className="text-lg font-bold text-slate-900">{row.course.title}</h2>
                  <div className="flex flex-wrap gap-4 text-sm">
                    <Link href={`/courses/${row.course.id}`} className={textLink}>Course page</Link>
                    <Link href={`/courses/${row.course.id}/learn`} className={textLink}>Classroom</Link>
                  </div>
                </div>

                <div className={`rounded-xl border p-5 ${row.classroom?.certificate && !row.classroom.certificate.withdrawn ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}>
                  <h3 className="mb-2 font-bold text-slate-900">
                    {row.classroom?.certificate && !row.classroom.certificate.withdrawn ? 'Your certificate is ready' : 'Certificate'}
                  </h3>
                  <Certificate row={row} />
                </div>

                <h3 className="font-bold text-slate-900">Exams</h3>
                {row.exams === null ? (
                  <p className="text-sm text-slate-700">The exams could not be loaded. Reload the page to try again.</p>
                ) : row.exams.length === 0 ? (
                  <p className="text-sm text-slate-700">This course has no published exams yet.</p>
                ) : (
                  <ul className="space-y-3">
                    {row.exams.map((e) => <ExamCard key={e.id} exam={e} courseId={row.course.id} />)}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
