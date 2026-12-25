import { HttpStatus } from '@nestjs/common';
import { ApiException, type ErrorCode } from '../../../shared/errors';

/** The ticket isn't in the state that the change needs. */
export function conflict(code: ErrorCode, message: string): ApiException {
  return new ApiException({ code, message, status: HttpStatus.CONFLICT });
}
