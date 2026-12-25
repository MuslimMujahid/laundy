import { HttpStatus } from '@nestjs/common';
import { ApiException } from './api-exception';
import { ErrorCodes } from './error-codes';

export function badRequest(message: string): ApiException {
  return new ApiException({
    code: ErrorCodes.BAD_REQUEST,
    message,
    status: HttpStatus.BAD_REQUEST,
  });
}
