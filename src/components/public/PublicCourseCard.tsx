import React from 'react';
import { Course } from '../../types';
import { Link } from '../../utils/router';
import { feeLabel } from '../../utils/fee';
import { cohortLine } from '../../utils/cohort';

export function Badges({ course }: { course: Course }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
      <span className={`rounded-full px-2.5 py-1 ${course.isPaid ? 'bg-sky-100 text-sky-900' : 'bg-emerald-100 text-emerald-900'}`}>
        {feeLabel(course)}
      </span>
      {course.difficulty && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">{course.difficulty}</span>}
    </div>
  );
}

export default function PublicCourseCard({ course, enrolled = false, level = 3 }: { course: Course; enrolled?: boolean; level?: 2 | 3 }) {
  return (
    <article className="flex flex-col rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badges course={course} />
        {enrolled && <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900">You are enrolled</span>}
      </div>
      {React.createElement(`h${level}`, { className: 'mt-3 text-lg font-bold leading-snug' }, course.title)}
      <p className="mt-2 text-sm text-slate-600 line-clamp-3">{course.description}</p>
      <p className="mt-3 text-xs text-slate-600">{[course.type, course.duration].filter(Boolean).join(' · ')}</p>
      {cohortLine(course) && <p className="mt-2 text-xs font-semibold text-slate-700">{cohortLine(course)}</p>}
      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Tags">
        {[course.topic, ...(course.skillsAcquired || []).filter((s) => s.length <= 40).slice(0, 2)].map((tag) => (
          <li key={tag} className="rounded border border-slate-200 px-2 py-0.5 text-xs text-slate-600">{tag}</li>
        ))}
      </ul>
      <Link href={`/courses/${course.id}`} className="mt-auto pt-4 text-sm font-semibold text-[#163d63] hover:underline" aria-label={`View course: ${course.title}`}>
        View course →
      </Link>
    </article>
  );
}
