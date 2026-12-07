import React from 'react';
import { DashboardData, LearningCourse } from '../../types';
import { Link } from '../../utils/router';
import { button, CONTACT_EMAIL } from '../../components/public/PublicLayout';
import LinkedInShare from '../learning/LinkedInShare';
import { card, Section, textLink, when } from './ui';

const done = (c: LearningCourse) => c.lessons.filter((l) => l.done).length;

function CourseProgress({ course }: { course: LearningCourse }) {
  return (
    <li className={card}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="font-bold text-slate-900">{course.title}</h3>
        <span className="flex gap-4">
          <Link href={`/courses/${course.id}/learn`} className={textLink}>My progress</Link>
          <Link href={`/courses/${course.id}`} className={textLink}>Open course</Link>
        </span>
      </div>
      {course.lessons.length > 0 && (
        <>
          <div className="mt-3 flex items-center gap-3">
            <progress className="h-2 w-full accent-emerald-600" value={done(course)} max={course.lessons.length} aria-label={`Progress in ${course.title}`} />
            <span className="shrink-0 text-sm text-slate-600">{done(course)} of {course.lessons.length}</span>
          </div>
          <details className="mt-2">
            <summary className="cursor-pointer text-sm font-semibold text-slate-700">Lessons</summary>
            <ol className="mt-2 space-y-1 text-sm">
              {course.lessons.map((l, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="text-slate-800">{i + 1}. {l.title}</span>
                  <span className={l.done ? 'shrink-0 font-semibold text-emerald-700' : 'shrink-0 text-slate-500'}>{l.done ? 'Done' : 'Not yet'}</span>
                </li>
              ))}
            </ol>
          </details>
        </>
      )}
    </li>
  );
}

export default function Learning({ data }: { data: DashboardData['learning'] }) {
  const { courses, pendingPayments, continueCourseId, nextSession } = data;
  const current = courses.find((c) => c.id === continueCourseId);
  const next = current?.lessons.find((l) => !l.done);
  const certificates = courses.filter((c) => c.completed);

  if (!courses.length && !pendingPayments.length) {
    return (
      <div className={`${card} text-center`}>
        <p className="text-slate-700">You are not enrolled in a course yet.</p>
        <Link href="/courses" className={`${button.primary} mt-4`}>Browse courses</Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-2">
        {current && (
          <div className="rounded-xl bg-[#163d63] p-5 text-white">
            <h2 className="text-sm font-semibold text-sky-100">Continue where you left off</h2>
            <p className="mt-1 text-xl font-bold">{current.title}</p>
            {next && <p className="mt-1 text-sm text-sky-100">Next lesson: {next.title}</p>}
            <Link href={`/courses/${current.id}`} className="mt-4 inline-block rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#163d63] hover:bg-sky-50">Continue</Link>
          </div>
        )}
        <div className={card}>
          <h2 className="text-sm font-semibold text-slate-600">Next live class</h2>
          {nextSession ? (
            <>
              <p className="mt-1 text-lg font-bold text-slate-900">{nextSession.title}</p>
              <p className="text-sm text-slate-700">{nextSession.courseTitle} · {when(nextSession.start)}</p>
              <Link href={`/courses/${nextSession.courseId}`} className={`${textLink} mt-3 inline-block text-sm`}>Go to the course</Link>
            </>
          ) : (
            <p className="mt-1 text-sm text-slate-600">No live class is scheduled for your courses.</p>
          )}
        </div>
      </div>

      {pendingPayments.length > 0 && (
        <Section title="Pending payments">
          <ul className="space-y-3">
            {pendingPayments.map((p) => (
              <li key={p.courseId} className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
                <p className="font-bold">{p.title}</p>
                <p className="mt-1">
                  Waiting for an administrator to confirm. {p.reference && <>Reference: <span className="font-mono">{p.reference}</span>. </>}
                  Questions: <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                </p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {courses.length > 0 && (
        <Section title="My courses">
          <ul className="grid gap-4 md:grid-cols-2">
            {courses.map((c) => <CourseProgress key={c.id} course={c} />)}
          </ul>
        </Section>
      )}

      <Section title="Certificates">
        {certificates.length ? (
          <ul className="space-y-2">
            {certificates.map((c) => (
              <li key={c.id} className={`${card} space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-semibold">{c.title}</span>
                  <span className="flex flex-wrap gap-4 text-sm">
                    <Link href={`/courses/${c.id}/learn`} className={textLink}>Download</Link>
                    {c.certificate && <Link href={`/certificates/${c.certificate.code}`} className={textLink}>Check page ({c.certificate.code})</Link>}
                  </span>
                </div>
                {c.certificate && <LinkedInShare courseTitle={c.title} certificate={c.certificate} />}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-600">Certificates appear here when you complete a course.</p>
        )}
      </Section>
    </div>
  );
}
