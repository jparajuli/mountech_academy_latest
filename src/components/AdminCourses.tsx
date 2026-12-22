import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Download, FileClock, Lock, Search, Users, Wallet } from 'lucide-react';
import { apiFetch } from '../api';
import { download } from '../pages/learning/api';
import { Link } from '../utils/router';
import { button } from './public/PublicLayout';
import { Chip, Empty, card, textLink, when } from '../pages/dashboard/ui';

interface Row {
  id: string; title: string; type: string; difficulty: string; topic: string; locked: boolean; isPaid: boolean; price: number | null; priceLabel: string;
  lessons: number; learners: number; pending: number; cohorts: number; exams: number; hasDraft: boolean; instructors: string[]; nextClass: string | null;
}

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#163d63]';
const fee = (c: Row) => (!c.isPaid ? 'Free' : c.priceLabel || (c.price ? `$${c.price}` : 'Fee on request'));

/** All courses at a glance, for administrators: what is visible, who is in each, what needs attention. */
export default function AdminCourses({ reloadKey, onEdit, onToggleLock, onDelete }: {
  reloadKey: unknown; onEdit: (id: string) => void; onToggleLock: (id: string, locked: boolean) => void; onDelete: (id: string) => void;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [show, setShow] = useState<'all' | 'live' | 'locked' | 'attention'>('all');
  const [sort, setSort] = useState<'title' | 'learners' | 'next'>('title');

  useEffect(() => {
    apiFetch('/api/admin/course-overview').then((d) => { setRows(d.courses); setError(''); }).catch((e) => setError(e.message));
  }, [reloadKey]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = (rows || []).filter((c) =>
      (!term || [c.title, c.topic, c.type, ...c.instructors].some((t) => t.toLowerCase().includes(term))) &&
      (show === 'all' || (show === 'live' && !c.locked) || (show === 'locked' && c.locked) || (show === 'attention' && (c.pending > 0 || c.hasDraft))));
    return [...list].sort((a, b) =>
      sort === 'learners' ? b.learners - a.learners || a.title.localeCompare(b.title)
      : sort === 'next' ? (a.nextClass || '9').localeCompare(b.nextClass || '9') || a.title.localeCompare(b.title)
      : a.title.localeCompare(b.title));
  }, [rows, q, show, sort]);

  const save = (path: string, name: string) => download(path, name).catch((e) => setError(e.message));

  return (
    <section className="space-y-4" aria-labelledby="courses-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="courses-title" className="text-xl font-bold text-slate-900">Courses</h2>
          <p className="text-sm text-slate-700">Edit a course, show or hide it for learners, and open its classes, grading and exams.</p>
        </div>
        <details className="relative">
          <summary className={`${button.secondary} cursor-pointer list-none`}><Download className="h-4 w-4" aria-hidden="true" /> Download CSV</summary>
          <div className="absolute right-0 z-10 mt-2 flex w-56 flex-col rounded-lg border border-slate-200 bg-white p-1 text-sm shadow-lg">
            <button type="button" className="rounded px-3 py-2 text-left hover:bg-slate-50" onClick={() => save('/api/admin/courses.csv', 'courses.csv')}>Courses</button>
            <button type="button" className="rounded px-3 py-2 text-left hover:bg-slate-50" onClick={() => save('/api/admin/users.csv', 'users.csv')}>People and their roles</button>
            <button type="button" className="rounded px-3 py-2 text-left hover:bg-slate-50" onClick={() => save('/api/admin/enrolments.csv', 'enrolments.csv')}>Enrolments</button>
          </div>
        </details>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="relative block text-sm font-semibold text-slate-700 sm:col-span-1">
          Search
          <Search className="pointer-events-none absolute left-3 top-[2.1rem] h-4 w-4 text-slate-500" aria-hidden="true" />
          <input type="search" className={`${field} mt-1 pl-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, topic or instructor" />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Show
          <select className={`${field} mt-1`} value={show} onChange={(e) => setShow(e.target.value as typeof show)}>
            <option value="all">All courses</option>
            <option value="live">Visible to learners</option>
            <option value="locked">Hidden (locked)</option>
            <option value="attention">Needs attention</option>
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Sort by
          <select className={`${field} mt-1`} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="title">Title</option>
            <option value="learners">Most learners</option>
            <option value="next">Next class</option>
          </select>
        </label>
      </div>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!rows && !error && <p role="status" className="text-sm text-slate-700">Loading…</p>}
      {rows && <p role="status" className="text-sm text-slate-700">{shown.length} of {rows.length} courses</p>}

      {rows && (shown.length ? (
        <ul className="space-y-3">
          {shown.map((c) => (
            <li key={c.id} className={`${card} space-y-3`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900">{c.title}</h3>
                  <p className="text-sm text-slate-700">{[c.type, c.difficulty, fee(c)].filter(Boolean).join(' · ')}</p>
                </div>
                {c.locked
                  ? <Chip tone="warn" icon={Lock}>Hidden from learners</Chip>
                  : <Chip tone="ok">Visible to learners</Chip>}
              </div>
              <ul className="flex flex-wrap gap-2">
                <li><Chip icon={Users}>{c.learners} {c.learners === 1 ? 'learner' : 'learners'}</Chip></li>
                {c.pending > 0 && <li><Chip tone="warn" icon={Wallet}>{c.pending} payment{c.pending === 1 ? '' : 's'} waiting</Chip></li>}
                {c.hasDraft && <li><Chip tone="warn" icon={FileClock}>Syllabus draft to publish</Chip></li>}
                <li><Chip icon={Calendar} tone={c.nextClass ? 'info' : 'plain'}>{c.nextClass ? `Next class ${when(c.nextClass)}` : 'No class scheduled'}</Chip></li>
                <li><Chip>{c.lessons} lessons · {c.exams} {c.exams === 1 ? 'exam' : 'exams'}</Chip></li>
              </ul>
              <p className="text-sm text-slate-700">{c.instructors.length ? `Instructor: ${c.instructors.join(', ')}` : 'No instructor assigned yet'}</p>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className={`${button.primary} cursor-pointer`} onClick={() => onEdit(c.id)}>Edit course</button>
                <button type="button" className={`${button.secondary} cursor-pointer`} onClick={() => onToggleLock(c.id, c.locked)}>{c.locked ? 'Show to learners' : 'Hide from learners'}</button>
                <Link href={`/courses/${c.id}/manage`} className={`${textLink} text-sm`}>Classes and grading</Link>
                <Link href={`/instructor/courses/${c.id}?tab=syllabus`} className={`${textLink} text-sm`}>Syllabus</Link>
                <Link href={`/instructor/courses/${c.id}?tab=exams`} className={`${textLink} text-sm`}>Exams</Link>
              </div>
              {c.learners === 0 && c.pending === 0 && (confirming === c.id ? (
                <div role="alertdialog" aria-label={`Delete ${c.title}`} className="flex flex-wrap items-center gap-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
                  <p className="flex-1 basis-64">Delete “{c.title}” for good? Its lessons, notes, exams and classes go with it. This cannot be undone. The deletion is recorded in the change log.</p>
                  <button type="button" className="cursor-pointer rounded-lg bg-red-700 px-3 py-2 font-semibold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700" onClick={() => { setConfirming(null); onDelete(c.id); }}>Yes, delete it</button>
                  <button type="button" className={`${button.secondary} cursor-pointer`} autoFocus onClick={() => setConfirming(null)}>Keep it</button>
                </div>
              ) : (
                <div><button type="button" className="cursor-pointer text-sm font-semibold text-red-800 underline underline-offset-2 hover:text-red-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700" onClick={() => setConfirming(c.id)}>Delete this unused course</button></div>
              ))}
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon={Search}>No course matches. Clear the search or choose "All courses".</Empty>
      ))}
    </section>
  );
}
