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

/** For names that must look the same if they are the same. */
export function toSingleSpaced({ value }: TransformFnParams): unknown {
  return typeof value === 'string'
    ? value.normalize().trim().replace(/\s+/g, ' ')
    : value;
}

export function toLowerCase(params: TransformFnParams): unknown {
  const value = trim(params);

  return typeof value === 'string' ? value.toLowerCase() : value;
}
