import type { TransformFnParams } from 'class-transformer';

/** PostgreSQL can't store this character in text. */
export const NUL = '\0';

export function trim({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/** Text left blank is the same as no text. */
export function trimToOptional(params: TransformFnParams): unknown {
  const value = trim(params);

  return value === '' ? undefined : value;
}
