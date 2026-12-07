import React, { useState } from 'react';
import { DashboardData } from '../../types';
import { discardDraft, publishDraft } from '../../api';
import { Link, navigate } from '../../utils/router';
import { button } from '../../components/public/PublicLayout';
import { card, Section, textLink, when } from './ui';

const admin = (section: string) => `/workspace?tab=admin&section=${section}`;

const TOOLS = [
  { href: admin('access'), title: 'Users & Access', text: 'Add people, set roles, give or remove course access.' },
  { href: admin('users'), title: 'Courses', text: 'Create, edit and lock courses.' },
  { href: admin('payments'), title: 'Payment approvals', text: 'Confirm paid registrations.' },
  { href: admin('home'), title: 'Banner and featured courses', text: 'Choose what the home page shows.' },
  { href: admin('instructors'), title: 'Instructors', text: 'Instructor profiles.' },
  { href: admin('matrix'), title: 'Student progress', text: 'Enrolments by student and course.' },
];

export default function Overview({ data, onChanged }: { data: NonNullable<DashboardData['overview']>; onChanged: () => Promise<void> }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err: any) {
      setError(err.message);
    }
    await onChanged();
    setBusy(false);
  };

  const counts = [
    { label: 'Users', value: data.users, href: admin('access') },
    { label: 'Enrolments', value: data.enrolments, href: admin('matrix') },
    { label: 'Pending payments', value: data.pendingPayments, href: admin('payments') },
    { label: 'Courses', value: data.courses, href: admin('users') },
  ];

  return (
    <div className="space-y-8">
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {counts.map((c) => (
          <li key={c.label}>
            <Link href={c.href} className={`${card} block hover:border-[#163d63]`}>
              <span className="block text-3xl font-extrabold text-[#163d63]">{c.value}</span>
              <span className="text-sm text-slate-700">{c.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      <Section title="Drafts waiting to be published">
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {data.drafts.length ? (
          <ul className="space-y-3">
            {data.drafts.map((d) => (
              <li key={d.courseId} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
                <div>
                  <p className="font-semibold">{d.title}</p>
                  <p className="text-sm text-slate-600">Syllabus saved {when(d.updatedAt)} by {d.updatedByName}</p>
                  {d.outdated && <p className="text-sm text-amber-800">The live syllabus changed after this draft, so it cannot be published.</p>}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {!d.outdated && <Link href={`/instructor/courses/${d.courseId}?tab=syllabus`} className={`${textLink} text-sm`}>Review</Link>}
                  <button type="button" disabled={busy || d.outdated} onClick={() => run(() => publishDraft(d.courseId))} className={`${button.primary} disabled:opacity-50`}>Publish</button>
                  <button type="button" disabled={busy} onClick={() => window.confirm(`Discard the draft for "${d.title}"?`) && run(() => discardDraft(d.courseId))} className={button.secondary}>Discard</button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-600">No drafts are waiting.</p>
        )}
      </Section>

      <Section title="Cohorts, attendance and grading">
        <label className="block max-w-xl space-y-1 text-sm font-semibold text-slate-700">
          Open a course
          <select
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            value=""
            onChange={(e) => e.target.value && navigate(`/courses/${e.target.value}/manage`)}
          >
            <option value="">Choose a course…</option>
            {data.courseList.map((c) => (
              <option key={c.id} value={c.id}>{c.title} ({c.learners} learners, {c.cohorts} cohorts)</option>
            ))}
          </select>
        </label>
      </Section>

      <Section title="Manage">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map((t) => (
            <li key={t.title}>
              <Link href={t.href} className={`${card} block h-full hover:border-[#163d63]`}>
                <span className="block font-bold text-[#163d63]">{t.title}</span>
                <span className="text-sm text-slate-600">{t.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Recent changes">
        {data.changes.length ? (
          <ul className={`${card} divide-y divide-slate-100 !py-1`}>
            {data.changes.map((c, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-x-4 py-2 text-sm">
                <span><span className="font-semibold">{c.action}</span>{c.subject && <> · <span className="break-words">{c.subject}</span></>}</span>
                <span className="break-all text-slate-600">{c.actor} · {when(c.at)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-600">No changes recorded yet.</p>
        )}
      </Section>
    </div>
  );
}
