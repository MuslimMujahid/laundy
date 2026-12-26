import { plainToInstance, Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  validateSync,
} from 'class-validator';
import type { ShopSettings } from '../database/entities';
import type { AddOwnerInput, SetUpShopInput } from '../modules/staff/services';
import {
  EMAIL_PATTERN,
  MAX_EMAIL_LENGTH,
  toLowerCase,
  toSingleSpaced,
} from '../shared/validation';

/** Named after the commands' options, which the messages mention. */
class OwnerOptions {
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

class NewOwnerOptions extends OwnerOptions {
  @IsUUID(undefined, {
    message: 'shop-id must be the ID that shop:begin-recovery printed',
  })
  'shop-id'!: string;
}

class ShopOptions extends OwnerOptions {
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
}

/** Refuses options that are missing or make no sense, naming each of them. */
function readOptions<T extends object>(type: new () => T, values: object): T {
  const options = plainToInstance(type, { ...values });

  const problems = validateSync(options).flatMap(({ constraints }) =>
    Object.values(constraints ?? {}).slice(0, 1),
  );

  if (problems.length > 0) {
    throw new Error(problems.join('\n'));
  }

  return options;
}

const toOwner = (options: OwnerOptions) => ({
  name: options['owner-name'],
  email: options['owner-email'],
});

export function readNewOwnerOptions(values: object): AddOwnerInput {
  const options = readOptions(NewOwnerOptions, values);

  return { shopId: options['shop-id'], owner: toOwner(options) };
}

export function readShopOptions(values: object): SetUpShopInput {
  const options = readOptions(ShopOptions, values);

  return {
    providerName: options.provider,
    shop: {
      name: options.shop,
      timeZone: options['time-zone'],
      operatingMode: options.mode,
    },
    owner: toOwner(options),
  };
}
