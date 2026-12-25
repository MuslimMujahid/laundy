import { HttpStatus } from '@nestjs/common';
import { ApiException } from './api-exception';
import { ErrorCodes } from './error-codes';

/** The same answer for a missing record and another shop's record. */
export function notFound(message: string): ApiException {
  return new ApiException({
    code: ErrorCodes.NOT_FOUND,
    message,
    status: HttpStatus.NOT_FOUND,
  });
}
