import type { Prisma } from '../../generated/prisma/client';
import { feeSelect } from './prisma-delivery-settings.repository';
import { promoSelect } from './prisma-promo.repository';

/** Who took an action, and when. */
const actionSelect = {
  createdAt: true,
  membership: { select: { user: { select: { name: true } } } },
} as const satisfies Prisma.ActionSelect;

const recoverySelect = {
  recordsUntil: true,
  startedAt: true,
} as const satisfies Prisma.RecoverySelect;

const messageSelect = {
  kind: true,
  phone: true,
  sendBefore: true,
  sentAt: true,
  failure: true,
} as const satisfies Prisma.TicketMessageSelect;

export const ticketSelect = {
  id: true,
  reference: true,
  customerName: true,
  customerPhone: true,
  whatsappUpdates: true,
  intakeAt: true,
  promisedAt: true,
  timeZone: true,
  totalIdr: true,
  discountIdr: true,
  promo: { select: promoSelect },
  deliverAt: true,
  deliveryAddress: true,
  deliveryNote: true,
  deliveryFee: { select: feeSelect },
  pickup: { select: { number: true } },
  readyAt: true,
  outAt: true,
  revision: true,
  lines: {
    select: {
      id: true,
      serviceId: true,
      label: true,
      unit: true,
      quantity: true,
      unitPriceIdr: true,
      amountIdr: true,
      progress: true,
      revision: true,
      completedAt: true,
    },
    orderBy: { position: 'asc' },
  },
  lineChanges: {
    select: {
      actionId: true,
      lineId: true,
      kind: true,
      reason: true,
      action: { select: actionSelect },
    },
    orderBy: [{ action: { createdAt: 'desc' } }, { revision: 'desc' }],
  },
  payment: {
    select: {
      actionId: true,
      amountIdr: true,
      method: true,
      photoKey: true,
      missingPhotoReason: true,
      action: { select: actionSelect },
    },
  },
  collection: {
    select: { actionId: true, action: { select: actionSelect } },
  },
  holds: {
    select: {
      actionId: true,
      kind: true,
      reason: true,
      note: true,
      proof: true,
      action: { select: actionSelect },
      resolvedAction: { select: { actionId: true, ...actionSelect } },
    },
    orderBy: { action: { createdAt: 'desc' } },
  },
  corrections: {
    select: {
      actionId: true,
      revision: true,
      reason: true,
      customerNameBefore: true,
      customerNameAfter: true,
      customerPhoneBefore: true,
      customerPhoneAfter: true,
      promisedAtBefore: true,
      promisedAtAfter: true,
      totalIdrBefore: true,
      totalIdrAfter: true,
      discountIdrBefore: true,
      discountIdrAfter: true,
      lines: {
        select: {
          lineId: true,
          quantityBefore: true,
          quantityAfter: true,
          amountIdrBefore: true,
          amountIdrAfter: true,
        },
        orderBy: { line: { position: 'asc' } },
      },
      action: { select: actionSelect },
    },
    orderBy: { revision: 'desc' },
  },
  deliveryChanges: {
    select: {
      actionId: true,
      revision: true,
      deliverAtBefore: true,
      deliverAtAfter: true,
      addressBefore: true,
      addressAfter: true,
      noteBefore: true,
      noteAfter: true,
      feeBefore: { select: feeSelect },
      feeAfter: { select: feeSelect },
      totalIdrBefore: true,
      totalIdrAfter: true,
      checkedBy: true,
      addedPhone: true,
      action: { select: actionSelect },
    },
    orderBy: { revision: 'desc' },
  },
  deliveryTrips: {
    select: {
      actionId: true,
      courierName: true,
      result: true,
      receivedBy: true,
      returnReason: true,
      action: { select: actionSelect },
      resultAction: { select: { actionId: true, ...actionSelect } },
    },
    orderBy: { action: { createdAt: 'desc' } },
  },
  cancellation: {
    select: {
      actionId: true,
      reason: true,
      refundMethod: true,
      action: { select: actionSelect },
    },
  },
  recovery: { select: recoverySelect },
  checks: {
    select: {
      actionId: true,
      result: true,
      recovery: { select: recoverySelect },
      action: { select: actionSelect },
    },
    orderBy: { action: { createdAt: 'desc' } },
  },
  messages: { select: messageSelect, orderBy: { createdAt: 'asc' } },
} as const satisfies Prisma.TicketSelect;

export const summarySelect = {
  id: true,
  reference: true,
  customerName: true,
  customerPhone: true,
  whatsappUpdates: true,
  intakeAt: true,
  promisedAt: true,
  timeZone: true,
  totalIdr: true,
  readyAt: true,
  collectedAt: true,
  cancelledAt: true,
  deliverAt: true,
  outAt: true,
  openHoldCount: true,
  recoveryId: true,
  lines: {
    select: { label: true, progress: true },
    orderBy: { position: 'asc' },
  },
  payment: { select: { actionId: true } },
  messages: { select: messageSelect },
} as const satisfies Prisma.TicketSelect;
