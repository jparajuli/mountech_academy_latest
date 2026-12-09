import React from 'react';
import { CalendarClock, EyeOff, Users } from 'lucide-react';
import { TeachingCourse } from '../../types';
import { Link } from '../../utils/router';
import Announcements from './Announcements';
import { button } from '../../components/public/PublicLayout';
import { Chip, Stat, card, textLink, when } from './ui';

function CourseCard({ course }: { course: TeachingCourse }) {
  const manage = (tab: string) => `/instructor/courses/${course.id}?tab=${tab}`;
  const { draft, students } = course;
  return (
    <li className={`${card} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900">{course.title}</h2>
        <Chip tone={course.published ? 'ok' : 'plain'}>{course.published ? 'Published' : 'Not published'}</Chip>
      </div>

      <ul className="flex flex-wrap gap-2 text-sm">
        <li><Chip icon={Users}>{students.length} {students.length === 1 ? 'student' : 'students'}</Chip></li>
        <li><Chip icon={CalendarClock} tone={course.nextSession ? 'info' : 'plain'}>{course.nextSession ? `Next class: ${when(course.nextSession.start)}` : 'No class scheduled'}</Chip></li>
        {course.hiddenMaterials > 0 && <li><Chip icon={EyeOff} tone="warn">{course.hiddenMaterials} {course.hiddenMaterials === 1 ? 'item' : 'items'} hidden from learners</Chip></li>}
      </ul>

      {draft && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          {draft.outdated
            ? 'The live syllabus changed after your draft. Open the syllabus and save your changes again.'
            : `Syllabus draft saved ${when(draft.updatedAt)} by ${draft.updatedByName}. Waiting for an admin to publish it.`}
        </p>
      )}

      <nav aria-label={`Manage ${course.title}`} className="flex flex-wrap items-center gap-3">
        <Link href={`/courses/${course.id}/manage?tab=classes`} className={button.primary}>Attendance</Link>
        <Link href={`/courses/${course.id}/manage?tab=grades`} className={button.secondary}>Grading</Link>
        <Link href={manage('materials')} className={button.secondary}>Materials</Link>
      </nav>
      <p className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <Link href={`/courses/${course.id}/manage?tab=modules`} className={textLink}>Lesson links</Link>
        <Link href={manage('syllabus')} className={textLink}>Syllabus</Link>
        <Link href={manage('exams')} className={textLink}>Exams</Link>
        <Link href={`/courses/${course.id}`} className={textLink}>View as course page</Link>
      </p>

      <details>
        <summary className="cursor-pointer text-sm font-semibold text-slate-800">Students and results ({students.length})</summary>
        {students.length ? (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2 pr-4 font-semibold">Student</th>
                  <th className="py-2 pr-4 font-semibold">Lessons</th>
                  <th className="py-2 pr-4 font-semibold">Best exam score</th>
                  <th className="py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.email} className="border-b border-slate-100 align-top">
                    <td className="py-2 pr-4"><span className="font-semibold">{s.name}</span><br /><span className="break-all text-xs text-slate-600">{s.email}</span></td>
                    <td className="py-2 pr-4">{s.lessonsDone}{course.lessonCount && ` / ${course.lessonCount}`}</td>
                    <td className="py-2 pr-4">{s.bestScore === null ? 'No attempt' : `${Math.round(s.bestScore)}%${s.passed ? ' (passed)' : ''}`}</td>
                    <td className="py-2">{s.completed ? 'Completed' : 'In progress'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-600">No students are enrolled yet.</p>
        )}
      </details>

      <details>
        <summary className="cursor-pointer text-sm font-semibold text-slate-800">Announcements</summary>
        <div className="mt-2"><Announcements courseId={course.id} canPost /></div>
      </details>
    </li>
  );
}

export default function Teaching({ courses }: { courses: TeachingCourse[] }) {
  if (!courses.length) {
    return <p className={`${card} text-sm text-slate-700`}>No course is assigned to you yet. An administrator can assign one.</p>;
  }
  return <ul className="space-y-4">{courses.map((c) => <CourseCard key={c.id} course={c} />)}</ul>;
}
