import type { SystemRepo } from '../repos';

/**
 * Every few minutes, expire bookings whose vendor did not answer within 24 hours, and end
 * featured placements whose paid period is over.
 * Expired bookings drop out of the double-booking index, so the agent can swap in a backup.
 * (Alternative: schedule public.expire_stale_bookings() with pg_cron; see the migration.)
 */
export function startExpireBookingsJob(system: SystemRepo, intervalMs = 5 * 60_000): () => void {
  const run = async () => {
    try {
      const n = await system.expireStaleBookings();
      if (n > 0) console.info(`[jobs] expired ${n} unanswered booking(s)`);
      const f = await system.expireFeaturedVendors();
      if (f > 0) console.info(`[jobs] ended ${f} lapsed featured placement(s)`);
    } catch (err) {
      console.error('[jobs] expire-bookings failed', err);
    }
  };

  void run();
  const timer = setInterval(run, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
