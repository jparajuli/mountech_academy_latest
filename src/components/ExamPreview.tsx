import { useState } from 'react';
import type { Exam, ExamQuestion } from '../types';
import { windowLine } from '../utils/examWindow';

// What a learner sees, using the questions as they are in the editor right now. Nothing is saved or marked.
export function ExamPreview({ exam, questions }: { exam: Exam; questions: ExamQuestion[] }) {
  const [showAnswers, setShowAnswers] = useState(false);
  const drawn = Math.min(exam.questions_to_display || 5, questions.length);
  const schedule = windowLine(exam);

  return (
    <div className="space-y-5" id="exam-preview">
      <div role="note" className="rounded-xl border border-indigo-300 bg-indigo-50 p-3.5 text-sm text-indigo-950">
        This is a preview. Nothing you pick here is saved or marked, and it does not count as an attempt. It includes questions you have not saved yet.
      </div>

      <section className="bg-white border border-slate-300 rounded-xl p-4 sm:p-5 space-y-3" aria-label="Start screen">
        <h3 className="text-lg font-bold text-slate-900">{exam.title}</h3>
        <p className="text-sm text-slate-800">{exam.description || 'No instructions yet.'}</p>
        <ul className="list-disc pl-5 space-y-1 text-sm text-slate-800">
          <li>
            {questions.length === 0
              ? 'There are no questions yet.'
              : `Each attempt has ${drawn} ${drawn === 1 ? 'question' : 'questions'}, chosen at random from ${questions.length}.`}
          </li>
          <li>You need {exam.passing_score_percentage || 70}% to pass.</li>
          <li>You have {exam.duration_minutes || 30} minutes. When time runs out, your answers are submitted.</li>
          <li>{exam.max_attempts ? `You can try ${exam.max_attempts} ${exam.max_attempts === 1 ? 'time' : 'times'}.` : 'You can try as many times as you like.'}</li>
          {schedule && <li>{schedule}.</li>}
        </ul>
      </section>

      <div className="flex items-center gap-2">
        <input id="preview-answers" type="checkbox" checked={showAnswers} onChange={(e) => setShowAnswers(e.target.checked)} className="h-5 w-5" />
        <label htmlFor="preview-answers" className="text-sm font-semibold text-slate-800">Show the correct answers (learners never see these)</label>
      </div>

      {questions.length === 0 ? (
        <p className="text-sm text-slate-700">Add questions to see them here.</p>
      ) : (
        <ol className="space-y-4">
          {questions.map((q, i) => (
            <li key={q.id ?? i} className="bg-white border border-slate-300 rounded-xl p-4">
              <fieldset>
                <legend className="text-base font-semibold text-slate-900">
                  {i + 1}. {q.question_text} <span className="text-sm font-normal text-slate-700">({q.points || 1} {(q.points || 1) === 1 ? 'point' : 'points'})</span>
                </legend>
                {q.question_type === 'short_answer' ? (
                  <div className="mt-2">
                    <label htmlFor={`pv-${i}`} className="sr-only">Your answer</label>
                    <input id={`pv-${i}`} type="text" className="w-full text-sm bg-white border border-slate-400 rounded-lg p-2.5" placeholder="Type your answer" />
                  </div>
                ) : (
                  <div className="mt-2 space-y-2">
                    {(q.options || []).map((option, j) => (
                      <label key={j} className="flex items-center gap-2 text-sm text-slate-900 min-h-[2.5rem]">
                        <input type="radio" name={`pv-${q.id ?? i}`} className="h-4 w-4" />
                        <span>{option}</span>
                        {showAnswers && option === q.correct_answer && <span className="text-sm font-semibold text-emerald-800">Correct answer</span>}
                      </label>
                    ))}
                  </div>
                )}
                {showAnswers && q.question_type === 'short_answer' && <p className="mt-2 text-sm font-semibold text-emerald-800">Correct answer: {q.correct_answer}</p>}
              </fieldset>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
