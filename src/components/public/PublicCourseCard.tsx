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
      {course.isSample && <span className="rounded-full border border-amber-400 bg-amber-50 px-2.5 py-1 text-amber-900">Sample</span>}
    </div>
  );
}

export default function PublicCourseCard({ course }: { course: Course }) {
  return (
    <article className="flex flex-col rounded-xl border border-slate-200 bg-white p-5">
      <Badges course={course} />
      <h3 className="mt-3 text-lg font-bold leading-snug">{course.title}</h3>
      <p className="mt-2 text-sm text-slate-600 line-clamp-3">{course.description}</p>
      <p className="mt-3 text-xs text-slate-600">{course.type} · {course.duration}</p>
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
