import { useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import type { Exam } from '../types';
import { ExamAvailabilityFields, fieldClass, helpClass, labelClass } from './ExamAvailabilityFields';
import type { Availability } from './ExamAvailabilityFields';

export interface ExamSettingsValue extends Availability {
  title: string;
  description: string;
  questions_to_display: number;
  passing_score_percentage: number;
  duration_minutes: number;
}

// Everything about an exam except its questions
export function ExamSettings({ exam, saving, onSave }: { exam: Exam; saving: boolean; onSave: (value: ExamSettingsValue) => void }) {
  const [value, setValue] = useState<ExamSettingsValue>({
    title: exam.title,
    description: exam.description || '',
    questions_to_display: exam.questions_to_display || 5,
    passing_score_percentage: exam.passing_score_percentage || 70,
    duration_minutes: exam.duration_minutes || 30,
    max_attempts: exam.max_attempts ?? null,
    opens_at: exam.opens_at ?? null,
    closes_at: exam.closes_at ?? null,
  });
  const bank = exam.questions?.length || 0;
  const badDates = !!value.opens_at && !!value.closes_at && new Date(value.closes_at) <= new Date(value.opens_at);
  const number = (key: keyof ExamSettingsValue, min: number, max?: number) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setValue({ ...value, [key]: Math.min(max ?? Infinity, Math.max(min, parseInt(e.target.value) || min)) });

  return (
    <form
      className="space-y-5 bg-white border border-slate-300 rounded-xl p-4 sm:p-5"
      id="exam-settings"
      onSubmit={(e) => {
        e.preventDefault();
        if (!badDates && value.title.trim()) onSave(value);
      }}
    >
      <div>
        <label htmlFor="exam-title" className={labelClass}>Title</label>
        <input id="exam-title" required value={value.title} onChange={(e) => setValue({ ...value, title: e.target.value })} className={fieldClass} />
      </div>
      <div>
        <label htmlFor="exam-description" className={labelClass}>Instructions for learners</label>
        <textarea id="exam-description" rows={3} value={value.description} onChange={(e) => setValue({ ...value, description: e.target.value })} className={fieldClass} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label htmlFor="exam-draw" className={labelClass}>Questions per attempt</label>
          <input id="exam-draw" type="number" min={1} value={value.questions_to_display} onChange={number('questions_to_display', 1)} className={fieldClass} />
          <p className={helpClass}>
            {bank === 0
              ? 'Chosen at random from the questions you add.'
              : value.questions_to_display > bank
                ? `You have ${bank} ${bank === 1 ? 'question' : 'questions'}, so learners get all ${bank}.`
                : `Chosen at random from your ${bank} questions.`}
          </p>
        </div>
        <div>
          <label htmlFor="exam-pass" className={labelClass}>Pass mark (%)</label>
          <input id="exam-pass" type="number" min={1} max={100} value={value.passing_score_percentage} onChange={number('passing_score_percentage', 1, 100)} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="exam-time" className={labelClass}>Time allowed (minutes)</label>
          <input id="exam-time" type="number" min={1} value={value.duration_minutes} onChange={number('duration_minutes', 1)} className={fieldClass} />
          <p className={helpClass}>The learner's screen submits their answers when time runs out.</p>
        </div>
      </div>

      <ExamAvailabilityFields idPrefix="settings" value={value} onChange={(next) => setValue({ ...value, ...next })} />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <p className="text-sm text-slate-700">Saving settings does not change your questions or whether the exam is published.</p>
        <button type="submit" disabled={saving || badDates || !value.title.trim()} className="inline-flex items-center gap-1.5 h-11 px-5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-sm font-semibold">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Save className="w-4 h-4" aria-hidden="true" />}
          <span>Save settings</span>
        </button>
      </div>
    </form>
  );
}
