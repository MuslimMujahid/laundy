import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";
import type { PaymentTotal } from "@/lib/services/api/payments/payments.api";
import type { ServiceUnit } from "@/lib/services/api/shop/shop.api";
import type { PaymentMethod } from "@/lib/services/api/tickets/tickets.api";
import type { DayRange } from "@/lib/utils/day-range";

export type ReportPeriod = "day" | "week" | "month" | "custom";

export type MoneyFlow = { received: PaymentTotal; refunded: PaymentTotal };

export type OrderTotal = { count: number; valueIdr: number };

export type ServiceTotal = {
  serviceId: string;
  label: string;
  unit: ServiceUnit;
  /** Orders with this service. */
  count: number;
  /** Hundredths of a kilogram, or whole pieces. */
  quantity: number;
  amountIdr: number;
};

/** What one promo took off. */
export type PromoTotal = PaymentTotal & { promoId: string; name: string };

export type UnpaidTicket = {
  reference: string;
  totalIdr: number;
  intakeAt: string;
  /** On the shop's calendar. 0 for one of today. */
  ageDays: number;
  isReady: boolean;
  /** After a restore, it may have been paid without anyone knowing. */
  isUnchecked: boolean;
};

export type LateTicket = {
  reference: string;
  promisedAt: string;
  /** Null while it still isn't finished. */
  readyAt: string | null;
};

export type ReportNote = {
  actionId: string;
  kind: "cancellation" | "correction" | "missing_photo" | "discount";
  reference: string;
  membershipId: string;
  staffName: string;
  notedAt: string;
  /** Null for a discount, and outside the shop, where it may name a customer. */
  reason: string | null;
  /** What was given back or paid, the total after a correction, or the discount. */
  amountIdr: number | null;
  /** The total before a correction. */
  beforeIdr: number | null;
};

export type StaffNotes = {
  membershipId: string;
  staffName: string;
  cancellations: number;
  refundedIdr: number;
  corrections: number;
  missingPhotos: number;
  discounts: number;
  discountIdr: number;
};

/** How the shop did. Has no customers, who stay at the shop. */
export type ShopReport = DayRange & {
  takenAt: string;
  today: string;
  /** What the period is compared with. */
  previous: DayRange;
  money: MoneyFlow & {
    previous: MoneyFlow;
    methods: (MoneyFlow & { method: PaymentMethod | null })[];
    /** Only days with money, the earliest first. */
    days: (MoneyFlow & { day: string })[];
  };
  orders: OrderTotal & {
    previous: OrderTotal;
    /** Taken in during the period and cancelled since, so not in the value. */
    cancelled: OrderTotal;
    /** Before discounts, the highest amount first. */
    services: ServiceTotal[];
    /** The services without these are the value. */
    discounts: PaymentTotal & {
      /** The highest amount first. */
      promos: PromoTotal[];
    };
  };
  /** As it is now, whatever the period. */
  unpaid: {
    total: OrderTotal;
    ready: OrderTotal;
    ages: { upTo7: OrderTotal; upTo30: OrderTotal; older: OrderTotal };
    /** Oldest first, and not all of them if there are very many. */
    tickets: UnpaidTicket[];
  };
  promises: {
    inTime: number;
    late: number;
    /** Neither ready nor due yet. */
    open: number;
    /** Nobody recorded when these were ready. */
    unknown: number;
    /** Orders whose promise was moved. */
    changed: number;
    /** Of the late ones that are ready. */
    averageLateMs: number | null;
    /** The latest ones first, and not all of them if there are very many. */
    tickets: LateTicket[];
  };
  notes: {
    count: number;
    staff: StaffNotes[];
    /** Newest first, and not all of them if there are very many. */
    items: ReportNote[];
  };
};

export type ReportVariables = {
  membershipId: string;
  /** This month if it is left out. */
  period?: ReportPeriod;
  /** Any day inside the period. Today if it is left out. */
  day?: string;
  /** Only for a custom period. */
  from?: string;
  to?: string;
};

export async function getReport(
  params: ReportVariables,
): Promise<ApiResponse<ShopReport>> {
  const response = await api.get<ApiResponse<ShopReport>>("/reports", {
    params,
    // A year of orders takes longer than a list of today.
    timeout: 30_000,
  });

  return response.data;
}
