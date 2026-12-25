import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import type { StaffRole } from '../../../database/entities';
import { MAX_INTEGER } from '../../../shared/validation';
import { STAFF_ROLES } from './staff-roles';

export class ChangeAccessDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  /** The revision of the person's access that the page showed. */
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  expectedRevision!: number;

  /** Everything they may do from now on. */
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsEnum(STAFF_ROLES, { each: true })
  roles!: StaffRole[];

  @IsBoolean()
  active!: boolean;
}
