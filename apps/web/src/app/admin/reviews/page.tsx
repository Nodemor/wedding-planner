import type { Metadata } from 'next';
import Link from 'next/link';
import type { AdminReview } from '@wedding/shared';
import { RemoveReview } from '@/components/admin/row-actions';
import { rowLink } from '@/components/admin/table';
import { Empty } from '@/components/ui/status';
import { PageHead } from '@/components/workspace/shell';
import { formatWhen } from '@/lib/format';
import { api, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Reviews' };

export default async function AdminReviews() {
  await requireRole('admin');
  const reviews = await api<AdminReview[]>('/admin/reviews');
  return (
    <>
      <PageHead title="Reviews">Only couples with a completed booking can write one.</PageHead>
      {reviews.length ? (
        <ul className="divide-y divide-line border-y border-line">
          {reviews.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-4 py-5">
              <div className="max-w-2xl">
                <p>
                  <span className="font-semibold">{r.rating} out of 5</span> for{' '}
                  <Link href={`/admin/vendors/${r.vendorId}`} className={rowLink}>
                    {r.vendorName}
                  </Link>
                </p>
                {r.comment ? <blockquote className="mt-1 text-lg">{r.comment}</blockquote> : null}
                <p className="mt-1 text-ink-soft">
                  {r.reviewer ?? 'Someone'}, {r.listingTitle}, {formatWhen(r.createdAt)}
                </p>
              </div>
              <RemoveReview review={r} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No reviews yet">They appear after the first completed bookings.</Empty>
      )}
    </>
  );
}
