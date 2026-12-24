import { ChatWidget } from '@/components/chat/chat-widget';
import { SmoothScroll } from '@/components/motion/smooth-scroll';
import { SiteFooter } from '@/components/site/footer';
import { SiteHeader } from '@/components/site/header';
import { getMe, getSiteMeta } from '@/lib/server/api';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [me, meta] = await Promise.all([getMe(), getSiteMeta()]);
  return (
    <>
      <SiteHeader me={me} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter meta={meta} />
      <ChatWidget meta={meta} />
      <SmoothScroll />
    </>
  );
}
