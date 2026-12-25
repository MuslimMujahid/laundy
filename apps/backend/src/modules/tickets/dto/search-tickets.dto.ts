import { Transform } from 'class-transformer';
import { IsString, IsUUID, Length, NotContains } from 'class-validator';
import { NUL, trim } from '../../../shared/validation';

export class SearchTicketsDto {
  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @Transform(trim)
  @IsString()
  @Length(2, 100)
  @NotContains(NUL)
  query!: string;
}
