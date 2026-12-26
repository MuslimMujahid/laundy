import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  NotContains,
} from 'class-validator';
import { MAX_INTEGER, NUL, toLines } from '../../../shared/validation';

const atMostLines = (count: number) =>
  new RegExp(`^[^\\n]*(\\n[^\\n]*){0,${count - 1}}$`);

/** Everything that the shop shows from now on. What is left out isn't shown. */
export class SetShopDetailsDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  /** The version that the page showed, or 0 if nothing was filled in. */
  @IsInt()
  @Min(0)
  @Max(MAX_INTEGER)
  expectedVersion!: number;

  @Transform(toLines)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(atMostLines(4), { message: 'address has more than 4 lines' })
  @NotContains(NUL)
  address?: string;

  /** Free text, because shops add "WA" or give several numbers. */
  @Transform(toLines)
  @IsOptional()
  @IsString()
  @MaxLength(60)
  @Matches(atMostLines(1), { message: 'phone has more than 1 line' })
  @Matches(/(\d\D*){5}/, { message: 'phone has fewer than 5 digits' })
  @NotContains(NUL)
  phone?: string;

  @Transform(toLines)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @Matches(atMostLines(20), { message: 'terms has more than 20 lines' })
  @NotContains(NUL)
  terms?: string;
}
