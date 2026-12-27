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

/** Text left blank is the same as no text. */
export function toSingleSpacedOptional(params: TransformFnParams): unknown {
  const value = toSingleSpaced(params);

  return value === '' ? undefined : value;
}

export function toLowerCase(params: TransformFnParams): unknown {
  const value = trim(params);

  return typeof value === 'string' ? value.toLowerCase() : value;
}

/**
 * For text with line breaks. Drops spaces around each line, and more than one
 * empty line in a row. Text left blank is the same as no text.
 */
export function toLines({ value }: TransformFnParams): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  const lines = value
    .normalize()
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return lines === '' ? undefined : lines;
}
