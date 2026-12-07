import { describe, it, expect } from 'vitest';
import { safeNext } from '../../src/utils/router';

describe('where sign-in may return to', () => {
  it('allows pages on this site', () => {
    expect(safeNext('/courses/ai-python-for-beginners')).toBe('/courses/ai-python-for-beginners');
    expect(safeNext('/dashboard')).toBe('/dashboard');
  });

  it.each([null, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/\tevil', '/signin?next=/x'])('refuses %j', (next) => {
    expect(safeNext(next)).toBeNull();
  });
});
