import { Type } from 'class-transformer';
import { IsIn, IsInt, IsUUID, Max, Min } from 'class-validator';
import type { TicketList } from '../../../database/interfaces';
import { MAX_INTEGER } from '../../../shared/validation';

export class ListTicketsDto {
  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsIn([
    'unfinished',
    'overdue',
    'awaiting-collection',
    'deliveries',
    'unchecked',
  ] satisfies TicketList[])
  list!: TicketList;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 50;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_INTEGER)
  offset = 0;
}
