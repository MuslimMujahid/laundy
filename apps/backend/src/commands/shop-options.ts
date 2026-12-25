import { plainToInstance, Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  validateSync,
} from 'class-validator';
import type { ShopSettings } from '../database/entities';
import type { SetUpShopInput } from '../modules/staff/services';
import {
  EMAIL_PATTERN,
  MAX_EMAIL_LENGTH,
  toLowerCase,
  toSingleSpaced,
} from '../shared/validation';

/** Named after the command's options, which its messages mention. */
class ShopOptions {
  @Transform(toSingleSpaced)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  provider!: string;

  @Transform(toSingleSpaced)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  shop!: string;

  @IsEnum(Intl.supportedValuesOf('timeZone'), {
    message: 'time-zone must be an IANA time zone, such as Asia/Jakarta',
  })
  'time-zone'!: string;

  @IsEnum(['web', 'mobile', 'hybrid'])
  mode!: ShopSettings['operatingMode'];

  @Transform(toSingleSpaced)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  'owner-name'!: string;

  @Transform(toLowerCase)
  @IsString()
  @MaxLength(MAX_EMAIL_LENGTH)
  @Matches(EMAIL_PATTERN, { message: 'owner-email must be an email address' })
  'owner-email'!: string;
}

/** Refuses options that are missing or make no sense, naming each of them. */
export function readShopOptions(values: object): SetUpShopInput {
  const options = plainToInstance(ShopOptions, { ...values });

  const problems = validateSync(options).flatMap(({ constraints }) =>
    Object.values(constraints ?? {}).slice(0, 1),
  );

  if (problems.length > 0) {
    throw new Error(problems.join('\n'));
  }

  return {
    providerName: options.provider,
    shop: {
      name: options.shop,
      timeZone: options['time-zone'],
      operatingMode: options.mode,
    },
    owner: { name: options['owner-name'], email: options['owner-email'] },
  };
}
