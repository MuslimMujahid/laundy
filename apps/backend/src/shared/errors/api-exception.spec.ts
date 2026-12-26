import { HttpStatus } from '@nestjs/common';
import { ApiException } from './api-exception';
import { ErrorCodes } from './error-codes';

describe('ApiException', () => {
  it('says what went wrong wherever it is printed', () => {
    const exception = new ApiException({
      code: ErrorCodes.BAD_REQUEST,
      message: 'Nobody signs in with this email address',
      status: HttpStatus.BAD_REQUEST,
    });

    expect(exception.message).toBe('Nobody signs in with this email address');

    expect(exception.getResponse()).toEqual({
      error: {
        code: 'BAD_REQUEST',
        message: 'Nobody signs in with this email address',
        details: {},
      },
    });
  });
});
