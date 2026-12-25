import { HttpStatus } from '@nestjs/common';
import { ApiException, ErrorCodes } from '../../../shared/errors';

export function badRequest(message: string): ApiException {
  return new ApiException({
    code: ErrorCodes.BAD_REQUEST,
    message,
    status: HttpStatus.BAD_REQUEST,
  });
}
