import { IsUUID } from 'class-validator';

export class FindDeliverySettingsDto {
  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;
}
