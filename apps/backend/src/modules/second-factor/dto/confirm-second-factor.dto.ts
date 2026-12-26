import { Matches } from 'class-validator';

export class ConfirmSecondFactorDto {
  /** What the authenticator app shows now. */
  @Matches(/^\d{6}$/)
  code!: string;
}
