import type { Metadata, Viewport } from 'next';
import { Abhaya_Libre, Hind_Madurai } from 'next/font/google';
import { Toaster } from '@/components/ui/toast';
import { APP_NAME } from '@/lib/site';
import './globals.css';

// Abhaya Libre was designed for Sinhala and Latin by a Sri Lankan type designer; Hind Madurai
// covers Latin and Tamil.
const display = Abhaya_Libre({ subsets: ['latin', 'sinhala'], weight: ['500', '700', '800'], variable: '--font-abhaya', display: 'swap' });
const body = Hind_Madurai({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-hind', display: 'swap' });

export const metadata: Metadata = {
  title: { default: `${APP_NAME} | Wedding vendors in Matara`, template: `%s | ${APP_NAME}` },
  description: 'Plan your wedding in Matara: venues, photographers, cars, cakes, Nekath and dancers, booked by the date they are free.',
};
export const viewport: Viewport = { themeColor: '#f6f1f4' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} data-scroll-behavior="smooth">
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only z-[80] rounded-full bg-plum px-4 py-2 text-petal focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
