'use client';

import { useState } from 'react';
import type { AdminUser, Wedding } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { call, useAction } from '@/lib/client';

export function AssignAgent({ wedding, agents }: { wedding: Wedding; agents: AdminUser[] }) {
  const { run, pending } = useAction();
  const [agentId, setAgentId] = useState(wedding.assignedAgentId ?? '');
  return (
    <div className="flex items-end gap-2">
      <Field label="Agent" className="w-56">
        <Select value={agentId} onChange={(e) => setAgentId(e.target.value)}>
          <option value="">Whoever has the fewest weddings</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.fullName ?? a.email}
            </option>
          ))}
        </Select>
      </Field>
      <Button disabled={pending || (!!agentId && agentId === wedding.assignedAgentId)} onClick={() => run(() => call<Wedding>('POST', `/weddings/${wedding.id}/assign-agent`, agentId ? { agentId } : {}), { done: (w) => `${w.agent?.fullName ?? 'An agent'} has this wedding`, onDone: (w) => setAgentId(w.assignedAgentId ?? '') })}>
        {pending ? 'Assigning' : 'Assign'}
      </Button>
    </div>
  );
}

export function ClaimWedding({ wedding }: { wedding: Wedding }) {
  const { run, pending } = useAction();
  return (
    <Button size="lg" disabled={pending} onClick={() => run(() => call('POST', `/weddings/${wedding.id}/assign-agent`, {}), { done: 'This wedding is yours. Its requests are on their way to the vendors' })}>
      {pending ? 'Taking it' : 'Take this wedding'}
    </Button>
  );
}
