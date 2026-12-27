import { useId } from "react";
import { ButtonChoice } from "@/components/forms/button-choice";
import type { FieldProps } from "@/components/forms/field-props";
import {
  NO_EVIDENCE,
  PaymentEvidenceFields,
  type EvidenceDraft,
} from "@/components/payments/payment-evidence";
import { FieldError } from "@/components/ui/field";
import { t } from "@/lib/i18n";

/** What staff have filled in about the payment of a new order. */
export type PaymentDraft = EvidenceDraft & {
  /** Null until the customer has said it. */
  when: "now" | "later" | null;
};

export const NO_PAYMENT: PaymentDraft = { ...NO_EVIDENCE, when: null };

const TIMES = [
  { value: "now", label: () => t("Now") },
  {
    value: "later",
    label: (isDelivery: boolean) =>
      // Nothing is paid at the door.
      isDelivery ? t("Before it leaves") : t("On collection"),
  },
] as const;

type PaymentTimeProps = Pick<FieldProps, "errors"> & {
  value: PaymentDraft;
  /** Whether the shop brings the order to the customer. */
  isDelivery: boolean;
  /** While the ticket is being saved. */
  isLocked: boolean;
  onChange: (value: PaymentDraft) => void;
};

/** Whether the customer pays now, or once the laundry goes to them. */
export function PaymentTime({
  value,
  isDelivery,
  errors,
  isLocked,
  onChange,
}: PaymentTimeProps) {
  const errorId = useId();

  return (
    <div className="@container flex flex-col gap-5 lg:soft-card lg:p-6">
      <ButtonChoice
        legend={t("When do they pay?")}
        legendVariant="legend"
        options={TIMES.map(({ value, label }) => ({
          value,
          label: label(isDelivery),
        }))}
        value={value.when}
        isInvalid={errors.length > 0 && value.when === null}
        errorId={errorId}
        isLocked={isLocked}
        onChange={(when) => onChange({ ...value, when })}
      />
      {value.when === "now" ? (
        <PaymentEvidenceFields
          draft={value}
          isLocked={isLocked}
          onChange={(change) => onChange({ ...value, ...change })}
        />
      ) : null}
      <FieldError id={errorId} errors={errors} />
    </div>
  );
}
