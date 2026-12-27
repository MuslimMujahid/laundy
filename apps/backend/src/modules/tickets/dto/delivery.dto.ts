import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  NotContains,
} from 'class-validator';
import {
  NUL,
  toSingleSpaced,
  toSingleSpacedOptional,
} from '../../../shared/validation';
import { IsInstant } from './iso-time';

export class DeliveryDto {
  @Transform(toSingleSpaced)
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  @NotContains(NUL)
  address!: string;

  /** How to find it. */
  @Transform(toSingleSpacedOptional)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @NotContains(NUL)
  note?: string;

  @IsInstant()
  deliverAt!: string;

  /** From `GET /rates/current`, or the one that the ticket has. */
  @IsUUID()
  feeId!: string;
}
