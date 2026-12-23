import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { Vendor } from '@wedding/shared';
import { api, requireRole } from './api';

export const getBusinesses = cache(async (): Promise<Vendor[]> => {
  await requireRole('vendor');
  return api<Vendor[]>('/vendors/mine');
});

/** The business a studio page is about: ?v= picks one when an owner has several. */
export async function currentBusiness(v?: string): Promise<{ vendor: Vendor; all: Vendor[] }> {
  const all = await getBusinesses();
  if (!all.length) redirect('/studio');
  return { vendor: all.find((x) => x.id === v) ?? all[0]!, all };
}
