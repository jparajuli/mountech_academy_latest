import React, { useEffect, useState } from 'react';
import { Award, BookOpen, GraduationCap, TrendingUp } from 'lucide-react';
import { Course, User } from '../types';
import { fetchStudentExams } from '../api';
import { Link } from '../utils/router';
import { card, Chip, Empty, Stat, textLink, Bar } from '../pages/dashboard/ui';
import { ClassroomData, getClassroom } from '../pages/learning/api';
import { bestScore, ExamRow } from '../pages/learning/ExamList';

interface CourseRow {
  course: Course;
  exams: ExamRow[] | null;         // null: could not be loaded
  classroom: ClassroomData | null; // null: could not be loaded
}

interface Props {
  enrolledCourseIds: string[];
  user: User;
  coursesList: Course[];
  onSelectCourse: (course: Course) => void;
}

/** Across all courses: where the learner stands. The details live in each classroom. */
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
  const scores = all.map(bestScore).filter((n): n is number => n !== null);
  const average = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const earned = (r: CourseRow) => !!r.classroom?.certificate && !r.classroom.certificate.withdrawn;
  const certificates = rows?.filter(earned).length ?? 0;

  return (
    <div className="space-y-8" id="student-grading-portal">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-slate-900">
          <GraduationCap className="h-6 w-6 text-[#163d63]" aria-hidden="true" /> My grades and certificates
        </h1>
        <p className="mt-1 text-sm text-slate-700">Where you stand in each course. Open a classroom for your attempts, feedback and certificate.</p>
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
            <li><Stat icon={TrendingUp} value={average === null ? '—' : `${average}%`} label="average of your best on-time scores" /></li>
            <li><Stat icon={GraduationCap} value={certificates} label={certificates === 1 ? 'certificate earned' : 'certificates earned'} tone={certificates ? 'ok' : 'plain'} /></li>
          </ul>

          <ul className="space-y-4" id="dashboard-course-list">
            {rows.map((row) => {
              const id = row.course.id;
              const modules = row.classroom?.modules ?? [];
              const done = modules.filter((m) => m.done).length;
              const exams = row.exams ?? [];
              const unmet = row.classroom?.checks.find((c) => !c.met);
              return (
                <li key={id} className={`${card} space-y-3`} id={`course-progress-card-${id}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2 className="text-lg font-bold text-slate-900">{row.course.title}</h2>
                    {!row.classroom ? <Chip>Details not loaded</Chip>
                      : row.classroom.certificate?.withdrawn ? <Chip tone="warn">Certificate withdrawn</Chip>
                      : earned(row) ? <Chip tone="ok" icon={Award}>Certificate ready</Chip>
                      : <Chip>No certificate yet</Chip>}
                  </div>
                  {modules.length > 0 && (
                    <div className="space-y-1">
                      <Bar value={done} max={modules.length} label={`Modules done in ${row.course.title}`} />
                      <p className="text-sm text-slate-700">{done} of {modules.length} modules done</p>
                    </div>
                  )}
                  <p className="text-sm text-slate-700">
                    {row.exams === null ? 'The exams could not be loaded.' : exams.length ? `${exams.filter((e) => e.passed).length} of ${exams.length} exams passed.` : 'No published exams yet.'}
                    {!earned(row) && unmet && <> Still needed for the certificate: {unmet.label.toLowerCase()}.</>}
                  </p>
                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                    <Link href={`/courses/${id}/learn`} className={textLink}>Open classroom</Link>
                    <Link href={`/courses/${id}/learn?section=assessments`} className={textLink}>Exams and attempts</Link>
                    <Link href={`/courses/${id}/learn?section=certificate`} className={textLink}>Certificate</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
};
