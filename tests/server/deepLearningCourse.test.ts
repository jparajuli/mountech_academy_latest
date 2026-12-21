import { describe, it, expect } from 'vitest';
import db from '../../server/db/database';
import { updateDeepLearningOnce } from '../../server/db/importCatalog';
import { DEEP_LEARNING_ID, DEEP_LEARNING_NEW, DEEP_LEARNING_OLD } from '../../server/data/deepLearningCourse';

const row = () => db.prepare('SELECT topic, price, price_label, description, fullDescription, thumbnailIconCode FROM courses WHERE id = ?').get(DEEP_LEARNING_ID) as any;
const reset = (key = 'deep-learning-2026-12') => db.prepare('DELETE FROM site_settings WHERE key = ?').run(key);

describe('Deep Learning & Computer Vision: new fee, category and wording', () => {
  it('has the new values after setup', () => {
    expect(row()).toMatchObject({
      topic: 'Deep Learning', price: 80, price_label: 'NPR 8,000 / USD 80', description: DEEP_LEARNING_NEW.description,
      fullDescription: DEEP_LEARNING_NEW.fullDescription, thumbnailIconCode: 'dl',
    });
    expect(row().fullDescription).toContain('Saturdays and Sundays');
  });

  it('moves a course imported earlier, once, and keeps what an admin changed', () => {
    db.prepare('UPDATE courses SET topic = ?, price = ?, price_label = ?, description = ?, fullDescription = ? WHERE id = ?')
      .run(DEEP_LEARNING_OLD.topic, DEEP_LEARNING_OLD.price, DEEP_LEARNING_OLD.priceLabel, 'Admin wording', DEEP_LEARNING_OLD.fullDescription, DEEP_LEARNING_ID);
    reset();
    updateDeepLearningOnce(db);
    expect(row()).toMatchObject({ topic: 'Deep Learning', price: 80, price_label: 'NPR 8,000 / USD 80', description: 'Admin wording', fullDescription: DEEP_LEARNING_NEW.fullDescription });
    db.prepare('UPDATE courses SET price_label = ? WHERE id = ?').run('Fee changed by admin', DEEP_LEARNING_ID);
    updateDeepLearningOnce(db);
    expect(row().price_label).toBe('Fee changed by admin');
  });

  it('leaves other courses alone', () => {
    const other = db.prepare("SELECT price_label, topic FROM courses WHERE id = 'agentic-ai-multi-agent-systems'").get() as any;
    expect(other).toEqual({ price_label: 'NPR 10,000 / USD 100', topic: 'Agentic AI & Systems' });
  });
});
