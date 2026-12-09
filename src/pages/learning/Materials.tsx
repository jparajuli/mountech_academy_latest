// Staff: one list of videos, files and links under each module
import React, { useEffect, useRef, useState } from 'react';
import { input, label, small } from './Shell';
import * as api from './api';

export const sizeOf = (bytes: number | null) =>
  bytes === null ? '' : bytes >= 1024 * 1024 * 1024 ? `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB` : bytes >= 1024 * 1024 ? `${Math.round(bytes / 1024 / 1024)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
export const clock = (seconds: number | null) => {
  if (seconds === null) return '';
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const KIND = { video: 'Video', file: 'File', link: 'Link' } as const;
const STATUS: Record<api.MaterialStatus, { text: string; style: string }> = {
  uploading: { text: 'Uploading', style: 'text-slate-700' },
  processing: { text: 'Processing', style: 'text-amber-800' },
  ready: { text: 'Ready', style: 'text-emerald-700' },
  failed: { text: 'Failed', style: 'text-red-700' },
};

type Run = (action: () => Promise<unknown>) => Promise<boolean>;
interface PanelProps { courseId: string; lessonId: number; items: api.StaffMaterial[]; busy: boolean; run: Run }

function Item({ courseId, item, first, last, busy, run }: { courseId: string; item: api.StaffMaterial; first: boolean; last: boolean; busy: boolean; run: Run }) {
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [problem, setProblem] = useState('');
  const status = STATUS[item.status];

  const preview = async () => {
    setProblem('');
    // Open the tab first so the browser does not block it
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    try {
      const opened = await api.openMaterial(courseId, item.id);
      if (opened.kind === 'video') {
        tab?.close();
        setProblem('Videos can be watched from the learner view once they are shown.');
      } else if (tab) {
        tab.location.href = opened.url;
      }
    } catch (e: any) {
      tab?.close();
      setProblem(e.message);
    }
  };

  return (
    <li className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-slate-900 [overflow-wrap:anywhere]">
            <span className="text-slate-600">{KIND[item.kind]}: </span>{item.title}
          </p>
          <p className="text-slate-600 [overflow-wrap:anywhere]">
            {[item.kind === 'link' ? item.provider || 'Web link' : item.fileName, sizeOf(item.sizeBytes), item.kind === 'video' ? clock(item.durationSeconds) : ''].filter(Boolean).join(' · ')}
          </p>
        </div>
        <p className="flex flex-wrap gap-x-3 font-semibold">
          <span className={status.style}>{status.text}</span>
          <span className={item.published ? 'text-emerald-700' : 'text-slate-700'}>{item.published ? 'Shown to learners' : 'Hidden from learners'}</span>
        </p>
      </div>
      {item.problem && <p role="alert" className="text-red-700">{item.problem}</p>}
      {item.provider === 'Google Drive' && <p className="text-slate-600">Google Drive decides who can open this file. Learners need access to it in Drive.</p>}
      {problem && <p role="alert" className="text-red-700">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        {item.status === 'ready' && item.kind !== 'video' && <button type="button" className={small} onClick={preview}>Preview</button>}
        <button
          type="button"
          className={small}
          disabled={busy || (item.status !== 'ready' && !item.published)}
          onClick={() => run(() => api.updateMaterial(courseId, item.id, { published: !item.published }))}
        >
          {item.published ? 'Hide' : 'Show to learners'}
        </button>
        <button type="button" className={small} disabled={busy} onClick={() => setRenaming(!renaming)}>Rename</button>
        <button type="button" className={small} disabled={busy || first} onClick={() => run(() => api.updateMaterial(courseId, item.id, { move: 'up' }))} aria-label={`Move up: ${item.title}`}>Move up</button>
        <button type="button" className={small} disabled={busy || last} onClick={() => run(() => api.updateMaterial(courseId, item.id, { move: 'down' }))} aria-label={`Move down: ${item.title}`}>Move down</button>
      </div>
      {renaming && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => api.updateMaterial(courseId, item.id, { title }))) setRenaming(false);
          }}
        >
          <label className={`${label} grow`}>Title<input className={input} required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <button type="submit" className={small} disabled={busy}>Save title</button>
        </form>
      )}
    </li>
  );
}

function AddUpload({ courseId, lessonId, run }: Omit<PanelProps, 'items' | 'busy'>) {
  const [kind, setKind] = useState<'video' | 'file'>('video');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);

  return (
    <form
      className="grid gap-3 sm:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!file) return;
        setError('');
        setPercent(0);
        try {
          await api.uploadMaterial(courseId, lessonId, file, kind, title, setPercent);
          setTitle('');
          setFile(null);
          if (picker.current) picker.current.value = '';
        } catch (err: any) {
          setError(err.message);
        }
        setPercent(null);
        await run(async () => {});
      }}
    >
      <label className={label}>Type<select className={input} value={kind} onChange={(e) => setKind(e.target.value as 'video' | 'file')}><option value="video">Video (mp4, mov, webm)</option><option value="file">File (pdf, slides, notebook…)</option></select></label>
      <label className={`${label} sm:col-span-2`}>Title<input className={input} required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className={`${label} sm:col-span-3`}>
        Choose the {kind}
        <input ref={picker} className={input} type="file" required accept={kind === 'video' ? '.mp4,.m4v,.mov,.webm,.mkv' : '.pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.csv,.txt,.md,.ipynb,.png,.jpg,.jpeg'} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <p className="text-sm text-slate-600 sm:col-span-3">Files up to 100 MB, videos up to 2 GB. New items stay hidden until you press Show to learners.</p>
      {percent !== null && (
        <div className="sm:col-span-3" role="status">
          <progress className="w-full" max={100} value={percent} aria-label="Upload progress" />
          <p className="text-sm text-slate-700">Uploading… {percent}%. Keep this page open.</p>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-700 sm:col-span-3">{error}</p>}
      <div><button type="submit" className={small} disabled={percent !== null || !file}>Upload</button></div>
    </form>
  );
}

function AddLink({ courseId, lessonId, busy, run }: Omit<PanelProps, 'items'>) {
  const [form, setForm] = useState({ linkType: 'document', title: '', url: '' });
  return (
    <form
      className="grid gap-3 sm:grid-cols-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => api.addMaterialLink(courseId, lessonId, form))) setForm({ ...form, title: '', url: '' });
      }}
    >
      <label className={label}>Type<select className={input} value={form.linkType} onChange={(e) => setForm({ ...form, linkType: e.target.value })}><option value="document">Document</option><option value="video">Video</option><option value="slides">Slides</option><option value="other">Other</option></select></label>
      <label className={label}>Title<input className={input} required maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
      <label className={`${label} sm:col-span-2`}>Link<input className={input} type="url" required placeholder="https://drive.google.com/…" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} /></label>
      <p className="text-sm text-slate-600 sm:col-span-4">Google Drive, YouTube and other links open on their own site. Share the Drive file with the people who need it, because the academy cannot control Drive access. New links stay hidden until you show them.</p>
      <div><button type="submit" disabled={busy} className={small}>Add link</button></div>
    </form>
  );
}

export default function MaterialsPanel({ courseId, lessonId, items, busy, run }: PanelProps) {
  const waiting = items.filter((i) => i.status === 'processing').map((i) => i.id);

  // Ask the video service now and then while a video is being prepared
  useEffect(() => {
    if (!waiting.length) return;
    const timer = window.setInterval(async () => {
      await Promise.all(waiting.map((id) => api.checkMaterial(courseId, id).catch(() => {})));
      await run(async () => {});
    }, 8000);
    return () => window.clearInterval(timer);
  }, [waiting.join(','), courseId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold text-slate-700">
        Materials: {items.length === 0 ? 'none yet' : `${items.filter((i) => i.published).length} of ${items.length} shown to learners`}
      </h4>
      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((item, i) => <Item key={item.id} courseId={courseId} item={item} first={i === 0} last={i === items.length - 1} busy={busy} run={run} />)}
        </ul>
      )}
      {waiting.length > 0 && <p role="status" className="text-sm text-amber-800">A video is being prepared for streaming. This page checks again every few seconds; you can leave it and come back.</p>}
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-slate-700">Add a video or file</summary>
        <div className="mt-2"><AddUpload courseId={courseId} lessonId={lessonId} run={run} /></div>
      </details>
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-slate-700">Add a link (Google Drive, YouTube or another site)</summary>
        <div className="mt-2"><AddLink courseId={courseId} lessonId={lessonId} busy={busy} run={run} /></div>
      </details>
      <p className="text-xs text-slate-600">Removing is done by hiding: nothing you upload is deleted.</p>
    </div>
  );
}
