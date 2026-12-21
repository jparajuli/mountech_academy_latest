import { describe, it, expect } from 'vitest';
import { ATTENDANCE_REQUIRED as SERVER_ATTENDANCE } from '../../server/utils/completion';
import { ATTENDANCE_REQUIRED, certificateRule, countLabel, courseFaq, glanceFacts, topicList } from '../../src/utils/courseFacts';
import type { Course } from '../../src/types';

const base = {
  id: 'x', title: 'X', type: 'Masterclass', difficulty: '', topic: 'T', description: 'd', fullDescription: 'f',
  instructorName: 'Dr A', instructorTitle: '', duration: '40 hours', lessonCount: '4 modules', rating: 0, enrolledCount: '',
  skillsAcquired: [], syllabus: [], requirements: [], thumbnailBg: '', thumbnailIconCode: '', isPaid: true, priceLabel: 'NPR 10,000 / USD 100',
} as unknown as Course;

describe('course facts', () => {
  it('uses the same attendance rule as the server', () => {
    expect(ATTENDANCE_REQUIRED).toBe(SERVER_ATTENDANCE);
  });

  it('shows only the facts the course has', () => {
    const rows = glanceFacts(base);
    const labels = rows.map((r) => r.label);
    expect(labels).toEqual(['Fee', 'Length', 'Format', 'Next cohort', 'Instructor', 'Certificate']);
    expect(rows.find((r) => r.label === 'Fee')!.value).toBe('NPR 10,000 / USD 100');
    expect(rows.find((r) => r.label === 'Length')!.value).toBe('40 hours · 4 modules');
    expect(rows.find((r) => r.label === 'Next cohort')!.value).toBe('Cohort dates to be announced');
    const more = glanceFacts({ ...base, difficulty: 'Advanced', requirements: ['Python', 'Linear algebra'] });
    expect(more.find((r) => r.label === 'You need')!.value).toBe('Python; Linear algebra');
    expect(more.find((r) => r.label === 'Level')!.value).toBe('Advanced');
  });

  it('names a count of modules as modules', () => {
    expect(countLabel('4 modules')).toBe('Modules');
    expect(countLabel('32 lessons')).toBe('Lectures');
    expect(countLabel(undefined)).toBe('Lectures');
  });

  it('splits module topics, and keeps a one-line description whole', () => {
    expect(topicList('A · B · C')).toEqual(['A', 'B', 'C']);
    expect(topicList('Just one sentence.')).toEqual(['Just one sentence.']);
    expect(topicList('')).toEqual([]);
  });

  it('states the certificate rule from the completion rules, by delivery', () => {
    expect(certificateRule(base)).toContain('80%');
    expect(certificateRule({ ...base, delivery: 'self-paced' })).not.toContain('80%');
  });

  it('answers the payment question only for a paid course, and never promises dates it does not have', () => {
    expect(courseFaq(base).map((f) => f.q)).toContain('Do I pay when I register?');
    expect(courseFaq({ ...base, isPaid: false } as Course).map((f) => f.q)).not.toContain('Do I pay when I register?');
    expect(courseFaq(base).find((f) => f.q === 'When does the course start?')!.a).toContain('not announced');
    const dated = { ...base, nextCohort: { startDate: '2027-02-01', endDate: '2027-03-30', full: false } } as Course;
    expect(courseFaq(dated).find((f) => f.q === 'When does the course start?')!.a).toMatch(/Next cohort: /);
  });
});
