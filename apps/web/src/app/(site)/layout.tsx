import { SmoothScroll } from '@/components/motion/smooth-scroll';
import { SiteFooter } from '@/components/site/footer';
import { SiteHeader } from '@/components/site/header';
import { api, getMe } from '@/lib/server/api';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [me, meta] = await Promise.all([getMe(), api<{ demo: boolean }>('/catalog/meta')]);
  return (
    <>
      <SiteHeader me={me} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter demo={meta.demo} />
      <SmoothScroll />
    </>
  );
}
