import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { Link } from '../../utils/router';
import { button, CONTACT_EMAIL } from '../../components/public/PublicLayout';
import { card, Bar, textLink, when, whenZone } from '../dashboard/ui';
import LinkedInShare from './LinkedInShare';
import LearnerMaterials from './LearnerMaterials';
import LiveClasses from './LiveClasses';
import Notes from './Notes';
import Shell, { day, issuedOn, input, label, small, useData } from './Shell';
import ExamList, { ExamRow, lockReason } from './ExamList';
import { fetchStudentExams, saveProgress } from '../../api';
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

type SectionKey = 'today' | 'modules' | 'classes' | 'assessments' | 'certificate' | 'help';

const heading = 'text-lg font-bold text-slate-900';

function Today({ data, exams, go }: { data: ClassroomData; exams: ExamRow[] | null; go: (s: SectionKey, module?: number) => void }) {
  const total = data.modules.length;
  const done = data.modules.filter((m) => m.done).length;
  const nextModule = data.modules.findIndex((m) => !m.done);
  const now = Date.now();
  const nextClass = data.classes.find((c) => new Date(c.end).getTime() >= now);
  const nextExam = exams?.find((e) => !e.passed && !lockReason(e, data.modules) && e.availability !== 'closed' && e.attemptsLeft !== 0);
  const unmet = data.checks.find((c) => !c.met);

  return (
    <div className="space-y-4">
      <div className={`${card} space-y-3`}>
        <h2 className={heading}>{total === 0 ? 'Getting started' : nextModule === -1 ? 'You have finished every module' : 'Continue where you left off'}</h2>
        {total === 0 ? (
          <p className="text-sm text-slate-700">The materials will appear here when your instructor publishes them.</p>
        ) : nextModule === -1 ? (
          <p className="text-sm text-slate-700">Next, check what your certificate still needs.</p>
        ) : (
          <p className="text-sm text-slate-700"><span className="font-semibold">Module {nextModule + 1}:</span> {data.modules[nextModule].title}</p>
        )}
        {total > 0 && (
          <div className="space-y-1">
            <Bar value={done} max={total} label="Modules done" />
            <p className="text-sm text-slate-700">{done} of {total} modules done</p>
          </div>
        )}
        {nextModule !== -1 && total > 0 && <button type="button" onClick={() => go('modules', nextModule)} className={`${button.primary} cursor-pointer`}>Continue</button>}
        {nextModule === -1 && total > 0 && !data.certificate && <button type="button" onClick={() => go('certificate')} className={`${button.primary} cursor-pointer`}>See what is left</button>}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className={`${card} space-y-2`}>
          <h3 className="font-bold">Next live class</h3>
          {data.course.delivery !== 'cohort' ? (
            <p className="text-sm text-slate-700">This course is online at your own pace. There are no live classes.</p>
          ) : nextClass ? (
            <>
              <p className="text-sm"><span className="font-semibold">{nextClass.title}</span><br />{whenZone(nextClass.start)}</p>
              <button type="button" onClick={() => go('classes')} className={`${small}`}>Details and join</button>
            </>
          ) : (
            <p className="text-sm text-slate-700">No class is scheduled yet.</p>
          )}
        </div>
        <div className={`${card} space-y-2`}>
          <h3 className="font-bold">Next assessment</h3>
          {nextExam ? (
            <>
              <p className="text-sm"><span className="font-semibold">{nextExam.title}</span><br />Pass mark {nextExam.passing_score_percentage}%</p>
              <button type="button" onClick={() => go('assessments')} className={small}>Open assessments</button>
            </>
          ) : (
            <p className="text-sm text-slate-700">{exams && exams.length && exams.every((e) => e.passed) ? 'You have passed every exam.' : 'Nothing is ready to take right now.'}</p>
          )}
        </div>
      </div>

      <div className={`${card} space-y-2`}>
        <h3 className="font-bold">Your certificate</h3>
        {data.certificate && !data.certificate.withdrawn ? (
          <>
            <p className="text-sm text-emerald-800">Your certificate is ready.</p>
            <button type="button" onClick={() => go('certificate')} className={small}>Open certificate</button>
          </>
        ) : unmet ? (
          <>
            <p className="text-sm text-slate-700"><span className="font-semibold">Still needed:</span> {unmet.label} ({unmet.detail})</p>
            <button type="button" onClick={() => go('certificate')} className={small}>See the full list</button>
          </>
        ) : (
          <p className="text-sm text-slate-700">Nothing is missing. The certificate is issued when you download it.</p>
        )}
      </div>
    </div>
  );
}

function Modules({ data, busy, open, toggle, refresh, courseId, focus, openQuiz }: {
  data: ClassroomData; busy: boolean; open: boolean; toggle: (i: number) => void; refresh: () => void; courseId: string; focus: number | null;
  openQuiz: (examId: number) => void;
}) {
  useEffect(() => {
    if (focus !== null) document.getElementById(`module-${focus}`)?.scrollIntoView({ block: 'start' });
  }, [focus]);
  if (!data.modules.length) return <p className="text-sm text-slate-700">No materials have been published yet.</p>;
  const done = data.modules.filter((m) => m.done).length;
  return (
    <div className="space-y-4">
      <h2 className={heading}>Modules</h2>
      <div className="space-y-1">
        <Bar value={done} max={data.modules.length} label="Modules done" />
        <p className="text-sm text-slate-700">{done} of {data.modules.length} modules done</p>
      </div>
      <ol className="space-y-3">
        {data.modules.map((m, i) => (
          <li key={i} id={`module-${i}`} className={`${card} scroll-mt-20 space-y-2 ${focus === i ? '!border-[#163d63]' : ''}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h3 className="font-bold">{i + 1}. {m.title}{m.done && <span className="ml-2 text-sm font-semibold text-emerald-700">✓ Done</span>}</h3>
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
            {m.locked
              ? <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900"><Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>{m.lockedReason}</span></p>
              : <LearnerMaterials courseId={courseId} items={m.materials} onChanged={refresh} />}
            {m.quizzes.length > 0 && (
              <ul className="space-y-1 text-sm">
                {m.quizzes.map((q) => (
                  <li key={q.id} className="flex flex-wrap items-center justify-between gap-3">
                    <span><span className="text-slate-600">Quiz: </span>{q.title}{q.passed && <span className="font-semibold text-emerald-700"> · Passed</span>}</span>
                    {data.learner && (
                      <button type="button" onClick={() => openQuiz(q.id)} aria-label={`Open quiz: ${q.title}`} className={small}>Open quiz</button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function Classroom({ courseId }: { courseId: string }) {
  const { data, error, busy, run } = useData(() => getClassroom(courseId), courseId);
  const [exams, setExams] = useState<ExamRow[] | null | undefined>(undefined);
  const [section, setSection] = useState<SectionKey>(() => {
    const wanted = new URLSearchParams(window.location.search).get('section');
    return (['today', 'modules', 'classes', 'assessments', 'certificate', 'help'] as const).find((k) => k === wanted) || 'today';
  });
  const [focus, setFocus] = useState<number | null>(null);
  const [examFocus, setExamFocus] = useState<number | null>(null);
  const open = !!data && !data.expired;

  // Opening the classroom records it as the course the learner opened last
  useEffect(() => { if (data?.learner) saveProgress(courseId).catch(() => {}); }, [courseId, data?.learner]);

  const loadExams = () =>
    fetchStudentExams(courseId).then((r) => setExams(r.success ? ((r.exams || []) as unknown as ExamRow[]) : null)).catch(() => setExams(null));
  useEffect(() => { loadExams(); }, [courseId]);

  const go = (next: SectionKey, module?: number, keepScroll = false) => {
    setSection(next);
    setFocus(module ?? null);
    setExamFocus(null);
    const url = new URL(window.location.href);
    url.searchParams.set('section', next);
    window.history.replaceState(null, '', url);
    if (module === undefined && !keepScroll) window.scrollTo({ top: 0 });
  };

  // From a module, to that module's quiz in the assessments list; the rules for taking it are shown there
  const openQuiz = (examId: number) => {
    go('assessments', undefined, true);
    setExamFocus(examId);
  };

  const toggle = (index: number) =>
    run(() => markModules(courseId, data!.modules.map((m, i) => ((i === index ? !m.done : m.done) ? i : -1)).filter((i) => i >= 0)));

  const cohort = data?.course.delivery === 'cohort';
  const sections: [SectionKey, string][] = [
    ['today', 'Today'],
    ['modules', 'Modules'],
    ...(cohort ? [['classes', 'Live classes'] as [SectionKey, string]] : []),
    ['assessments', 'Assessments'],
    ['certificate', 'Certificate'],
    ['help', 'Help'],
  ];

  return (
    <Shell
      courseId={courseId}
      title={data?.course.title || 'My classroom'}
      subtitle={data ? (data.course.delivery === 'self-paced' ? 'Online, at your own pace' : data.cohort ? `${data.cohort.name} · ${day(data.cohort.startDate)} to ${day(data.cohort.endDate)}${data.cohort.instructorName ? ` · ${data.cohort.instructorName}` : ''}` : 'Cohort course') : undefined}
      error={error}
      loading={!data}
    >
      {data && (
        <>
          <nav aria-label="Classroom sections" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <ul className="flex min-w-max gap-1 border-b border-slate-200">
              {sections.map(([key, name]) => (
                <li key={key}>
                  <button
                    type="button"
                    aria-current={section === key ? 'page' : undefined}
                    onClick={() => go(key)}
                    className={`cursor-pointer border-b-2 px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#163d63] ${section === key ? 'border-[#163d63] text-[#163d63]' : 'border-transparent text-slate-700 hover:text-[#163d63]'}`}
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {data.expired && <p className={`${card} text-sm text-slate-700`}>The 15 days of access after your certificate download have ended. Your results and certificate stay here.</p>}

          {section === 'today' && <Today data={data} exams={exams === undefined ? null : exams} go={go} />}

          {section === 'modules' && <Modules data={data} busy={busy} open={open} toggle={toggle} refresh={() => run(async () => {})} courseId={courseId} focus={focus} openQuiz={openQuiz} />}

          {section === 'classes' && <LiveClasses classes={data.classes} attendance={data.attendance} />}

          {section === 'assessments' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h2 className={heading}>Quizzes and exams</h2>
                {exams === undefined ? <p role="status" className="text-sm text-slate-600">Loading…</p> : (
                  <ExamList courseId={courseId} exams={exams} modules={data.modules} canSit={data.learner && open} focusId={examFocus} onChanged={() => { loadExams(); run(async () => {}); }} />
                )}
              </div>
              {data.learner && (
                <div className="space-y-3">
                  <h2 className={heading}>Capstone and project</h2>
                  <ul className="grid gap-4 md:grid-cols-2">
                    {(['capstone', 'project'] as const).map((kind) => (
                      <Work key={kind} kind={kind} all={data.submissions} busy={busy} canSubmit={open} onSubmit={(url, note) => run(() => submitWork(courseId, { kind, url, note }))} />
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {section === 'certificate' && (
            <div className="space-y-4">
              <Certificate data={data} />
              {data.learner && !data.certificate && (
                <div className="space-y-3">
                  <h2 className={heading}>What your certificate needs</h2>
                  <ul className={`${card} divide-y divide-slate-100 !py-1`}>
                    {data.checks.map((c) => (
                      <li key={c.key} className="flex flex-wrap justify-between gap-x-4 py-2 text-sm">
                        <span className="font-semibold">{c.met ? '✓' : '○'} {c.label}<span className="sr-only">{c.met ? ' (done)' : ' (not yet)'}</span></span>
                        <span className={c.met ? 'text-emerald-700' : 'text-slate-600'}>{c.detail}</span>
                      </li>
                    ))}
                  </ul>
                  {data.course.delivery === 'cohort' && !data.cohort && <p className="text-sm text-slate-600">The academy will place you in a cohort when dates are set.</p>}
                </div>
              )}
              {!data.learner && <p className="text-sm text-slate-700">Certificates are for enrolled learners.</p>}
            </div>
          )}

          {section === 'help' && (
            <div className={`${card} space-y-3 text-sm text-slate-800`}>
              <h2 className={heading}>Help</h2>
              {data.cohort?.instructorName && <p><span className="font-semibold">Your instructor:</span> {data.cohort.instructorName}</p>}
              <p><span className="font-semibold">Questions about your account or this course:</span> <a className={textLink} href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
              <p>Course materials stay open for 15 days after your first certificate download. Your results and certificate stay in your account.</p>
              <p><Link href={`/courses/${courseId}`} className={textLink}>About this course</Link></p>
            </div>
          )}
        </>
      )}
    </Shell>
  );
}
