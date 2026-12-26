import type { Recovery as PrismaRecovery } from '../../generated/prisma/client';

/** What was saved between these two times is missing. */
export type Recovery = Pick<PrismaRecovery, 'recordsUntil' | 'startedAt'>;

/** A recovery that people at the shop still have to know about. */
export type NoticedRecovery = Recovery & {
  /** Whether some tickets still have to be checked after it. */
  hasUncheckedTickets: boolean;
};

/** A shop whose recovery has begun, for the operator to read. */
export type RecoveringShop = {
  id: string;
  name: string;
  /** Email addresses of whoever was an active owner in the backup. */
  owners: string[];
  /** Tickets that an owner has to check. */
  uncheckedTickets: number;
  nextTicketNumber: number;
};
