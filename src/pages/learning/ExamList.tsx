import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Lock } from 'lucide-react';
import { button } from '../../components/public/PublicLayout';
import { card, Chip, Tone, whenZone } from '../dashboard/ui';
import { StudentExamTaker } from '../../components/StudentExamTaker';
import { ClassroomData } from './api';

export interface Attempt {
  id: number;
  score: number;
  passed: number | boolean;
  late?: number | boolean;
  started_at: string;
  completed_at: string | null;
}

export interface ExamRow {
  id: number;
  title: string;
  description?: string;
  exam_type?: 'lesson' | 'final';
  lesson_reference?: string | null;
  chapter_id?: string | null;
  passing_score_percentage: number;
  max_attempts?: number | null;
  attemptsLeft?: number | null;
  availability?: 'open' | 'not_open' | 'closed';
  isLocked?: number | boolean;
  attempts: Attempt[];
  passed: boolean;
}

type Modules = ClassroomData['modules'];

// SQLite keeps UTC times without a zone
const asUtc = (t: string) => (/[zZ]|[+-]\d\d:?\d\d$/.test(t) ? t : `${t.replace(' ', 'T')}Z`);
const flag = (v: number | boolean | undefined) => v === true || v === 1;

// A late attempt is kept but does not count towards the best score
export const bestScore = (e: ExamRow): number | null => {
  const scores = e.attempts.filter((a) => a.completed_at && !flag(a.late)).map((a) => a.score);
  return scores.length ? Math.max(...scores) : null;
};

/** Why a learner cannot start this exam yet, or null. The server checks again when the attempt starts. */
export function lockReason(exam: ExamRow, modules: Modules): string | null {
  if (flag(exam.isLocked)) {
    return exam.exam_type === 'final' ? 'Pass the module quizzes first.' : 'Pass the previous quiz first.';
  }
  if (exam.exam_type === 'lesson') return null;
  let upTo = modules.length;
  if (exam.chapter_id) {
    const at = modules.findIndex((m) => m.chapter && m.chapter.trim().toLowerCase() === exam.chapter_id!.trim().toLowerCase());
    upTo = at === -1 ? 0 : at + 1;
  }
  const missing = modules.slice(0, upTo).filter((m) => !m.done);
  return missing.length ? `Mark ${upTo === modules.length ? 'every module' : 'the modules up to this chapter'} done first (${missing.length} left).` : null;
}

export function examState(e: ExamRow, locked: boolean): { tone: Tone; text: string } {
  if (e.passed) return { tone: 'ok', text: 'Passed' };
  if (locked) return { tone: 'plain', text: 'Locked' };
  if (e.attempts.some((a) => a.completed_at)) return { tone: 'warn', text: 'Not passed yet' };
  if (e.availability === 'not_open') return { tone: 'plain', text: 'Not open yet' };
  if (e.availability === 'closed') return { tone: 'plain', text: 'Closed' };
  return { tone: 'info', text: 'Ready' };
}

function attemptResult(a: Attempt): string {
  if (!a.completed_at) return 'Not handed in';
  if (flag(a.late)) return 'Handed in after the time limit';
  return flag(a.passed) ? 'Passed' : 'Not passed';
}

function ExamCard({ exam, modules, canSit, onStart, focused }: { exam: ExamRow; modules: Modules; canSit: boolean; onStart: () => void; focused: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (focused) document.getElementById(`exam-${exam.id}`)?.scrollIntoView({ block: 'start' }); }, [focused, exam.id]);
  const reason = lockReason(exam, modules);
  const state = examState(exam, !!reason);
  const best = bestScore(exam);
  const kind = exam.exam_type === 'final' ? 'Final exam' : exam.lesson_reference || 'Quiz';
  const startable = canSit && !exam.passed && !reason && exam.availability !== 'not_open' && exam.availability !== 'closed' && exam.attemptsLeft !== 0;

  return (
    <li id={`exam-${exam.id}`} className={`${card} scroll-mt-20 space-y-3 ${focused ? '!border-[#163d63]' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-bold text-slate-900">{exam.title}</h3>
          <p className="text-sm text-slate-700">{kind} · pass mark {exam.passing_score_percentage}%</p>
        </div>
        <Chip tone={state.tone} icon={reason ? Lock : undefined}>{state.text}</Chip>
      </div>
      {exam.description && <p className="text-sm text-slate-700">{exam.description}</p>}
      {reason && <p className="text-sm font-semibold text-amber-900">{reason}</p>}

      <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
        <div><dt className="text-slate-600">Best on-time score</dt><dd className="font-bold">{best !== null ? `${best}%` : '—'}</dd></div>
        <div><dt className="text-slate-600">Attempts</dt><dd className="font-bold">{exam.attempts.filter((a) => a.completed_at).length}{exam.max_attempts ? ` of ${exam.max_attempts}` : ''}</dd></div>
        {exam.attemptsLeft !== null && exam.attemptsLeft !== undefined && (
          <div><dt className="text-slate-600">Left</dt><dd className="font-bold">{exam.attemptsLeft}</dd></div>
        )}
      </dl>

      <div className="flex flex-wrap items-center gap-3">
        {startable && <button type="button" onClick={onStart} className={`${button.primary} cursor-pointer`}>{best !== null || exam.attempts.length ? 'Try again' : 'Start'}</button>}
        {exam.attempts.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            {open ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
            Attempts ({exam.attempts.length})
          </button>
        )}
      </div>

      {open && (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Attempts at {exam.title}</caption>
            <thead className="bg-slate-50 text-slate-700">
              <tr><th scope="col" className="px-3 py-2">Started</th><th scope="col" className="px-3 py-2">Score</th><th scope="col" className="px-3 py-2">Result</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {exam.attempts.map((a) => (
                <tr key={a.id}>
                  <td className="px-3 py-2">{whenZone(asUtc(a.started_at))}</td>
                  <td className="px-3 py-2 font-semibold">{a.completed_at ? `${a.score}%` : '—'}</td>
                  <td className="px-3 py-2">{attemptResult(a)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </li>
  );
}

/** Quizzes and the final exam, taken inside the classroom */
export default function ExamList({ courseId, exams, modules, canSit, onChanged, focusId = null }: {
  courseId: string; exams: ExamRow[] | null; modules: Modules; canSit: boolean; onChanged: () => void; focusId?: number | null;
}) {
  const [active, setActive] = useState<ExamRow | null>(null);

  if (exams === null) return <p className="text-sm text-slate-700">The exams could not be loaded. Reload the page to try again.</p>;
  if (active) {
    return (
      <StudentExamTaker
        courseId={courseId}
        exam={active as any}
        completedLessons={modules.map((m, i) => (m.done ? i : -1)).filter((i) => i >= 0)}
        onClose={() => { setActive(null); onChanged(); }}
      />
    );
  }
  if (!exams.length) return <p className="text-sm text-slate-700">This course has no published exams yet.</p>;
  return (
    <ul className="space-y-3">
      {exams.map((e) => <ExamCard key={e.id} exam={e} modules={modules} canSit={canSit} focused={focusId === e.id} onStart={() => setActive(e)} />)}
    </ul>
  );
}
