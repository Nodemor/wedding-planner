import { describe, expect, it } from 'vitest';
import { ACTIVE_BOOKING_STATUSES, BOOKING_STATUSES } from './domain';
import { AvailabilityQuery, CreateBookingBody, RespondToBookingBody, SetAvailabilityBody } from './schemas';

const uuid = '3f1e2d4c-5b6a-4789-8a0b-1c2d3e4f5a6b';

describe('shared schemas', () => {
  it('accepts a valid booking request', () => {
    expect(CreateBookingBody.safeParse({ weddingId: uuid, listingId: uuid }).success).toBe(true);
  });

  it('rejects a booking request with a bad id', () => {
    expect(CreateBookingBody.safeParse({ weddingId: 'nope', listingId: uuid }).success).toBe(false);
  });

  it('requires a reason when declining', () => {
    expect(RespondToBookingBody.safeParse({ accept: false }).success).toBe(false);
    expect(RespondToBookingBody.safeParse({ accept: false, reason: 'Already booked offline' }).success).toBe(true);
    expect(RespondToBookingBody.safeParse({ accept: true }).success).toBe(true);
  });

  it('does not let vendors set a date to booked directly', () => {
    const r = SetAvailabilityBody.safeParse({ dates: [{ date: '2027-02-14', status: 'booked' }] });
    expect(r.success).toBe(false);
  });

  it('rejects inverted availability ranges', () => {
    expect(AvailabilityQuery.safeParse({ from: '2027-03-01', to: '2027-02-01' }).success).toBe(false);
  });

  it('only treats live statuses as holding a date', () => {
    for (const s of ['declined', 'expired', 'cancelled'] as const) {
      expect(ACTIVE_BOOKING_STATUSES).not.toContain(s);
    }
    for (const s of ACTIVE_BOOKING_STATUSES) expect(BOOKING_STATUSES).toContain(s);
  });
});
