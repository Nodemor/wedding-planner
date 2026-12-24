import type { Metadata } from 'next';
import { PageHead, WorkspaceShell } from '@/components/workspace/shell';
import type { TwoStepState } from '@wedding/shared';
import { api, requireRole } from '@/lib/server/api';
import { WORKSPACE } from '@/lib/site';
import { MessagesForm, PasswordForm, ProfileForm, SafetyPanel } from './forms';

export const metadata: Metadata = { title: 'Account settings' };

export default async function AccountPage() {
  const me = await requireRole('customer', 'vendor', 'agent', 'admin');
  const twoStep = await api<TwoStepState>('/me/two-step');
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
      <div className="grid gap-x-14 gap-y-12 lg:grid-cols-2">
        <ProfileForm me={me} />
        <PasswordForm />
        <MessagesForm me={me} email={me.email} />
        <SafetyPanel twoStep={twoStep} staff={me.role === 'admin' || me.role === 'agent'} />
      </div>
    </WorkspaceShell>
  );
}
