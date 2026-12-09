import { fromLocalInput, toLocalInput, zoneName } from '../utils/examWindow';

export interface Availability {
  max_attempts: number | null;
  opens_at: string | null;
  closes_at: string | null;
}

export const fieldClass = 'w-full text-sm bg-white border border-slate-400 rounded-lg p-2.5 text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600';
export const labelClass = 'block text-sm font-semibold text-slate-800 mb-1';
export const helpClass = 'text-sm text-slate-700 mt-1';

// Attempt limit and the dates between which learners can start the exam
export function ExamAvailabilityFields({ value, onChange, idPrefix }: { value: Availability; onChange: (next: Availability) => void; idPrefix: string }) {
  const invalid = !!value.opens_at && !!value.closes_at && new Date(value.closes_at) <= new Date(value.opens_at);
  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <legend className="text-sm font-semibold text-slate-800 mb-2">Who can take it and when</legend>
      <div>
        <label htmlFor={`${idPrefix}-attempts`} className={labelClass}>Attempts allowed</label>
        <input
          id={`${idPrefix}-attempts`}
          type="number"
          min={1}
          max={50}
          value={value.max_attempts ?? ''}
          onChange={(e) => onChange({ ...value, max_attempts: e.target.value ? Math.max(1, parseInt(e.target.value) || 1) : null })}
          placeholder="Unlimited"
          className={fieldClass}
        />
        <p className={helpClass}>Leave empty for no limit. A started attempt counts even if it is not finished.</p>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-opens`} className={labelClass}>Opens (optional)</label>
        <input id={`${idPrefix}-opens`} type="datetime-local" value={toLocalInput(value.opens_at)} onChange={(e) => onChange({ ...value, opens_at: fromLocalInput(e.target.value) })} className={fieldClass} />
        <p className={helpClass}>Your time zone: {zoneName()}.</p>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-closes`} className={labelClass}>Closes (optional)</label>
        <input
          id={`${idPrefix}-closes`}
          type="datetime-local"
          value={toLocalInput(value.closes_at)}
          onChange={(e) => onChange({ ...value, closes_at: fromLocalInput(e.target.value) })}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${idPrefix}-closes-error` : undefined}
          className={fieldClass}
        />
        {invalid && <p id={`${idPrefix}-closes-error`} role="alert" className="text-sm font-semibold text-red-800 mt-1">The closing date must be after the opening date.</p>}
        <p className={helpClass}>Learners who have already started can still finish.</p>
      </div>
    </fieldset>
  );
}
