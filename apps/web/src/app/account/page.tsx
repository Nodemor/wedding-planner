import type { Metadata } from 'next';
import { PageHead, WorkspaceShell } from '@/components/workspace/shell';
import { requireRole } from '@/lib/server/api';
import { WORKSPACE } from '@/lib/site';
import { PasswordForm, ProfileForm } from './forms';

export const metadata: Metadata = { title: 'Account settings' };

export default async function AccountPage() {
  const me = await requireRole('customer', 'vendor', 'agent', 'admin');
  return (
    <WorkspaceShell
      me={me}
      title="Account"
      nav={[
        { ...WORKSPACE[me.role], icon: me.role === 'customer' ? 'weddings' : me.role === 'vendor' ? 'business' : 'overview' },
        { href: '/account', label: 'Account settings', icon: 'settings' },
      ]}
    >
      <PageHead title="Account settings">Signed in as {me.email}</PageHead>
      <div className="grid gap-12 lg:grid-cols-2">
        <ProfileForm me={me} />
        <PasswordForm />
      </div>
    </WorkspaceShell>
  );
}
