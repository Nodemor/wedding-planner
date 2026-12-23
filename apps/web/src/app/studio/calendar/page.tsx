import type { Metadata } from 'next';
import type { VendorDetail } from '@wedding/shared';
import { Empty } from '@/components/ui/status';
import { CalendarEditor } from '@/components/vendor-editor/calendar-editor';
import { BusinessSwitch } from '@/components/workspace/business-switch';
import { PageHead } from '@/components/workspace/shell';
import { todayInColombo } from '@/lib/dates';
import { api } from '@/lib/server/api';
import { currentBusiness } from '@/lib/server/studio';

export const metadata: Metadata = { title: 'Calendar' };

export default async function StudioCalendar({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { vendor, all } = await currentBusiness((await searchParams).v);
  const detail = await api<VendorDetail>(`/vendors/${vendor.id}/detail`);
  return (
    <>
      <PageHead title="Calendar">Tap a day to close it, tap again to open it. Couples only see days that are free.</PageHead>
      <BusinessSwitch all={all} current={vendor.id} base="/studio/calendar" />
      {detail.listings.length ? (
        <CalendarEditor key={vendor.id} listings={detail.listings.map(({ id, title }) => ({ id, title }))} today={todayInColombo()} />
      ) : (
        <Empty title="No calendar yet">Each thing you offer has its own calendar. Add one under What you offer first.</Empty>
      )}
    </>
  );
}
