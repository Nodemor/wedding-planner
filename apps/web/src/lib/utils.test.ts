import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('cn', () => {
  it('merges conflicting Tailwind classes, last one wins', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
  });

  it('drops falsy values', () => {
    expect(cn('a', false && 'b', undefined, null, 'c')).toBe('a c');
  });
});

describe('cn with the type scale', () => {
  it('keeps text-heading next to a text color', () => {
    expect(cn('text-heading', 'text-kumkum')).toBe('text-heading text-kumkum');
    expect(cn('text-title text-ink', 'text-paper')).toBe('text-title text-paper');
  });
});
