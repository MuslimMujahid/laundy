import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Customer } from "@/lib/services/api/customers/customers.api";
import { customerSearchQueryOptions } from "@/lib/services/api/customers/customers.queries";

/** Between two letters of someone who types, so that not every one is sent. */
const PAUSE_MS = 250;

const MIN_LETTERS = 2;
const MIN_DIGITS = 4;
const MAX_LENGTH = 100;

export type CustomerSearch = { customers: Customer[]; hasFailed: boolean };

/**
 * Who has been here before, while staff type a name or a number. Two letters
 * are enough for a name. Digits match inside a number, so it takes four.
 */
export function useCustomerSearch(
  membershipId: string,
  typed: string,
  by: "name" | "phone",
): CustomerSearch {
  const text = typed.trim();
  const [query, setQuery] = useState(text);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text), PAUSE_MS);

    return () => clearTimeout(timer);
  }, [text]);

  const isLongEnough = (value: string) =>
    value.length <= MAX_LENGTH &&
    (by === "name"
      ? value.length >= MIN_LETTERS
      : value.replace(/\D/g, "").length >= MIN_DIGITS);

  const { data, isError } = useQuery({
    ...customerSearchQueryOptions({ membershipId, query }),
    enabled: isLongEnough(query),
  });

  // What was found before belongs to a text that is gone.
  if (!isLongEnough(text) || !isLongEnough(query)) {
    return { customers: [], hasFailed: false };
  }

  return {
    customers: isError ? [] : (data?.data ?? []),
    hasFailed: isError,
  };
}
