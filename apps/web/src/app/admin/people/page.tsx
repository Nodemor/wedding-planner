import type { Metadata } from 'next';
import Form from 'next/form';
import { USER_ROLES, type AdminUser } from '@wedding/shared';
import { RoleSelect } from '@/components/admin/row-actions';
import { FilterTabs, Table } from '@/components/admin/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Empty } from '@/components/ui/status';
import { PageHead } from '@/components/workspace/shell';
import { formatWhen } from '@/lib/format';
import { api, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'People' };
const LABEL = { customer: 'Couples', vendor: 'Vendors', agent: 'Agents', admin: 'Admins' };

export default async function AdminPeople({ searchParams }: { searchParams: Promise<{ role?: string; q?: string }> }) {
  const [me, { role, q }] = await Promise.all([requireRole('admin'), searchParams]);
  const known = (USER_ROLES as readonly string[]).includes(role ?? '') ? role : undefined;
  const query = new URLSearchParams({ ...(known ? { role: known } : {}), ...(q?.trim() ? { q: q.trim().slice(0, 80) } : {}) });
  const users = await api<AdminUser[]>(`/admin/users?${query}`);
  return (
    <>
      <PageHead
        title="People"
        action={
          <Form action="/admin/people" className="flex gap-2">
            {known ? <input type="hidden" name="role" value={known} /> : null}
            <Input name="q" type="search" aria-label="Search people" placeholder="Name, email or phone" defaultValue={q} className="w-60" />
            <Button type="submit" variant="outline">
              Search
            </Button>
          </Form>
        }
      >
        To add an agent, ask them to create an account, then change their role here.
      </PageHead>
      <FilterTabs base="/admin/people" param="role" value={known} options={[{ label: 'Everyone' }, ...USER_ROLES.map((r) => ({ value: r, label: LABEL[r] }))]} />
      {users.length ? (
        <Table caption="People" head={[{ label: 'Name' }, { label: 'Email' }, { label: 'Phone' }, { label: 'Last signed in' }, { label: 'Role' }]}>
          {users.map((u) => (
            <tr key={u.id}>
              <td className="font-medium">{u.fullName ?? 'No name'}</td>
              <td>{u.email}</td>
              <td className="whitespace-nowrap">{u.phone}</td>
              <td className="whitespace-nowrap text-ink-soft">{u.lastSignInAt ? formatWhen(u.lastSignInAt) : 'Never'}</td>
              <td>
                <RoleSelect key={u.role} user={u} self={u.id === me.id} />
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="Nobody matches" />
      )}
    </>
  );
}
