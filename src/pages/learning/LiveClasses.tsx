import React, { useEffect, useState } from 'react';
import { button } from '../../components/public/PublicLayout';
import { card, textLink, whenZone } from '../dashboard/ui';
import { small } from './Shell';
import { ClassroomData, download, joinClass } from './api';

type ClassItem = ClassroomData['classes'][number];
const OPENS_BEFORE_MS = 5 * 60 * 1000;

function JoinButton({ session }: { session: ClassItem }) {
  const [now, setNow] = useState(Date.now());
  const [state, setState] = useState<{ url?: string; provider?: string; notes?: string; error?: string; busy?: boolean }>({});
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const start = new Date(session.start).getTime();
  const end = new Date(session.end).getTime();
  const open = now >= start - OPENS_BEFORE_MS && now <= end;

  const join = async () => {
    setState({ busy: true });
    try {
      const { meetUrl, provider, notes } = await joinClass(session.id);
      setState({ url: meetUrl, provider, notes });
      window.open(meetUrl, '_blank', 'noopener,noreferrer');
    } catch (e: any) {
      setState({ error: e.message });
    }
  };

  return (
    <div className="space-y-2">
      <button type="button" onClick={join} disabled={!open || state.busy} className={`${button.primary} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50`}>
        {state.busy ? 'Opening…' : 'Join class'}
      </button>
      {!open && now < start && <p className="text-sm text-slate-600">The class opens 5 minutes before it starts.</p>}
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.url && (
        <p role="status" className="text-sm text-slate-700">
          {state.provider ? `Your class is on ${state.provider}. ` : ''}
          If it did not open, <a href={state.url} target="_blank" rel="noopener noreferrer" className={textLink}>open the class here</a>.
          {state.notes && <span className="mt-1 block font-semibold">Note from your instructor: {state.notes}</span>}
        </p>
      )}
    </div>
  );
}

function CalendarButton({ session }: { session: ClassItem }) {
  const [error, setError] = useState('');
  return (
    <>
      <button type="button" className={small} onClick={() => download(`/api/sessions/${session.id}/calendar.ics`, `class-${session.id}.ics`).catch((e) => setError(e.message))}>
        Add to calendar
      </button>
      {error && <span role="alert" className="text-sm text-red-700"> {error}</span>}
    </>
  );
}

export default function LiveClasses({ classes, attendance }: { classes: ClassroomData['classes']; attendance: ClassroomData['attendance'] }) {
  const now = Date.now();
  const upcoming = classes.filter((s) => new Date(s.end).getTime() >= now);
  const earlier = classes.filter((s) => new Date(s.end).getTime() < now).reverse();
  const [next, ...later] = upcoming;

  if (!classes.length) return <p className="text-sm text-slate-600">No class is scheduled yet.</p>;

  return (
    <div className="space-y-4">
      {attendance && attendance.classes > 0 && (
        <p className={`${card} text-sm`}>
          <span className="font-semibold">Your attendance:</span> marked present at {attendance.present} of {attendance.classes} classes ({attendance.percent}%).
          The certificate needs {attendance.required}% of all classes, which is {attendance.needed} of {attendance.classes}. Your instructor marks attendance after each class.
        </p>
      )}
      {next ? (
        <div className={`${card} space-y-3`} aria-labelledby="next-class">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-600">Next class</p>
          <h3 id="next-class" className="text-lg font-bold">{next.title}</h3>
          <p className="text-sm text-slate-700">{whenZone(next.start)}</p>
          <div className="flex flex-wrap items-start gap-3">
            <JoinButton session={next} />
            <CalendarButton session={next} />
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-600">No class is coming up.</p>
      )}

      {later.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-bold text-slate-800">Later classes</h3>
          <ul className={`${card} divide-y divide-slate-100 !py-1`}>
            {later.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm">
                <span><span className="font-semibold">{s.title}</span> · {whenZone(s.start)}</span>
                <CalendarButton session={s} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {earlier.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-bold text-slate-800">Past classes</h3>
          <ul className={`${card} divide-y divide-slate-100 !py-1`}>
            {earlier.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm">
                <span><span className="font-semibold">{s.title}</span> · {whenZone(s.start)}</span>
                <span className="flex flex-wrap items-center gap-x-4">
                  {s.recordingUrl && <a href={s.recordingUrl} target="_blank" rel="noopener noreferrer" className={textLink}>Watch the recording</a>}
                  {s.present !== null ? (
                    <span className={s.present ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-800'}>{s.present ? 'Present' : 'Absent'}</span>
                  ) : (
                    <span className="text-slate-600">Attendance not marked yet</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
