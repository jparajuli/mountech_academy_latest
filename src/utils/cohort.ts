import { Course } from '../types';

const day = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** What to say about when a course runs; empty when there is nothing to say. */
export function cohortLine(course: Course): string {
  const next = course.nextCohort;
  if (next) return `Next cohort: ${day(next.startDate)} to ${day(next.endDate)}${next.full ? ' (full)' : ''}`;
  return !course.hasContent && !course.isSample && course.delivery !== 'self-paced' ? 'Cohort dates to be announced' : '';
}
