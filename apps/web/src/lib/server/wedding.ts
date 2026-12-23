import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Booking, CustomRequest, Wedding } from '@wedding/shared';
import { apiOrNull } from './api';

export const getWedding = cache(async (id: string): Promise<Wedding> => (await apiOrNull<Wedding>(`/weddings/${encodeURIComponent(id)}`)) ?? notFound());
export const getWeddingBookings = cache(async (id: string): Promise<Booking[]> => (await apiOrNull<Booking[]>(`/bookings?weddingId=${encodeURIComponent(id)}&limit=100`)) ?? []);
export const getCustomRequests = cache(async (id: string): Promise<CustomRequest[]> => (await apiOrNull<CustomRequest[]>(`/weddings/${encodeURIComponent(id)}/custom-requests`)) ?? []);
