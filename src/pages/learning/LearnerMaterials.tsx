// Learners: a module's videos, files and links, and where they stopped
import React, { Suspense, lazy, useRef, useState } from 'react';
import { small } from './Shell';
import { clock, sizeOf } from './Materials';
import * as api from './api';

const MuxPlayer = lazy(() => import('@mux/mux-player-react'));

const KIND = { video: 'Video', file: 'File', link: 'Link' } as const;

function Video({ courseId, item, opened, onDone }: { courseId: string; item: api.LearnerMaterial; opened: Extract<api.Opened, { kind: 'video' }>; onDone: () => void }) {
  const lastSaved = useRef(0);
  const save = (seconds: number, done = false) => {
    lastSaved.current = seconds;
    api.saveMaterialProgress(courseId, item.id, seconds, done).catch(() => {});
    if (done) onDone();
  };
  return (
    <div className="overflow-hidden rounded-lg bg-black">
      <Suspense fallback={<p className="p-4 text-sm text-white" role="status">Loading the player…</p>}>
        <MuxPlayer
          playbackId={opened.playbackId}
          tokens={{ playback: opened.token }}
          streamType="on-demand"
          startTime={opened.startAt}
          accentColor="#163d63"
          title={item.title}
          style={{ width: '100%', aspectRatio: '16 / 9' }}
          onTimeUpdate={(e: any) => {
            const t = Math.floor(e.target.currentTime || 0);
            const total = e.target.duration || 0;
            if (Math.abs(t - lastSaved.current) >= 15) save(t, total > 0 && t / total >= 0.9);
          }}
          onPause={(e: any) => save(Math.floor(e.target.currentTime || 0))}
          onEnded={(e: any) => save(Math.floor(e.target.currentTime || 0), true)}
        />
      </Suspense>
    </div>
  );
}

function Row({ courseId, item, onChanged }: { courseId: string; item: api.LearnerMaterial; onChanged: () => void }) {
  const [opened, setOpened] = useState<Extract<api.Opened, { kind: 'video' }> | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const go = async (download = false) => {
    setProblem('');
    setBusy(true);
    // Open the tab first so the browser does not block it
    const tab = item.kind === 'video' ? null : window.open('', '_blank');
    if (tab) tab.opener = null;
    try {
      const res = await api.openMaterial(courseId, item.id, download);
      if (res.kind === 'video') {
        setOpened(res);
      } else {
        if (tab) tab.location.href = res.url;
        api.saveMaterialProgress(courseId, item.id, 0, true).then(onChanged).catch(() => {});
      }
    } catch (e: any) {
      tab?.close();
      setProblem(e.message);
    }
    setBusy(false);
  };

  const detail = [item.kind === 'link' ? item.provider || 'Opens another site' : item.fileName, sizeOf(item.sizeBytes), item.kind === 'video' ? clock(item.durationSeconds) : ''].filter(Boolean).join(' · ');

  return (
    <li className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="[overflow-wrap:anywhere]">
            <span className="text-slate-600">{KIND[item.kind]}: </span><span className="font-semibold text-slate-900">{item.title}</span>
            {item.done && <span className="font-semibold text-emerald-700"> · ✓ Seen</span>}
          </p>
          {(detail || (item.kind === 'video' && item.seconds > 0 && !item.done)) && (
            <p className="text-slate-600 [overflow-wrap:anywhere]">{detail}{item.kind === 'video' && item.seconds > 0 && !item.done ? `${detail ? ' · ' : ''}Stopped at ${clock(item.seconds)}` : ''}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {item.kind === 'video' && !opened && <button type="button" className={small} disabled={busy} onClick={() => go()}>{item.seconds > 0 && !item.done ? `Continue from ${clock(item.seconds)}` : 'Watch'}</button>}
          {item.kind === 'video' && opened && <button type="button" className={small} onClick={() => setOpened(null)}>Close video</button>}
          {item.kind === 'file' && <button type="button" className={small} disabled={busy} onClick={() => go()}>Open</button>}
          {item.kind === 'file' && <button type="button" className={small} disabled={busy} onClick={() => go(true)}>Download</button>}
          {item.kind === 'link' && <button type="button" className={small} disabled={busy} onClick={() => go()}>Open link</button>}
        </div>
      </div>
      {problem && <p role="alert" className="text-red-700">{problem}</p>}
      {opened && <Video courseId={courseId} item={item} opened={opened} onDone={onChanged} />}
    </li>
  );
}

export default function LearnerMaterials({ courseId, items, onChanged }: { courseId: string; items: api.LearnerMaterial[]; onChanged: () => void }) {
  if (!items.length) return null;
  const seen = items.filter((i) => i.done).length;
  return (
    <div className="space-y-2 text-sm">
      <p className="font-semibold text-slate-700">Materials · {seen} of {items.length} seen</p>
      <ul className="space-y-3">{items.map((item) => <Row key={item.id} courseId={courseId} item={item} onChanged={onChanged} />)}</ul>
    </div>
  );
}
