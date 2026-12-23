import Image from 'next/image';
import { redirect } from 'next/navigation';
import { getMe } from '@/lib/server/api';
import { WORKSPACE } from '@/lib/site';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (me) redirect(WORKSPACE[me.role].href);
  return (
    <div className="grid lg:min-h-[calc(100dvh-4.5rem)] lg:grid-cols-[1fr_1.1fr]">
      <div className="flex items-center justify-center px-5 py-14">
        <div className="w-full max-w-md">{children}</div>
      </div>
      <div className="relative hidden lg:block">
        <Image src="/media/dusk.webp" alt="" fill sizes="55vw" priority className="object-cover object-[35%_50%]" />
      </div>
    </div>
  );
}
