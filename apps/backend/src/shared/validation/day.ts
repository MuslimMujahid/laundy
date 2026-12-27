import { applyDecorators } from '@nestjs/common';
import { IsISO8601, Matches } from 'class-validator';

/** On the shop's calendar, such as 2026-12-26. */
export const IsDay = () =>
  applyDecorators(
    IsISO8601({ strict: true }),
    Matches(/^20\d{2}-\d{2}-\d{2}$/, {
      message: '$property must be a day such as 2026-12-26',
    }),
  );
