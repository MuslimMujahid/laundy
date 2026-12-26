import { IsUUID } from 'class-validator';

export class RemoveShopComputerDto {
  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;
}
