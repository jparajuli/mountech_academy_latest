import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../../server/app';
import db from '../../server/db/database';
import { importDrafts } from '../../server/db/importDrafts';
import { OLD_PUBLIC_SLIDES, PYTHON_SLIDES, PYTHON_SLIDES_COURSE_ID, SLIDES_TITLE } from '../../server/data/drafts/pythonSlides';

const ID = PYTHON_SLIDES_COURSE_ID;
const slideRows = () => db.prepare(`
  SELECT m.*, l.order_index FROM materials m JOIN lessons l ON l.id = m.lesson_id
  WHERE l.course_id = ? AND m.title = ? ORDER BY l.order_index
`).all(ID, SLIDES_TITLE) as any[];

beforeAll(async () => { await request(app).get('/api/auth/me'); });

describe('lecture slide links for Python First Steps', () => {
  it('puts one link under each of the eight modules, after the notebook link', () => {
    const rows = slideRows();
    expect(rows).toHaveLength(8);
    expect(rows.map((r) => r.url)).toEqual(PYTHON_SLIDES);
    expect(rows.every((r) => r.kind === 'link' && r.status === 'ready' && /^slides:python-first-steps-with-ai-tools:[0-7]$/.test(r.url))).toBe(true);
    for (const r of rows) {
      const others = db.prepare("SELECT MAX(position) AS n FROM materials WHERE lesson_id = ? AND id <> ?").get(r.lesson_id, r.id) as any;
      expect(r.position).toBeGreaterThan(others.n);
    }
  });

  it('starts hidden, like the notebook links', () => {
    expect(slideRows().every((r) => r.published === 0)).toBe(true);
  });

  it('is added once, and a restart does not add it again', () => {
    importDrafts(db);
    importDrafts(db);
    expect(slideRows()).toHaveLength(8);
  });

  it('follows a module whose notebook link is already shown (an academy imported earlier)', () => {
    const first = slideRows()[0];
    db.prepare("DELETE FROM materials WHERE id = ?").run(first.id);
    db.prepare("DELETE FROM site_settings WHERE key = ?").run(`slides:${ID}`);
    db.prepare("UPDATE materials SET published = 1 WHERE lesson_id = ? AND kind = 'link'").run(first.lesson_id);
    importDrafts(db);
    const rows = slideRows();
    expect(rows).toHaveLength(8);
    expect(rows[0].published).toBe(1);
    expect(rows.slice(1).every((r) => r.published === 0)).toBe(true);
  });

  it('moves links that pointed at public pages over to the protected slideshows, once', () => {
    db.prepare("UPDATE materials SET url = ?, provider = NULL WHERE id = ?").run(OLD_PUBLIC_SLIDES[3], slideRows()[3].id);
    db.prepare("DELETE FROM site_settings WHERE key = ?").run(`slides-protected:${ID}`);
    importDrafts(db);
    expect(slideRows().map((r) => r.url)).toEqual(PYTHON_SLIDES);
    expect(slideRows()[3].provider).toBe('academy');
    expect(db.prepare("SELECT COUNT(*) AS n FROM materials WHERE url LIKE 'https://claude.ai/%'").get()).toEqual({ n: 0 });
  });
});
