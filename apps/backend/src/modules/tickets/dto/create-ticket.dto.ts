import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  NotContains,
  ValidateNested,
} from 'class-validator';
import {
  IsInstant,
  MAX_INTEGER,
  NUL,
  trim,
  trimToOptional,
} from '../../../shared/validation';
import { DeliveryDto } from './delivery.dto';
import { PaymentDto } from './payment.dto';

export class CreateTicketLineDto {
  @IsUUID()
  serviceId!: string;

  /** Hundredths of a kilogram, or whole pieces. */
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  quantity!: number;
}

export class FetchedForDto {
  @IsUUID()
  pickupId!: string;

  /** From `GET /rates/current`. Left out if a delivery has the fee for both. */
  @IsOptional()
  @IsUUID()
  feeId?: string;
}

export class CreateTicketDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  rateListVersion!: number;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @NotContains(NUL)
  customerName!: string;

  @Transform(trimToOptional)
  @IsOptional()
  @IsString()
  @NotContains(NUL)
  customerPhone?: string;

  /** The customer agreed to WhatsApp messages about this order. */
  @IsOptional()
  @IsBoolean()
  whatsappUpdates?: boolean;

  @IsInstant()
  promisedAt!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CreateTicketLineDto)
  lines!: CreateTicketLineDto[];

  /** A promo that is valid now. The server works out what it takes off. */
  @IsOptional()
  @IsUUID()
  promoId?: string;

  /** Left out if the customer collects the order at the shop. */
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => DeliveryDto)
  delivery?: DeliveryDto;

  /** Only for laundry that was fetched from the customer. This ends the request. */
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => FetchedForDto)
  pickup?: FetchedForDto;

  /** Left out if the customer pays on collection. */
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PaymentDto)
  payment?: PaymentDto;
}
