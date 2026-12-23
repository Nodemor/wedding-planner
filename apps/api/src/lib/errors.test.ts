import { describe, expect, it } from 'vitest';
import { fromDbError } from './errors';

describe('fromDbError', () => {
  it('maps the double-booking unique violation to 409 with a friendly message', () => {
    const e = fromDbError({ code: '23505', message: 'listing_already_booked' });
    expect(e.status).toBe(409);
    expect(e.code).toBe('listing_already_booked');
    expect(e.message).toMatch(/already booked/i);
  });

  it('does not leak raw constraint text for other unique violations', () => {
    const e = fromDbError({ code: '23505', message: 'duplicate key value violates unique constraint "vendors_slug_key"' });
    expect(e.status).toBe(409);
    expect(e.code).toBe('conflict');
    expect(e.message).not.toMatch(/vendors_slug_key/);
  });

  it.each([
    ['PT400', 400],
    ['PT403', 403],
    ['PT404', 404],
    ['PT409', 409],
  ])('maps %s raised by our SQL functions to HTTP %i', (code, status) => {
    const e = fromDbError({ code, message: 'some_code' });
    expect(e.status).toBe(status);
    expect(e.code).toBe('some_code');
  });

  it('maps RLS rejections to 403', () => {
    expect(fromDbError({ code: '42501', message: 'new row violates row-level security policy' }).status).toBe(403);
  });

  it('maps "no rows" from .single() to 404', () => {
    expect(fromDbError({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }).status).toBe(404);
  });

  it('treats anything unknown as a 500', () => {
    const e = fromDbError({ code: 'XX000', message: 'boom' });
    expect(e.status).toBe(500);
    expect(e.code).toBe('database_error');
  });
});
