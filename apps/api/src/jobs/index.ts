import type { SystemRepo } from '../repos';
import type { Deliveries } from '../services/deliveries';

const MINUTE = 60_000;

/**
 * Work that nobody clicks for:
 *  - every 15 seconds: send queued emails and WhatsApp messages
 *  - every 5 minutes: expire bookings whose vendor did not answer in time (so the agent can swap in
 *    a backup), and end featured placements whose paid period is over
 *  - once a day: delete old log entries
 * Returns a function that stops all of it.
 */
export function startJobs(system: SystemRepo, deliveries: Deliveries): () => void {
  const timers: NodeJS.Timeout[] = [];
  const every = (ms: number, name: string, work: () => Promise<unknown>) => {
    let running = false;
    const run = async () => {
      if (running) return;
      running = true;
      try {
        await work();
      } catch (err) {
        console.error(`[jobs] ${name} failed`, err);
      } finally {
        running = false;
      }
    };
    void run();
    timers.push(setInterval(run, ms).unref());
  };

  every(15_000, 'deliveries', () => deliveries.run());
  every(5 * MINUTE, 'bookings', async () => {
    const expired = await system.expireStaleBookings();
    if (expired > 0) console.info(`[jobs] expired ${expired} unanswered booking(s)`);
    const ended = await system.expireFeaturedVendors();
    if (ended > 0) console.info(`[jobs] ended ${ended} lapsed featured placement(s)`);
  });
  every(24 * 60 * MINUTE, 'cleanup', () => system.purgeOldRecords());
  return () => timers.forEach(clearInterval);
}
