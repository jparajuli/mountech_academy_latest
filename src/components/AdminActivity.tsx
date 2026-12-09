import React, { useEffect, useState } from 'react';
import { Download, History, LogIn, Search } from 'lucide-react';
import { apiFetch } from '../api';
import { download } from '../pages/learning/api';
import { button } from './public/PublicLayout';
import { Chip, Empty, when } from '../pages/dashboard/ui';

interface Row { id: number; at: string; actor: string; action: string; subject: string | null }
interface Page { rows: Row[]; total: number; actions: string[]; actors: string[] }

const PAGE = 50;
const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#163d63]';

/** Every change and every sign-in, newest first. Read only: nothing here edits or removes a record. */
export default function AdminActivity() {
  const [kind, setKind] = useState<'changes' | 'signins'>('changes');
  const [q, setQ] = useState('');
  const [actor, setActor] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState('');

  const query = (extra: Record<string, string> = {}) =>
    new URLSearchParams(Object.entries({ kind, q, actor, action, from, to, ...extra }).filter(([, v]) => v)).toString();

  useEffect(() => {
    const timer = setTimeout(() => {
      apiFetch(`/api/admin/activity?${query({ limit: String(PAGE), offset: String(offset) })}`)
        .then((d) => { setPage(d); setError(''); })
        .catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(timer);
  }, [kind, q, actor, action, from, to, offset]);

  const change = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { set(e.target.value); setOffset(0); };
  const switchKind = (next: 'changes' | 'signins') => { setKind(next); setQ(''); setActor(''); setAction(''); setOffset(0); setPage(null); };
  const filtered = !!(q || actor || action || from || to);
  const total = page?.total ?? 0;

  return (
    <section className="space-y-5" aria-labelledby="activity-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="activity-title" className="text-xl font-bold text-slate-900">Activity</h2>
          <p className="text-sm text-slate-700">Who changed what, and who signed in. Nothing here can be edited or removed.</p>
        </div>
        <button type="button" className={`${button.secondary} cursor-pointer`} disabled={!total}
          onClick={() => download(`/api/admin/activity.csv?${query()}`, kind === 'signins' ? 'sign-ins.csv' : 'changes.csv').catch((e) => setError(e.message))}>
          <Download className="h-4 w-4" aria-hidden="true" /> Download CSV
        </button>
      </div>

      <div role="group" aria-label="Which record" className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-1 text-sm font-semibold">
        {([['changes', 'Changes', History], ['signins', 'Sign-ins', LogIn]] as const).map(([id, text, Icon]) => (
          <button key={id} type="button" aria-pressed={kind === id} onClick={() => switchKind(id)}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-md px-4 py-1.5 ${kind === id ? 'bg-white text-[#163d63] shadow-sm' : 'text-slate-700'}`}>
            <Icon className="h-4 w-4" aria-hidden="true" /> {text}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="relative block text-sm font-semibold text-slate-700 lg:col-span-2">
          Search
          <Search className="pointer-events-none absolute left-3 top-[2.1rem] h-4 w-4 text-slate-500" aria-hidden="true" />
          <input type="search" className={`${field} mt-1 pl-9`} value={q} onChange={change(setQ)} placeholder="Name, email or course" />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          {kind === 'signins' ? 'Result' : 'What'}
          <select className={`${field} mt-1`} value={action} onChange={change(setAction)}>
            <option value="">All</option>
            {page?.actions.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          {kind === 'signins' ? 'Email' : 'Who'}
          <select className={`${field} mt-1`} value={actor} onChange={change(setActor)}>
            <option value="">Everyone</option>
            {page?.actors.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold text-slate-700">From<input type="date" className={`${field} mt-1`} value={from} onChange={change(setFrom)} /></label>
          <label className="block text-sm font-semibold text-slate-700">To<input type="date" className={`${field} mt-1`} value={to} onChange={change(setTo)} /></label>
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!page && !error && <p role="status" className="text-sm text-slate-700">Loading…</p>}

      {page && (page.rows.length ? (
        <>
          <p role="status" className="text-sm text-slate-700">
            {offset + 1}–{offset + page.rows.length} of {total}{filtered ? ' matching' : ''}
          </p>
          <div role="region" aria-label={kind === 'signins' ? 'Sign-ins table' : 'Changes table'} tabIndex={0} className="overflow-x-auto rounded-xl border border-slate-200 bg-white focus-visible:outline-2 focus-visible:outline-[#163d63]">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{kind === 'signins' ? 'Sign-ins' : 'Changes'}, newest first</caption>
              <thead>
                <tr className="border-b border-slate-200 text-slate-700">
                  <th scope="col" className="px-4 py-2 font-semibold">When</th>
                  <th scope="col" className="px-4 py-2 font-semibold">{kind === 'signins' ? 'Email' : 'Who'}</th>
                  <th scope="col" className="px-4 py-2 font-semibold">{kind === 'signins' ? 'Result' : 'What'}</th>
                  <th scope="col" className="px-4 py-2 font-semibold">{kind === 'signins' ? 'Details' : 'Subject'}</th>
                </tr>
              </thead>
              <tbody>
                {page.rows.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 align-top last:border-0">
                    <td className="whitespace-nowrap px-4 py-2 text-slate-700">{when(r.at.includes('T') ? r.at : `${r.at.replace(' ', 'T')}Z`)}</td>
                    <td className="break-all px-4 py-2">{r.actor}</td>
                    <td className="px-4 py-2 font-semibold">
                      {kind === 'signins' ? <Chip tone={/success/i.test(r.action) ? 'ok' : /fail|error/i.test(r.action) ? 'warn' : 'plain'}>{r.action}</Chip> : r.action}
                    </td>
                    <td className="break-words px-4 py-2 text-slate-700">{r.subject || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3">
            <button type="button" className={`${button.secondary} cursor-pointer disabled:opacity-50`} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Newer</button>
            <button type="button" className={`${button.secondary} cursor-pointer disabled:opacity-50`} disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Older</button>
          </div>
        </>
      ) : (
        <Empty icon={kind === 'signins' ? LogIn : History}>{filtered ? 'Nothing matches these filters. Clear a filter to see more.' : 'Nothing has been recorded yet.'}</Empty>
      ))}
    </section>
  );
}
