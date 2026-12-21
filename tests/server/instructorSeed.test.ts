import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { importInstructors } from '../../server/db/importInstructors';
import { INSTRUCTOR_SEEDS } from '../../server/data/instructorProfiles';

const seed = INSTRUCTOR_SEEDS[0];
const COURSES = seed.courseIds;

beforeAll(async () => { await request(app).get('/api/public/courses'); });

describe('seeded instructor profile', () => {
  it('has a profile with the approved text and no photo', () => {
    const p = db.prepare('SELECT * FROM instructor_profiles WHERE user_email = ?').get(seed.email) as any;
    expect(p.full_name).toBe('Dr. Sarbagya R. Shakya');
    expect(p.academic_title).toContain('Eastern New Mexico University');
    expect(p.short_bio).toContain('Ph.D. in Computational Science');
    expect(p.avatar_url).toBeNull();
    expect(`${p.academic_title} ${p.short_bio}`).not.toMatch(/agentic|blockchain|@|\+\d/i);
  });

  it('gives him an instructor account that cannot be signed into with a password', async () => {
    const u = db.prepare('SELECT role, passwordHash FROM users WHERE email = ?').get(seed.email) as any;
    expect(u.role).toBe('instructor');
    expect(u.passwordHash).toBe('');
    const res = await request(app).post('/api/auth/login').send({ email: seed.email, password: '' });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it('links him to his courses', () => {
    for (const id of COURSES) {
      const row = db.prepare('SELECT 1 FROM course_instructors ci JOIN instructor_profiles p ON p.id = ci.instructor_profile_id WHERE ci.course_id = ? AND p.user_email = ?').get(id, seed.email);
      expect(row, id).toBeTruthy();
    }
  });

  it('shows him on the public course page without his email', async () => {
    const res = await request(app).get('/api/public/courses');
    const course = (res.body.courses ?? res.body).find((c: any) => c.id === 'deep-learning-computer-vision');
    expect(JSON.stringify(course)).toContain('Dr. Sarbagya R. Shakya');
    expect(JSON.stringify(res.body)).not.toContain(seed.email);
  });

  it('sends his short bio with the course list for the public page, without his email', async () => {
    const res = await request(app).get('/api/courses');
    const course = res.body.courses.find((c: any) => c.id === 'deep-learning-computer-vision');
    expect(course.instructors[0]).toMatchObject({ name: 'Dr. Sarbagya R. Shakya', bio: seed.shortBio });
    expect(JSON.stringify(res.body)).not.toContain(seed.email);
  });

  it('runs once and keeps later edits', () => {
    db.prepare('UPDATE instructor_profiles SET short_bio = ? WHERE user_email = ?').run('Edited by an admin.', seed.email);
    importInstructors(db);
    const p = db.prepare('SELECT short_bio FROM instructor_profiles WHERE user_email = ?').get(seed.email) as any;
    expect(p.short_bio).toBe('Edited by an admin.');
    const n = db.prepare('SELECT COUNT(*) c FROM instructor_profiles WHERE user_email = ?').get(seed.email) as any;
    expect(n.c).toBe(1);
  });

  it('turns an existing student into an instructor and keeps their account', () => {
    const email = 'later.teacher@seed.test';
    db.prepare("INSERT INTO users (email, name, passwordHash, passwordAlgorithm, role, isVerified) VALUES (?, 'Later', 'x', 'bcrypt', 'student', 1)").run(email);
    const old = [...INSTRUCTOR_SEEDS];
    INSTRUCTOR_SEEDS.push({ ...seed, key: 'later', email, fullName: 'Later Teacher' });
    importInstructors(db);
    INSTRUCTOR_SEEDS.length = 0; INSTRUCTOR_SEEDS.push(...old);
    const u = db.prepare('SELECT role, passwordHash FROM users WHERE email = ?').get(email) as any;
    expect(u).toEqual({ role: 'instructor', passwordHash: 'x' });
  });
});
