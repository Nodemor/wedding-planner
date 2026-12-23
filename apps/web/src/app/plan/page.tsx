import { redirect } from 'next/navigation';
import type { Wedding } from '@wedding/shared';
import { todayInColombo } from '@/lib/dates';
import { api, requireRole } from '@/lib/server/api';

/** Opens the couple's next wedding, or a blank plan. */
export default async function PlanPage() {
  await requireRole('customer');
  const weddings = (await api<Wedding[]>('/weddings')).filter((w) => w.status !== 'cancelled');
  const today = todayInColombo();
  const next = weddings.find((w) => w.weddingDate >= today) ?? weddings.at(-1);
  redirect(next ? `/plan/${next.id}` : '/plan/new');
}
