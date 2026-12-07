import React from 'react';
import { Link, rememberReturnTo } from '../../utils/router';
import PublicLayout, { button } from '../../components/public/PublicLayout';
import { Badges } from '../../components/public/PublicCourseCard';
import { useCatalog } from './useCatalog';
import { feeLabel } from '../../utils/fee';
import { cohortLine } from '../../utils/cohort';

export default function CoursePage({ courseId }: { courseId: string }) {
  const { courses, loading, error } = useCatalog();
  const course = courses.find((c) => c.id === courseId);

  if (!course) {
    return (
      <PublicLayout user={null} title="Course | Mountech Academy">
        <div className="mx-auto max-w-3xl px-4 py-20 text-center">
          <p role="status" className="text-slate-700">{loading ? 'Loading course…' : error || 'This course is not available.'}</p>
          {!loading && <Link href="/courses" className={`${button.primary} mt-6`}>Browse courses</Link>}
        </div>
      </PublicLayout>
    );
  }

  // Profiles first; otherwise the name stated for the course (never for samples)
  const instructors = course.instructors?.length
    ? course.instructors
    : course.instructorName && !course.isSample
      ? [{ id: undefined, name: course.instructorName, title: course.instructorTitle, avatar: '' }]
      : [];
  const here = `/courses/${course.id}`;

  const action = (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-2xl font-bold">{feeLabel(course)}</p>
      <p className="mt-1 text-sm text-slate-600">{course.type} · {course.duration} · {course.lessonCount}</p>
      {cohortLine(course) && <p className="mt-3 text-sm font-semibold text-slate-800">{cohortLine(course)}</p>}
      <Link href={`/signin?mode=signup&next=${encodeURIComponent(here)}`} onClick={() => rememberReturnTo(here)} className={`${button.primary} mt-4 w-full`}>
        {course.isPaid ? 'Sign in to register' : 'Sign in to enroll'}
      </Link>
      {course.isPaid && <p className="mt-3 text-xs text-slate-600">Registration stays pending until staff approve it. Do not send money until we contact you.</p>}
    </div>
  );

  return (
    <PublicLayout user={null} title={`${course.title} | Mountech Academy`}>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Link href="/courses" className="text-sm font-semibold text-[#163d63] hover:underline">← All courses</Link>
        <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_20rem]">
          <div className="min-w-0">
            <Badges course={course} />
            <h1 className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight">{course.title}</h1>
            <p className="mt-4 text-lg text-slate-800">{course.description}</p>
            {course.fullDescription && course.fullDescription !== course.description && (
              <p className="mt-3 text-slate-700 leading-relaxed">{course.fullDescription}</p>
            )}
            <div className="mt-6 lg:hidden">{action}</div>

            {course.skillsAcquired?.length > 0 && (
              <section className="mt-10">
                <h2 className="text-xl font-bold">What you will achieve</h2>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-slate-700">
                  {course.skillsAcquired.map((s) => <li key={s}>{s}</li>)}
                </ul>
              </section>
            )}

            {course.syllabus?.length > 0 && (
              <section className="mt-10">
                <h2 className="text-xl font-bold">Syllabus</h2>
                <ol className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200">
                  {course.syllabus.map((s, i) => (
                    <li key={i} className="p-4">
                      <p className="text-xs font-semibold text-slate-600">{s.chapter}</p>
                      <p className="font-semibold">{s.title}</p>
                      <p className="mt-1 text-sm text-slate-600">{s.description}</p>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {instructors.length > 0 && (
              <section className="mt-10">
                <h2 className="text-xl font-bold">{instructors.length === 1 ? 'Instructor' : 'Instructors'}</h2>
                <ul className="mt-4 flex flex-wrap gap-6">
                  {instructors.map((p) => (
                    <li key={p.id ?? p.name} className="flex items-center gap-3">
                      {p.avatar
                        ? <img src={p.avatar} alt="" className="h-12 w-12 rounded-full object-cover" />
                        : <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 font-bold">{p.name.charAt(0)}</span>}
                      <span>
                        <span className="block font-semibold">{p.name}</span>
                        <span className="block text-sm text-slate-600">{p.title}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {course.requirements?.length > 0 && (
              <section className="mt-10">
                <h2 className="text-xl font-bold">Requirements</h2>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-slate-700">
                  {course.requirements.map((r) => <li key={r}>{r}</li>)}
                </ul>
              </section>
            )}
          </div>
          <aside className="hidden lg:block"><div className="sticky top-24">{action}</div></aside>
        </div>
      </div>
    </PublicLayout>
  );
}
