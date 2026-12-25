import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  NotContains,
} from 'class-validator';
import type { StaffRole } from '../../../database/entities';
import {
  EMAIL_PATTERN,
  MAX_EMAIL_LENGTH,
  NUL,
  toLowerCase,
  toSingleSpaced,
} from '../../../shared/validation';
import { STAFF_ROLES } from './staff-roles';

export class AddStaffMemberDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @Transform(toSingleSpaced)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @NotContains(NUL)
  name!: string;

  @Transform(toLowerCase)
  @IsString()
  @MaxLength(MAX_EMAIL_LENGTH)
  @Matches(EMAIL_PATTERN, { message: 'email must be an email address' })
  email!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsEnum(STAFF_ROLES, { each: true })
  roles!: StaffRole[];
}
