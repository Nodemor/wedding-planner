import type { Booking } from '@wedding/shared';

/**
 * Outbound notifications for the booking flow.
 * The log implementation is a placeholder. Replace it with SMS / WhatsApp / email
 * (looking up vendor contacts with the service role) when we pick providers.
 */
export interface Notifier {
  /** A vendor has 24 hours to accept or decline these bookings. */
  vendorActionRequired(bookings: Booking[]): Promise<void>;
  /** A vendor accepted or declined; tell the couple and their agent. */
  bookingResponded(booking: Booking): Promise<void>;
}

export const logNotifier: Notifier = {
  async vendorActionRequired(bookings) {
    for (const b of bookings) {
      console.info(
        `[notify] vendor=${b.vendorId} booking=${b.id} date=${b.eventDate} respond_by=${b.respondBy ?? 'n/a'}`,
      );
    }
  },
  async bookingResponded(b) {
    console.info(`[notify] booking=${b.id} wedding=${b.weddingId} status=${b.status}`);
  },
};

/** Notifications must never fail the request that triggered them. */
export function fireAndForget(p: Promise<unknown>): void {
  p.catch((err) => console.error('[notify] failed', err));
}
