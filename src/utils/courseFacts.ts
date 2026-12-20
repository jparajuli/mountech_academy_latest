// Plain facts shown on every course page, taken from the course itself or from how the academy works.
// Nothing here is invented: a row appears only when the course has the value.
import type { Course } from '../types';
import { feeLabel } from './fee';
import { cohortLine } from './cohort';

export const CONTACT_EMAIL = 'aimldsn@gmail.com';

/** The attendance a learner of a cohort course needs for a certificate. Keep equal to ATTENDANCE_REQUIRED in server/utils/completion.ts. */
export const ATTENDANCE_REQUIRED = 80;

/** Module topics are stored in one line, separated by a dot; the page shows them as a list. */
export function topicList(description?: string): string[] {
  return (description || '').split(' · ').map((t) => t.trim()).filter(Boolean);
}

/** "4 modules" is a count of modules, so say so; anything else keeps the word "Lectures". */
export function countLabel(lessonCount?: string): string {
  return /module/i.test(lessonCount || '') ? 'Modules' : 'Lectures';
}

export interface Fact { label: string; value: string }

export function glanceFacts(course: Course): Fact[] {
  const rows: Fact[] = [];
  const add = (label: string, value?: string | null) => { if (value && value.trim()) rows.push({ label, value: value.trim() }); };

  add('Fee', feeLabel(course));
  add('Length', [course.duration, course.lessonCount].filter(Boolean).join(' · '));
  add('Format', course.delivery === 'self-paced' ? 'Self-paced' : 'Cohort course: you join a group that has set dates');
  add('Next cohort', cohortLine(course).replace(/^Next cohort: /, ''));
  add('Level', course.difficulty);
  add('You need', (course.requirements || []).filter(Boolean).join('; '));
  add('Instructor', (course.instructors?.length ? course.instructors.map((i) => i.name) : [course.instructorName]).filter(Boolean).join(', '));
  add('Certificate', 'Awarded when you meet the completion rules (see the questions below)');
  return rows;
}

export function certificateRule(course: Course): string {
  return course.delivery === 'self-paced'
    ? 'You complete the course lessons and pass the final exam if the course has one.'
    : `The cohort has ended, you attended at least ${ATTENDANCE_REQUIRED}% of the live classes, you passed the capstone and submitted the project, and you passed the final exam if the course has one.`;
}

export const REGISTRATION_STEPS = [
  'Sign in or create an account.',
  'Press Register. No payment is taken, and your registration is saved as pending.',
  'Our team contacts you about payment. Please do not send money before that.',
  'The course opens for you once an administrator confirms your payment.',
];

export interface Faq { q: string; a: string }

export function courseFaq(course: Course): Faq[] {
  const paid = !!course.isPaid && feeLabel(course) !== 'Free';
  return [
    paid && {
      q: 'Do I pay when I register?',
      a: 'No. Registering saves your place as pending and takes no payment. Our team contacts you about payment, and the course opens once an administrator confirms it. Do not send money before we contact you.',
    },
    {
      q: 'How do I get the certificate?',
      a: `${certificateRule(course)} You can follow what is still missing in the classroom.`,
    },
    {
      q: 'When does the course start?',
      a: course.delivery === 'self-paced'
        ? 'This course is self-paced. You open it once your registration is confirmed.'
        : cohortLine(course) && !/to be announced/i.test(cohortLine(course))
          ? `${cohortLine(course)}.`
          : 'Cohort dates are not announced yet. Register to save your place, and write to us to ask about timing.',
    },
    {
      q: 'What if I have a question before I register?',
      a: `Write to ${CONTACT_EMAIL}. Please ask before you pay if anything about the course, the requirements or the fee is unclear.`,
    },
  ].filter(Boolean) as Faq[];
}
