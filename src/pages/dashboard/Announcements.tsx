import React, { useEffect, useState } from 'react';
import { Announcement } from '../../types';
import { deleteAnnouncement, fetchAnnouncements, postAnnouncement } from '../../api';
import { button } from '../../components/public/PublicLayout';
import { when } from './ui';

/** A course's announcements; the course's instructors and admins can add and remove them. */
export default function Announcements({ courseId, canPost = false }: { courseId: string; canPost?: boolean }) {
  const [list, setList] = useState<Announcement[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => fetchAnnouncements(courseId).then((r) => setList(r.announcements)).catch(() => setList([]));
  useEffect(() => { load(); }, [courseId]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!canPost && !list.length) return null;

  return (
    <div className="space-y-3">
      {canPost && (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await postAnnouncement(courseId, text); setText(''); }); }}>
          <label className="block text-sm font-semibold text-slate-700" htmlFor={`announce-${courseId}`}>New announcement</label>
          <textarea id={`announce-${courseId}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={2} className="w-full rounded-lg border border-slate-300 p-2 text-sm" />
          <button type="submit" disabled={busy || !text.trim()} className={`${button.primary} disabled:opacity-50`}>Post</button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <ul className="space-y-2">
        {list.map((a) => (
          <li key={a.id} className="rounded-lg bg-sky-50 p-3 text-sm text-slate-800">
            <p className="whitespace-pre-wrap">{a.body}</p>
            <p className="mt-1 flex justify-between gap-3 text-xs text-slate-600">
              <span>{a.author} · {when(a.createdAt)}</span>
              {canPost && <button type="button" disabled={busy} onClick={() => run(() => deleteAnnouncement(courseId, a.id))} className="cursor-pointer font-semibold text-red-700 underline">Remove</button>}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
