import { z } from "zod";
import { choiceSchema } from "@/components/forms/choice-schema";
import { t, textKey } from "@/lib/i18n";
import type {
  PriceList,
  ServiceRate,
  ServiceUnit,
  SetPricesVariables,
} from "@/lib/services/api/shop/shop.api";
import {
  formatRupiah,
  MAX_PRICE_IDR,
  nameUnit,
  parsePrice,
} from "@/lib/utils/pricing";

export type NewService = {
  /** Tells the rows on the page apart. */
  key: string;
  label: string;
  unit: ServiceUnit | null;
  price: string;
};

/**
 * What the owner changed, on top of the current prices. A price that wasn't
 * touched isn't in here, so a change by someone else can't be undone unseen.
 */
export type PriceInput = {
  /** What was typed, by service ID. */
  prices: Record<string, string>;
  /** Services that will no longer be offered. */
  stopped: Record<string, boolean>;
  newServices: NewService[];
};

export const noChanges: PriceInput = {
  prices: {},
  stopped: {},
  newServices: [],
};

const describePriceError = () =>
  t("Enter whole rupiah from 1 to {most}", {
    most: formatRupiah(MAX_PRICE_IDR).slice(2),
  });

const UNITS = ["kg", "piece"] as const;

/** Names that differ only in letter case or spaces are the same. */
const toNameKey = (label: string) =>
  label.normalize().trim().replace(/\s+/g, " ").toLowerCase();

export function createPriceSchema(services: ServiceRate[]) {
  return z
    .object({
      prices: z.record(z.string(), z.string()),
      stopped: z.record(z.string(), z.boolean()),
      newServices: z.array(
        z.object({
          key: z.string(),
          label: z
            .string()
            .trim()
            .min(1, textKey("Enter the name of the service"))
            .max(60, textKey("Use at most 60 characters")),
          unit: choiceSchema(
            UNITS,
            textKey("Choose how the service is counted"),
          ),
          price: z.string().refine((text) => parsePrice(text) !== null, {
            error: describePriceError,
          }),
        }),
      ),
    })
    .superRefine(({ prices, stopped, newServices }, context) => {
      const offered = services.filter(({ serviceId }) => !stopped[serviceId]);

      for (const { serviceId } of offered) {
        const text = prices[serviceId];

        if (text !== undefined && parsePrice(text) === null) {
          context.addIssue({
            code: "custom",
            path: ["prices", serviceId],
            message: describePriceError(),
          });
        }
      }

      const names = new Set(offered.map(({ label }) => toNameKey(label)));

      for (const [index, { label }] of newServices.entries()) {
        if (names.has(toNameKey(label))) {
          context.addIssue({
            code: "custom",
            path: ["newServices", index, "label"],
            message: textKey("There is already a service with this name"),
          });
        }

        names.add(toNameKey(label));
      }
    });
}

export type PriceChange = { key: string; name: string; change: string };

const perUnit = (amountIdr: number, unit: ServiceUnit) =>
  `${formatRupiah(amountIdr)}/${nameUnit(unit)}`;

/** What saving would change, leaving out what can't be read yet. */
export function describeChanges(
  { prices, stopped, newServices }: PriceInput,
  services: ServiceRate[],
): PriceChange[] {
  const changes = services.flatMap(({ serviceId, label, unit, amountIdr }) => {
    const row = { key: serviceId, name: label };

    if (stopped[serviceId]) {
      return [{ ...row, change: t("no longer offered") }];
    }

    const price = parsePrice(prices[serviceId] ?? "");

    return price === null || price === amountIdr
      ? []
      : [
          {
            ...row,
            change: t("{before} to {after}", {
              before: formatRupiah(amountIdr),
              after: perUnit(price, unit),
            }),
          },
        ];
  });

  const additions = newServices.flatMap(({ key, label, unit, price }) => {
    const amountIdr = parsePrice(price);

    return label.trim() && unit && amountIdr !== null
      ? [
          {
            key,
            name: label.trim(),
            change: t("new, {price}", { price: perUnit(amountIdr, unit) }),
          },
        ]
      : [];
  });

  return [...changes, ...additions];
}

/** Typed prices of services that someone else stopped offering meanwhile. */
export function describeDropped(
  { prices, stopped }: PriceInput,
  before: ServiceRate[],
  services: ServiceRate[],
): PriceChange[] {
  const offered = new Set(services.map(({ serviceId }) => serviceId));

  return before.flatMap(({ serviceId, label, unit, amountIdr }) => {
    const price = parsePrice(prices[serviceId] ?? "");

    return offered.has(serviceId) ||
      stopped[serviceId] ||
      price === null ||
      price === amountIdr
      ? []
      : [
          {
            key: serviceId,
            name: label,
            change: t("no longer offered, so {price} was dropped", {
              price: perUnit(price, unit),
            }),
          },
        ];
  });
}

/** The services with a price that can't be read, or not yet. */
export const listUnreadable = (
  { prices, stopped }: PriceInput,
  services: ServiceRate[],
): ServiceRate[] =>
  services.filter(({ serviceId }) => {
    const text = prices[serviceId];

    return (
      !stopped[serviceId] && text !== undefined && parsePrice(text) === null
    );
  });

/** The complete new list. Only for input that the schema accepted. */
export function toPriceVariables(
  { prices, stopped, newServices }: PriceInput,
  { version, services }: PriceList,
): Pick<SetPricesVariables, "expectedVersion" | "prices" | "newServices"> {
  return {
    expectedVersion: version,
    prices: services
      .filter(({ serviceId }) => !stopped[serviceId])
      .map(({ serviceId, amountIdr }) => ({
        serviceId,
        amountIdr: parsePrice(prices[serviceId] ?? "") ?? amountIdr,
      })),
    newServices: newServices.flatMap(({ label, unit, price }) => {
      const amountIdr = parsePrice(price);

      return unit && amountIdr !== null
        ? [{ label: label.trim(), unit, amountIdr }]
        : [];
    }),
  };
}
