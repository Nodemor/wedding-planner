'use client';

import { motion } from 'motion/react';
import { Star } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

const WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Wonderful'];

/** Five stars that rise as you pass over them. Inspired by ReactBits PeekRating (https://reactbits.dev). */
export function RatingInput({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [peek, setPeek] = useState(0);
  const shown = peek || value;
  return (
    <fieldset>
      <legend className="font-medium">Your rating</legend>
      <div className="mt-1 flex items-center gap-4">
        <div className="flex" onPointerLeave={() => setPeek(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} onPointerEnter={() => setPeek(n)} className="cursor-pointer rounded-md p-1 has-focus-visible:outline-2 has-focus-visible:outline-marigold">
              <input type="radio" name="rating" value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only" />
              <span className="sr-only">{`${n} out of 5, ${WORDS[n]}`}</span>
              <motion.span aria-hidden="true" className="block" animate={{ y: peek === n ? -5 : 0, scale: peek === n ? 1.18 : 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
                <Star className={cn('size-8 transition-colors', n <= shown ? 'fill-marigold text-marigold' : 'text-mauve')} strokeWidth={1.5} />
              </motion.span>
            </label>
          ))}
        </div>
        <span aria-hidden="true" className="text-lg text-ink-soft">
          {WORDS[shown]}
        </span>
      </div>
    </fieldset>
  );
}
