import { IsIn, IsUUID } from 'class-validator';
import type { TicketCheckResult } from '../../../database/entities';

export class CheckTicketDto {
  @IsUUID()
  actionId!: string;

  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsIn(['as_recorded', 'paid', 'handed_over'] satisfies TicketCheckResult[])
  result!: TicketCheckResult;
}
