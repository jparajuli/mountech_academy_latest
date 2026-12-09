import React, { useState } from 'react';
import { Link } from '../../utils/router';
import { button } from '../../components/public/PublicLayout';
import { card, Section, textLink, when } from '../dashboard/ui';
import Shell, { day, input, label, small, useData } from './Shell';
import Notes from './Notes';
import * as api from './api';

type Run = (action: () => Promise<unknown>) => Promise<boolean>;
interface Props { data: api.ManageData; isAdmin: boolean; busy: boolean; run: Run }

function CohortForm({ data, cohort, busy, run, onDone }: Props & { cohort?: api.Cohort; onDone?: () => void }) {
  const empty = { name: '', startDate: '', endDate: '', seats: '20', instructor: '' };
  const [form, setForm] = useState(cohort
    ? { name: cohort.name, startDate: cohort.startDate, endDate: cohort.endDate, seats: String(cohort.seats), instructor: String(cohort.instructorProfileId || '') }
    : empty);
  const set = (key: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [key]: e.target.value });

  return (
    <form
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = { name: form.name, startDate: form.startDate, endDate: form.endDate, seats: Number(form.seats), instructorProfileId: Number(form.instructor) || null };
        const ok = await run(async () => {
          const res: any = await (cohort ? api.updateCohort(data.course.id, cohort.id, body) : api.createCohort(data.course.id, body));
          if (res?.emailFailed?.length) window.alert(`The cohort is saved, but we could not email: ${res.emailFailed.join(', ')}. Use "Email again" under Instructors.`);
        });
        if (ok) { if (!cohort) setForm(empty); onDone?.(); }
      }}
    >
      <label className={label}>Cohort name<input className={input} required maxLength={80} value={form.name} onChange={set('name')} /></label>
      <label className={label}>Starts<input className={input} type="date" required value={form.startDate} onChange={set('startDate')} /></label>
      <label className={label}>Ends<input className={input} type="date" required min={form.startDate} value={form.endDate} onChange={set('endDate')} /></label>
      <label className={label}>Seats<input className={input} type="number" required min={1} max={1000} value={form.seats} onChange={set('seats')} /></label>
      <label className={label}>
        Instructor
        <select className={input} value={form.instructor} onChange={set('instructor')}>
          <option value="">Not decided</option>
          {data.instructors?.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </label>
      <div className="flex items-end gap-2">
        <button type="submit" disabled={busy} className={`${button.primary} cursor-pointer disabled:opacity-50`}>{cohort ? 'Save' : 'Add cohort'}</button>
        {cohort && <button type="button" onClick={onDone} className={small}>Cancel</button>}
      </div>
    </form>
  );
}

function Cohorts(props: Props) {
  const { data, isAdmin, busy, run } = props;
  const [editing, setEditing] = useState<number | null>(null);
  const id = data.course.id;

  return (
    <div className="space-y-8">
      {isAdmin && (
        <div className={card}>
          <label className={label}>
            How this course is taught
            <select className={`${input} block max-w-sm`} value={data.course.delivery} disabled={busy} onChange={(e) => run(() => api.setDelivery(id, e.target.value))}>
              <option value="cohort">In cohorts, with live classes</option>
              <option value="self-paced">Online, at the learner's own pace</option>
            </select>
          </label>
          <p className="mt-2 text-sm text-slate-600">
            {data.course.delivery === 'cohort'
              ? 'Certificate: cohort finished, at least 80% attendance, capstone passed, project submitted and any published final exam passed.'
              : 'Certificate: all modules completed, capstone passed, project submitted and any published final exam passed.'}
          </p>
        </div>
      )}

      <Section title="Cohorts">
        {data.cohorts.length === 0 && <p className="text-sm text-slate-600">No cohort has been created.</p>}
        <ul className="space-y-3">
          {data.cohorts.map((c) => (
            <li key={c.id} className={card}>
              {editing === c.id ? (
                <CohortForm {...props} cohort={c} onDone={() => setEditing(null)} />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold">{c.name}</p>
                    <p className="text-sm text-slate-600">{day(c.startDate)} to {day(c.endDate)} · {c.taken} of {c.seats} seats taken · {c.instructorName || 'Instructor not decided'}</p>
                  </div>
                  {isAdmin && (
                    <div className="flex gap-2">
                      <button type="button" className={small} onClick={() => setEditing(c.id)}>Edit</button>
                      <button type="button" className={small} disabled={busy} onClick={() => window.confirm(`Remove the cohort "${c.name}"?`) && run(() => api.removeCohort(id, c.id))}>Remove</button>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
        {isAdmin && <div className={card}><h3 className="mb-3 font-bold">New cohort</h3><CohortForm {...props} /></div>}
      </Section>

      <Section title="Learners">
        {data.learners.length === 0 ? (
          <p className="text-sm text-slate-600">No one is registered on this course yet.</p>
        ) : (
          <ul className={`${card} divide-y divide-slate-100 !py-1`}>
            {data.learners.map((l) => (
              <li key={l.email} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <span><span className="font-semibold">{l.name}</span><br /><span className="break-all text-slate-600">{l.email}</span></span>
                {isAdmin ? (
                  <select className={`${input} !w-52`} aria-label={`Cohort for ${l.name}`} value={l.cohortId || ''} disabled={busy} onChange={(e) => run(() => api.setLearnerCohort(id, l.email, Number(e.target.value) || null))}>
                    <option value="">No cohort</option>
                    {data.cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                ) : (
                  <span className="text-slate-700">{data.cohorts.find((c) => c.id === l.cohortId)?.name || 'No cohort'}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function Attendance({ courseId, session, onSaved }: { courseId: string; session: number; onSaved: () => Promise<unknown> }) {
  const { data, error, busy, run } = useData(() => api.getAttendance(courseId, session), `${courseId}/${session}`);
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState(false);
  const [query, setQuery] = useState('');
  const [report, setReport] = useState<api.ReportPreview | null>(null);
  const [minimum, setMinimum] = useState('');
  const [reportError, setReportError] = useState('');
  const [reading, setReading] = useState(false);

  if (!data) return <p className="text-sm text-slate-600">{error || 'Loading…'}</p>;
  if (!data.learners.length) return <p className="text-sm text-slate-600">No learner is expected at this class yet.</p>;
  const present = (l: api.AttendanceLearner) => changes[l.email] ?? l.present ?? false;
  const shown = data.learners.filter((l) => `${l.name} ${l.email}`.toLowerCase().includes(query.trim().toLowerCase()));
  const count = data.learners.filter(present).length;
  const setAll = (value: boolean) => { setSaved(false); setChanges({ ...changes, ...Object.fromEntries(shown.map((l) => [l.email, value])) }); };
  const inReport = (l: api.AttendanceLearner) => report?.learners.find((r) => r.email === l.email);
  // Tick everyone who stayed at least the minimum number of minutes; the instructor still checks and saves
  const applyReport = (r: api.ReportPreview, min: number) => {
    setSaved(false);
    setChanges(Object.fromEntries(r.learners.map((l) => [l.email, l.minutes !== null && l.minutes >= min])));
  };
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    setReportError('');
    setReading(true);
    try {
      if (file.size > 1_000_000) throw new Error('This file is larger than 1 MB. Download the participants report as a CSV file.');
      const r = await api.readAttendanceReport(courseId, session, await file.text());
      const min = Math.max(1, Math.round(r.classMinutes / 2));
      setReport(r);
      setMinimum(String(min));
      applyReport(r, min);
    } catch (e: any) {
      setReport(null);
      setReportError(e.message);
    } finally {
      setReading(false);
    }
  };
  const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  return (
    <form
      className="mt-3 space-y-3 border-t border-slate-100 pt-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await run(() => api.saveAttendance(courseId, session, data.learners.map((l) => ({ email: l.email, present: present(l) }))));
        if (ok) { setSaved(true); setChanges({}); await onSaved(); }
      }}
    >
      <p className="text-sm text-slate-600">
        "Opened the class link" shows that a learner clicked Join. It does not prove they stayed, so you decide who was present.
      </p>
      <details className="rounded-lg border border-slate-200 p-3" open={!!report || !!reportError}>
        <summary className="cursor-pointer text-sm font-semibold text-slate-800">Import a Google Meet or Zoom report</summary>
        <div className="mt-2 space-y-3">
          <p className="text-sm text-slate-600">
            Download the attendance report of this meeting as a CSV file (in Google Meet, the attendance report that is sent after the meeting; in Zoom, the participants report) and choose it here.
            Learners are matched by email. Nothing is saved until you press Save attendance.
          </p>
          <label className={label}>
            Report file (.csv)
            <input className={input} type="file" accept=".csv,text/csv,.txt" disabled={reading} onChange={(e) => { readFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {reading && <p role="status" className="text-sm text-slate-600">Reading the file…</p>}
          {reportError && <p role="alert" className="text-sm text-red-700">{reportError}</p>}
          {report && (
            <div className="space-y-2" role="status">
              <p className="text-sm">
                <span className="font-semibold">{report.learners.filter((l) => l.minutes !== null).length} of {report.learners.length} learners</span> are in the report ({report.lines} lines read).
                The class lasts {report.classMinutes} minutes.
              </p>
              <label className={`${label} max-w-xs`}>
                Present if they stayed at least (minutes)
                <input className={input} type="number" min={1} max={report.classMinutes} value={minimum}
                  onChange={(e) => { setMinimum(e.target.value); if (Number(e.target.value) > 0) applyReport(report, Number(e.target.value)); }} />
              </label>
              {report.unmatchedCount > 0 && (
                <details className="text-sm text-slate-700">
                  <summary className="cursor-pointer">{report.unmatchedCount} {report.unmatchedCount === 1 ? 'person' : 'people'} in the report could not be matched to a learner of this class</summary>
                  <ul className="mt-1 list-disc pl-5">
                    {report.unmatched.map((u, i) => <li key={i}>{u.name || 'No name'}{u.email ? ` (${u.email})` : ' (no email)'}, {u.minutes} min</li>)}
                  </ul>
                  {report.unmatchedCount > report.unmatched.length && <p className="mt-1">…and {report.unmatchedCount - report.unmatched.length} more.</p>}
                  <p className="mt-1">If someone joined with another email or name, tick them yourself below.</p>
                </details>
              )}
            </div>
          )}
        </div>
      </details>
      <div className="flex flex-wrap items-end gap-2">
        <label className={`${label} min-w-[12rem] flex-1`}>
          Find a learner
          <input className={input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or email" />
        </label>
        <button type="button" className={small} onClick={() => setAll(true)}>Mark {query ? 'these' : 'all'} present</button>
        <button type="button" className={small} onClick={() => setAll(false)}>Mark {query ? 'these' : 'all'} absent</button>
      </div>
      <fieldset className="space-y-1">
        <legend className="text-sm font-semibold text-slate-700">Tick everyone who attended ({count} of {data.learners.length} ticked)</legend>
        {shown.length === 0 && <p className="text-sm text-slate-600">No learner matches.</p>}
        {shown.map((l) => (
          <label key={l.email} className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg px-2 py-2 text-sm hover:bg-slate-50">
            <input type="checkbox" className="h-5 w-5 accent-[#163d63]" checked={present(l)} onChange={(e) => { setSaved(false); setChanges({ ...changes, [l.email]: e.target.checked }); }} />
            <span className="font-semibold">{l.name}</span>
            <span className={l.joinedAt ? 'text-emerald-800' : 'text-slate-600'}>{l.joinedAt ? `Opened the class link at ${time(l.joinedAt)}` : 'Did not open the class link'}</span>
            {report && <span className={inReport(l)?.minutes != null ? 'text-slate-800' : 'text-amber-800'}>· {inReport(l)?.minutes != null ? `In the report: ${inReport(l)!.minutes} min${inReport(l)!.matchedBy === 'name' ? ' (matched by name)' : ''}` : 'Not in the report'}</span>}
            {l.present === null
              ? <span className="text-slate-600">· not marked</span>
              : l.markedBy && l.markedAt && <span className="text-slate-600">· marked by {l.markedBy}, {when(l.markedAt)}</span>}
          </label>
        ))}
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className={`${button.primary} cursor-pointer disabled:opacity-50`}>Save attendance</button>
      {saved && <span role="status" className="ml-3 text-sm font-semibold text-emerald-700">Saved. Every change is kept in the record.</span>}
    </form>
  );
}

function ClassDetails({ courseId, session, busy, run, onDone }: { courseId: string; session: api.ManageData['classes'][number]; busy: boolean; run: Run; onDone: () => void }) {
  const [form, setForm] = useState({ meeting_url: session.meetingUrl, notes: session.notes, recording_url: session.recordingUrl });
  return (
    <form
      className="mt-3 grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => api.updateClass(courseId, session.id, form))) onDone();
      }}
    >
      <label className={label}>
        Meeting link
        <input className={input} type="url" inputMode="url" placeholder="https://meet.google.com/…" value={form.meeting_url} onChange={(e) => setForm({ ...form, meeting_url: e.target.value })} />
        <span className="block text-xs font-normal text-slate-600">Google Meet, Zoom, Microsoft Teams or Jitsi. Empty means the academy's private Jitsi room. Only learners of this class receive it, from 5 minutes before the start.</span>
      </label>
      <label className={label}>
        Recording link (after the class)
        <input className={input} type="url" inputMode="url" placeholder="https://…" value={form.recording_url} onChange={(e) => setForm({ ...form, recording_url: e.target.value })} />
        <span className="block text-xs font-normal text-slate-600">Learners of this class see it under Past classes. Make sure the link can be opened by people who have it.</span>
      </label>
      <label className={`${label} sm:col-span-2`}>
        Note for learners, such as a passcode (optional)
        <input className={input} maxLength={300} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={busy} className={`${button.primary} cursor-pointer disabled:opacity-50`}>Save</button>
        <button type="button" className={small} onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

function Classes({ data, isAdmin, busy, run, reload }: Props & { reload: () => Promise<unknown> }) {
  const id = data.course.id;
  const [form, setForm] = useState({ title: '', start: '', minutes: '120', cohort: '', link: '' });
  const [open, setOpen] = useState<number | null>(null);
  const [details, setDetails] = useState<number | null>(null);
  const [csvCohort, setCsvCohort] = useState('');
  const cohortId = Number(form.cohort || data.cohorts[0]?.id || 0);

  return (
    <div className="space-y-6">
      {isAdmin && (data.cohorts.length ? (
        <form
          className={`${card} grid gap-3 sm:grid-cols-2 lg:grid-cols-4`}
          onSubmit={async (e) => {
            e.preventDefault();
            const start = new Date(form.start);
            const end = new Date(start.getTime() + Number(form.minutes) * 60_000);
            const ok = await run(() => api.scheduleClass(id, { title: form.title, start_time: start.toISOString(), end_time: end.toISOString(), cohortId, meeting_url: form.link }));
            if (ok) setForm({ ...form, title: '', start: '', link: '' });
          }}
        >
          <label className={label}>Class title<input className={input} required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label className={label}>Cohort<select className={input} value={cohortId} onChange={(e) => setForm({ ...form, cohort: e.target.value })}>{data.cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className={label}>Starts (your time)<input className={input} type="datetime-local" required value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></label>
          <label className={label}>Length in minutes<input className={input} type="number" required min={15} max={600} value={form.minutes} onChange={(e) => setForm({ ...form, minutes: e.target.value })} /></label>
          <label className={`${label} sm:col-span-2 lg:col-span-4`}>
            Meeting link (optional)
            <input className={input} type="url" inputMode="url" placeholder="https://meet.google.com/…" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} />
            <span className="block text-xs font-normal text-slate-600">Google Meet, Zoom, Microsoft Teams or Jitsi. Leave it empty to use a private Jitsi room made by the academy. You can add or change it later.</span>
          </label>
          <div><button type="submit" disabled={busy} className={`${button.primary} cursor-pointer disabled:opacity-50`}>Schedule class</button></div>
        </form>
      ) : (
        <p className="text-sm text-slate-600">Create a cohort first, then schedule its classes here.</p>
      ))}

      {data.classes.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <label className={label}>
            Attendance list
            <select className={input} value={csvCohort} onChange={(e) => setCsvCohort(e.target.value)}>
              <option value="">All cohorts</option>
              {data.cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <button type="button" className={small} onClick={() => run(() => api.download(`/api/courses/${id}/attendance.csv${csvCohort ? `?cohort=${csvCohort}` : ''}`, `attendance-${id}.csv`))}>Download CSV</button>
        </div>
      )}
      {data.classes.length === 0 && <p className="text-sm text-slate-600">No class is scheduled.</p>}
      <ul className="space-y-3">
        {data.classes.map((s) => {
          const started = new Date(s.start).getTime() <= Date.now();
          return (
            <li key={s.id} className={card}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold">{s.title}</p>
                  <p className="text-sm text-slate-600">{when(s.start)} · {data.cohorts.find((c) => c.id === s.cohortId)?.name || 'All learners (does not count for attendance)'} · {s.marked ? `${s.marked} marked` : 'attendance not marked'}</p>
                  <p className="text-sm text-slate-600">
                    Held on: {s.meetingUrl ? <a href={s.meetingUrl} target="_blank" rel="noopener noreferrer" className={textLink}>{s.provider || 'your link'}</a> : <span>the academy's private Jitsi room (no link saved)</span>}
                    {s.recordingUrl && <> · <a href={s.recordingUrl} target="_blank" rel="noopener noreferrer" className={textLink}>Recording</a></>}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={small} aria-expanded={details === s.id} onClick={() => setDetails(details === s.id ? null : s.id)}>Link and recording</button>
                  <button type="button" className={small} disabled={!started} aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>
                    {started ? 'Attendance' : 'Attendance opens at start'}
                  </button>
                  {isAdmin && !s.marked && <button type="button" className={small} disabled={busy} onClick={() => window.confirm(`Remove the class "${s.title}"?`) && run(() => api.removeClass(id, s.id))}>Remove</button>}
                </div>
              </div>
              {details === s.id && <ClassDetails courseId={id} session={s} busy={busy} run={run} onDone={() => setDetails(null)} />}
              {open === s.id && <Attendance courseId={id} session={s.id} onSaved={reload} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ModuleNotes({ courseId, module, busy, run }: { courseId: string; module: api.ManageData['modules'][number]; busy: boolean; run: Run }) {
  const saved = module.notes?.body ?? '';
  const [body, setBody] = useState(saved);
  const published = !!module.notes?.published;
  const save = (publish: boolean) => run(() => api.saveNotes(courseId, module.lessonId, { body, published: publish }));

  return (
    <details>
      <summary className="cursor-pointer text-sm font-semibold text-slate-700">
        Lesson notes:{' '}
        <span className={published ? 'text-emerald-700' : module.notes ? 'text-amber-800' : 'text-slate-600'}>
          {published ? 'Published' : module.notes ? 'Draft, learners cannot see it' : 'None yet'}
        </span>
      </summary>
      <div className="mt-2 space-y-3">
        <label className={label}>
          Notes (## heading, - list, ``` code)
          <textarea className={`${input} font-mono text-xs`} rows={12} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        {body.trim() && (
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">What learners will see</p>
            <Notes text={body} />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={small} disabled={busy || !body.trim()} onClick={() => save(published)}>{published ? 'Save changes' : 'Save draft'}</button>
          <button type="button" className={small} disabled={busy || !body.trim()} onClick={() => save(!published)}>{published ? 'Unpublish' : 'Publish'}</button>
          {body !== saved && <span className="self-center text-sm text-amber-800">Not saved yet</span>}
        </div>
      </div>
    </details>
  );
}

function ModuleLinks({ data, module, index, busy, run }: Props & { module: api.ManageData['modules'][number]; index: number }) {
  const [form, setForm] = useState({ kind: 'video', title: '', url: '' });
  const id = data.course.id;
  return (
    <li className={`${card} space-y-3`}>
      <h3 className="font-bold">{index + 1}. {module.title}</h3>
      <ModuleNotes courseId={id} module={module} busy={busy} run={run} />
      {module.resources.length > 0 && (
        <ul className="space-y-1 text-sm">
          {module.resources.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
              <span><span className="capitalize text-slate-600">{r.kind}: </span><a href={r.url} target="_blank" rel="noopener noreferrer" className={textLink}>{r.title}</a></span>
              <button type="button" className={small} disabled={busy} onClick={() => run(() => api.removeResource(id, r.id))} aria-label={`Remove ${r.title}`}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-slate-700">Add a video, document or slides link</summary>
        <form
          className="mt-2 grid gap-3 sm:grid-cols-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => api.addResource(id, module.lessonId, form))) setForm({ ...form, title: '', url: '' });
          }}
        >
          <label className={label}>Type<select className={input} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="video">Video</option><option value="document">Document</option><option value="slides">Slides</option></select></label>
          <label className={label}>Title<input className={input} required maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label className={`${label} sm:col-span-2`}>Link<input className={input} type="url" required placeholder="https://" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} /></label>
          <div><button type="submit" disabled={busy} className={small}>Add link</button></div>
        </form>
      </details>
    </li>
  );
}

function Grading({ courseId, submission, onDone }: { courseId: string; submission: api.Submission; onDone: () => Promise<unknown> }) {
  const [grade, setGrade] = useState(submission.grade === null ? '' : String(submission.grade));
  const [feedback, setFeedback] = useState(submission.feedback);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (status: 'passed' | 'needs_work') => {
    setBusy(true);
    setError('');
    try {
      await api.gradeWork(courseId, submission.id, { status, grade: grade === '' ? null : Number(grade), feedback });
    } catch (e: any) {
      setError(e.message);
    }
    await onDone();
    setBusy(false);
  };
  return (
    <div className="mt-2 space-y-2">
      <label className={label}>Grade out of 100 (optional)<input className={`${input} block !w-32`} type="number" min={0} max={100} value={grade} onChange={(e) => setGrade(e.target.value)} /></label>
      <label className={label}>Feedback<textarea className={input} rows={3} maxLength={2000} value={feedback} onChange={(e) => setFeedback(e.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => save('passed')} className={`${button.primary} cursor-pointer disabled:opacity-50`}>Pass</button>
        <button type="button" disabled={busy} onClick={() => save('needs_work')} className={`${button.secondary} cursor-pointer disabled:opacity-50`}>Needs more work</button>
      </div>
    </div>
  );
}

const STATUS = { submitted: 'To grade', passed: 'Passed', needs_work: 'Needs work' };

function Gradebook({ courseId, isAdmin }: { courseId: string; isAdmin: boolean }) {
  const { data, error, busy, run } = useData(() => api.getGradebook(courseId), courseId);
  if (!data) return <p className="text-sm text-slate-600">{error || 'Loading…'}</p>;

  const waiting = data.rows.flatMap((r) =>
    [r.capstone, r.project].filter((s): s is api.Submission => !!s && s.status === 'submitted').map((s) => ({ r, s }))
  );
  const work = (s: api.Submission | null) =>
    s ? <a href={s.url} target="_blank" rel="noopener noreferrer" className={textLink}>{STATUS[s.status]}{s.grade !== null ? ` · ${s.grade}` : ''}</a> : <span className="text-slate-500">None</span>;

  return (
    <div className="space-y-8">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <Section title={`Waiting for feedback (${waiting.length})`}>
        {waiting.length === 0 && <p className="text-sm text-slate-600">Nothing is waiting.</p>}
        <ul className="space-y-3">
          {waiting.map(({ r, s }) => (
            <li key={s.id} className={card}>
              <p className="font-bold">{r.name} · <span className="capitalize">{s.kind}</span></p>
              <p className="text-sm"><a href={s.url} target="_blank" rel="noopener noreferrer" className={`${textLink} break-all`}>{s.url}</a> <span className="text-slate-600">· sent {when(s.submittedAt)}</span></p>
              {s.note && <p className="text-sm text-slate-600">{s.note}</p>}
              <Grading courseId={courseId} submission={s} onDone={() => run(async () => {})} />
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Gradebook">
        {isAdmin && (
          <button type="button" className={small} onClick={() => run(() => api.download(`/api/admin/courses/${courseId}/gradebook.csv`, `gradebook-${courseId}.csv`))}>Download CSV</button>
        )}
        {data.rows.length === 0 ? (
          <p className="text-sm text-slate-600">No one is registered on this course yet.</p>
        ) : (
          <div className={`${card} overflow-x-auto`}>
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  {['Learner', 'Cohort', 'Attendance', 'Modules', 'Best quiz', 'Capstone', 'Project', 'Certificate'].map((h) => <th key={h} scope="col" className="py-2 pr-3 font-semibold">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.email} className="border-b border-slate-100 align-top">
                    <th scope="row" className="py-2 pr-3 font-semibold">{r.name}<br /><span className="break-all text-xs font-normal text-slate-600">{r.email}</span></th>
                    <td className="py-2 pr-3">{r.cohort || '—'}</td>
                    <td className="py-2 pr-3">{r.attendance.classes ? `${r.attendance.percent}% (${r.attendance.present}/${r.attendance.classes})` : '—'}</td>
                    <td className="py-2 pr-3">{r.modulesDone}/{r.modulesTotal}</td>
                    <td className="py-2 pr-3">{r.bestQuiz === null ? '—' : `${Math.round(r.bestQuiz)}%`}</td>
                    <td className="py-2 pr-3">{work(r.capstone)}</td>
                    <td className="py-2 pr-3">{work(r.project)}</td>
                    <td className="py-2">
                      {r.certificate ? (
                        <>
                          <span className="font-mono text-xs">{r.certificate.code}</span>
                          {r.certificate.withdrawn && <span className="block font-semibold text-amber-800">Withdrawn</span>}
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={busy}
                              className="block cursor-pointer text-xs font-semibold text-[#163d63] underline"
                              onClick={() => window.confirm(`${r.certificate!.withdrawn ? 'Restore' : 'Withdraw'} the certificate of ${r.name}?`) && run(() => api.setWithdrawn(r.certificate!.code, !r.certificate!.withdrawn))}
                            >
                              {r.certificate.withdrawn ? 'Restore' : 'Withdraw'}
                            </button>
                          )}
                        </>
                      ) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

const TABS = [['cohorts', 'Cohorts and learners'], ['classes', 'Classes and attendance'], ['modules', 'Lessons and exams'], ['grades', 'Grading']] as const;

export default function Manage({ courseId, isAdmin }: { courseId: string; isAdmin: boolean }) {
  const { data, error, busy, run } = useData(() => api.getManage(courseId), courseId);
  const asked = new URLSearchParams(window.location.search).get('tab');
  const [tab, setTab] = useState<string>(TABS.some(([id]) => id === asked) ? asked! : 'cohorts');
  const props = data && { data, isAdmin, busy, run };

  const choose = (id: string) => {
    setTab(id);
    window.history.replaceState(null, '', `?tab=${id}`);
  };

  return (
    <Shell courseId={courseId} title={data?.course.title || 'Manage course'} subtitle="Cohorts, attendance, lessons, exams and grading" error={error} loading={!data}>
      {props && (
        <>
          <nav aria-label="Sections" className="flex flex-wrap gap-2">
            {TABS.map(([id, name]) => (
              <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => choose(id)} className={tab === id ? `${small} !border-[#163d63] !bg-[#163d63] !text-white` : small}>{name}</button>
            ))}
          </nav>
          {tab === 'cohorts' && <Cohorts {...props} />}
          {tab === 'classes' && <Classes {...props} reload={() => run(async () => {})} />}
          {tab === 'modules' && (
            <div className="space-y-4">
              <div className={`${card} space-y-1 text-sm`}>
                <p className="font-semibold">
                  Quizzes and exams
                  {props.data.draftExams > 0 && <span className="text-amber-800"> · {props.data.draftExams} waiting to be checked and published</span>}
                </p>
                <p className="text-slate-600">Once a final exam is published, learners must pass it to receive a certificate.</p>
                <p><Link href={`/instructor/courses/${courseId}?tab=exams`} className={textLink}>Open the exam builder</Link></p>
              </div>
              <ol className="space-y-3">{props.data.modules.map((m, i) => <ModuleLinks key={m.lessonId} {...props} module={m} index={i} />)}</ol>
            </div>
          )}
          {tab === 'grades' && <Gradebook courseId={courseId} isAdmin={isAdmin} />}
        </>
      )}
    </Shell>
  );
}
