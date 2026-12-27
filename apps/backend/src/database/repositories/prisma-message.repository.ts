import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import type { QueuedMessage } from '../../shared/messages';
import type { DueMessage, MessageFailure, ShopScope } from '../entities';
import type { IMessageRepository } from '../interfaces';
import { summarySelect } from './ticket-select';

/**
 * Does nothing if the shop sends no messages, or if this number got this one
 * before. An unsent one starts over.
 */
export async function queueMessage(
  db: Prisma.TransactionClient,
  { providerId, shopId }: ShopScope,
  ticketId: string,
  { kind, phone, queuedAt, sendBefore }: QueuedMessage,
): Promise<void> {
  const shop = await db.shop.findFirst({
    where: { id: shopId, providerId, whatsappSince: { not: null } },
    select: { id: true },
  });

  if (!shop) {
    return;
  }

  const schedule = { nextAttemptAt: queuedAt, sendBefore };

  await db.ticketMessage.createMany({
    data: {
      providerId,
      shopId,
      ticketId,
      kind,
      phone,
      createdAt: queuedAt,
      ...schedule,
    },
    skipDuplicates: true,
  });

  await db.ticketMessage.updateMany({
    where: { providerId, shopId, ticketId, kind, phone, sentAt: null },
    data: { ...schedule, attempts: 0, failure: null },
  });
}

@Injectable()
export class PrismaMessageRepository implements IMessageRepository {
  constructor(private readonly prisma: PrismaService) {}

  async claimDue(now: Date, nextAttemptAt: Date): Promise<DueMessage | null> {
    const [claimed] = await this.prisma.$queryRaw<{ id: string }[]>`
      UPDATE "ticket_message"
      SET "nextAttemptAt" = ${nextAttemptAt}, "attempts" = "attempts" + 1
      WHERE "id" = (
        SELECT message."id"
        FROM "ticket_message" message
        JOIN "shop" ON "shop"."id" = message."shopId"
        WHERE message."sentAt" IS NULL
          AND message."failure" IS NULL
          AND message."nextAttemptAt" <= ${now}
          AND message."sendBefore" > ${now}
          AND "shop"."whatsappSince" IS NOT NULL
        ORDER BY message."nextAttemptAt", message."id"
        LIMIT 1
        FOR UPDATE OF message SKIP LOCKED
      )
      RETURNING "id"
    `;

    if (!claimed) {
      return null;
    }

    const { shop, ...message } =
      await this.prisma.ticketMessage.findUniqueOrThrow({
        where: { id: claimed.id },
        select: {
          id: true,
          providerId: true,
          shopId: true,
          kind: true,
          phone: true,
          attempts: true,
          shop: { select: { name: true, language: true } },
          ticket: { select: summarySelect },
        },
      });

    return { ...message, shopName: shop.name, language: shop.language };
  }

  async saveSent(id: string, sentAt: Date): Promise<void> {
    // A change in the meantime may have started it over, but it has been sent.
    await this.prisma.ticketMessage.update({
      where: { id },
      data: { sentAt, failure: null },
    });
  }

  async saveFailure(id: string, failure: MessageFailure): Promise<void> {
    await this.prisma.ticketMessage.update({
      where: { id },
      data: { failure },
    });
  }

  async saveNextAttempt(id: string, nextAttemptAt: Date): Promise<void> {
    await this.prisma.ticketMessage.update({
      where: { id },
      data: { nextAttemptAt },
    });
  }

  async setWhatsappSince(
    { providerId, shopId }: ShopScope,
    whatsappSince: Date | null,
  ): Promise<void> {
    await this.prisma.shop.update({
      where: { id: shopId, providerId },
      data: { whatsappSince },
    });
  }
}
