// Exam open and close dates: the form works in local time, the server stores UTC.
const pad = (n: number) => String(n).padStart(2, '0');

export const toLocalInput = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);

export const zoneName = () => Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value || '';

export const showDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });

// One line for the exam card and the learner's start screen
export function windowLine(exam: { opens_at?: string | null; closes_at?: string | null }) {
  const parts: string[] = [];
  if (exam.opens_at) parts.push(`Opens ${showDate(exam.opens_at)}`);
  if (exam.closes_at) parts.push(`Closes ${showDate(exam.closes_at)}`);
  return parts.join('. ');
}
