import React, { useState } from 'react';
import { BookOpen, History, CreditCard, FileClock, GraduationCap, LayoutTemplate, Library, Table2, UserCog, Users } from 'lucide-react';
import { DashboardData } from '../../types';
import { discardDraft, publishDraft } from '../../api';
import { Link, navigate } from '../../utils/router';
import { button } from '../../components/public/PublicLayout';
import { Chip, Empty, Stat, card, Section, textLink, when } from './ui';

const admin = (section: string) => `/workspace?tab=admin&section=${section}`;

const TOOLS = [
  { href: admin('access'), title: 'Users & Access', icon: UserCog, text: 'Add people, set roles, give or remove course access.' },
  { href: admin('users'), title: 'Courses', icon: BookOpen, text: 'Create, edit and lock courses.' },
  { href: admin('payments'), title: 'Payment approvals', icon: CreditCard, text: 'Confirm paid registrations.' },
  { href: admin('home'), title: 'Banner and featured courses', icon: LayoutTemplate, text: 'Choose what the home page shows.' },
  { href: admin('instructors'), title: 'Instructors', icon: GraduationCap, text: 'Add instructors and edit their profiles.' },
  { href: admin('activity'), title: 'Activity', icon: History, text: 'Every change and sign-in, with search and CSV.' },
  { href: admin('matrix'), title: 'Student progress', icon: Table2, text: 'Enrolments by student and course.' },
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

  const pending = data.pendingPayments;
  const needs = pending + data.drafts.length;

  return (
    <div className="space-y-8">
      <Section title="Needs your attention">
        <ul className="grid gap-4 sm:grid-cols-2">
          <li><Stat icon={CreditCard} value={pending} label={pending === 1 ? 'payment waiting for approval' : 'payments waiting for approval'} href={admin('payments')} tone={pending ? 'warn' : 'ok'} /></li>
          <li><Stat icon={FileClock} value={data.drafts.length} label={data.drafts.length === 1 ? 'syllabus draft to publish' : 'syllabus drafts to publish'} tone={data.drafts.length ? 'warn' : 'ok'} /></li>
        </ul>
        {needs === 0 && <p className="text-sm text-slate-700">Nothing is waiting for you.</p>}
      </Section>

      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <li><Stat icon={Users} value={data.users} label="Users" href={admin('access')} /></li>
        <li><Stat icon={GraduationCap} value={data.enrolments} label="Enrolments" href={admin('matrix')} /></li>
        <li><Stat icon={Library} value={data.courses} label="Courses" href={admin('users')} /></li>
      </ul>

      {data.drafts.length > 0 && <Section title="Drafts waiting to be published">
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
        ) : null}
      </Section>}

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
                <t.icon className="mb-2 h-5 w-5 text-[#163d63]" aria-hidden="true" />
                <span className="block font-bold text-[#163d63]">{t.title}</span>
                <span className="text-sm text-slate-700">{t.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Recent changes">
        <Link href={admin('activity')} className={`${textLink} text-sm`}>See all activity</Link>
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
          <Empty icon={FileClock}>No changes recorded yet. Every change an administrator makes will be listed here.</Empty>
        )}
      </Section>
    </div>
  );
}
