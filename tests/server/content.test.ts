import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { removeInventedContent } from '../../server/db/contentCleanup';
import { courses as samples } from '../../src/courses';

const row = (id: string) => db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as any;

describe('invented content', () => {
  it('is not in the public course list', async () => {
    const { courses } = (await request(app).get('/api/courses')).body;
    for (const c of courses.filter((c: any) => samples.some((s) => s.id === c.id))) {
      expect(c).toMatchObject({ rating: 0, enrolledCount: '', partnerName: null, instructorName: '' });
      expect(c.fullDescription).not.toMatch(/partnership with|Stanford/);
    }
  });

  it('is cleared from an existing database, keeping what an admin typed', () => {
    const id = 'chatgpt-prompt-engineering';
    const before = row(id);
    const set = db.prepare('UPDATE courses SET rating = 4.9, enrolledCount = ?, partnerName = ?, instructorName = ? WHERE id = ?');
    try {
      set.run('450,000+ students', 'OpenAI', 'Instructor 1', id);
      removeInventedContent(db);
      expect(row(id)).toMatchObject({ rating: 0, enrolledCount: '', partnerName: null, instructorName: '' });

      set.run('', 'A Real Partner', 'A Real Person', id);
      removeInventedContent(db);
      expect(row(id)).toMatchObject({ partnerName: 'A Real Partner', instructorName: 'A Real Person' });
    } finally {
      set.run(before.enrolledCount, before.partnerName, before.instructorName, id);
      removeInventedContent(db);
    }
  });
});
