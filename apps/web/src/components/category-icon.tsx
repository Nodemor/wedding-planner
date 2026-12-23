import { CakeSlice, Camera, CarFront, Drum, Flower2, Landmark, Mail, Mic, MoonStar, Shirt, type LucideIcon } from 'lucide-react';
import type { VendorCategory } from '@wedding/shared';

export const CATEGORY_ICONS: Record<VendorCategory, LucideIcon> = {
  venue_hotel: Landmark,
  photography_video: Camera,
  planner_decor: Flower2,
  wedding_car: CarFront,
  cake_food: CakeSlice,
  astrologer: MoonStar,
  dance_music: Drum,
  bridal_wear: Shirt,
  invitations: Mail,
  other_services: Mic,
};

export function CategoryIcon({ category, className }: { category: VendorCategory; className?: string }) {
  const Icon = CATEGORY_ICONS[category];
  return <Icon aria-hidden="true" className={className} strokeWidth={1.6} />;
}
