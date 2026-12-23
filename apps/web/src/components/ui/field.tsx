import * as React from 'react';
import { cn } from '@/lib/utils';

/** A label, its control and either a hint or what is wrong with it. */
export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactElement<{ id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }>;
  className?: string;
}) {
  const id = React.useId();
  const note = error ?? hint;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[0.94rem] font-medium text-ink">
        {label}
      </label>
      {React.cloneElement(children, { id, 'aria-describedby': note ? `${id}-note` : undefined, 'aria-invalid': error ? true : undefined })}
      {note ? (
        <p id={`${id}-note`} className={cn('text-sm', error ? 'text-kumkum' : 'text-ink-soft')}>
          {note}
        </p>
      ) : null}
    </div>
  );
}

export const Input = ({ className, ...props }: React.ComponentProps<'input'>) => <input className={cn('field', className)} {...props} />;
export const Textarea = ({ className, ...props }: React.ComponentProps<'textarea'>) => <textarea rows={4} className={cn('field', className)} {...props} />;
export const Select = ({ className, ...props }: React.ComponentProps<'select'>) => <select className={cn('field', className)} {...props} />;

export function Checkbox({ label, className, ...props }: React.ComponentProps<'input'> & { label: string }) {
  return (
    <label className={cn('flex items-start gap-2.5 text-[0.97rem] text-ink', className)}>
      <input type="checkbox" className="mt-1 size-4 accent-plum" {...props} />
      {label}
    </label>
  );
}
