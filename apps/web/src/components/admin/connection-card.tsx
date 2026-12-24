'use client';

import { useState } from 'react';
import type { SETTING_FIELDS, SETTING_GROUPS, SettingState } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { call, useAction } from '@/lib/client';
import { cn } from '@/lib/utils';

type Group = (typeof SETTING_GROUPS)[number];
type FieldInfo = (typeof SETTING_FIELDS)[number];

function describe(f: FieldInfo, s: SettingState | undefined): string | undefined {
  if (f.type === 'secret' && s?.source) return `Saved${s.ending ? `, ends in ${s.ending}` : ''}. Type a new one to replace it.`;
  if (s?.source === 'server') return `${f.hint ? `${f.hint} ` : ''}Set on the server. What you save here wins.`;
  return f.hint;
}

export function ConnectionCard({ group, states, note, testTo }: { group: Group; states: SettingState[]; note: string | null; testTo: string | null }) {
  const fields: readonly FieldInfo[] = group.fields;
  const state = (key: string) => states.find((s) => s.key === key);
  const isOn = group.id === 'contact' ? states.some((s) => s.source) : fields.every((f) => !f.required || state(f.key)?.source);
  const saving = useAction();
  const testing = useAction();
  const [answer, setAnswer] = useState<string | null>(null);
  const canTest = isOn && (group.id === 'email' || group.id === 'whatsapp' || group.id === 'assistant');

  const save = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const values: Record<string, string> = {};
    for (const f of fields) {
      const typed = f.type === 'switch' ? (data.has(f.key) ? 'true' : 'false') : String(data.get(f.key) ?? '').trim();
      const now = state(f.key)?.value ?? '';
      // An empty secret means "keep the saved one".
      if (f.type === 'secret' ? typed : typed !== (f.type === 'switch' ? now || 'false' : now)) values[f.key] = typed;
    }
    if (Object.keys(values).length === 0) return;
    saving.run(() => call('PUT', '/admin/settings', { values }), { done: `${group.title} saved`, onDone: () => form.querySelectorAll<HTMLInputElement>('input[type=password]').forEach((i) => (i.value = '')) });
  };

  return (
    <section aria-labelledby={`c-${group.id}`} className="rounded-xl bg-petal p-6 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`c-${group.id}`} className="text-heading">
          {group.title}
        </h2>
        <span className={cn('rounded-full px-2.5 py-0.5 text-sm font-medium', isOn ? 'bg-leaf/15 text-[#2f4d32]' : 'bg-ink/[0.07] text-ink-soft')}>{isOn ? 'Connected' : 'Not set up'}</span>
      </div>
      <p className="mt-1.5 text-ink-soft">{isOn ? group.on : group.off}</p>
      <form
        className="mt-5 grid gap-4 sm:grid-cols-2"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          save(e.currentTarget);
        }}
      >
        {fields.map((f) => {
          const s = state(f.key);
          if (f.type === 'switch') {
            return (
              <label key={f.key} className="flex items-start gap-2.5 sm:col-span-2">
                <input key={String(s?.value)} type="checkbox" name={f.key} defaultChecked={s?.value === 'true'} className="mt-1.5 size-4 accent-plum" />
                <span>
                  {f.label}
                  <span className="block text-sm text-ink-soft">{f.hint}</span>
                </span>
              </label>
            );
          }
          return (
            <Field key={f.key} label={f.required ? f.label : `${f.label} (optional)`} hint={describe(f, s)} className={f.type === 'secret' ? 'sm:col-span-2' : undefined}>
              <Input
                key={s?.value ?? ''}
                name={f.key}
                type={f.type === 'secret' ? 'password' : 'text'}
                inputMode={f.type === 'number' ? 'numeric' : undefined}
                defaultValue={s?.value ?? ''}
                placeholder={f.type === 'secret' && s?.source ? '••••••••' : f.placeholder}
                autoComplete={f.type === 'secret' ? 'new-password' : 'off'}
                spellCheck={false}
              />
            </Field>
          );
        })}
        {saving.error ? (
          <p role="alert" className="text-kumkum sm:col-span-2">
            {saving.error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={saving.pending}>
            {saving.pending ? 'Saving' : 'Save'}
          </Button>
          {fields.some((f) => f.type === 'secret' && state(f.key)?.source === 'site') ? (
            <Button
              variant="danger"
              disabled={saving.pending}
              onClick={() => saving.run(() => call('PUT', '/admin/settings', { values: Object.fromEntries(fields.filter((f) => f.type === 'secret').map((f) => [f.key, ''])) }), { done: 'Key removed' })}
            >
              Remove the key
            </Button>
          ) : null}
        </div>
      </form>
      {canTest ? (
        <form
          className="mt-6 flex flex-wrap items-end gap-3 border-t border-line pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            const to = String(new FormData(e.currentTarget).get('to') ?? '');
            setAnswer(null);
            testing.run(() => call<{ answer?: string }>('POST', `/admin/settings/test/${group.id}`, group.id === 'assistant' ? undefined : { to }), {
              done: group.id === 'assistant' ? 'The assistant answered' : 'Test sent. Check that it arrives',
              onDone: (r) => setAnswer(r.answer ?? null),
            });
          }}
        >
          {testTo === null ? null : (
            <Field label="Send a test to" className="min-w-56 flex-1">
              <Input name="to" required defaultValue={testTo} type={group.id === 'email' ? 'email' : 'tel'} />
            </Field>
          )}
          <Button type="submit" variant="outline" disabled={testing.pending}>
            {testing.pending ? 'Testing' : testTo === null ? 'Ask it something' : 'Send test'}
          </Button>
          {testing.error ? (
            <p role="alert" className="w-full text-kumkum">
              {testing.error}
            </p>
          ) : null}
          {answer ? <p className="w-full">It said: {answer}</p> : null}
        </form>
      ) : null}
      {note ? <p className="mt-5 border-t border-line pt-4 text-sm break-words text-ink-soft">{note}</p> : null}
    </section>
  );
}
