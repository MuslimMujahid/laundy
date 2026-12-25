import { applyDecorators } from '@nestjs/common';
import { IsISO8601, Matches } from 'class-validator';

/**
 * A moment in time. ISO 8601 also allows forms that Date can't read, such as
 * week dates. And without an offset, the time would depend on the server's own
 * time zone.
 */
export function IsInstant(): PropertyDecorator {
  return applyDecorators(
    IsISO8601({ strict: true }),
    Matches(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/,
      { message: '$property must be a date and time with its UTC offset' },
    ),
  );
}
