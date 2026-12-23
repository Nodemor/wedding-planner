import type { z } from 'zod';
import { HttpError } from './errors';

/** Parses input with a Zod schema or throws a 400 listing every problem. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new HttpError(
      400,
      'validation_failed',
      'Request validation failed.',
      result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  return result.data;
}
