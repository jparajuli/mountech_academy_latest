import { describe, it, expect } from 'vitest';
import { parseMarkdownToSlides } from '../../src/utils/slides';
import { getLiveSessionCountdown } from '../../src/utils/liveSession';

describe('parseMarkdownToSlides', () => {
  it('splits on --- separators and pulls out title, text and code', () => {
    const md = '# Intro\nSome **bold** text\n```python\nprint(1)\n```\n---\n# Second\nMore';
    const slides = parseMarkdownToSlides(md);
    expect(slides).toHaveLength(2);
    expect(slides[0]).toEqual({ t: 'Intro', d: 'Some bold text', code: 'print(1)', lang: 'python' });
    expect(slides[1].t).toBe('Second');
  });

  it('splits on ## headings when there are no separators', () => {
    const slides = parseMarkdownToSlides('## One\nA\n## Two\nB');
    expect(slides.map((s) => s.t)).toEqual(['One', 'Two']);
  });

  it('fills in defaults for empty slides', () => {
    const [slide] = parseMarkdownToSlides('just text');
    expect(slide.t).toBe('Untitled Slide');
    expect(slide.code).toBe('');
  });
});

describe('getLiveSessionCountdown', () => {
  const start = Date.parse('2026-12-02T10:00:00Z');
  const session = { start_time: new Date(start).toISOString(), end_time: new Date(start + 3600_000).toISOString() };

  it('counts down until 5 minutes before the start', () => {
    const r = getLiveSessionCountdown(session, start - 5 * 60_000 - 3_725_000);
    expect(r).toEqual({ isUnlocked: false, label: 'Opens in 1h 2m 5s' });
  });

  it('unlocks 5 minutes early', () => {
    expect(getLiveSessionCountdown(session, start - 5 * 60_000).isUnlocked).toBe(true);
  });

  it('locks again after the class ends', () => {
    expect(getLiveSessionCountdown(session, start + 3600_001)).toEqual({ isUnlocked: false, label: 'Class Ended' });
  });
});
