import { queryOptions } from "@tanstack/react-query";
import {
  getDailyPayments,
  getPaymentPhoto,
  type DailyPaymentsVariables,
  type PaymentPhotoVariables,
} from "./payments.api";

export const dailyPaymentsQueryOptions = (variables: DailyPaymentsVariables) =>
  queryOptions({
    queryKey: ["payments", "daily", variables],
    queryFn: () => getDailyPayments(variables),
    refetchInterval: 60_000,
  });

/** Dropped as soon as it isn't shown, so no photo stays in memory. */
export const paymentPhotoQueryOptions = (variables: PaymentPhotoVariables) =>
  queryOptions({
    queryKey: ["payments", "photo", variables],
    queryFn: () => getPaymentPhoto(variables),
    gcTime: 0,
    // A recorded photo never changes.
    staleTime: Infinity,
  });
