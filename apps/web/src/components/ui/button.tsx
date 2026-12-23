import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background-color,border-color,color,transform] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-plum text-petal hover:bg-plum-deep',
        flame: 'bg-flame text-plum-deep hover:bg-[#ffdb9b]',
        outline: 'border border-ink/25 bg-transparent text-ink hover:border-ink/50 hover:bg-ink/[0.04]',
        glass: 'border border-petal/45 bg-plum-deep/25 text-petal backdrop-blur-sm hover:bg-plum-deep/45',
        ghost: 'text-ink hover:bg-ink/[0.06]',
        danger: 'border border-kumkum/35 text-kumkum hover:bg-kumkum/[0.07]',
        link: 'rounded-none text-ink underline decoration-marigold decoration-2 underline-offset-4 hover:decoration-ink',
      },
      size: {
        default: 'h-11 px-5 text-[0.97rem]',
        sm: 'h-9 px-4 text-sm',
        lg: 'h-13 px-7 text-[1.05rem]',
        icon: 'size-10',
      },
    },
    compoundVariants: [{ variant: 'link', className: 'h-auto px-0 py-1' }],
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  type,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...(asChild ? {} : { type: type ?? 'button' })} {...props} />;
}
