import React, { useState } from 'react';
import { Link } from '../../utils/router';
import { button, CONTACT_EMAIL } from '../../components/public/PublicLayout';
import { card, Section, textLink, when } from '../dashboard/ui';
import LinkedInShare from './LinkedInShare';
import Notes from './Notes';
import Shell, { day, issuedOn, input, label, small, useData } from './Shell';
import { ClassroomData, download, getClassroom, markModules, Submission, submitWork } from './api';

const STATUS = { submitted: 'Waiting for feedback', passed: 'Passed', needs_work: 'Needs more work' };
const KINDS = { capstone: 'Capstone', project: 'Project' } as const;

function Work({ kind, all, busy, canSubmit, onSubmit }: {
  kind: 'capstone' | 'project'; all: Submission[]; busy: boolean; canSubmit: boolean;
  onSubmit: (url: string, note: string) => Promise<boolean>;
}) {
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [latest, ...earlier] = all.filter((s) => s.kind === kind);

  const entry = (s: Submission) => (
    <div className="space-y-1 text-sm">
      <p>
        <span className={s.status === 'passed' ? 'font-bold text-emerald-700' : s.status === 'needs_work' ? 'font-bold text-amber-800' : 'font-semibold text-slate-700'}>{STATUS[s.status]}</span>
        {s.grade !== null && <span className="text-slate-700"> · Grade {s.grade}/100</span>}
        <span className="text-slate-600"> · sent {when(s.submittedAt)}</span>
      </p>
      <p><a href={s.url} target="_blank" rel="noopener noreferrer" className={`${textLink} break-all`}>{s.url}</a></p>
      {s.note && <p className="text-slate-600">{s.note}</p>}
      {s.feedback && <p className="rounded-lg bg-slate-100 p-3 text-slate-800"><span className="font-semibold">Feedback{s.gradedBy ? ` from ${s.gradedBy}` : ''}:</span> {s.feedback}</p>}
    </div>
  );

  return (
    <li className={`${card} space-y-3`}>
      <h3 className="font-bold">{KINDS[kind]}</h3>
      {latest ? entry(latest) : <p className="text-sm text-slate-600">Nothing sent yet.</p>}
      {earlier.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">Earlier versions ({earlier.length})</summary>
          <div className="mt-2 space-y-3 border-l-2 border-slate-200 pl-3">{earlier.map((s) => <div key={s.id}>{entry(s)}</div>)}</div>
        </details>
      )}
      {canSubmit && latest?.status !== 'passed' && (
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onSubmit(url, note)) { setUrl(''); setNote(''); }
          }}
        >
          <label className={label}>
            Link to your work
            <input className={input} type="url" required placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
          </label>
          <label className={label}>
            Note for your instructor (optional)
            <textarea className={input} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button type="submit" disabled={busy} className={`${button.primary} disabled:opacity-50`}>{latest ? 'Send a new version' : 'Send'}</button>
        </form>
      )}
    </li>
  );
}

function Certificate({ data }: { data: ClassroomData }) {
  const [message, setMessage] = useState('');
  const { certificate, course } = data;
  if (!certificate) return null;
  if (certificate.withdrawn) {
    return <p className={`${card} text-sm text-amber-900`}>Your certificate has been withdrawn. Questions: <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>;
  }
  const get = async (confirm = false) => {
    setMessage('');
    try {
      const url = `/api/courses/${course.id}/certificate${confirm ? '?confirm=true' : ''}`;
      const { again } = await download(url, `MounTech certificate ${certificate.code}.pdf`);
      if (again && window.confirm('You have downloaded this certificate before. Download it again?')) await get(true);
    } catch (e: any) {
      setMessage(e.message);
    }
  };
  return (
    <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5">
      <h2 className="text-lg font-bold text-emerald-950">Your certificate is ready</h2>
      <p className="mt-1 text-sm text-emerald-950">Issued {issuedOn(certificate.issuedAt)} · Code <span className="font-mono font-bold">{certificate.code}</span></p>
      <p className="mt-1 text-sm text-emerald-950">Course materials stay open for 15 days after your first download.</p>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <button type="button" onClick={() => get()} className={`${button.primary} cursor-pointer`}>Download PDF</button>
        <Link href={`/certificates/${certificate.code}`} className={`${textLink} text-sm`}>Page an employer can check</Link>
      </div>
      <div className="mt-4 border-t border-emerald-200 pt-4">
        <LinkedInShare courseTitle={course.title} certificate={certificate} />
      </div>
      {message && <p role="alert" className="mt-2 text-sm text-red-700">{message}</p>}
    </div>
  );
}

export default function Classroom({ courseId }: { courseId: string }) {
  const { data, error, busy, run } = useData(() => getClassroom(courseId), courseId);
  const open = !!data && !data.expired;

  const toggle = (index: number) =>
    run(() => markModules(courseId, data!.modules.map((m, i) => ((i === index ? !m.done : m.done) ? i : -1)).filter((i) => i >= 0)));

  return (
    <Shell
      courseId={courseId}
      title={data?.course.title || 'My progress'}
      subtitle={data ? (data.course.delivery === 'self-paced' ? 'Online, at your own pace' : data.cohort ? `${data.cohort.name} · ${day(data.cohort.startDate)} to ${day(data.cohort.endDate)}${data.cohort.instructorName ? ` · ${data.cohort.instructorName}` : ''}` : 'Cohort course') : undefined}
      error={error}
      loading={!data}
    >
      {data && (
        <>
          <Certificate data={data} />

          {data.learner && !data.certificate && (
            <Section title="What your certificate needs">
              <ul className={`${card} divide-y divide-slate-100 !py-1`}>
                {data.checks.map((c) => (
                  <li key={c.key} className="flex flex-wrap justify-between gap-x-4 py-2 text-sm">
                    <span className="font-semibold">{c.met ? '✓' : '○'} {c.label}<span className="sr-only">{c.met ? ' (done)' : ' (not yet)'}</span></span>
                    <span className={c.met ? 'text-emerald-700' : 'text-slate-600'}>{c.detail}</span>
                  </li>
                ))}
              </ul>
              {open && data.checks.some((c) => c.key === 'exam' && !c.met) && (
                <p className="text-sm"><Link href={`/courses/${courseId}`} className={textLink}>Take the final exam on the course page</Link> <span className="text-slate-600">after marking every module done.</span></p>
              )}
              {data.course.delivery === 'cohort' && !data.cohort && (
                <p className="text-sm text-slate-600">The academy will place you in a cohort when dates are set.</p>
              )}
            </Section>
          )}

          {data.expired && <p className={`${card} text-sm text-slate-700`}>The 15 days of access after your certificate download have ended. Your results and certificate stay here.</p>}

          {data.course.delivery === 'cohort' && (
            <Section title="Live classes">
              {data.classes.length ? (
                <ul className={`${card} divide-y divide-slate-100 !py-1`}>
                  {data.classes.map((s) => {
                    const over = new Date(s.end).getTime() < Date.now();
                    return (
                      <li key={s.id} className="flex flex-wrap justify-between gap-x-4 py-2 text-sm">
                        <span><span className="font-semibold">{s.title}</span> · {when(s.start)}</span>
                        {s.present !== null ? (
                          <span className={s.present ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-800'}>{s.present ? 'Present' : 'Absent'}</span>
                        ) : over ? (
                          <span className="text-slate-600">Not marked yet</span>
                        ) : (
                          <Link href={`/courses/${courseId}`} className={textLink}>Join from the course page</Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-slate-600">No class is scheduled yet.</p>
              )}
            </Section>
          )}

          <Section title="Modules">
            <ol className="space-y-3">
              {data.modules.map((m, i) => (
                <li key={i} className={`${card} space-y-2`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="font-bold">{i + 1}. {m.title}</h3>
                    {data.learner && open && (
                      <button type="button" aria-pressed={m.done} disabled={busy} onClick={() => toggle(i)} className={m.done ? `${small} !border-emerald-600 !bg-emerald-50 !text-emerald-800` : small}>
                        {m.done ? '✓ Done' : 'Mark done'}
                      </button>
                    )}
                  </div>
                  {m.description && <p className="text-sm text-slate-600">{m.description}</p>}
                  {m.notes && (
                    <details>
                      <summary className="cursor-pointer text-sm font-semibold text-slate-800">Lesson notes</summary>
                      <div className="mt-2"><Notes text={m.notes} /></div>
                    </details>
                  )}
                  {(m.resources.length > 0 || m.quizzes.length > 0 || m.uploads) && (
                    <ul className="space-y-1 text-sm">
                      {m.resources.map((r) => (
                        <li key={r.id}><span className="capitalize text-slate-600">{r.kind}: </span><a href={r.url} target="_blank" rel="noopener noreferrer" className={textLink}>{r.title}</a></li>
                      ))}
                      {m.uploads && <li><Link href={`/courses/${courseId}`} className={textLink}>Lesson materials on the course page</Link></li>}
                      {m.quizzes.map((q) => (
                        <li key={q.id}><span className="text-slate-600">Quiz: </span><Link href={`/courses/${courseId}`} className={textLink}>{q.title}</Link>{q.passed && <span className="font-semibold text-emerald-700"> · Passed</span>}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          </Section>

          {data.learner && (
            <Section title="Capstone and project">
              <ul className="grid gap-4 md:grid-cols-2">
                {(['capstone', 'project'] as const).map((kind) => (
                  <Work key={kind} kind={kind} all={data.submissions} busy={busy} canSubmit={open} onSubmit={(url, note) => run(() => submitWork(courseId, { kind, url, note }))} />
                ))}
              </ul>
            </Section>
          )}
        </>
      )}
    </Shell>
  );
}
