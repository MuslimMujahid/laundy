import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  NotContains,
} from 'class-validator';
import { NUL, toSingleSpaced } from '../../../shared/validation';

export class RegisterShopComputerDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @Transform(toSingleSpaced)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  @NotContains(NUL)
  name!: string;
}
