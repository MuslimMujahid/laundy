import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  NotContains,
  ValidateNested,
} from 'class-validator';
import { MAX_INTEGER } from '../services/quote-ticket';

/** PostgreSQL can't store this character in text. */
const NUL = '\0';

function trim({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/** A phone number left blank is the same as no phone number. */
function trimToOptional(params: TransformFnParams): unknown {
  const value = trim(params);

  return value === '' ? undefined : value;
}

export class CreateTicketLineDto {
  @IsUUID()
  serviceId!: string;

  /** Hundredths of a kilogram, or whole pieces. */
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  quantity!: number;
}

export class CreateTicketDto {
  @IsUUID()
  actionId!: string;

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

  // ISO 8601 also allows forms that Date can't read, such as week dates. And
  // without an offset, the time would depend on the server's own time zone.
  @IsISO8601({ strict: true })
  @Matches(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/,
    { message: 'promisedAt must be a date and time with its UTC offset' },
  )
  promisedAt!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CreateTicketLineDto)
  lines!: CreateTicketLineDto[];
}
