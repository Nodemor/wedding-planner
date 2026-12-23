'use client';

import type { Facts, FactValue } from '@wedding/shared';
import { Field, Input, Select } from '@/components/ui/field';
import { toNumber } from '@/lib/client';
import type { FactField } from '@/lib/templates';

const key = (f: FactField) => `fact:${f.key}`;

/** The category's own questions, as form fields. */
export function FactInputs({ fields, values }: { fields: FactField[]; values: Facts }) {
  return fields.map((f) => {
    const value = values[f.key];
    if (f.format === 'yesno') {
      return (
        <Field key={f.key} label={f.label}>
          <Select name={key(f)} defaultValue={value === true ? 'yes' : value === false ? 'no' : ''}>
            <option value="">Not set</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </Select>
        </Field>
      );
    }
    const numeric = f.format === 'number' || f.format === 'money';
    return (
      <Field key={f.key} label={f.format === 'money' ? `${f.label} (LKR)` : f.label} hint={f.format === 'list' ? 'Separate with commas' : undefined}>
        <Input name={key(f)} type={numeric ? 'number' : 'text'} min={numeric ? 0 : undefined} step={numeric ? 'any' : undefined} maxLength={300} defaultValue={Array.isArray(value) ? value.join(', ') : value === undefined ? '' : String(value)} />
      </Field>
    );
  });
}

/** Reads those fields back. Facts the form does not show are kept; emptied ones go. */
export function readFacts(fields: FactField[], form: Record<string, string>, before: Facts): Facts {
  const out: Facts = { ...before };
  for (const f of fields) {
    const raw = form[key(f)];
    if (raw === undefined) {
      delete out[f.key];
      continue;
    }
    let value: FactValue = raw;
    if (f.format === 'yesno') value = raw === 'yes';
    else if (f.format === 'list') value = raw.split(',').map((s) => s.trim()).filter(Boolean);
    else if (f.format === 'number' || f.format === 'money') value = toNumber(raw) ?? raw;
    out[f.key] = value;
  }
  return out;
}
