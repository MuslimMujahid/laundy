import { HttpStatus } from '@nestjs/common';
import { ApiException } from './api-exception';
import type { ErrorCode } from './error-codes';

/** The record isn't in the state that the change needs. */
export function conflict(code: ErrorCode, message: string): ApiException {
  return new ApiException({ code, message, status: HttpStatus.CONFLICT });
}
