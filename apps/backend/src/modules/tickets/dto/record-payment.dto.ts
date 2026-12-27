import { IsUUID } from 'class-validator';
import { PaymentDto } from './payment.dto';

export class RecordPaymentDto extends PaymentDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;
}
